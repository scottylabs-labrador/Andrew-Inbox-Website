# Taskboard

Personal productivity app (React + TypeScript + Vite, Supabase backend). Implements `../instructions.md`.

## Run

```bash
cd taskboard
npm install
npm run dev        # http://localhost:5173
npm test           # unit + render smoke tests
npm run build      # production bundle in dist/ (deploy to Vercel/Netlify/Cloudflare Pages)
```

`.env` already points at the Supabase project (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`; the publishable key is safe in the browser, access is enforced by row-level security).

First visit: sign up (email + password, or magic link). If Supabase asks you to confirm your email, confirm it once and sign in.
To skip the confirmation email: Supabase dashboard -> Authentication -> Providers -> Email -> turn off "Confirm email".

## Backend (Supabase)

| Piece | What it does |
|---|---|
| `courses`, `tasks`, `subtasks`, `user_state` | All data. RLS: each row is visible only to its owner. Deleting a task is a soft delete (`deleted_at`), which gives Undo and remembers dismissed imports. |
| `import_items(items, archive_missing)` | Merge rules for imports: dedupe by external ID; only title / due date / link update; changed due dates are flagged; items missing upstream are archived (only when every source fetched cleanly); tasks you deleted are not re-imported. |
| Edge function `sync-feed` | "Sync now" / scheduled sync, ported from Andrew-Inbox: pulls Canvas assignments with your access token (current-term courses; already-submitted work comes in as done; exam/midterm/final auto-flagged), adds 15-122 PR/PG/Check-in dates from the course site when enrolled, plus an optional extra JSON feed URL. |
| `integration_secrets` | Holds the Canvas token write-only: the browser can save it but never read it back. |

Gradescope runs entirely in the `sync-feed` edge function. It follows the Canvas → Turnitin → Gradescope LTI sign-in over HTTP, reads each linked course, then uses the same Gradescope session to read every other current-term course on `/account`. Undated items (exams) use their release date. The old `local-sync/` Selenium server is no longer used and can be deleted. Piazza announcements are not ported, because they aren't in this app's spec.

Imported tasks are editable. A trigger records which fields you changed (`tasks.edited`), and `import_items` never overwrites those fields. The Canvas token's expiry is read on each sync and stored in `user_state.canvas_token_expires_at`. When it's within 7 days of expiring, or Canvas rejects it, the app shows a popup.

## Decisions where the spec was open

- **Streak:** a day counts if you hit the daily goal (default 5, in Settings) **or** cleared everything scheduled that day. Saved freezes bridge a single missed day.
- **Deleting an imported task** keeps it dismissed on later syncs (the proposal in section 7).
- **Heatmap / recap / badges** are computed from real completion data, nothing is faked. Days before your first login render gray.
- **Auto-sync** runs on the chosen frequency while the app is open.

## Not built yet

- Email reminders / morning digest (settings are stored; sending needs a mail provider such as Resend plus a scheduled job).
- Andrew-Inbox output format is unconfirmed; point Settings -> Sync at its JSON and adjust `normalise()` in the edge function if fields differ.
- Light theme, mobile-specific layouts (the layout collapses responsively but is not mobile-designed), service worker for offline PWA.
