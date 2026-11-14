import type { Task, UserState } from '../types';
import { isDone, isOverdue } from './logic';
import { wday, weekStart, WD } from './dates';

export interface Badge { name: string; sub: string; earned: boolean; hue: number }

/** Everything here is derived from real data, nothing is stored. */
export function computeBadges(tasks: Task[], streak: number, today: number, subCounts: Map<string, number>): Badge[] {
  const live = tasks.filter(t => !t.deletedAt && !t.archived);
  const open = live.filter(t => !isDone(t));
  const doneSimple = live.filter(t => t.done && t.doneOn != null);
  const weekAgo = today - 7;
  const early = doneSimple.filter(t => t.doneOn! < t.due).length;
  const closer = live.find(t => t.multi && t.stage === 'Done' && (subCounts.get(t.id) || 0) >= 5);
  const imports = live.filter(t => (t.source === 'Canvas' || t.source === 'Gradescope') && t.due > weekAgo && t.due <= today);
  const inboxZero = imports.length > 0 && imports.every(isDone);
  const perDay = new Map<number, number>();
  doneSimple.filter(t => t.doneOn! > t.due).forEach(t => perDay.set(t.doneOn!, (perDay.get(t.doneOn!) || 0) + 1));
  const bestComeback = Math.max(0, ...perDay.values());
  const recentDone = doneSimple.some(t => t.doneOn! > weekAgo);
  return [
    { name: 'Zero overdue week', sub: recentDone && !open.some(t => isOverdue(t, today)) ? 'Nothing overdue, past 7 days' : 'Clear every overdue task', earned: recentDone && !open.some(t => isOverdue(t, today)), hue: 300 },
    { name: 'Early bird ×10', sub: `${Math.min(early, 10)}/10 finished early`, earned: early >= 10, hue: 55 },
    { name: 'Project closer', sub: closer ? `Cleared “${closer.title}”` : 'Finish a 5+ subtask project', earned: !!closer, hue: 5 },
    { name: '30-day streak', sub: `${Math.min(streak, 30)}/30 days`, earned: streak >= 30, hue: 90 },
    { name: 'Inbox zero', sub: 'Every import done in a week', earned: inboxZero, hue: 150 },
    { name: 'Comeback', sub: `${Math.min(bestComeback, 5)}/5 overdue cleared in a day`, earned: bestComeback >= 5, hue: 235 },
  ];
}

/** Weekly recap, Monday through today. XP follows the same rules used when checking things off. */
export function weeklyRecap(tasks: Task[], user: UserState, today: number) {
  const ws = weekStart(today);
  const done = tasks.filter(t => !t.deletedAt && t.done && t.doneOn != null && t.doneOn >= ws && t.doneOn <= today);
  const xp = done.reduce((a, t) => a + (t.doneOn! > t.due ? 20 : t.doneOn! < t.due ? 15 : 10), 0)
    + 50 * user.clearedDays.filter(d => d >= ws && d <= today).length;
  const per = new Map<number, number>(); done.forEach(t => per.set(t.doneOn!, (per.get(t.doneOn!) || 0) + 1));
  let best = -1, bestN = 0; per.forEach((n, d) => { if (n > bestN) { bestN = n; best = d; } });
  return { done: done.length, xp, bestDay: best >= 0 ? WD[wday(best)] : '—' };
}
