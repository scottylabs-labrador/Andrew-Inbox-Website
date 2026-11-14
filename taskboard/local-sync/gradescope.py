"""Gradescope -> Taskboard. A direct port of Andrew-Inbox's backend/gradescope.py.

Same approach as the repo:
  1. Canvas API (your access token) -> current-term courses
  2. find each course's "Gradescope LTI 1.3" tool -> Canvas sessionless launch URL
  3. a real Chrome (Selenium) opens that URL and goes through the Canvas -> Turnitin -> Gradescope sign-in
  4. the browser's cookies are copied into the requests session and the course page is fetched
  5. gradescopeapi's get_assignments_student_view parses the assignment table
Instead of writing to Andrew-Inbox's `assignments_duplicate` table, results go to Taskboard's import_items.
"""
import re
from datetime import datetime, timezone
from time import sleep, time
from zoneinfo import ZoneInfo

import requests
from bs4 import BeautifulSoup
from selenium import webdriver
import gradescopeapi.classes._helpers._assignment_helpers as gscope_helpers

FIFTEEN_122_KEYWORDS = ("15-122", "Principles of Imperative Computation")
GRADESCOPE_TOOL_NAME = "Gradescope LTI 1.3"
TZ = ZoneInfo("America/New_York")
EXAM = re.compile(r"\b(exam|midterm|final)\b", re.I)


# ---------- unchanged from Andrew-Inbox ----------
def get_paginated_session(session, url, HEADERS):
    sleep(1)
    results = []
    while url:
        r = session.get(url, headers=HEADERS)
        r.raise_for_status()
        results.extend(r.json())
        url = r.links.get("next", {}).get("url")
    return results


def get_active_classes(courses):
    curr_date = datetime.now(timezone.utc)
    active_courses = []
    for course in courses:
        term = course.get("term")
        if not term:
            continue
        end_at_str = term.get("end_at")
        if end_at_str is None:
            active_courses.append(course)
            continue
        end_at = datetime.fromisoformat(end_at_str.replace("Z", "+00:00"))
        if end_at > curr_date:
            active_courses.append(course)
    return active_courses


def get_class_ext_tools(session, canvas_base_url, course_id, HEADERS):
    try:
        return get_paginated_session(
            session,
            f"{canvas_base_url}/api/v1/courses/{course_id}/external_tools/visible_course_nav_tools",
            HEADERS,
        )
    except requests.exceptions.HTTPError as e:
        if e.response.status_code == 403:
            return []
        raise


def get_gscope_url(session, canvas_base_url, course_id, tool, HEADERS):
    launch_url = f"{canvas_base_url}/api/v1/courses/{course_id}/external_tools/sessionless_launch?url={tool.get('url', '')}"
    r = session.get(launch_url, headers=HEADERS)
    if r.status_code != 200:
        return ""
    return r.json().get("url", "")


def load_gscope_cookies(driver, session):
    for cookie in session.cookies:
        try:
            driver.add_cookie({"name": cookie.name, "value": cookie.value})
        except Exception:
            pass


# ---------- the browser step ----------
COURSE_URL = re.compile(r"^https://www\.gradescope\.com/courses/\d+/?$")


def gscope_login(gscope_url, driver, session):
    """Andrew-Inbox: driver.get(url); sleep(5); copy cookies; session.get(final_url).
    Same thing, but instead of a fixed 5 s sleep we wait (up to 45 s) until the browser actually lands on the
    Gradescope course page. Turnitin sometimes loads Gradescope inside its 'launch-frame' iframe, so we check there too."""
    driver.get("https://www.gradescope.com")  # navigate to domain first (as in the repo)
    load_gscope_cookies(driver, session)
    driver.get(gscope_url)

    final_url = ""
    deadline = time() + 45
    while time() < deadline:
        if COURSE_URL.match(driver.current_url):
            final_url = driver.current_url
            break
        try:  # Turnitin's iframe path
            driver.switch_to.frame("launch-frame")
            inner = driver.execute_script("return location.href")
            driver.switch_to.default_content()
            if COURSE_URL.match(inner or ""):
                driver.get(inner)  # cookies are already in the browser; open it top-level
                continue
        except Exception:
            driver.switch_to.default_content()
        sleep(0.5)
    if not final_url:
        return None, driver.current_url

    # Grab cookies from the browser and use them with requests (exactly like the repo)
    for cookie in driver.get_cookies():
        session.cookies.set(cookie["name"], cookie["value"])
    response = session.get(final_url)  # no Canvas Authorization header to gradescope.com
    return response, final_url


