"""Tests for the local Gradescope sync. Run: .venv/Scripts/python -m pytest -q test_local.py  (or python test_local.py)"""
import re
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest import mock

import requests
from bs4 import BeautifulSoup

import gradescope as gs

COURSE_PAGE = """<html><body><table id="assignments-student-table"><tbody>
<tr role="row"><th>Name</th><th>Status</th><th>Released / Due</th></tr>
<tr role="row"><th class="table--primaryLink" scope="row"><a href="/courses/555/assignments/9001">PA 3: Clac</a></th><td>88.0 / 100.0</td>
  <td><time class="submissionTimeChart--releaseDate" datetime="2026-09-01 00:00:00 -0400">Sep 1</time><time class="submissionTimeChart--dueDate" datetime="2026-09-08 23:59:00 -0400">Sep 8</time></td></tr>
<tr role="row"><th scope="row"><button class="js-submitAssignment" data-assignment-id="9002">Midterm 2 corrections</button></th><td>No Submission</td>
  <td><time class="submissionTimeChart--dueDate" datetime="2026-11-20 17:00:00 -0500">Nov 20</time></td></tr>
<tr role="row"><td class="dropzonePreview--fileNameHeader"></td></tr>
</tbody></table></body></html>"""


def test_real_gradescopeapi_parser_and_mapping():
    data = gs.gscope_helpers.get_assignments_student_view(BeautifulSoup(COURSE_PAGE, "html.parser"))
    items = gs.to_items(data, "15-122", "555")
    assert [i["title"] for i in items] == ["PA 3: Clac", "Midterm 2 corrections"]
    assert items[0] == {**items[0], "external_id": "gradescope-555-9001", "due": "2026-09-08", "due_time": "11:59 PM", "done": True, "exam": False,
                        "link": "https://www.gradescope.com/courses/555/assignments/9001", "source": "Gradescope", "course": "15-122"}
    assert items[1]["done"] is False and items[1]["exam"] is True and items[1]["due_time"] == "5:00 PM"


def test_course_number():
    assert gs.course_number({"course_code": "21241-A", "name": "Matrices"}) == "21-241"
    assert gs.course_number({"course_code": "15-122", "name": "x"}) == "15-122"


class Fake(BaseHTTPRequestHandler):
    """Mimics the last hops seen in the real sync log: Turnitin's page puts the next URL in a JS variable,
    then `window.location = redirect_url`. Only a real browser gets past it, which is the point of Selenium."""
    def log_message(self, *a):
        pass

    def do_GET(self):
        if self.path.startswith("/launch"):
            body = """<html><head><title>Redirecting to Turnitin</title></head><body><iframe id="launch-frame"></iframe><script>
              let redirect_url = new URL("http:\\/\\/HOST\\/gs-login?x=1\\u0026y=2");
              document.cookie = 'LTI_1P3_STATE_s=s';
              if (document.cookie.indexOf('LTI_1P3_STATE_s=s') >= 0) { window.location = redirect_url; }
            </script></body></html>""".replace("HOST", self.headers["Host"])
            return self._send(200, body)
        if self.path.startswith("/gs-login"):
            self.send_response(302); self.send_header("Location", "/courses/555"); self.send_header("Set-Cookie", "_gradescope_session=GS1; Path=/"); self.end_headers(); return
        if self.path.startswith("/courses/555"):
            ok = "_gradescope_session=GS1" in (self.headers.get("Cookie") or "")
            return self._send(200 if ok else 401, COURSE_PAGE if ok else "login required")
        self._send(404, "nope")

    def _send(self, code, body):
        self.send_response(code); self.send_header("Content-Type", "text/html"); self.end_headers(); self.wfile.write(body.encode())


def test_real_chrome_runs_the_turnitin_js_redirect_and_cookies_carry_over():
    srv = ThreadingHTTPServer(("127.0.0.1", 0), Fake); port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{port}"
    driver = gs.make_driver(headless=True)
    try:
        with mock.patch.object(gs, "COURSE_URL", re.compile(rf"^{re.escape(base)}/courses/\d+/?$")), \
             mock.patch.object(gs.webdriver.Chrome, "get", lambda self, url, _orig=gs.webdriver.Chrome.get: _orig(self, base + "/" if "gradescope.com" in url and "courses" not in url else url)):
            response, final_url = gs.gscope_login(base + "/launch", driver, requests.Session())
    finally:
        driver.quit(); srv.shutdown()
    assert final_url == base + "/courses/555"
    assert response.status_code == 200          # requests session reused the browser's cookie, like the repo
    rows = gs.to_items(gs.gscope_helpers.get_assignments_student_view(BeautifulSoup(response.text, "html.parser")), "15-122", "555")
    assert len(rows) == 2


def test_server_endpoints():
    from fastapi.testclient import TestClient
    import server
    c = TestClient(server.app)
    assert c.get("/health").json()["ok"] is True
    assert c.post("/sync").status_code == 401
    with mock.patch.object(server, "CANVAS_TOKEN", ""):
        assert c.post("/sync", headers={"Authorization": "Bearer x"}).status_code == 400
    rows = [{"external_id": "gradescope-1-2", "title": "HW 1", "course": "15-122", "source": "Gradescope", "due": "2026-11-20"}]
    calls = []
    def fake_post(url, **kw):
        calls.append((url, kw["json"])); return mock.Mock(status_code=200, json=lambda: {"new": 1, "updated": 0}, raise_for_status=lambda: None)
    with mock.patch.object(server, "CANVAS_TOKEN", "t"), mock.patch.object(server, "scrape_gradescope", return_value=(rows, [])), \
         mock.patch.object(server.requests, "post", fake_post), mock.patch.object(server, "drop_canvas_duplicates", return_value=1):
        out = c.post("/sync", headers={"Authorization": "Bearer userjwt"}).json()
    assert calls[0][0].endswith("/rest/v1/rpc/import_items") and calls[0][1]["archive_missing"] is False
    assert out["new"] == 1 and "replaced 1 Canvas duplicate" in out["notes"][-1]


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn(); print("PASS", name)
