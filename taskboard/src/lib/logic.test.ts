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
const mk = (o: Partial<Task>): Task => ({ id: 'a', title: 't', course: 'Personal', source: 'Manual', due: 100, dueTime: null, sched: 100, orig: 100, slips: 0, done: false, doneOn: null, exam: false, multi: false, start: null, end: null, stage: 'Not started', cols: null, notes: '', remind: '', externalId: null, link: null, dueChanged: null, archived: false, deletedAt: null, log: [], createdAt: '', ...o });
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
