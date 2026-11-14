# Taskboard — Product Requirements (v2)

> One personal productivity app that replaces the Notion + Microsoft To Do double-entry workflow. School tasks flow in automatically from Canvas / Gradescope, everything else is added by hand in seconds, and every view reads from the same data.

**User:** one person (CMU student). **Platform:** responsive web, desktop first, installable PWA later.
**Reference build:** `Taskboard.dc.html` (interactive prototype). This doc reflects the original spec *plus every decision made during design review*.

---

## 1. Principles (from review feedback)

1. **Minimal over complete.** Fewer sections, fewer buttons, one label per row. If a screen feels busy, cut — don't reorganize.
2. **Completion must feel good.** Checking something off turns the *whole* item green with a quick pulse. Nothing dims or disappears.
3. **Things stay where you left them.** Completed items remain in place (green) — they never jump to the bottom or into a collapsed section.
4. **Fast input everywhere.** Typing a task should be the fastest path; adding many tasks in a row must not require reopening anything.
5. **Honest, not judgmental.** Overdue / Slipped are shown plainly; moving a task is always allowed.

---

## 2. Navigation

Persistent left sidebar, in this order:

1. **Home** (default landing page)
2. **Today**
3. **Focus**
4. **Calendar**
5. **All Tasks**
6. **Progress**
7. **Settings**

Sidebar also contains, top to bottom:
- Brand + **streak pill** (flame-style mark + day count)
- **+ Add task** button (shortcut `N` or `Cmd/Ctrl+K`)
- **Level / XP card** (directly under Add task — must sit high, not at the bottom)
- Nav items with small counts (Today: tasks left · All Tasks: open count · Progress: overdue count in red · Focus: live countdown in coral while a session is running)
- Footer: sync status dot, "Synced N min ago", **Sync now**

There is **no standalone Board page** (see §4.6).

---

## 3. Data Model

### Task
| Field | Notes |
|---|---|
| title | |
| course | e.g. `15-122`; drives color. `Personal` for non-course items (neutral gray) |
| source | `Canvas` · `Gradescope` · `Manual` · `Recurring` |
| due date (+ optional time) | when it's actually due |
| scheduled date | the day I plan to work on it |
| original scheduled date + slip count | for Slipped logic |
| done / doneOn | |
| **exam** (boolean) | see §5.3 |
| multi (boolean) | multi-day project |
| start / end | multi-day span |
| subtasks[] | `{ title, day, column }` |
| columns[] | per-task, editable (multi-day only) |
| notes, activity log, reminder setting, external ID, link | |

### Auto-import (upstream feed: Andrew-Inbox)
- Scheduled auto-sync + manual **Sync now** + "last synced" timestamp. Frequency: 15 min / 30 min / Hourly / Manual.
- Local edits (scheduled day, subtasks, columns, status, exam flag) are **never overwritten**. Only title, due date, and link update from upstream.
- Upstream due-date change → flag "**Due date changed upstream**" (with old → new) instead of silently moving.
- Items removed upstream → archived, not hard-deleted.
- Dedupe by external ID.

---

## 4. Screens

### 4.1 Home (default page)
Purpose: motivation snapshot — the "LeetCode feed" feeling.
- Date + greeting, and a primary CTA: "**N left today →**" (goes to Today).
- Four stat cards: **Current streak** (with streak freezes saved), **Completed** (tasks in the past year), **Longest run** (consecutive active days), **Level**.
- **Activity heatmap — year only.** 52-week GitHub/LeetCode-style grid (Mon–Sun rows, month labels on top), 4 green intensity levels, today outlined in coral, tooltip "N tasks · Day Mon D".
  - **No Week/Month/Year switch** (explicitly removed).
  - Days before the user started using the app render **gray** (no data yet). Future days render as empty dark cells.
  - Header: "N tasks completed in the past year · N active days" + Less→More legend.
- **Weekly recap** card (tasks done, XP this week, best day, streak) and **Badges** gallery (earned vs. locked).

### 4.2 Today
Must feel calm. Current approved layout:
- Header: date (small), big headline "**N things today.**" (or "One thing today." / "All clear."), thin green progress bar with "X of Y done · N-day streak".
- **One single list.** No section headers, no subtitles.
- Row = big checkbox · course-color dot · title · **one** right-aligned label · small **→** (push to tomorrow).
  - Label is one of: `Exam` (white on deep red row) · `Overdue` (red) · `Due today` (coral) · `Due Fri` (muted) · *project name* (for a multi-day step).
- Order: **Exams → Overdue → Due today → today's steps from multi-day projects → Planned for today** (due later, but I chose today). Stable order within each group.
- Checking an item: row turns green **in place**. It does not move.
- Clicking a row opens the task side panel (or the project page for a step).
- When everything is done: celebratory "Day cleared." card (streak + XP), list stays visible in green.
- Removed from earlier versions (too busy): progress ring card, per-row date picker, "Open" buttons, source labels, course codes, section headers.

