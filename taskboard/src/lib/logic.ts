import type { Col, Slip, Sub, Task, UserState } from '../types';
import { MONTHS, dayOfMonth, fp, md, fromDate, fromYMD, weekStart } from './dates';

export const DEFCOLS: Col[] = [
  { id: 'todo', name: 'Not started' }, { id: 'doing', name: 'In progress' },
  { id: 'review', name: 'Review' }, { id: 'done', name: 'Done' },
];
export const colsOf = (t: Task) => (t.cols && t.cols.length ? t.cols : DEFCOLS);

/** weight = position / (columns-1), rounded UP to nearest 0.05. First = 0, Done = 1. */
export function colWeight(cols: Col[], i: number, id: string): number {
  const n = cols.length;
  if (id === 'done') return 1;
  if (n < 2) return 0;
  return Math.max(0, Math.ceil((i / (n - 1)) * 20 - 1e-9)) / 20 + 0;
}
export function weights(cols: Col[]): Record<string, number> {
  const w: Record<string, number> = {};
  cols.forEach((c, i) => { w[c.id] = colWeight(cols, i, c.id); });
  return w;
}
export function projectPoints(t: Task, subs: Sub[]): number {
  const w = weights(colsOf(t));
  return subs.reduce((a, s) => a + (w[s.state] || 0), 0);
}
export function progressLabel(t: Task, subs: Sub[]) {
  const sd = projectPoints(t, subs), sn = subs.length;
  const pct = sn ? Math.round((sd / sn) * 100) : 0;
  return { sd, sn, pct, prog: sn ? fp(sd) + '/' + sn : '—', full: fp(sd) + '/' + sn + ' · ' + pct + '%' };
}
export type Status = 'todo' | 'doing' | 'done';
/** Kanban status of a one-off task: done flag, else the stage marker. */
export const statusOf = (t: Task): Status => (t.done ? 'done' : t.stage === 'In progress' ? 'doing' : 'todo');
export const isDone = (t: Task) => (t.multi ? t.stage === 'Done' : t.done);
/** Overdue = unfinished and past its due date. A passed exam isn't "overdue", it's just over; an ideal task is never late. */
export const isOverdue = (t: Task, today: number) => !isDone(t) && !t.exam && !t.ideal && t.due < today;

/** Open exams from today on, soonest first. */
export function upcomingExams(tasks: Task[], today: number): Task[] {
  return tasks.filter(t => t.exam && !t.archived && !t.deletedAt && !isDone(t) && t.due >= today).sort((a, b) => a.due - b.due);
}

/** Unfinished, non-project tasks overdue by more than `days` days (0 = feature off). */
export function staleOverdue(tasks: Task[], today: number, days: number): Task[] {
  if (!days) return [];
  return tasks.filter(t => !t.multi && !t.done && !t.ideal && !t.archived && !t.deletedAt && t.due < today - days);
}

/** Derive project stage/done from subtasks. */
export function restage(t: Task, subs: Sub[], today: number): Partial<Task> {
  const first = colsOf(t)[0].id; const n = subs.length;
  if (n && subs.every(s => s.state === 'done')) {
    return { stage: 'Done', done: true, doneOn: t.doneOn ?? today, log: t.stage !== 'Done' ? [...t.log, 'All subtasks done · ' + md(today)] : t.log };
  }
  return { stage: subs.some(s => s.state !== first) ? 'In progress' : 'Not started', done: false, doneOn: null };
}

export type Pace = { state: 'done' | 'ahead' | 'ok' | 'behind'; late: number; label: string; msg: string };
/** How a multi-day project is going: behind = subtasks dated before today that aren't done. */
export function paceOf(t: Task, subs: Sub[], today: number): Pace {
  if (isDone(t)) return { state: 'done', late: 0, label: 'Complete', msg: 'Finished. Nice work.' };
  const late = subs.filter(s => s.day < today && s.state !== 'done').length;
  if (late) return { state: 'behind', late, label: `Behind by ${late}`, msg: late === 1 ? 'One subtask slipped. Knock it out today.' : `${late} subtasks slipped. Catch up today.` };
  if (subs.some(s => s.state === 'done' && s.day > today)) return { state: 'ahead', late: 0, label: 'Ahead', msg: 'You are working ahead of schedule. Keep it up.' };
  return { state: 'ok', late: 0, label: 'On track', msg: 'Nothing slipping. Stay on it.' };
}

