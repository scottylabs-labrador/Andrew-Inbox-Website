import { create } from 'zustand';
import { supabase } from './lib/supabase';
import type { Col, Course, FocusSession, Settings, Source, Sub, Task, UserState, View } from './types';
import { fromISO, md, toISO, todayNum, wday, monthOf, yearOf, fromYMD, relTo, fmtDur } from './lib/dates';
import { colsOf, DEFCOLS, forgivePatch, isDone, planMove, slipsFromLog, restage, staleOverdue, statusOf, todayCalc, xpFor } from './lib/logic';
import type { Status } from './lib/logic';
import { parseQuick } from './lib/parse';

const DEFAULT_SETTINGS: Settings = { tonight: true, digest: true, nudge: true, quiet: true, streaks: true, xp: true, celebrate: true, freq: '30 min', goal: 5, staleDays: 14, par: 80 };
const DEFAULT_COURSES: Pick<Course, 'num' | 'name' | 'hue'>[] = [
  { num: '15-122', name: 'Principles of Imperative Computation', hue: 300 },
  { num: '67-262', name: 'Database Design & Development', hue: 5 },
  { num: '70-340', name: 'Business Communications', hue: 90 },
  { num: '21-241', name: 'Matrices & Linear Transformations', hue: 55 },
  { num: '21-122', name: 'Integration & Approximation', hue: 150 },
];

/* ---------- row mapping ---------- */
/** Newer task columns (see supabase/migrations/). Until a migration has been run, saves leave that column out and keep working. */
const dbHas = { ideal: true, slip_log: true };
/** On a "column not found" error, mark that column missing and return true so the caller retries without it. */
const missingCol = (e: { message?: string } | null) => {
  if (!e) return false;
  const k = (Object.keys(dbHas) as (keyof typeof dbHas)[]).find(c => dbHas[c] && (e.message || '').includes(c));
  if (k) dbHas[k] = false;
  return !!k;
};
/* eslint-disable @typescript-eslint/no-explicit-any */
const opt = (s: any) => (s ? fromISO(s) : null);
export const rowToTask = (r: any): Task => ({
  id: r.id, title: r.title, course: r.course, source: r.source as Source,
  due: r.multi && r.end_date ? fromISO(r.end_date) : fromISO(r.due), dueTime: r.due_time, sched: fromISO(r.sched), orig: fromISO(r.orig_sched), slips: r.slips,
  done: r.done, doneOn: opt(r.done_on), exam: r.exam, ideal: !!r.ideal,
  slipLog: Array.isArray(r.slip_log) && r.slip_log.length ? r.slip_log.map((x: any) => ({ from: fromISO(x.from), at: fromISO(x.at) })) : slipsFromLog(r.log || [], r.created_at), multi: r.multi, start: opt(r.start_date), end: opt(r.end_date),
  stage: r.stage, cols: r.cols, notes: r.notes, remind: r.remind, externalId: r.external_id, link: r.link,
  dueChanged: r.due_changed, archived: r.archived, deletedAt: r.deleted_at, log: r.log || [], createdAt: r.created_at,
});
export const taskToRow = (t: Task) => ({
  id: t.id, title: t.title, course: t.course, source: t.source,
  due: toISO(t.due), due_time: t.dueTime, sched: toISO(t.sched), orig_sched: toISO(t.orig), slips: t.slips,
  done: t.done, done_on: t.doneOn == null ? null : toISO(t.doneOn), exam: t.exam, ...(dbHas.ideal ? { ideal: t.ideal } : {}), ...(dbHas.slip_log ? { slip_log: t.slipLog.map(x => ({ from: toISO(x.from), at: toISO(x.at) })) } : {}), multi: t.multi,
  start_date: t.start == null ? null : toISO(t.start), end_date: t.end == null ? null : toISO(t.end),
  stage: t.stage, cols: t.cols, notes: t.notes, remind: t.remind, external_id: t.externalId, link: t.link,
  due_changed: t.dueChanged, archived: t.archived, deleted_at: t.deletedAt, log: t.log,
});
const rowToSub = (r: any): Sub => ({ id: r.id, taskId: r.task_id, t: r.title, day: fromISO(r.day), state: r.state, pos: r.pos });
const subToRow = (s: Sub) => ({ id: s.id, task_id: s.taskId, title: s.t, day: toISO(s.day), state: s.state, pos: s.pos });
const rowToCourse = (r: any): Course => ({ id: r.id, num: r.num, name: r.name, hue: r.hue, archived: r.archived });

const uuid = () => crypto.randomUUID();