### 4.3 Focus ("Fresh start")
For "I only have until X — let me dump what I need to do."
- **Header:** "← Exit focus" button at **top-left**. Small "Focus" label on the right.
- **Set a stop time with an iPhone-style scroll wheel** (hour · minute · AM/PM, scroll-snap, centered highlight band, click a value to snap to it).
  - Live summary under the wheel: "Until 4:30 PM · 2h 15m from now". If the time already passed today, it means tomorrow.
  - Pressing **Set** collapses the wheel into a small pill ("2h 15m · until 4:30 PM · Change"). Click to reopen.
  - No hour-preset buttons, no minutes field.
- **Brain-dump input:** "Type a task and press Enter…"
  - While typing, matching existing open tasks appear as suggestions — click to add.
  - Enter: if the text exactly matches an existing open task, that task is added; **otherwise a new task is created automatically** (Personal, due today, tagged "New").
  - "From today" quick-add chips show today's open tasks when the input is empty.
- Added tasks list below with × to remove.
- **Start** button only appears once at least one task is added ("Start · 3 tasks"). No disabled "pick a task" state.
- No "one task at a time" mode (removed).
- **Active session:** big countdown, progress line, "X of Y done", big checkable task cards (turn green), **End focus** button.
- **Persistence:** an active session survives reloads. Opening the site while a session is running goes **straight to Focus**, with tasks, checks, and timer restored. "Exit focus" only leaves the page; the session continues (sidebar shows time left). **Only "End focus" ends it.**
- Finish summary: "You finished 3 of 4 in 2h 10m · +XP".

### 4.4 Calendar
Visual direction from the original reference (dark, deep-red active toggle, coral "today").
- **Week view:** 7 columns, day abbreviation + large date, today's column highlighted. Task cards: title, course color left edge, course number (mono) + source, flags. Checkbox on every simple card.
  - Drag a card to another day → reschedule (forward = Slipped).
  - **Multi-day bars** span columns; drag body to move, drag right edge to extend/shrink. **Every bar shows progress** (count always; short bars get a progress line along the bottom).
  - "+" on each day opens quick add pre-set to that day.
- **Day view** (approved as-is — "not overwhelming and to the point"): scheduled list with larger cards + project bars, and a "Due this day" side list.
- **Month view:** chips per day, "+N more", click a day → Day view.
- **Exams** pinned to the top of their day in **deep red** in all three views (see §5.3).

### 4.5 All Tasks
- List / Table toggle, search, Group by (due date, course, source, status), Open / Done / All filter, course chips, "Multi-day only".
- Progress header: status (up to date / behind / overdue), week %, overdue count, slipped count.
- Due label is explicit: **"Was due yesterday"** (red = deadline passed), **"Due today"** (coral), "Due Fri Oct 30" (muted).
- Bulk select → Move to tomorrow · Mark done · **Delete**.
- Each row has an **× delete** button.

### 4.6 Project page (multi-day task)
Replaces the old standalone Board page. Opens when clicking a multi-day task anywhere.
- Header: course · source · "Multi-day", title, **Delete**, "Open in Canvas/Gradescope ↗".
- Info cards: Due, Scheduled range, **Progress**, Pace (On track / Behind by N).
- **Subtask board (default view)** with per-task columns:
  - Default columns: Not started · In progress · Review · Done.
  - **Column names are editable inline**; **+ Add column** (inserted before Done); delete a column when it's empty (first column and Done are permanent).
  - Drag cards between columns; "+ Add a card" input at the bottom of every column.
  - Each column shows its progress weight (e.g. `35%`).
- List view toggle (checkbox list, reorder by drag, per-subtask date, remove).
- Notes, Activity log.
- Project status is derived from its subtasks (all Done → project Done).

### 4.7 Progress ("Am I up to date?")
- Status banner: green "You're up to date" / amber "N tasks behind" / red "N overdue".
- This week %, Semester %, Streak, Level.
- Per-course progress bars.
- **Overdue** list (Do today / Done) and **Most slipped** list (Do today).
- (Heatmap, recap, badges live on Home.)

### 4.8 Settings
- Courses: number, name, **color picker** (8 swatches).
- Sync: connection status, frequency, Sync now, explanation of the local-edit rule.
- Notifications: due-tonight email (6 PM), morning digest, overdue nudge, quiet hours.
- Gamification: streak, XP/levels/badges, celebrations — each toggleable.
- Theme: Dark (default); Light later.

### 4.9 Task side panel (simple task)
- Header: course · source, **Delete**, close.
- Big checkbox + title, banners for Overdue / Slipped (with original date) / Due changed upstream.
- Due, Working day, Status, Reminder (click to cycle: 6 PM default → 9 PM → Never).
- Move to tomorrow, Pick a date, Open in source.
- **Exam** toggle, **Multi-day** toggle (converts to a project).
- History log.