/** Exams first, open next, done last. */
export const rank = (t: Task) => (isDone(t) ? 2 : t.exam ? 0 : 1);

export interface TodayCalc {
  overdue: Task[]; due: Task[]; sch: Task[]; M: Task[];
  /** nice-to-haves on Today (open ones roll forward); not counted in total/doneCount */
  ideal: Task[];
  /** multi-day tasks with no subtasks: shown as a plain task on every day they span */
  spans: Task[];
  steps: { task: Task; sub: Sub }[]; total: number; doneCount: number;
  /** same as total/doneCount but quick ("5 min:") tasks count for less */
  wTotal: number; wDone: number;
}
export function todayCalc(tasks: Task[], subs: Sub[], today: number): TodayCalc {
  const live = tasks.filter(t => !t.archived && !t.deletedAt);
  const simple = live.filter(t => !t.multi && !t.exam && !t.ideal); // exams get their own heads-up on Today, not a row
  const ideal = live.filter(t => !t.multi && !t.exam && t.ideal && (t.done ? t.doneOn === today : t.sched <= today));
  const inc = (t: Task) => !t.done || t.doneOn === today;
  // a task you've slipped to a later working day is off Today until that day
  const here = (t: Task) => t.done || t.sched <= today;
  const overdue = simple.filter(t => t.due < today && inc(t) && here(t));
  const due = simple.filter(t => t.due === today && inc(t) && here(t));
  const sch = simple.filter(t => t.sched === today && t.due > today && inc(t));
  // a multi-day project stays live past its end date while it still has unfinished subtasks
  const M = live.filter(t => t.multi && t.start! <= today && t.stage !== 'Done' && (t.end! >= today || subs.some(s => s.taskId === t.id && s.state !== 'done')));
  const byId = new Map(M.map(t => [t.id, t]));
  // slipped subtasks keep showing on Today until they're done
  const steps = subs.filter(s => byId.has(s.taskId) && (s.day === today || (s.day < today && s.state !== 'done'))).map(s => ({ task: byId.get(s.taskId)!, sub: s }));
  const hasSubs = new Set(subs.map(s => s.taskId));
  const spans = live.filter(t => t.multi && !t.exam && !hasSubs.has(t.id) && t.start! <= today && t.end! >= today && (t.stage !== 'Done' || t.doneOn === today));
  const simpleAll = [...overdue, ...due, ...sch, ...spans];
  const total = simpleAll.length + steps.length;
  const doneCount = simpleAll.filter(isDone).length + steps.filter(x => x.sub.state === 'done').length;
  const wTotal = simpleAll.reduce((a, t) => a + weightOf(t), 0) + steps.length;
  const wDone = simpleAll.filter(isDone).reduce((a, t) => a + weightOf(t), 0) + steps.filter(x => x.sub.state === 'done').length;
  return { overdue, due, sch, M, ideal, spans, steps, total, doneCount, wTotal, wDone };
}

/** "5 min: do the thing" marks a quick win. Returns the gold prefix ("5 min:") and the rest of the title. */
const QUICK_RE = /^(\s*5\s*-?\s*min(?:ute)?s?\s*[:：]\s*)/i;
export function splitQuick(title: string): { quick: boolean; prefix: string; rest: string } {
  const m = QUICK_RE.exec(title);
  return m ? { quick: true, prefix: m[1].trim(), rest: title.slice(m[1].length) } : { quick: false, prefix: '', rest: title };
}
export const isQuick = (t: Task) => splitQuick(t.title).quick;
/** Quick tasks count for a quarter of a normal task in the daily score and XP. */
export const QUICK_WEIGHT = 0.25;
export const weightOf = (t: Task) => (isQuick(t) ? QUICK_WEIGHT : 1);

export function xpFor(t: Task, today: number) { const x = t.due < today ? 20 : t.due > today ? 15 : 10; return isQuick(t) ? Math.max(1, Math.round(x * QUICK_WEIGHT)) : x; }

/** Per-day count of tasks completed, keyed by day number. */
export function completionCounts(tasks: Task[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const t of tasks) {
    if (t.deletedAt || !t.done || t.doneOn == null) continue;
    m.set(t.doneOn, (m.get(t.doneOn) || 0) + 1);
  }
  return m;
}

