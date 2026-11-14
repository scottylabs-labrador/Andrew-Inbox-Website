# Taskboard: Product & Design Spec

> A single personal productivity app that replaces the Notion + Microsoft To Do double-entry workflow. Tasks flow in automatically from Canvas / Gradescope, I add the rest by hand, and I see everything in the view that fits the moment.

**Audience for this doc:** Claude Design (to produce high-fidelity UI designs for every screen below).
**User:** One person, a CMU student, who has tried every productivity app and likes a few features from each but hates the whole of all of them.

---

## 1. Problem & Goals

### The problem
- I keep **forgetting to add tasks**, so my system is never complete.
- I currently maintain tasks in **Notion**, then re-enter them in **Microsoft To Do**. I hate this duplication.
- Every app has 1 or 2 features I love and 5 I don't. I want to cherry-pick.

### Goals
1. **Zero manual entry for school tasks.** Canvas and Gradescope items appear on their own.
2. **One place to look.** Calendar, full list, Today, and a Focus view all read from the same data.
3. **Satisfying to check off.** Simple tasks get a clean green checkbox; big tasks get a Kanban-style flow.
4. **Honest accountability.** Surface what's overdue, what slipped, and whether I'm caught up.
5. **Make me want to open it.** Light gamification (streaks, rewards) in the spirit of Duolingo.

### Non-goals (v1)
- Multi-user collaboration or sharing
- Syncing back to Notion or Microsoft To Do (this app *replaces* them)
- Native mobile app (responsive web first, installable as a PWA)

---

## 2. Data Source: Auto-Imported Tasks

> **Assumption to verify:** I already have a repo, [Andrew-Inbox](https://github.com/scottylabs-labrador/Andrew-Inbox), that pulls tasks from Canvas and Gradescope automatically (earlier version of this idea was called "Annoted Notes"). The app should treat it as an **upstream feed**. The exact output format (JSON, API, database) needs confirming; design around the fields below.

Each imported task carries:

| Field | Example | Notes |
|---|---|---|
| Title | `PR 07` | |
| Course | `15-122` | Course number drives the card's color |
| Source | `Gradescope` / `Canvas` | Shown as a small label on the card |
| Due date (+ time if available) | Tue Oct 27 | |
| Link | URL to the assignment | "Open in Canvas/Gradescope" action |
| External ID | | Used to dedupe so re-syncing never creates duplicates |

**Sync behavior to design for:**
- Auto-sync on a schedule, plus a manual "Sync now" button and a "last synced" timestamp.
- Imported tasks are **editable locally** (I can move the working day, add subtasks, change status) without the next sync overwriting my changes. Only source fields (title, due date, link) update from upstream.
- If an upstream due date changes, flag the task ("Due date changed upstream") instead of silently moving it.
- Items that vanish upstream (e.g. deleted in Canvas) are archived, not hard-deleted.

---

## 3. Core Concepts

### Task
Every task has: title, course/tag, source (Canvas / Gradescope / Manual / Recurring), **due date**, optional **scheduled date** (the day I *plan* to do it), status, optional subtasks, and a type.

### Two kinds of tasks

| | **Simple task** | **Multi-day task** |
|---|---|---|
| Use for | Anything finishable in a day | Projects, long assignments, team work |
| Completion | Single checkbox → turns **green** | Moves through Kanban stages |
| Calendar | One day | Spans multiple days (drag to extend) |
| Detail page | Optional | Opens a full page with subtasks and progress |

I tag a task as multi-day by clicking it and toggling "Multi-day." Any task can be converted either way.

### Due date vs. scheduled date
- **Due date** = when it's actually due.
- **Scheduled date** = the day I plan to work on it. I can assign myself something to do today, then push it to another day.
- When I push a task off the day I scheduled it, it gets a **"Slipped" flag** (see §6).

### Statuses
- Simple: `To do` → `Done`
- Multi-day: `Not started` → `In progress` → `Review / Almost done` → `Done` (stages are editable)

---

## 4. Screens

Navigation (persistent left sidebar or top bar): **Today · Calendar · All Tasks · Board · Focus · Progress · Settings**. Plus a global "+ Add task" button and a quick-add shortcut (`N` or `Cmd+K`).

### 4.1 Calendar View (the signature screen)

**Visual direction: match the attached reference screenshot closely.** This is the look I want for the whole app.

What the reference shows, to be preserved:
- **Dark theme**, near-black background, subtle card borders, rounded corners.
- **Header:** large date range title (`Oct 26 – Nov 1`), prev/next arrows, a muted summary (`10 due this week`), and a **Day / Week / Month** segmented toggle on the right with the active option in a deep red fill.
- **Week view:** seven equal columns, each with a day abbreviation (`MON`) and a large day number. **Today's column is highlighted**: subtle lighter panel, brighter border, and the date number in a coral/red accent.
- **Task cards** inside each column: title in semibold, a **colored left edge** that identifies the course, then a small row with the **course number in monospace** (`15-122`) on the left and the **source** (`Gradescope`, `Canvas`) on the right.
- Course color mapping from the reference: purple = 15-122, pink/red = 67-262, yellow = 70-340, orange = 21-241, green = 21-122 (homework). Colors should be assignable per course in Settings.

New behavior to add on top of the reference:
- **Drag a card to another day** to change its scheduled date.
- **Multi-day tasks render as a bar that spans columns**; drag its edge to extend or shrink across days.
- **Checkbox on every simple-task card** (appears on hover, always visible on touch). Checked = card dims and gets a green check/accent.
- Overdue and Slipped badges on cards (see §6).
- Click a card → side panel or modal with details; click a multi-day task → opens its full Task Page (§4.6).
- **Month view:** compact chips per day with "+N more"; **Day view:** a single column with larger cards, optionally with time slots.
- Include an "Add task" affordance on each day column (e.g. `+` on hover).

### 4.2 Today Page

Everything I need to do **today**, and nothing else.
- Header: today's date, a greeting, and a progress ring ("3 of 7 done").
- Sections: **Overdue** (carried over), **Due today**, **Scheduled for today**, **Multi-day tasks I'm working on** (shows today's subtasks only).
- Large, easy checkboxes. Checking one triggers a small satisfying animation and green state.
- Per-task quick actions: **Move to tomorrow**, **Pick a date**, **Open**.
- Empty state when everything is done: celebratory, mentions streak.

