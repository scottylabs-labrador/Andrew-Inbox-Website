import { describe, it, expect } from 'vitest';
import { colWeight, weights, DEFCOLS } from './logic';
import { parseQuick } from './parse';
import { fromYMD, wday, toISO, fromISO } from './dates';

describe('column weights', () => {
  it('4 columns -> 0, .35, .70, 1', () => {
    const w = weights(DEFCOLS);
    expect([w.todo, w.doing, w.review, w.done]).toEqual([0, 0.35, 0.7, 1]);
  });
  it('5 columns -> 0,.25,.5,.75,1', () => {
    const cols = [...DEFCOLS.slice(0, 3), { id: 'x', name: 'x' }, DEFCOLS[3]];
    expect(cols.map((c, i) => colWeight(cols, i, c.id))).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });
});
describe('dates', () => {
  it('weekday Monday=0', () => { expect(wday(fromYMD(2026, 9, 26))).toBe(0); });
  it('iso roundtrip', () => { const n = fromYMD(2026, 10, 3); expect(fromISO(toISO(n))).toBe(n); });
});
describe('quick add parse', () => {
  const today = fromYMD(2026, 9, 28); // Wednesday
  it('parses tomorrow, time, course', () => {
    const p = parseQuick('Read chapter 4 tomorrow 5pm 70-340', today);
    expect(p).toMatchObject({ title: 'Read chapter 4', day: today + 1, time: '5:00 PM', course: '70-340', exam: false });
  });
  it('weekday and exam flag', () => {
    const p = parseQuick('21-241 midterm fri', today);
    expect(p.exam).toBe(true); expect(p.day).toBe(today + 2);
  });
});

import { parseTime } from './parse';
describe('parseTime', () => {
  it('handles common forms', () => {
    expect(parseTime('5pm')).toBe('5:00 PM'); expect(parseTime('4:30 pm')).toBe('4:30 PM');
    expect(parseTime('17:05')).toBe('5:05 PM'); expect(parseTime('12am')).toBe('12:00 AM');
    expect(parseTime('25:00')).toBeNull(); expect(parseTime('banana')).toBeNull();
  });
});

import { tokenInfo } from './token';
describe('canvas token expiry', () => {
  const now = Date.parse('2026-11-11T12:00:00Z');
  it('classifies none / invalid / unknown / soon / expired / ok', () => {
    expect(tokenInfo({ canvasConnected: false, tokenExpiresAt: null, tokenStatus: null }, now).level).toBe('none');
    expect(tokenInfo({ canvasConnected: true, tokenExpiresAt: '2027-01-01T00:00:00Z', tokenStatus: 'invalid' }, now).level).toBe('invalid');
    expect(tokenInfo({ canvasConnected: true, tokenExpiresAt: null, tokenStatus: 'ok' }, now).level).toBe('ok');
    const soon = tokenInfo({ canvasConnected: true, tokenExpiresAt: '2026-11-14T12:00:00Z', tokenStatus: 'ok' }, now);
    expect(soon.level).toBe('soon'); expect(soon.days).toBe(3); expect(soon.text).toMatch(/Expires in 3 days/);
    expect(tokenInfo({ canvasConnected: true, tokenExpiresAt: '2026-11-10T12:00:00Z', tokenStatus: 'ok' }, now).level).toBe('expired');
    expect(tokenInfo({ canvasConnected: true, tokenExpiresAt: '2027-03-01T12:00:00Z', tokenStatus: 'ok' }, now).level).toBe('ok');
  });
});

import { todayCalc, statusOf } from './logic';
import type { Task } from '../types';
const mk = (o: Partial<Task>): Task => ({ id: 'a', title: 't', course: 'Personal', source: 'Manual', due: 100, dueTime: null, sched: 100, orig: 100, slips: 0, done: false, doneOn: null, exam: false, ideal: false, slipLog: [], multi: false, start: null, end: null, stage: 'Not started', cols: null, notes: '', remind: '', externalId: null, link: null, dueChanged: null, archived: false, deletedAt: null, log: [], createdAt: '', ...o });
describe('today + status', () => {
  it('a task slipped past today leaves Today even if it is due today', () => {
    expect(todayCalc([mk({ due: 100, sched: 101 })], [], 100).total).toBe(0);
    expect(todayCalc([mk({ due: 90, sched: 101 })], [], 100).total).toBe(0);
    expect(todayCalc([mk({ due: 100, sched: 100 })], [], 100).total).toBe(1);
  });
  it('status derives from done + stage', () => {
    expect(statusOf(mk({}))).toBe('todo');
    expect(statusOf(mk({ stage: 'In progress' }))).toBe('doing');
    expect(statusOf(mk({ stage: 'In progress', done: true }))).toBe('done');
  });
});