/** Day number (local calendar) a task was created on; NaN if unknown. */
export const createdDay = (t: Task) => { const d = new Date(t.createdAt); return isNaN(d.getTime()) ? NaN : fromDate(d); };

/**
 * What moving a (single-day) task's working day to `d` does.
 * - Planning mode on: the move just re-plans. Nothing is counted as a slip and no slip history is touched.
 * - Otherwise later than planned = a slip, always.
 * - Earlier = un-slips back toward the original plan.
 */
export function planMove(t: Task, d: number, today: number, planning = false): { patch: Partial<Task>; slipped: boolean } {
  if (d === t.sched) return { patch: {}, slipped: false };
  if (t.ideal) return { slipped: false, patch: { sched: d, orig: d, slips: 0, log: [...t.log, `Moved ${md(t.sched)} → ${md(d)} (ideal — no slip)`] } };
  if (planning) return { slipped: false, patch: { sched: d, ...(t.slips ? {} : { orig: d }), log: [...t.log, `Moved ${md(t.sched)} → ${md(d)} (planning — not a slip)`] } };
  if (d > t.sched) return { slipped: true, patch: { sched: d, slips: t.slips + 1, slipLog: [...t.slipLog, { from: t.sched, at: today }], log: [...t.log, `Moved ${md(t.sched)} → ${md(d)} (slipped)`] } };
  return { slipped: false, patch: { sched: d, slips: d <= t.orig ? 0 : Math.max(0, t.slips - 1), slipLog: t.slipLog.filter(e => e.from < d), log: [...t.log, `Moved ${md(t.sched)} → ${md(d)}`] } };
}

/** "That wasn't a slip": keep the current day, clear the slip count, and make this day the plan. */
export const forgivePatch = (t: Task, today: number): Partial<Task> =>
  ({ slips: 0, orig: t.sched, slipLog: t.slipLog.slice(0, -1), log: [...t.log, `Marked not a slip · ${md(today)}`] });

/**
 * Backfill for tasks saved before slips were recorded: read "Moved Nov 20 → Nov 21 (slipped)" lines from the
 * history log. The log has no year (taken from when the task was created) and no "when", so `at` = the day it left.
 */
export function slipsFromLog(log: string[], createdAt: string | null | undefined): Slip[] {
  const c = createdAt ? new Date(createdAt) : null; if (!c || isNaN(c.getTime())) return [];
  const cy = c.getFullYear(), cm = c.getMonth(); const out: Slip[] = [];
  for (const line of log) {
    const m = /^Moved (\w{3}) (\d{1,2}) → \w{3} \d{1,2} \(slipped\)/.exec(line); if (!m) continue;
    const mi = MONTHS.indexOf(m[1]); if (mi < 0) continue;
    const d = fromYMD(mi < cm - 1 ? cy + 1 : cy, mi, +m[2]); // a month well before creation = next year
    out.push({ from: d, at: d });
  }
  return out;
}

/* ---------- daily score ---------- */
export interface DayScore {
  day: number; plan: number; done: number; slipped: number; missed: number; ideal: number;
  /** 0-100, null = rest day (nothing planned) */
  score: number | null; clean: boolean; live: boolean;
}
const counted = (t: Task) => !t.deletedAt && !t.archived && !t.multi && !t.exam && !t.ideal;

/**
 * Score per day from `from` to `today`: done ÷ plan, where plan = done + missed + slipped.
 * - done: tasks (and project subtasks) finished that day
 * - missed: tasks whose working day it was, not finished by the end of it
 * - slipped: pushed off that day, on or after it (pushing ahead of time is planning, not slipping)
 * Ideal tasks never count against you; finishing one shows as a bonus. Today is live and matches Today's own count.
 */