### 4.10 Quick add
- Natural-language input: "Read chapter 4 tomorrow 5pm 70-340" → title + date + time + course. Weekdays (`fri`), `today`, `tomorrow`.
- Words **exam / midterm / final** auto-flag as Exam.
- Parsed chips preview (Task, Date, Time, Course, Repeats, Flag).
- Repeat: None / Daily / Weekdays / Weekly (pick days) + "Until end of semester". Each occurrence is its own task.
- Multi-day toggle.
- **Rapid multi-add:** Enter adds the task and **keeps the modal open**, cleared and focused for the next one; a running "added" list shows below. **Pasting a multi-line list** (bullets/numbers stripped) creates one task per line. Close button becomes "Done (N added)".

---

## 5. Rules & Logic

### 5.1 Overdue vs. Slipped
| Flag | Meaning | Visual |
|---|---|---|
| Overdue | due date passed, not done | red label; sorted near top of Today |
| Slipped | scheduled day moved later (or not done that day) | amber `Slipped ×N` |
- Moving a scheduled date forward increments slip count and logs the original date. A task can be both.

### 5.2 Completion
- Simple task: checkbox → whole card/row green (bg tint, green border/edge, green title), pop + pulse animation, stays in place.
- XP: +10 on time, +15 early, +20 clearing overdue, +5 per subtask, +50 for clearing the day.

### 5.3 Exams
- Any task can be flagged Exam (side panel toggle, or auto from quick-add keywords).
- Exams are **sorted first** in every day (week, day, month calendar) and first on Today.
- Styled **deep red** (dark red card/row, red border and edge, white title, `EXAM` label / `EXAM ·` prefix on month chips). Turns green when done like anything else.

### 5.4 Multi-day progress (weighted)
- Every column has a weight; a subtask contributes its column's weight, so **in-progress work moves the bar**.
- Weight = position ÷ (columns − 1), **rounded up to the nearest 0.05** (max 2 dp, second digit 0 or 5). First column = 0, Done = 1.
  - 4 columns → 0, 0.35, 0.70, 1.00. 5 columns → 0, 0.25, 0.50, 0.75, 1.00.
- Progress = Σ weights ÷ number of subtasks. Shown as e.g. `1.75/5 · 35%`. Used everywhere project progress appears (calendar bars, Today, project page).

### 5.5 Deleting
- Available from All Tasks rows, bulk bar, side panel, and project page.
- Removes the task from every view; an **Undo** toast is shown for ~6 seconds.

### 5.6 Streaks & gamification
- Streak = consecutive days meeting the daily goal (default 5) — exact rule still open (§7). Streak freezes.
- Levels named (Freshman → Sophomore → Junior → Senior → Graduate → Researcher → Professor), 500 XP each.
- Badges (e.g. Zero overdue week, Early bird ×10, Project closer, 30-day streak, Inbox zero, Comeback).
- All gamification toggleable; tone refined, not cartoonish.

---

## 6. Design System

- **Theme:** dark-first. Background `#0c0c0e`, sidebar `#0f0f12`, panels `#121215`, cards `#1a1a1f`, hairline borders `#1e1e23`–`#2a2a31`.
- **Text:** `#ececef` primary, `#8d8d97` muted, `#6d6d77` faint.
- **Accent (primary / active toggle):** deep red `oklch(0.47 0.17 25)`. **Today highlight:** coral `oklch(0.72 0.15 30)`.
- **Status:** success green `oklch(0.72 0.15 150)` · warning/slipped amber `oklch(0.8 0.14 75)` · overdue red `oklch(0.66 0.19 25)` · exam deep red card `oklch(0.33 0.13 25)`.
- **Course palette:** `oklch(0.7 0.14 h)`, hues 300 purple (15-122), 5 pink-red (67-262), 90 yellow (70-340), 55 orange (21-241), 150 green (21-122), plus 235 / 195 / 330. Assignable in Settings.
- **Type:** Geist (UI; semibold titles, large bold date numerals), Geist Mono (course numbers, counts, timers).
- **Cards:** rounded 8–12px, 3px colored left edge, compact padding, hierarchy title > course > source.
- **Motion:** 150–250ms; bouncier pop + green pulse on completion.
- **Density:** Linear / Notion Calendar level — information-dense but calm.

---

## 7. Open Questions

- Andrew-Inbox output format (JSON / API / DB) and where the app reads it.
- Hosted vs. local (email reminders need a backend / scheduled job).
- Streak rule: finish *everything* scheduled vs. hit the daily goal number.
- Should deleting an imported task prevent it from being re-imported on the next sync? (Proposed: yes — remember the external ID as dismissed.)
- Persistence: the prototype only persists active Focus sessions; the real app needs full storage (tasks, columns, settings).

## 8. Not yet designed

- Email reminder template (Mark done / Move to tomorrow buttons).
- Mobile layouts (Today as home, Calendar Day view, thumb-friendly Focus wheel, Quick add).
- Light theme.