export interface Toast { t: string; s: string; undoable: boolean; action?: string }
export interface FocusSummary { done: number; n: number; time: string; xp: number }

interface Store {
  ready: boolean; error: string | null; userId: string | null; email: string | null;
  today: number; now: number;
  tasks: Task[]; subs: Sub[]; courses: Course[]; user: UserState;
  view: View; back: View; panelId: string | null; taskId: string | null;
  quick: { open: boolean; day: number | null };
  /** classes picked in the Calendar filter, in the order picked; new tasks default to the first */
  calFilter: string[]; setCalFilter: (c: string[]) => void;
  deletePrompt: string | null; toast: Toast | null; justDone: string | null; syncing: boolean; focusSummary: FocusSummary | null;
  /** calendar planning mode: moves re-plan instead of counting as slips */
  planning: boolean; setPlanning: (on: boolean) => void;

  boot: () => Promise<void>; reload: () => Promise<void>; signOut: () => Promise<void>;
  tick: () => void;
  go: (v: View) => void; open: (id: string) => void; closePanel: () => void; goBack: () => void;
  openQuick: (day?: number | null) => void; closeQuick: () => void;
  showToast: (t: string, s: string, undoable?: boolean, action?: string) => void; undo: () => void;

  upd: (id: string, fn: (t: Task) => Partial<Task>) => void;
  toggle: (id: string) => void;
  moveTo: (id: string, d: number) => void; unslip: (id: string) => void; forgiveSlip: (id: string) => void; setIdeal: (id: string) => void; setStatus: (id: string, s: Status) => void; extend: (id: string, d: number) => void;
  setExam: (id: string) => void; setRemind: (id: string) => void; setNotes: (id: string, v: string) => void;
  convertToMulti: (id: string) => void;
  deleteMany: (ids: string[], note?: { t: string; s: string }) => void; sweepStale: () => void; requestDelete: (id: string) => void; resolveDelete: (scope: 'one' | 'following' | 'all' | null) => void;
  setCourseOf: (id: string, course: string) => void;
  setDue: (id: string, due: number, time: string | null) => void;
  rename: (id: string, title: string) => void;
  saveCanvas: (token: string | null, baseUrl: string) => Promise<void>;
  markDone: (ids: string[]) => void;
  createTasks: (texts: string[], o: { multi: boolean; repeat: string; days: number[]; until: boolean; day: number | null; course: string | null; dueDay?: number | null; time?: string | null; exam?: boolean; ideal?: boolean; startDay?: number | null }) => string[];

  toggleSub: (taskId: string, subId: string) => void;
  addSub: (taskId: string, title: string, state?: string) => void;
  setSubDay: (subId: string, day: number) => void; setSubState: (subId: string, state: string) => void;
  removeSub: (subId: string) => void; reorderSubs: (taskId: string, from: number, to: number) => void;
  setCols: (taskId: string, fn: (c: Col[]) => Col[]) => void;

  saveCourse: (id: string, patch: Partial<Course>) => void;
  saveSettings: (patch: Partial<Settings>) => void;
  saveUser: (patch: Partial<{ xp: number; freezes: number; clearedDays: number[]; focus: FocusSession | null; feedUrl: string; canvasBaseUrl: string; tokenExpiresAt: string | null }>) => void;
  awardXp: (n: number) => void; checkCleared: () => void;

  startFocus: (picks: string[], end: number, newIds: string[]) => void;
  focusAddNew: (title: string) => string;
  endFocus: () => void; clearFocusSummary: () => void;
  syncNow: (silent?: boolean) => Promise<void>;
  /** true after following a password-reset link */
  pwRecovery: boolean;
}

const blankUser = (): UserState => ({ xp: 0, freezes: 2, clearedDays: [], startedOn: todayNum(), settings: DEFAULT_SETTINGS, focus: null, feedUrl: '', lastSync: null, canvasBaseUrl: 'https://canvas.cmu.edu', canvasConnected: false, tokenExpiresAt: null, tokenStatus: null });

let toastTimer: ReturnType<typeof setTimeout> | undefined;
let undoFn: (() => void) | null = null;
const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();