### 4.3 All Tasks (Overall View)

The full list of everything on my plate.
- Toggle between **List** and **Table**.
- Group by: due date, course, source, status. Filters for course, source, status, and "multi-day only."
- Sort by due date by default; search bar at top.
- **Overall progress header** (see §4.7): whether I'm up to date, completion percentage, overdue count.
- Bulk select → bulk reschedule, bulk complete.

### 4.4 Board (Kanban for Multi-Day Tasks)

- Columns for the multi-day stages (§3). Cards drag between columns.
- Cards show title, course color edge, due date, **subtask progress bar** (`4/9`), and any flags.
- Toggle filter: "All tasks" vs "Multi-day only."

### 4.5 Focus Mode ("Quick Flash")

For moments like *"I only have until 6 PM, and I need to do X, Y, Z."* This is a stripped-down, distraction-free page.
- Start by choosing tasks (from today's list, or search) and setting an optional **end time** ("until 6:00 PM").
- Shows only the selected tasks as a clean list with big checkboxes, plus a **countdown to the end time**.
- Optional one-task-at-a-time mode with a built-in timer (Pomodoro-style, optional).
- No sidebar clutter: minimal chrome, an "Exit focus" button.
- On finish: summary ("You finished 3 of 4 in 2h 10m") feeding into streak/XP.

### 4.6 Task Page (Multi-Day Task Detail)

Opens when I click a multi-day task.
- Title, course, due date, scheduled range (start → end), status, source link.
- **Subtask list**: add, edit, reorder by drag, check off, assign each its own scheduled date.
- Optional **subtask Kanban toggle** (To do / Doing / Done) so subtasks can also be moved around like cards.
- Progress bar and "on track / behind" indicator calculated from subtask dates vs. today.
- Notes area (rich text, simple) and attachment/links.
- Activity log (created, moved, rescheduled, completed).

### 4.7 Progress / "Am I Up To Date?" Page

Answers: *Have I followed up on everything I'm supposed to every day?*
- **Status banner:** `You're up to date` (green) / `2 tasks behind` (amber) / `5 overdue` (red).
- Overall completion for the week and the semester.
- **Daily check-in grid:** a heatmap or row of days showing whether I completed everything scheduled that day.
- Per-course breakdown with progress bars.
- Overdue and Slipped lists with one-click "Reschedule" or "Do today."
- Streak and XP summary (links to §7).

### 4.8 Settings
- Course list: name, number, **color**, archive.
- Sync: connection status, sync frequency, "Sync now."
- Recurring task templates (manage).
- Notifications (email rules, quiet hours, digest time).
- Gamification toggles.
- Theme (dark default; light optional).

---

## 5. Task Creation & Recurring Tasks

### Quick add
A single input (global shortcut) accepting natural language: *"Read chapter 4 tomorrow 5pm"* parses into title + date + time. Fields to tweak afterward: course, multi-day toggle, subtasks.

### Recurring tasks
For things the importer can't know about (e.g. weekly readings, gym, laundry, club meetings).
- Repeat options: daily, weekdays, weekly (pick days), every N days/weeks, monthly, custom.
- Start date and optional end date (e.g. "until end of semester").
- Each occurrence is its own checkable task so missed ones show up as overdue.
- Editing a recurring task asks: *this one / this and future / all.*
- Recurring tasks use the **Manual/Recurring** source label and their own neutral color unless a course is chosen.

---

## 6. Overdue & "Slipped" Logic

Two distinct flags, both visible everywhere a task appears:

| Flag | Meaning | Visual |
|---|---|---|
| **Overdue** | Due date has passed and it isn't done | Red accent + "Overdue" label, sorted to top of Today |
| **Slipped** | I scheduled it for a day, then moved it to a later day (or didn't do it that day) | Amber badge with a count, e.g. `Slipped ×2` |

Rules:
- Moving a task's **scheduled** date forward keeps the original date in its history and increments the slip count.
- A task can be Slipped without being Overdue (still before the deadline) and both at once.
- Progress page shows a "Most slipped tasks" list to help me spot procrastination patterns.
- Moving a task is always allowed; the system just tells the truth about it, without judgment in tone.

---

## 7. Reminders & Notifications

- **Email reminder** if a task is due tonight and still unchecked. Sent at a configurable time (default: 6 PM), one email listing the specific task(s), with a direct link and a **"Mark done"** and **"Move to tomorrow"** button in the email.
- **Morning digest** (optional): today's tasks plus anything overdue.
- **Overdue nudge:** next-morning email for anything that slipped past its due date.
- Per-task override: "remind me at X" or "never remind me."
- Quiet hours and a global on/off. Email only for v1; push notifications as a later phase.

---

## 8. Gamification (Duolingo-Inspired, Optional & Tasteful)

Goal: give me a reason to open the app daily and finish things, without being childish.

- **Daily streak:** counts consecutive days where I completed everything scheduled (or hit a minimum goal I set). Flame icon in the header.
- **Streak freeze:** earn a limited number of freezes so one bad day doesn't erase a long streak.
- **XP:** earned per completed task, with bonuses for finishing early, finishing multi-day subtasks, and clearing overdue items. Levels with names.
- **Daily goal:** pick a goal ("finish 5 tasks") with a ring on the Today page.
- **Badges/achievements:** e.g. "Zero overdue for a week," "Finished before the deadline 10 times," "Cleared a 9-subtask project."
- **Micro-rewards:** checkbox animation, confetti on clearing the day, a short celebratory screen when Today hits 100%.
- **Weekly recap:** summary card (tasks done, XP gained, best day, streak).
- Everything is **toggleable** in Settings, and the visual language should match the dark, refined aesthetic rather than cartoonish.

---

## 9. Design System Notes

- **Theme:** dark-first (reference screenshot), optional light mode.
- **Typography:** clean modern sans for UI (semibold for titles); **monospace for course numbers**; large bold numerals for dates.
- **Color:** near-black surfaces, slightly lighter cards, hairline borders. **Primary accent: deep red** (active toggle, today highlight uses a lighter coral). **Success: green.** **Warning/Slipped: amber.** **Overdue: red.** Course colors are a separate categorical palette (purple, pink, yellow, orange, green, plus more).
- **Cards:** rounded corners, 3-4px colored left border, compact padding, clear hierarchy (title > course > source).
- **Interaction:** hover reveals checkbox/quick actions; drag handles are subtle; animations are quick and smooth (150-250ms), with a slightly bouncier one for completion.
- **Density:** information-dense but breathable, closer to Linear/Notion Calendar than to a children's to-do app.
- **Responsive:** desktop is primary; on mobile, Calendar defaults to Day view, Today becomes the home screen, and Focus mode is thumb-friendly.
- **States to design:** empty, loading, syncing, sync error, all-done, overdue-heavy.

---

## 10. Screens to Design (Deliverables for Claude Design)

Please produce high-fidelity designs for:

1. **Calendar: Week view** (match the reference; add checkboxes, a multi-day spanning bar, and flags)
2. **Calendar: Day view** and **Month view**
3. **Today page** (populated and all-done states)
4. **All Tasks** (list/table with filters and progress header)
5. **Board** (Kanban with multi-day cards)
6. **Task Page** (multi-day task with subtasks, with the subtask board toggle)
7. **Focus mode** (setup step + active session with countdown)
8. **Progress / Up-to-date page** (with heatmap, banner, slipped list)
9. **Quick-add** modal with natural-language input and **recurring task** editor
10. **Task detail side panel** (simple task) including Overdue/Slipped badges
11. **Gamification elements:** streak header, daily-goal ring, XP/level, badge gallery, completion celebration, weekly recap card
12. **Email reminder** template (with "Mark done" / "Move to tomorrow" buttons)
13. **Settings** (courses and colors, sync, notifications, gamification toggles)
14. **Mobile** versions of Today, Calendar (day), Focus, and Quick-add

---

## 11. Suggested Build Phases (for reference)

1. **MVP:** import feed → Calendar + Today + All Tasks, simple checkboxes, manual/recurring tasks.
2. **Multi-day:** Board, Task Page with subtasks, drag-to-span on calendar, Overdue/Slipped logic.
3. **Accountability:** Progress page, Focus mode, email reminders.
4. **Delight:** streaks, XP, badges, weekly recap.

---

## 12. Open Questions

- What format does Andrew-Inbox output (JSON file, API, database), and where should the app read from?
- Should the app be hosted (needed for email reminders) or run locally? Email reminders require a backend or a scheduled job.
- Should Microsoft To Do eventually be an optional sync target, or is the goal to drop it entirely?
- Should a streak require finishing *everything* scheduled, or hitting a daily goal number?