describe('multi-day tasks on Today', () => {
  const span = mk({ id: 'm', title: 'Task 1', multi: true, start: 100, end: 102, due: 102, sched: 100 });
  it('without subtasks: shows as a plain task on every day it spans, not outside', () => {
    for (const d of [100, 101, 102]) expect(todayCalc([span], [], d).spans.map(t => t.title)).toEqual(['Task 1']);
    expect(todayCalc([span], [], 103).spans).toEqual([]);
    expect(todayCalc([span], [], 99).spans).toEqual([]);
  });
  it('with subtasks: no plain row, only its subtasks for that day', () => {
    const sub = { id: 's', taskId: 'm', t: 'a', day: 101, state: 'todo', pos: 0 } as never;
    const tc = todayCalc([span], [sub], 101);
    expect(tc.spans).toEqual([]); expect(tc.steps).toHaveLength(1);
  });
  it('slipped subtasks keep showing on Today until done, even past the end date', () => {
    const sub = (id: string, day: number, state: string) => ({ id, taskId: 'm', t: id, day, state, pos: 0 }) as never;
    const subs = [sub('late', 100, 'todo'), sub('doneEarly', 100, 'done'), sub('today', 101, 'todo')];
    expect(todayCalc([span], subs, 101).steps.map(x => x.sub.id)).toEqual(['late', 'today']);
    expect(todayCalc([span], subs, 105).steps.map(x => x.sub.id)).toEqual(['late', 'today']);
    expect(todayCalc([{ ...span, stage: 'Done', done: true }], subs, 105).steps).toEqual([]);
  });
});

import { planMove, forgivePatch } from './logic';
import { ago } from './dates';
describe('slips', () => {
  const T = fromYMD(2026, 10, 21);
  const todayISO = new Date(2026, 10, 21, 9, 30).toISOString(), oldISO = new Date(2026, 10, 1, 9, 30).toISOString();
  it('moving an older task later counts as a slip', () => {
    const r = planMove(mk({ due: T, sched: T, orig: T, createdAt: oldISO }), T + 1, T);
    expect(r.slipped).toBe(true); expect(r.patch).toMatchObject({ sched: T + 1, slips: 1 });
  });
  it('moving a task added today later is still a slip, and never touches the due date', () => {
    const r = planMove(mk({ due: T, sched: T, orig: T, createdAt: todayISO }), T + 1, T);
    expect(r.slipped).toBe(true); expect(r.patch).toMatchObject({ sched: T + 1, slips: 1 }); expect(r.patch.due).toBeUndefined();
  });
  it('planning mode: moving later is not a slip and leaves slip history alone', () => {
    const r = planMove(mk({ due: T, sched: T, orig: T, createdAt: oldISO }), T + 1, T, true);
    expect(r.slipped).toBe(false); expect(r.patch).toMatchObject({ sched: T + 1, orig: T + 1 }); expect(r.patch.slips).toBeUndefined(); expect(r.patch.slipLog).toBeUndefined();
    const s = planMove(mk({ sched: T + 1, orig: T, slips: 1, createdAt: oldISO }), T + 3, T, true);
    expect(s.patch.slips).toBeUndefined(); expect(s.patch.orig).toBeUndefined();
  });
  it('moving earlier un-slips', () => {
    expect(planMove(mk({ sched: T + 2, orig: T, slips: 2, createdAt: oldISO }), T, T).patch.slips).toBe(0);
  });
  it('"not a slip" keeps the day and resets the plan', () => {
    expect(forgivePatch(mk({ sched: T + 3, orig: T, slips: 2 }), T)).toMatchObject({ slips: 0, orig: T + 3 });
  });
});
describe('sync label', () => {
  it('uses min, hours, days', () => {
    expect(ago(20e3)).toBe('just now'); expect(ago(59 * 60e3)).toBe('59 min ago');
    expect(ago(60 * 60e3)).toBe('1 hour ago'); expect(ago(1019 * 60e3)).toBe('16 hours ago'); expect(ago(49 * 3600e3)).toBe('2 days ago');
  });
});

import { todayCalc as tcalc, isOverdue as od, planMove as pm } from './logic';
describe('ideal tasks', () => {
  it('never overdue, never a slip', () => {
    expect(od(mk({ ideal: true, due: 90 }), 100)).toBe(false);
    const r = pm(mk({ ideal: true, sched: 100, orig: 100, createdAt: '2020-01-01T00:00:00Z' }), 101, 100);
    expect(r.slipped).toBe(false); expect(r.patch).toMatchObject({ sched: 101, orig: 101, slips: 0 });
  });
  it('show on Today (rolling forward) but are not counted', () => {
    const c = tcalc([mk({ id: 'i', ideal: true, due: 98, sched: 98 }), mk({ id: 'r', due: 100, sched: 100 })], [], 100);
    expect(c.ideal.map(t => t.id)).toEqual(['i']); expect(c.total).toBe(1); expect(c.overdue).toEqual([]);
    expect(tcalc([mk({ ideal: true, sched: 101 })], [], 100).ideal).toEqual([]);              // future: not yet
    expect(tcalc([mk({ ideal: true, done: true, doneOn: 99 })], [], 100).ideal).toEqual([]);  // done earlier: gone
  });
});

