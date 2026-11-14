"""Local sync server (like Andrew-Inbox's `uvicorn main:app`). Taskboard's "Sync now" calls POST /sync.

Run:  python server.py        (listens on http://127.0.0.1:8787, your computer only)
"""
import os
import re
from datetime import datetime, timezone

import requests
from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from gradescope import scrape_gradescope, norm

load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))
CANVAS_TOKEN = os.getenv("CANVAS_TOKEN", "").strip()
CANVAS_BASE_URL = os.getenv("CANVAS_BASE_URL", "https://canvas.cmu.edu").rstrip("/")
SUPABASE_URL = os.getenv("SUPABASE_URL", "https://zovyvmnfxirloymffnps.supabase.co").rstrip("/")
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY", "sb_publishable_a55zUwcXmxj0DUwglE_ATA_Y6VyH-M1")
HEADLESS = os.getenv("HEADLESS", "1") != "0"

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


def rest(user_jwt):
    return {"apikey": SUPABASE_ANON_KEY, "Authorization": f"Bearer {user_jwt}", "Content-Type": "application/json"}


def drop_canvas_duplicates(user_jwt, items):
    """The same assignment often appears in Canvas too; keep the Gradescope copy (deleted Canvas copies stay dismissed)."""
    keys = {(i["course"], norm(i["title"])) for i in items}
    r = requests.get(f"{SUPABASE_URL}/rest/v1/tasks", headers=rest(user_jwt), params={
        "select": "id,title,course", "external_id": "like.canvas-*", "deleted_at": "is.null"}, timeout=30)
    r.raise_for_status()
    dup = [t["id"] for t in r.json() if (t["course"], norm(t["title"])) in keys]
    if dup:
        requests.patch(f"{SUPABASE_URL}/rest/v1/tasks", headers=rest(user_jwt), params={"id": f"in.({','.join(dup)})"},
                       json={"deleted_at": datetime.now(timezone.utc).isoformat()}, timeout=30).raise_for_status()
    return len(dup)


@app.get("/health")
def health():
    return {"ok": True, "canvas_token": bool(CANVAS_TOKEN)}


@app.post("/sync")
def sync(authorization: str = Header(default="")):
    jwt = authorization.removeprefix("Bearer ").strip()
    if not jwt:
        raise HTTPException(401, "Missing Taskboard session")
    if not CANVAS_TOKEN:
        raise HTTPException(400, "Put CANVAS_TOKEN in local-sync/.env and restart the server")
    items, notes = scrape_gradescope(CANVAS_TOKEN, CANVAS_BASE_URL, HEADLESS)
    if not items:
        return {"new": 0, "updated": 0, "notes": notes + ["Gradescope: 0 assignments"]}
    # archive_missing=false: this run only covers Gradescope, so it must never archive anything else
    r = requests.post(f"{SUPABASE_URL}/rest/v1/rpc/import_items", headers=rest(jwt),
                      json={"items": items, "archive_missing": False}, timeout=60)
    if r.status_code == 401:
        raise HTTPException(401, "Taskboard session expired, reload the app")
    r.raise_for_status()
    res = r.json()
    removed = drop_canvas_duplicates(jwt, items)
    courses = len({i["course"] for i in items})
    notes.append(f"Gradescope: {len(items)} assignments from {courses} course{'s' if courses != 1 else ''}"
                 + (f", replaced {removed} Canvas duplicate{'s' if removed != 1 else ''}" if removed else ""))
    return {**res, "notes": notes}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=int(os.getenv("PORT", "8787")))