export const useStore = create<Store>((set, get) => {
  const fail = (what: string, err: unknown) => {
    console.error(what, err);
    get().showToast('Couldn’t save', what + ' — check your connection', false);
  };
  const flushTask = (id: string) => {
    const t = get().tasks.find(x => x.id === id) || trash.find(x => x.id === id);
    if (!t) return;
    const go = () => supabase.from('tasks').upsert(taskToRow(t)).then(({ error }) => {
      if (missingCol(error)) go(); else if (error) fail('task', error);
    });
    go();
  };
  const persistTask = (id: string, delay = 0) => {
    clearTimeout(saveTimers.get(id));
    if (!delay) return flushTask(id);
    saveTimers.set(id, setTimeout(() => flushTask(id), delay));
  };
  let trash: Task[] = [];

  const subsOf = (taskId: string) => get().subs.filter(s => s.taskId === taskId).sort((a, b) => a.pos - b.pos);
  const patchTaskLocal = (id: string, patch: Partial<Task>) =>
    set(s => ({ tasks: s.tasks.map(t => (t.id === id ? { ...t, ...patch } : t)) }));
  const applyRestage = (taskId: string) => {
    const t = get().tasks.find(x => x.id === taskId); if (!t) return;
    patchTaskLocal(taskId, restage(t, subsOf(taskId), get().today));
    persistTask(taskId);
  };
  const upsertSubs = (subs: Sub[]) =>
    supabase.from('subtasks').upsert(subs.map(subToRow)).then(({ error }) => { if (error) fail('subtask', error); });

  return {
    ready: false, error: null, userId: null, email: null, today: todayNum(), now: Date.now(),
    tasks: [], subs: [], courses: [], user: blankUser(),
    view: 'home', back: 'home', panelId: null, taskId: null, quick: { open: false, day: null }, calFilter: [], setCalFilter: c => set({ calFilter: c }),
    deletePrompt: null, toast: null, justDone: null, syncing: false, focusSummary: null, planning: false, setPlanning: on => set({ planning: on }),

    boot: async () => {
      const { data } = await supabase.auth.getSession();
      const sess = data.session;
      if (!sess) { set({ ready: true, userId: null }); return; }
      set({ userId: sess.user.id, email: sess.user.email ?? null });
      await get().reload();
    },
    reload: async () => {
      try {
        const uid = get().userId!;
        let us = (await supabase.from('user_state').select('*').maybeSingle()).data;
        if (!us) {
          const ins = await supabase.from('user_state').insert({ user_id: uid }).select('*').single();
          if (ins.error) throw ins.error;
          us = ins.data;
        }
        let cs = (await supabase.from('courses').select('*').order('created_at')).data || [];
        if (!cs.length) {
          const ins = await supabase.from('courses').insert(DEFAULT_COURSES).select('*');
          cs = ins.data || [];
        }
        const [tr, sr, sec] = await Promise.all([
          supabase.from('tasks').select('*').is('deleted_at', null).order('due'),
          supabase.from('subtasks').select('*').order('pos'),
          supabase.from('integration_secrets').select('user_id').maybeSingle(),
        ]);
        if (tr.error) throw tr.error;
        if (tr.data?.length) for (const c of Object.keys(dbHas) as (keyof typeof dbHas)[]) dbHas[c] = c in tr.data[0];
        const tasks = (tr.data || []).map(rowToTask);
        const ids = new Set(tasks.map(t => t.id));
        const user: UserState = {
          xp: us.xp, freezes: us.freezes, clearedDays: (us.cleared_days || []).map((d: string) => fromISO(d)), startedOn: fromISO(us.started_on),
          settings: { ...DEFAULT_SETTINGS, ...(us.settings || {}) }, focus: us.focus || null, feedUrl: us.feed_url || '',
          lastSync: us.last_sync ? new Date(us.last_sync).getTime() : null,
          canvasBaseUrl: us.canvas_base_url || 'https://canvas.cmu.edu', canvasConnected: !!sec.data,
          tokenExpiresAt: us.canvas_token_expires_at ?? null, tokenStatus: us.canvas_token_status ?? null,
        };
        // opening the site mid-session goes straight to Focus
        set({ tasks, subs: (sr.data || []).map(rowToSub).filter(s => ids.has(s.taskId)), courses: cs.map(rowToCourse), user, ready: true, error: null,
          view: user.focus ? 'focus' : get().view, today: todayNum() });
        setTimeout(() => get().sweepStale(), 0);
      } catch (e: any) {
        console.error(e); set({ ready: true, error: e?.message || 'Failed to load' });
      }
    },
    signOut: async () => { await supabase.auth.signOut(); set({ userId: null, tasks: [], subs: [], ready: true }); },
    tick: () => { const n = todayNum(); const changed = n !== get().today; set(s => ({ now: Date.now(), today: changed ? n : s.today })); if (changed) setTimeout(() => get().sweepStale(), 0); },

    go: v => set({ view: v, panelId: null }),
    open: id => {
      const t = get().tasks.find(x => x.id === id); if (!t) return;
      if (t.multi) set(s => ({ view: 'task', taskId: id, back: s.view === 'task' ? s.back : s.view, panelId: null }));
      else set({ panelId: id });
    },
    closePanel: () => set({ panelId: null }),
    goBack: () => set(s => ({ view: s.back })),
    openQuick: day => set({ quick: { open: true, day: day ?? null } }),
    closeQuick: () => set({ quick: { open: false, day: null } }),
    showToast: (t, s, undoable = false, action) => {
      if (!undoable) undoFn = null;
      set({ toast: { t, s, undoable, action } });
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => set({ toast: null }), undoable ? 6000 : s.length > 70 ? 12000 : 3200);
    },
    undo: () => { if (undoFn) { const f = undoFn; undoFn = null; f(); set({ toast: null }); } },

    upd: (id, fn) => {
      const t = get().tasks.find(x => x.id === id); if (!t) return;
      patchTaskLocal(id, fn(t)); persistTask(id);
    },
    toggle: id => {
      const t = get().tasks.find(x => x.id === id); if (!t) return;
      if (t.multi && subsOf(id).length) { get().open(id); return; } // projects with subtasks are driven by their subtasks
      const nd = !t.done; const today = get().today;
      get().upd(id, x => ({ done: nd, doneOn: nd ? today : null, stage: nd ? 'Done' : 'Not started', log: [...x.log, (nd ? 'Completed' : 'Reopened') + ' · ' + md(today)] }));
      if (nd) { set({ justDone: id }); get().awardXp(xpFor(t, today)); setTimeout(() => get().checkCleared(), 0); }
    },
    moveTo: (id, d) => {
      const t = get().tasks.find(x => x.id === id); if (!t) return;
      if (t.multi) {
        const len = t.end! - t.start!; const shift = d - t.start!;
        if (shift === 0) return;
        const subs = subsOf(id).map(s => ({ ...s, day: s.day + shift }));
        set(s => ({ subs: s.subs.map(x => subs.find(y => y.id === x.id) || x) }));
        if (subs.length) upsertSubs(subs);
        get().upd(id, x => ({ log: [...x.log, `Rescheduled ${md(x.start!)} → ${md(d)}`], start: d, end: d + len, due: d + len, sched: d }));
        return;
      }
      const { patch, slipped } = planMove(t, d, get().today, get().planning);
      get().upd(id, () => patch);
      if (slipped) {
        // a slip is the default, but one tap undoes the label if you just picked the wrong day
        undoFn = () => get().forgiveSlip(id);
        get().showToast('Counted as a slip', `“${t.title}” → ${relTo(d, get().today)}. Wrong day before? Tap Not a slip.`, true, 'Not a slip');
      }
    },
    forgiveSlip: id => get().upd(id, x => (x.slips ? forgivePatch(x, get().today) : {})),
    unslip: id => get().upd(id, x => {
      const d = Math.max(get().today, x.orig);
      return { slips: 0, sched: d, slipLog: x.slipLog.filter(e => e.from < d), log: [...x.log, `Unslipped → ${md(d)}`] };
    }),
    setStatus: (id, status) => {
      const t = get().tasks.find(x => x.id === id); if (!t || (t.multi && subsOf(id).length) || statusOf(t) === status) return;
      const today = get().today;
      if (status === 'done') { get().toggle(id); return; }
      get().upd(id, x => ({ done: false, doneOn: null, stage: status === 'doing' ? 'In progress' : 'Not started',
        log: [...x.log, (x.done ? 'Reopened · ' : status === 'doing' ? 'Started · ' : 'Back to not started · ') + md(today)] }));
    },
    extend: (id, d) => get().upd(id, x => {
      const e = Math.max(x.start!, d);
      return e !== x.end ? { end: e, due: e, log: [...x.log, `Span changed to ${md(x.start!)} – ${md(e)}`] } : {};
    }),
    setIdeal: id => get().upd(id, x => ({ ideal: !x.ideal, ...(!x.ideal ? { slips: 0, orig: x.sched, slipLog: [] } : {}), log: [...x.log, (!x.ideal ? 'Marked ideal (nice-to-have)' : 'No longer ideal') + ' · ' + md(get().today)] })),
    setExam: id => get().upd(id, x => ({ exam: !x.exam, log: [...x.log, (!x.exam ? 'Flagged as exam' : 'Exam flag removed') + ' · ' + md(get().today)] })),
    setRemind: id => get().upd(id, x => ({ remind: x.remind === 'Never remind me' ? '6:00 PM (default)' : x.remind === '6:00 PM (default)' ? '9:00 PM' : 'Never remind me' })),
    setNotes: (id, v) => {
      patchTaskLocal(id, { notes: v }); persistTask(id, 600);
    },
    convertToMulti: id => {
      const today = get().today;
      get().upd(id, x => ({ multi: true, start: Math.min(x.sched, x.due), end: Math.max(x.due, x.sched + 1), due: Math.max(x.due, x.sched + 1), stage: x.done ? 'Done' : 'Not started', notes: '', log: [...x.log, 'Converted to multi-day · ' + md(today)] }));
      setTimeout(() => get().open(id), 0);
    },
    deleteMany: (ids, note) => {
      const gone = get().tasks.filter(t => ids.includes(t.id)); if (!gone.length) return;
      const stamp = new Date().toISOString();
      trash = [...trash, ...gone];
      set(s => ({
        tasks: s.tasks.filter(t => !ids.includes(t.id)),
        panelId: ids.includes(s.panelId || '') ? null : s.panelId,
        view: s.view === 'task' && ids.includes(s.taskId || '') ? s.back : s.view,
      }));
      supabase.from('tasks').update({ deleted_at: stamp }).in('id', ids).then(({ error }) => { if (error) fail('delete', error); });
      undoFn = () => {
        set(s => ({ tasks: [...s.tasks, ...gone.map(g => ({ ...g, deletedAt: null }))] }));
        trash = trash.filter(t => !ids.includes(t.id));
        supabase.from('tasks').update({ deleted_at: null }).in('id', ids).then(({ error }) => { if (error) fail('undo', error); });
      };
      if (note) get().showToast(note.t, note.s, true);
      else get().showToast(gone.length > 1 ? 'Deleted ' + gone.length + ' tasks' : 'Task deleted', gone.length > 1 ? 'Removed from every view' : '“' + gone[0].title + '”', true);
    },
    /** Auto-clean: unfinished tasks overdue by more than N days (Settings, default 14) are deleted. Undo-able, and imports stay dismissed. */
    sweepStale: () => {
      const { tasks, today, user, ready } = get(); if (!ready) return;
      const stale = staleOverdue(tasks, today, user.settings.staleDays);
      if (!stale.length) return;
      get().deleteMany(stale.map(t => t.id), { t: `Cleared ${stale.length} stale overdue task${stale.length > 1 ? 's' : ''}`, s: `More than ${user.settings.staleDays} days past due. Undo to bring back.` });
    },
    requestDelete: id => {
      const t = get().tasks.find(x => x.id === id); if (!t) return;
      const sibs = t.source === 'Recurring' ? get().tasks.filter(x => x.source === 'Recurring' && x.title === t.title) : [];
      if (sibs.length > 1) set({ deletePrompt: id }); else get().deleteMany([id]);
    },
    resolveDelete: scope => {
      const id = get().deletePrompt; set({ deletePrompt: null });
      const t = id ? get().tasks.find(x => x.id === id) : null; if (!t || !scope) return;
      const sibs = get().tasks.filter(x => x.source === 'Recurring' && x.title === t.title);
      const ids = scope === 'one' ? [t.id] : scope === 'all' ? sibs.map(x => x.id) : sibs.filter(x => x.sched >= t.sched).map(x => x.id);
      get().deleteMany(ids);
    },
    setDue: (id, due, time) => get().upd(id, x => (x.due === due && x.dueTime === time ? {} : {
      due, dueTime: time, ...(x.multi ? { end: due, start: Math.min(x.start!, due), sched: Math.min(x.start!, due) } : {}), log: [...x.log, 'Due → ' + md(due) + (time ? ' ' + time : '') + ' · ' + md(get().today)] })),
    rename: (id, title) => { const v = title.trim(); get().upd(id, x => (!v || v === x.title ? {} : { title: v, log: [...x.log, 'Renamed from “' + x.title + '” · ' + md(get().today)] })); },
    setCourseOf: (id, course) => get().upd(id, x => ({ course, log: [...x.log, 'Course → ' + course + ' · ' + md(get().today)] })),
    saveCanvas: async (token, baseUrl) => {
      const uid = get().userId!;
      get().saveUser({ canvasBaseUrl: baseUrl.trim() || 'https://canvas.cmu.edu' });
      if (token === null) {
        await supabase.from('integration_secrets').delete().eq('user_id', uid);
        set(s => ({ user: { ...s.user, canvasConnected: false, tokenStatus: null, tokenExpiresAt: null } }));
      } else if (token.trim()) {
        const { error } = await supabase.rpc('set_canvas_token', { p_token: token.trim() });
        if (error) { get().showToast('Couldn’t save token', error.message); return; }
        // a new token: forget the old one's expiry until the next sync reads it from Canvas
        set(s => ({ user: { ...s.user, canvasConnected: true, tokenStatus: null, tokenExpiresAt: null } }));
        supabase.from('user_state').update({ canvas_token_status: null, canvas_token_expires_at: null }).eq('user_id', uid).then(() => {});
      }
    },
    markDone: ids => {
      const today = get().today; let xp = 0;
      ids.forEach(id => {
        const t = get().tasks.find(x => x.id === id); if (!t || isDone(t)) return;
        xp += xpFor(t, today);
        get().upd(id, x => (x.multi ? { stage: 'Done', done: true, doneOn: today } : { done: true, doneOn: today, stage: 'Done', log: [...x.log, 'Completed · ' + md(today)] }));
      });
      if (xp) get().awardXp(xp);
      setTimeout(() => get().checkCleared(), 0);
    },
    createTasks: (texts, o) => {
      const { today } = get();
      const created: Task[] = []; const subsNew: Sub[] = []; const labels: string[] = [];
      const semEnd = (() => {
        const y = yearOf(today); const m = monthOf(today);
        const e = m >= 7 ? fromYMD(y, 11, 15) : fromYMD(y, 4, 15);
        return e > today + 7 ? e : today + 28;
      })();
      texts.map(x => x.trim()).filter(Boolean).forEach(txt => {
        const p = parseQuick(txt, today, o.day); if (!p.title) return;
        if (o.exam !== undefined) p.exam = o.exam; // an explicit switch beats the word detected in the text
        if (o.multi) {
          // multi-day: an explicit start and end (the end is the due date); defaults to a 4-day span from today
          const picked = o.dueDay ?? p.day;
          const start = o.startDay ?? (picked != null && picked < today ? picked : today);
          const end = Math.max(start, picked ?? start + 3);
          const dueTime = o.time !== undefined ? o.time : p.time;
          created.push({ id: uuid(), title: p.title, course: o.course || p.course || 'Personal', dueTime, slips: 0, remind: '6:00 PM (default)', externalId: null, link: null, dueChanged: null, archived: false, deletedAt: null, createdAt: new Date().toISOString(), ideal: !!o.ideal, slipLog: [],
            source: 'Manual', due: end, sched: start, orig: start, done: false, doneOn: null, exam: p.exam, multi: true, start, end, stage: 'Not started', cols: null, notes: '', log: ['Created · ' + md(today) + ' · ' + md(start) + ' → ' + md(end)] });
          labels.push(p.title + ' · ' + md(start) + ' → ' + md(end) + (dueTime ? ' ' + dueTime : ''));
          return;
        }
        const base = o.dueDay ?? (p.day == null ? today : p.day); const dueTime = o.time !== undefined ? o.time : p.time;
        const horizon = o.until ? Math.min(semEnd, base + 200) : base + 27;
        let days = [base];
        if (o.repeat === 'Daily') days = Array.from({ length: horizon - base + 1 }, (_, i) => base + i);
        if (o.repeat === 'Weekdays') days = Array.from({ length: horizon - base + 1 }, (_, i) => base + i).filter(d => wday(d) < 5);
        if (o.repeat === 'Weekly') {
          const pk = o.days.length ? o.days : [wday(base)];
          days = []; for (let d = base; d <= horizon; d++) if (pk.includes(wday(d))) days.push(d);
        }
        const rec = o.repeat !== 'None'; const course = o.course || p.course || 'Personal';
        days.forEach(d => {
          const common = { id: uuid(), title: p.title, course, dueTime, ideal: !!o.ideal, slipLog: [], slips: 0, remind: '6:00 PM (default)', externalId: null, link: null, dueChanged: null, archived: false, deletedAt: null, createdAt: new Date().toISOString() };
          if (o.multi) created.push({ ...common, source: 'Manual', due: d + 3, sched: d, orig: d, done: false, doneOn: null, exam: p.exam, multi: true, start: d, end: d + 3, stage: 'Not started', cols: null, notes: '', log: ['Created · ' + md(today)] });
          else created.push({ ...common, source: rec ? 'Recurring' : 'Manual', due: d, sched: d, orig: d, done: false, doneOn: null, exam: p.exam, multi: false, start: null, end: null, stage: 'Not started', cols: null, notes: '', log: ['Created · ' + md(today) + (rec ? ' · repeats ' + o.repeat.toLowerCase() : '')] });
        });
        labels.push(p.title + ' · ' + relTo(base, today) + (dueTime ? ' ' + dueTime : '') + (days.length > 1 ? ' · ×' + days.length : ''));
      });
      if (!created.length) return [];
      set(s => ({ tasks: [...s.tasks, ...created] }));
      const ins = () => supabase.from('tasks').insert(created.map(taskToRow)).then(({ error }) => {
        if (missingCol(error)) ins(); else if (error) fail('new task', error);
      });
      ins();
      void subsNew;
      return labels;
    },

    toggleSub: (taskId, subId) => {
      const s0 = get().subs.find(s => s.id === subId); const t = get().tasks.find(x => x.id === taskId); if (!s0 || !t) return;
      const nd = s0.state !== 'done';
      const next = { ...s0, state: nd ? 'done' : colsOf(t)[0].id };
      set(s => ({ subs: s.subs.map(x => (x.id === subId ? next : x)) }));
      upsertSubs([next]); applyRestage(taskId);
      if (nd) get().awardXp(5);
      setTimeout(() => get().checkCleared(), 0);
    },
    addSub: (taskId, title, state) => {
      const t = get().tasks.find(x => x.id === taskId); if (!t) return;
      const list = subsOf(taskId);
      const sub: Sub = { id: uuid(), taskId, t: title, day: Math.max(get().today, t.start ?? get().today), state: state || colsOf(t)[0].id, pos: (list[list.length - 1]?.pos ?? -1) + 1 };
      set(s => ({ subs: [...s.subs, sub] })); upsertSubs([sub]);
      get().upd(taskId, x => ({ log: [...x.log, 'Added subtask “' + title + '”'] })); applyRestage(taskId);
    },
    setSubDay: (subId, day) => {
      const s0 = get().subs.find(s => s.id === subId); if (!s0) return;
      const n = { ...s0, day }; set(s => ({ subs: s.subs.map(x => (x.id === subId ? n : x)) })); upsertSubs([n]);
    },
    setSubState: (subId, state) => {
      const s0 = get().subs.find(s => s.id === subId); if (!s0) return;
      const n = { ...s0, state }; set(s => ({ subs: s.subs.map(x => (x.id === subId ? n : x)) })); upsertSubs([n]);
      const t = get().tasks.find(x => x.id === s0.taskId); const col = t && colsOf(t).find(c => c.id === state);
      if (t && col && state !== colsOf(t)[0].id) get().upd(t.id, x => ({ log: [...x.log, 'Moved a card to ' + col.name] }));
      applyRestage(s0.taskId);
      if (state === 'done') { get().awardXp(5); setTimeout(() => get().checkCleared(), 0); }
    },
    removeSub: subId => {
      const s0 = get().subs.find(s => s.id === subId); if (!s0) return;
      set(s => ({ subs: s.subs.filter(x => x.id !== subId) }));
      supabase.from('subtasks').delete().eq('id', subId).then(({ error }) => { if (error) fail('subtask', error); });
      applyRestage(s0.taskId);
    },
    reorderSubs: (taskId, from, to) => {
      const list = subsOf(taskId); const [m] = list.splice(from, 1); list.splice(to, 0, m);
      const re = list.map((s, i) => ({ ...s, pos: i }));
      set(s => ({ subs: s.subs.map(x => re.find(y => y.id === x.id) || x) })); upsertSubs(re);
    },
    setCols: (taskId, fn) => {
      const t = get().tasks.find(x => x.id === taskId); if (!t) return;
      const cols = fn(colsOf(t).map(c => ({ ...c })));
      get().upd(taskId, () => ({ cols })); persistTask(taskId);
      // keep subtasks valid if a column vanished
      const ids = new Set(cols.map(c => c.id)); const first = cols[0].id;
      const bad = subsOf(taskId).filter(s => !ids.has(s.state)).map(s => ({ ...s, state: first }));
      if (bad.length) { set(s => ({ subs: s.subs.map(x => bad.find(y => y.id === x.id) || x) })); upsertSubs(bad); }
      applyRestage(taskId);
    },

    saveCourse: (id, patch) => {
      set(s => ({ courses: s.courses.map(c => (c.id === id ? { ...c, ...patch } : c)) }));
      supabase.from('courses').update(patch).eq('id', id).then(({ error }) => { if (error) fail('course', error); });
    },
    saveSettings: patch => {
      const settings = { ...get().user.settings, ...patch };
      set(s => ({ user: { ...s.user, settings } }));
      supabase.from('user_state').update({ settings }).eq('user_id', get().userId!).then(({ error }) => { if (error) fail('settings', error); });
    },
    saveUser: patch => {
      set(s => ({ user: { ...s.user, ...patch } }));
      const row: Record<string, unknown> = {};
      if (patch.xp !== undefined) row.xp = patch.xp;
      if (patch.freezes !== undefined) row.freezes = patch.freezes;
      if (patch.clearedDays !== undefined) row.cleared_days = patch.clearedDays.map(toISO);
      if (patch.focus !== undefined) row.focus = patch.focus;
      if (patch.feedUrl !== undefined) row.feed_url = patch.feedUrl || null;
      if (patch.canvasBaseUrl !== undefined) row.canvas_base_url = patch.canvasBaseUrl;
      if (patch.tokenExpiresAt !== undefined) row.canvas_token_expires_at = patch.tokenExpiresAt;
      supabase.from('user_state').update(row).eq('user_id', get().userId!).then(({ error }) => { if (error) fail('profile', error); });
    },
    awardXp: n => get().saveUser({ xp: get().user.xp + n }),
    checkCleared: () => {
      const { tasks, subs, today, user } = get();
      const tc = todayCalc(tasks, subs, today);
      if (tc.total > 0 && tc.doneCount === tc.total && !user.clearedDays.includes(today)) {
        get().saveUser({ clearedDays: [...user.clearedDays, today], xp: user.xp + 50 });
        if (user.settings.celebrate) get().showToast('Day cleared', 'Everything on today’s plan is done.');
      }
    },

    startFocus: (picks, end, newIds) => {
      get().saveUser({ focus: { start: Date.now(), end, picks, newIds } });
      set({ focusSummary: null });
    },
    focusAddNew: title => {
      const today = get().today;
      const t: Task = { id: uuid(), title, course: 'Personal', source: 'Manual', due: today, dueTime: null, sched: today, orig: today, slips: 0, done: false, doneOn: null, exam: false, ideal: false, slipLog: [], multi: false, start: null, end: null, stage: 'Not started', cols: null, notes: '', remind: '6:00 PM (default)', externalId: null, link: null, dueChanged: null, archived: false, deletedAt: null, log: ['Added in Focus · ' + md(today)], createdAt: new Date().toISOString() };
      set(s => ({ tasks: [...s.tasks, t] }));
      const ins = () => supabase.from('tasks').insert(taskToRow(t)).then(({ error }) => {
        if (missingCol(error)) ins(); else if (error) fail('new task', error);
      });
      ins();
      return t.id;
    },
    endFocus: () => {
      const f = get().user.focus; if (!f) return;
      const picked = f.picks.map(id => get().tasks.find(t => t.id === id)).filter(Boolean) as Task[];
      const done = picked.filter(t => t.done).length;
      const e = Date.now() - f.start; const h = Math.floor(e / 3600000), m = Math.max(1, Math.round((e % 3600000) / 60000));
      set({ focusSummary: { done, n: picked.length, time: (h ? h + 'h ' : '') + m + 'm', xp: 0 } });
      get().saveUser({ focus: null });
    },
    clearFocusSummary: () => set({ focusSummary: null }),

    pwRecovery: false,
    syncNow: async silent => {
      if (get().syncing) return;
      set({ syncing: true });
      try {
        const { data, error } = await supabase.functions.invoke('sync-feed', { body: {} });
        if (error) {
          let msg = error.message;
          try {
            const b = await (error as { context?: Response }).context?.json(); if (b?.error) msg = b.error;
            if (b?.code === 'canvas_token_invalid') set(s => ({ user: { ...s.user, tokenStatus: 'invalid' } }));
          } catch { /* keep generic */ }
          throw new Error(msg);
        }
        if (data?.error) throw new Error(data.error);
        const us = await supabase.from('user_state').select('last_sync, canvas_token_expires_at, canvas_token_status').maybeSingle();
        const [tr, sr] = await Promise.all([supabase.from('tasks').select('*').is('deleted_at', null), supabase.from('subtasks').select('*')]);
        if (tr.data) set({ tasks: tr.data.map(rowToTask), subs: (sr.data || []).map(rowToSub) });
        set(s => ({ user: { ...s.user, lastSync: us.data?.last_sync ? new Date(us.data.last_sync).getTime() : Date.now(),
          tokenExpiresAt: us.data?.canvas_token_expires_at ?? s.user.tokenExpiresAt, tokenStatus: us.data?.canvas_token_status ?? s.user.tokenStatus } }));
        get().sweepStale();
        if (!silent) get().showToast('Synced', [`${data.new ?? 0} new · ${data.updated ?? 0} checked${data.marked_done ? ` · ${data.marked_done} marked done` : ''} · ${data.archived ?? 0} archived`, ...(data.notes || [])].join('\n'));
      } catch (e: any) {
        if (!silent) get().showToast('Sync failed', e?.message || 'Unknown error', false);
      } finally { set({ syncing: false }); }
    },
  };
});

export const fmtMins = fmtDur;
export { DEFCOLS };