def make_driver(headless=True):
    opts = webdriver.ChromeOptions()
    if headless:
        opts.add_argument("--headless=new")
    opts.add_argument("--window-size=1280,900")
    return webdriver.Chrome(options=opts)  # Selenium Manager finds/downloads chromedriver


# ---------- Taskboard mapping ----------
def course_number(course):
    m = re.search(r"\b(\d{2})-?(\d{3})\b", f"{course.get('course_code', '')} {course.get('name', '')}")
    return f"{m.group(1)}-{m.group(2)}" if m else str(course.get("course_code") or course.get("name") or "Canvas")[:24]


def norm(s):
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


def fmt_time(d):
    h = d.hour % 12 or 12
    return f"{h}:{d.minute:02d} {'PM' if d.hour >= 12 else 'AM'}"


def to_items(assignments, num, gs_course_id):
    """gradescopeapi Assignment objects -> Taskboard import rows (same ids the cloud sync would use)."""
    items = []
    for a in assignments:
        if not a.due_date:
            continue
        due = a.due_date.astimezone(TZ) if a.due_date.tzinfo else a.due_date.replace(tzinfo=TZ)
        status = (a.submissions_status or "")
        submitted = status == "Submitted" or ("submitted" in status.lower() and "no submission" not in status.lower())
        key = a.assignment_id or norm(a.name)
        items.append({
            "external_id": f"gradescope-{gs_course_id}-{key}",
            "title": (a.name or "").strip(),
            "course": num,
            "source": "Gradescope",
            "due": due.date().isoformat(),
            "due_time": fmt_time(due),
            "link": f"https://www.gradescope.com/courses/{gs_course_id}/assignments/{a.assignment_id}" if a.assignment_id else f"https://www.gradescope.com/courses/{gs_course_id}",
            "done": submitted,
            "exam": bool(EXAM.search(a.name or "")),
        })
    return items


def scrape_gradescope(canvas_token, canvas_base_url="https://canvas.cmu.edu", headless=True, log=print):
    """send_gradescope_to_supabase from the repo, returning rows instead of writing them."""
    session = requests.Session()
    HEADERS = {"Authorization": f"Bearer {canvas_token}"}
    courses = get_paginated_session(session, f"{canvas_base_url}/api/v1/courses?include[]=term", HEADERS)
    active_courses = get_active_classes(courses)

    items, notes = [], []
    for course in active_courses:
        course_id = course["id"]
        num = course_number(course)
        ext_tools = get_class_ext_tools(session, canvas_base_url, course_id, HEADERS)
        tool = next((t for t in ext_tools if GRADESCOPE_TOOL_NAME in t.get("name", "")), None) \
            or next((t for t in ext_tools if "gradescope" in t.get("name", "").lower()), None)
        if not tool:
            continue
        log(f"{num}: Gradescope integration detected. Attempting login...")
        gscope_url = get_gscope_url(session, canvas_base_url, course_id, tool, HEADERS)
        if not gscope_url:
            notes.append(f"Gradescope {num}: Canvas launch URL unavailable")
            continue

        driver = make_driver(headless)
        try:
            response, final_url = gscope_login(gscope_url, driver, session)
            if response is None or response.status_code != 200:
                notes.append(f"Gradescope {num}: browser ended at {final_url.split('?')[0]}")
                continue
            soup = BeautifulSoup(response.text, "html.parser")
            gradescope_data = gscope_helpers.get_assignments_student_view(soup)
            gs_course_id = re.search(r"/courses/(\d+)", final_url).group(1)
            rows = to_items(gradescope_data, num, gs_course_id)
            items.extend(rows)
            log(f"{num}: {len(rows)} assignments")
        except Exception as e:  # keep going with the other courses
            notes.append(f"Gradescope {num}: {e}")
        finally:
            driver.quit()
    return items, notes