export function scoreSeries(tasks: Task[], subs: Sub[], from: number, today: number): DayScore[] {
  const inc = (m: Map<number, number>, d: number, w = 1) => m.set(d, (m.get(d) || 0) + w);
  const done = new Map<number, number>(), missed = new Map<number, number>(), slipped = new Map<number, number>(), ideal = new Map<number, number>();
  // weighted twins (quick tasks count less) drive the 0-100 score; the plain counts are what the UI shows
  const wDoneM = new Map<number, number>(), wMissedM = new Map<number, number>(), wSlippedM = new Map<number, number>();
  for (const t of tasks) {
    if (t.deletedAt || t.archived) continue;
    if (t.ideal && t.done && t.doneOn != null) { inc(ideal, t.doneOn); continue; }
    if (!counted(t)) continue;
    const w = weightOf(t);
    if (t.done && t.doneOn != null) { inc(done, t.doneOn); inc(wDoneM, t.doneOn, w); }
    if (t.sched < today && (!t.done || (t.doneOn != null && t.doneOn > t.sched))) { inc(missed, t.sched); inc(wMissedM, t.sched, w); }
    for (const s of t.slipLog) if (s.at >= s.from) { inc(slipped, s.from); inc(wSlippedM, s.from, w); }
  }
  const live = new Set(tasks.filter(t => !t.deletedAt && !t.archived && t.multi).map(t => t.id));
  for (const s of subs) {
    if (!live.has(s.taskId) || s.day > today) continue;
    if (s.state === 'done') { inc(done, s.day); inc(wDoneM, s.day); } else if (s.day < today) { inc(missed, s.day); inc(wMissedM, s.day); }
  }
  const tc = todayCalc(tasks, subs, today);
  const out: DayScore[] = [];
  for (let d = from; d <= today; d++) {
    const isToday = d === today;
    const dn = isToday ? tc.doneCount : done.get(d) || 0;
    const sl = slipped.get(d) || 0;
    const ms = isToday ? tc.total - tc.doneCount : missed.get(d) || 0;
    const plan = dn + sl + ms;
    const wdn = isToday ? tc.wDone : wDoneM.get(d) || 0;
    const wplan = wdn + (wSlippedM.get(d) || 0) + (isToday ? tc.wTotal - tc.wDone : wMissedM.get(d) || 0);
    const score = plan && wplan ? Math.round((wdn / wplan) * 100) : null;
    out.push({ day: d, plan, done: dn, slipped: sl, missed: ms, ideal: ideal.get(d) || 0, score, clean: !!plan && dn === plan, live: isToday });
  }
  return out;
}

/** Consecutive days at or above par, ending today (or yesterday while today is still in play). Rest days don't count or break it; freezes bridge a miss. */
export function parStreak(series: DayScore[], par: number, freezes: number) {
  const ok = (x: DayScore) => x.score != null && x.score >= par;
  let i = series.length - 1;
  if (i >= 0 && !ok(series[i])) i--; // today isn't over yet
  let streak = 0, f = freezes;
  for (; i >= 0; i--) {
    const x = series[i];
    if (x.score == null) continue;
    if (ok(x)) streak++;
    else if (f > 0) f--;
    else break;
  }
  let run = 0, best = 0;
  for (const x of series) { if (x.score == null || x.live && !ok(x)) continue; run = ok(x) ? run + 1 : 0; best = Math.max(best, run); }
  return { streak, best: Math.max(best, streak) };
}

const avg = (xs: DayScore[]) => { const v = xs.filter(x => x.score != null).map(x => x.score!); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };

/** This week so far vs the same weekdays last week. */
export function weekCompare(series: DayScore[], today: number) {
  const ws = weekStart(today); const by = new Map(series.map(x => [x.day, x]));
  const pick = (a: number, b: number) => { const o: DayScore[] = []; for (let d = a; d <= b; d++) { const x = by.get(d); if (x) o.push(x); } return o; };
  const now = avg(pick(ws, today)), last = avg(pick(ws - 7, today - 7));
  return { now, last, delta: now != null && last != null ? now - last : null };
}

/** Records over the whole series: best full-week average, longest run of clean days, clean days this month. */
export function scoreRecords(series: DayScore[], today: number) {
  const weeks = new Map<number, DayScore[]>();
  for (const x of series) { const w = weekStart(x.day); weeks.set(w, [...(weeks.get(w) || []), x]); }
  let bestWeek: number | null = null;
  for (const [w, xs] of weeks) { if (w === weekStart(today)) continue; const a = avg(xs); if (a != null && (bestWeek == null || a > bestWeek)) bestWeek = a; }
  let run = 0, cleanRun = 0;
  for (const x of series) { if (x.score == null) continue; if (x.live && !x.clean) continue; run = x.clean ? run + 1 : 0; cleanRun = Math.max(cleanRun, run); }
  const m0 = today - dayOfMonth(today) + 1;
  const cleanMonth = series.filter(x => x.day >= m0 && x.clean).length;
  return { bestWeek, cleanRun, cleanMonth };
}
