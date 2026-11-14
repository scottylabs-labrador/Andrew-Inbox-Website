import type { Col, Sub, Task, UserState } from '../types';
import { fp, md } from './dates';

export const DEFCOLS: Col[] = [
  { id: 'todo', name: 'Not started' }, { id: 'doing', name: 'In progress' },
  { id: 'review', name: 'Review' }, { id: 'done', name: 'Done' },
];
export const LEVELS = ['Freshman', 'Sophomore', 'Junior', 'Senior', 'Graduate', 'Researcher', 'Professor'];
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
/** Overdue = unfinished and past its due date. A passed exam isn't "overdue", it's just over. */
export const isOverdue = (t: Task, today: number) => !isDone(t) && !t.exam && t.due < today;

/** Open exams from today on, soonest first. */
export function upcomingExams(tasks: Task[], today: number): Task[] {
  return tasks.filter(t => t.exam && !t.archived && !t.deletedAt && !isDone(t) && t.due >= today).sort((a, b) => a.due - b.due);
}

/** Unfinished, non-project tasks overdue by more than `days` days (0 = feature off). */
export function staleOverdue(tasks: Task[], today: number, days: number): Task[] {
  if (!days) return [];
  return tasks.filter(t => !t.multi && !t.done && !t.archived && !t.deletedAt && t.due < today - days);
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
  steps: { task: Task; sub: Sub }[]; total: number; doneCount: number;
}
export function todayCalc(tasks: Task[], subs: Sub[], today: number): TodayCalc {
  const live = tasks.filter(t => !t.archived && !t.deletedAt);
  const simple = live.filter(t => !t.multi && !t.exam); // exams get their own heads-up on Today, not a row
  const inc = (t: Task) => !t.done || t.doneOn === today;
  // a task you've slipped to a later working day is off Today until that day
  const here = (t: Task) => t.done || t.sched <= today;
  const overdue = simple.filter(t => t.due < today && inc(t) && here(t));
  const due = simple.filter(t => t.due === today && inc(t) && here(t));
  const sch = simple.filter(t => t.sched === today && t.due > today && inc(t));
  const M = live.filter(t => t.multi && t.start! <= today && t.end! >= today && t.stage !== 'Done');
  const byId = new Map(M.map(t => [t.id, t]));
  const steps = subs.filter(s => byId.has(s.taskId) && s.day === today).map(s => ({ task: byId.get(s.taskId)!, sub: s }));
  const simpleAll = [...overdue, ...due, ...sch];
  const total = simpleAll.length + steps.length;
  const doneCount = simpleAll.filter(t => t.done).length + steps.filter(x => x.sub.state === 'done').length;
  return { overdue, due, sch, M, steps, total, doneCount };
}

export function xpFor(t: Task, today: number) { return t.due < today ? 20 : t.due > today ? 15 : 10; }

export function levelInfo(xp: number) {
  const n = Math.floor(xp / 500);
  return {
    n: n + 1, name: LEVELS[Math.min(n, LEVELS.length - 1)], pct: ((xp % 500) / 5) + '%',
    xpLabel: xp.toLocaleString() + ' XP', next: `${500 - (xp % 500)} XP to ${LEVELS[Math.min(n + 1, LEVELS.length - 1)]}`,
  };
}

/** Per-day count of tasks completed, keyed by day number. */
export function completionCounts(tasks: Task[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const t of tasks) {
    if (t.deletedAt || !t.done || t.doneOn == null) continue;
    m.set(t.doneOn, (m.get(t.doneOn) || 0) + 1);
  }
  return m;
}

/**
 * Streak rule (the spec leaves this open): a day counts if you hit the daily goal
 * OR you cleared everything scheduled that day. Saved streak freezes bridge a missed day.
 */
export function computeStreak(counts: Map<number, number>, u: UserState, today: number) {
  const ok = (d: number) => (counts.get(d) || 0) >= u.settings.goal || u.clearedDays.includes(d);
  let d = ok(today) ? today : today - 1;
  let streak = 0, freezes = u.freezes;
  for (; d >= u.startedOn - 1; d--) {
    if (ok(d)) streak++;
    else if (freezes > 0 && ok(d - 1)) freezes--;
    else break;
  }
  let run = 0, best = 0, prev = -999;
  for (const k of [...counts.keys()].sort((a, b) => a - b)) { run = k === prev + 1 ? run + 1 : 1; best = Math.max(best, run); prev = k; }
  return { streak, best };
}