import { scoreSeries, parStreak, weekCompare, slipsFromLog, splitQuick } from './logic';
describe('daily score', () => {
  const D = 200; // a past day; today = 205
  const old = '2020-01-01T00:00:00Z';
  const day = (ts: Task[], d = D) => scoreSeries(ts, [], d, 205).find(x => x.day === d)!;
  it('done ÷ plan, and a slip off the day counts as not done', () => {
    const ts = [
      mk({ id: '1', sched: D, due: D, done: true, doneOn: D, createdAt: old }),
      mk({ id: '2', sched: D, due: D, done: true, doneOn: D, createdAt: old }),
      mk({ id: '3', sched: D + 1, due: D + 3, slips: 1, slipLog: [{ from: D, at: D }], done: true, doneOn: D + 1, createdAt: old }),
    ];
    const s = day(ts); expect(s).toMatchObject({ plan: 3, done: 2, slipped: 1, score: 67, clean: false });
  });
  it('pushing ahead before the day is planning, not a slip', () => {
    const ts = [mk({ id: '1', sched: D, done: true, doneOn: D }), mk({ id: '2', sched: D + 2, slipLog: [{ from: D, at: D - 3 }] })];
    expect(day(ts)).toMatchObject({ plan: 1, score: 100, clean: true });
  });
  it('unfinished = missed on its working day; finished late = done on the day you did it', () => {
    const ts = [mk({ id: '1', sched: D, due: D, done: true, doneOn: D + 2 })];
    expect(day(ts)).toMatchObject({ plan: 1, done: 0, missed: 1, score: 0 });
    expect(day(ts, D + 2)).toMatchObject({ done: 1, score: 100 });
  });
  it('"Not a slip" restores the day to 100%', () => {
    const t = mk({ id: '1', sched: D, due: D, createdAt: old, slipLog: [] });
    const moved = { ...t, ...planMove(t, D + 1, D).patch, done: true, doneOn: D + 1 } as Task;
    expect(day([moved]).score).toBe(0);
    const forgiven = { ...moved, ...forgivePatch(moved, D) } as Task;
    expect(day([forgiven]).score).toBeNull(); // nothing left planned on D: a rest day, no penalty
  });
  it('"5 min:" tasks are detected and weigh a quarter in the score', () => {
    expect(splitQuick('5 min: email prof')).toMatchObject({ quick: true, prefix: '5 min:', rest: 'email prof' });
    expect(splitQuick('Do 5 min: nothing').quick).toBe(false);
    const ts = [mk({ id: '1', title: '5 min: ping', sched: D, due: D, done: true, doneOn: D, createdAt: old }), mk({ id: '2', title: 'Big', sched: D, due: D, createdAt: old })];
    expect(day(ts)).toMatchObject({ plan: 2, done: 1, score: 20 }); // .25 / 1.25
  });
  it('ideal tasks never count against you; empty days are rest days', () => {
    const ts = [mk({ id: '1', ideal: true, sched: D, done: true, doneOn: D }), mk({ id: '2', ideal: true, sched: D - 1 })];
    expect(day(ts)).toMatchObject({ plan: 0, ideal: 1, score: null });
  });
  it('par streak: rest days skip, freezes bridge a miss, today in progress does not break it', () => {
    const S = (scores: (number | null)[]) => scores.map((score, i) => ({ day: i, plan: 1, done: 0, slipped: 0, missed: 0, ideal: 0, score, clean: false, live: i === scores.length - 1 }));
    expect(parStreak(S([90, 85, null, 100, 20]), 80, 0).streak).toBe(3);
    expect(parStreak(S([90, 40, 85, 50]), 80, 1).streak).toBe(2);
    expect(parStreak(S([90, 40, 85, 50]), 80, 0).streak).toBe(1);
    expect(parStreak(S([50, 90, 90, 90]), 80, 0)).toMatchObject({ streak: 3, best: 3 });
  });
  it('this week vs the same weekdays last week', () => {
    const T = 7 * 3000 + 4; // a Friday-ish day number; weekStart handles alignment
    const ser = Array.from({ length: 14 }, (_, i) => ({ day: T - 13 + i, plan: 1, done: 1, slipped: 0, missed: 0, ideal: 0, score: i < 7 ? 70 : 80, clean: false, live: false }));
    const r = weekCompare(ser, T); expect(r.now).not.toBeNull(); expect(r.delta).toBe((r.now ?? 0) - (r.last ?? 0));
  });
  it('backfills slips from history log lines', () => {
    const r = slipsFromLog(['Created · Nov 1', 'Moved Nov 20 → Nov 21 (slipped)', 'Moved Nov 21 → Nov 19'], '2026-11-01T10:00:00Z');
    expect(r).toEqual([{ from: fromYMD(2026, 10, 20), at: fromYMD(2026, 10, 20) }]);
    expect(slipsFromLog(['Moved Jan 3 → Jan 4 (slipped)'], '2026-11-01T10:00:00Z')[0].from).toBe(fromYMD(2027, 0, 3));
  });
});
