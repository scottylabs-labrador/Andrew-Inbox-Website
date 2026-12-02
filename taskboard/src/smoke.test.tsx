// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';

// Chainable no-op Supabase stub: every call resolves { data:null, error:null }.
vi.mock('./lib/supabase', () => {
  const chain: unknown = new Proxy(function () { /* */ }, {
    get: (_t, p) => (p === 'then' ? (res: (v: unknown) => void) => res({ data: null, error: null }) : chain),
    apply: () => chain,
  });
  return { supabase: chain };
});

import { useStore } from './store';
import { todayNum } from './lib/dates';
import type { Task, Sub } from './types';
import Home from './views/Home';
import Today from './views/Today';
import Focus from './views/Focus';
import CalendarView from './views/Calendar';
import Progress from './views/Progress';
import SettingsView from './views/Settings';
import Project from './views/Project';
import Sidebar from './components/Sidebar';
import TaskPanel from './components/TaskPanel';
import QuickAdd from './components/QuickAdd';
import DateTime from './components/DateTime';
import DeleteDialog from './components/DeleteDialog';

const T0 = todayNum();
let n = 0;
const mk = (o: Partial<Task>): Task => ({
  id: 't' + ++n, title: 'Task ' + n, course: '15-122', source: 'Canvas', due: T0, dueTime: null, sched: T0, orig: T0, slips: 0, done: false, doneOn: null,
  exam: false, ideal: false, slipLog: [], multi: false, start: null, end: null, stage: 'Not started', cols: null, notes: '', remind: '6:00 PM (default)', externalId: null, link: null,
  dueChanged: null, archived: false, deletedAt: null, log: ['Created'], createdAt: new Date(2026, 0, 1, 0, n).toISOString(), ...o,
});
const proj = mk({ id: 'proj', title: 'Term Project', multi: true, start: T0 - 1, end: T0 + 3, due: T0 + 3, sched: T0 - 1, stage: 'In progress', course: '67-262' });
const subs: Sub[] = [
  { id: 's1', taskId: 'proj', t: 'Read spec', day: T0 - 1, state: 'done', pos: 0 },
  { id: 's2', taskId: 'proj', t: 'Write queries', day: T0, state: 'doing', pos: 1 },
  { id: 's3', taskId: 'proj', t: 'Report', day: T0 + 2, state: 'todo', pos: 2 },
];

beforeAll(() => {
  window.HTMLElement.prototype.scrollTo = () => { /* jsdom */ };
  useStore.setState({
    ready: true, userId: 'u', email: 'a@b.c', today: T0, now: Date.now(),
    courses: [{ id: 'c1', num: '15-122', name: 'Imperative', hue: 300, archived: false }, { id: 'c2', num: '67-262', name: 'DB', hue: 5, archived: false }],
    tasks: [
      mk({ title: 'Exam 2', exam: true, due: T0 + 1, sched: T0 }), mk({ title: 'Overdue HW', due: T0 - 2, sched: T0 - 2 }),
      mk({ title: 'Due today', due: T0 }), mk({ title: 'Planned', due: T0 + 4, sched: T0 }), mk({ title: 'Slipped one', slips: 2, orig: T0 - 1, sched: T0 + 1, due: T0 + 5 }),
      mk({ title: 'Finished', done: true, doneOn: T0, due: T0 }), mk({ title: 'Changed', dueChanged: 'Moved from Fri to Sat', due: T0 + 2, sched: T0 + 2 }), proj,
    ],
    subs,
  });
});

const text = () => document.body.textContent || '';

describe('views render with real data', () => {
  it('Home: today ring, par tiles, wall and score chart', () => { render(<Home />); const t = text(); expect(t).toContain('Par streak'); expect(t).toContain('tasks completed in the past year'); expect(t).toContain('Daily score'); expect(t).toContain('This week'); cleanup(); });
  it('Today: exams are a heads-up banner, not a task row; done item stays in place', () => {
    const { container } = render(<Today />);
    const t = container.textContent!;
    expect(t).toContain('Exam tomorrow');                                   // heads-up for "Exam 2" due T0+1
    expect(container.querySelectorAll('[aria-label="Mark done"], [aria-label="Mark not done"]').length).toBeGreaterThan(0);
    const rowTitles = [...container.querySelectorAll('div[style*="font-size: 15px"]')].map(e => e.textContent);
    expect(rowTitles).not.toContain('Exam 2');                              // not in the checklist
    expect(t).toContain('Finished'); expect(t).toContain('Term Project');
    cleanup();
  });
  it('Today: checking marks done without reordering', () => {
    const { container } = render(<Today />);
    const order = () => [...container.querySelectorAll('div[style*="font-size: 15px"]')].map(e => e.textContent).filter(Boolean);
    const before = order();
    act(() => { fireEvent.click(screen.getAllByLabelText('Mark done').at(-1)!); });
    expect(order()).toEqual(before); cleanup();
  });
  it('Calendar week/N-days/month', () => {
    render(<CalendarView />); expect(text()).toContain('Term Project');
    fireEvent.click(screen.getByText('3 Days')); fireEvent.click(screen.getByRole('option', { name: '5' })); expect(text()).toContain('5 Days');
    fireEvent.click(screen.getByText('Month')); expect(text()).toContain('MON'); cleanup();
  });
  it('Progress', () => { render(<Progress />); expect(text()).toContain('overdue'); expect(text()).toContain('Needs attention'); expect(text()).toContain('Overdue HW'); cleanup(); });
  it('Settings', () => { render(<SettingsView />); expect(text()).toContain('COURSES'); cleanup(); });
  it('Project board shows weighted progress (1 done + 1 in progress of 3 = 1.35/3)', () => {
    useStore.setState({ view: 'task', taskId: 'proj', back: 'calendar' }); render(<Project />);
    expect(text()).toContain('1.35/3'); expect(text()).toContain('+ Add column'); cleanup();
  });
  it('Focus setup renders wheel and accepts a new task', () => {
    render(<Focus />); expect(text()).toContain('Fresh start.');
    const inp = screen.getByPlaceholderText('Type a task and press Enter…'); fireEvent.change(inp, { target: { value: 'Brand new thing' } });
    fireEvent.keyDown(inp, { key: 'Enter' }); expect(text()).toContain('Start · 1 task'); cleanup();
  });
  it('Sidebar + Panel + QuickAdd', () => {
    useStore.setState({ panelId: useStore.getState().tasks[0].id }); useStore.getState().openQuick();
    render(<><Sidebar /><TaskPanel /><QuickAdd /></>);
    expect(text()).toContain('Add task'); expect(text()).toContain('HISTORY'); expect(text()).toContain('Repeat');
    const q = screen.getByPlaceholderText('Read chapter 4 tomorrow 5pm 70-340'); fireEvent.change(q, { target: { value: 'Read ch 4 tomorrow 5pm 70-340' } });
    expect(text()).toContain('5:00 PM'); expect(text()).toContain('70-340'); cleanup();
  });
});

describe('store actions', () => {
  it('moving a task forward increments slips; toggle awards xp', () => {
    const s = useStore.getState(); const t = s.tasks.find(x => x.title === 'Due today')!;
    s.moveTo(t.id, T0 + 1); const m = useStore.getState().tasks.find(x => x.id === t.id)!; expect(m.slips).toBe(1); expect(m.sched).toBe(T0 + 1);
    expect(useStore.getState().toast?.action).toBe('Not a slip'); useStore.getState().undo();
    const f = useStore.getState().tasks.find(x => x.id === t.id)!; expect(f.slips).toBe(0); expect(f.sched).toBe(T0 + 1); expect(f.orig).toBe(T0 + 1);
    const xp0 = useStore.getState().user.xp; useStore.getState().toggle(t.id); expect(useStore.getState().user.xp).toBe(xp0 + 10);
  });
  it('delete + undo restores task', () => {
    const s = useStore.getState(); const t = s.tasks.find(x => x.title === 'Planned')!; s.deleteMany([t.id]);
    expect(useStore.getState().tasks.some(x => x.id === t.id)).toBe(false); useStore.getState().undo();
    expect(useStore.getState().tasks.some(x => x.id === t.id)).toBe(true);
  });
  it('quick add creates recurring weekdays and multi-day', () => {
    const before = useStore.getState().tasks.length;
    useStore.getState().createTasks(['Gym today'], { multi: false, repeat: 'Weekdays', days: [], until: false, day: null, course: null });
    expect(useStore.getState().tasks.length).toBeGreaterThan(before + 10);
    const labels = useStore.getState().createTasks(['Big project fri'], { multi: true, repeat: 'None', days: [], until: true, day: null, course: null });
    expect(labels.length).toBe(1); expect(useStore.getState().tasks.some(t => t.title === 'Big project' && t.multi)).toBe(true);
  });
  it('subtask drag to Done column completes project when all done', () => {
    const s = useStore.getState(); s.setSubState('s2', 'done'); s.setSubState('s3', 'done');
    expect(useStore.getState().tasks.find(t => t.id === 'proj')!.stage).toBe('Done');
  });
});

describe('course, due date, time, delete', () => {
  it('quick add: picking a course and a due date/time creates the task that way', () => {
    useStore.getState().openQuick();
    render(<QuickAdd />);
    fireEvent.click(screen.getAllByText('67-262').find(e => e.closest('button'))!);           // choose course chip
    fireEvent.click(screen.getByRole('button', { name: /Today/ }));                          // open Due editor
    fireEvent.click(screen.getByText('Tomorrow'));                                              // quick date chip
    fireEvent.click(screen.getByText(/Add a time/));                                            // time is optional, opt in
    fireEvent.click(screen.getByText('5:00 PM'));
    const inp = screen.getByPlaceholderText('Read chapter 4 tomorrow 5pm 70-340');
    fireEvent.change(inp, { target: { value: 'Picker task' } }); fireEvent.keyDown(inp, { key: 'Enter' });
    const t = useStore.getState().tasks.find(x => x.title === 'Picker task')!;
    expect(t.course).toBe('67-262'); expect(t.due).toBe(T0 + 1); expect(t.dueTime).toBe('5:00 PM');
    cleanup();
  });
  it('no time unless chosen; Personal only as default', () => {
    useStore.getState().createTasks(['Plain thing'], { multi: false, repeat: 'None', days: [], until: false, day: null, course: null });
    const t = useStore.getState().tasks.find(x => x.title === 'Plain thing')!;
    expect(t.dueTime).toBeNull(); expect(t.course).toBe('Personal');
  });
  it('DateTime: choose a day from the grid, add then clear a time', () => {
    const onDay = vi.fn(), onTime = vi.fn();
    render(<DateTime day={T0} time={null} today={T0} onDay={onDay} onTime={onTime} />);
    fireEvent.click(screen.getByText('In a week')); expect(onDay).toHaveBeenCalledWith(T0 + 7);
    fireEvent.click(screen.getByText(/Add a time/)); fireEvent.click(screen.getByText('9:00 AM')); expect(onTime).toHaveBeenCalledWith('9:00 AM');
    const c = screen.getByLabelText('Custom time'); fireEvent.change(c, { target: { value: '4:30pm' } }); fireEvent.keyDown(c, { key: 'Enter' });
    expect(onTime).toHaveBeenLastCalledWith('4:30 PM'); cleanup();
  });
  it('setDue / setCourseOf update the task', () => {
    const t = useStore.getState().tasks.find(x => x.title === 'Plain thing')!;
    useStore.getState().setDue(t.id, T0 + 9, '8:00 PM'); useStore.getState().setCourseOf(t.id, '15-122');
    const u = useStore.getState().tasks.find(x => x.id === t.id)!; expect(u).toMatchObject({ due: T0 + 9, dueTime: '8:00 PM', course: '15-122' });
  });
  it('delete is available from week calendar cards', () => {
    render(<CalendarView />); const before = useStore.getState().tasks.length;
    fireEvent.click(screen.getAllByLabelText('Delete task')[0]); expect(useStore.getState().tasks.length).toBe(before - 1); cleanup();
  });
  it('recurring delete asks: this one / following / all', () => {
    useStore.getState().createTasks(['Gym'], { multi: false, repeat: 'Daily', days: [], until: false, day: T0 + 40, course: null });
    const gym = () => useStore.getState().tasks.filter(x => x.title === 'Gym' && !x.deletedAt);
    const n = gym().length; expect(n).toBeGreaterThan(20);
    const third = gym()[2];
    useStore.getState().requestDelete(third.id); expect(useStore.getState().deletePrompt).toBe(third.id);
    render(<DeleteDialog />); expect(document.body.textContent).toContain('This and following');
    fireEvent.click(screen.getByText('This and following')); expect(gym().length).toBe(2);
    useStore.getState().requestDelete(gym()[0].id); cleanup(); render(<DeleteDialog />);
    fireEvent.click(screen.getByText('Entire series')); expect(gym().length).toBe(0);
    useStore.getState().undo(); expect(gym().length).toBe(2); cleanup();
  });
  it('deleting a one-off task needs no prompt and is undoable', () => {
    const t = useStore.getState().tasks.find(x => x.title === 'Plain thing')!;
    useStore.getState().requestDelete(t.id); expect(useStore.getState().deletePrompt).toBeNull();
    expect(useStore.getState().tasks.some(x => x.id === t.id)).toBe(false);
  });
});

describe('exams and stale overdue clean-up', () => {
  it('exam is not counted as a today task or as overdue once passed', async () => {
    const { todayCalc, isOverdue } = await import('./lib/logic');
    const st = useStore.getState();
    const tc = todayCalc(st.tasks, st.subs, T0);
    expect([...tc.overdue, ...tc.due, ...tc.sch].some(t => t.exam)).toBe(false);
    const pastExam = mk({ title: 'Old exam', exam: true, due: T0 - 3, sched: T0 - 3 });
    expect(isOverdue(pastExam, T0)).toBe(false);
  });
  it('upcoming exams: soonest first, no past/done ones', async () => {
    const { upcomingExams } = await import('./lib/logic');
    const list = [mk({ title: 'Later', exam: true, due: T0 + 9 }), mk({ title: 'Soon', exam: true, due: T0 + 2 }), mk({ title: 'Gone', exam: true, due: T0 - 1 }), mk({ title: 'Finished', exam: true, done: true, due: T0 + 1 })];
    expect(upcomingExams(list, T0).map(t => t.title)).toEqual(['Soon', 'Later']);
  });
  it('sweepStale deletes unfinished tasks overdue > 14 days, keeps the rest, and is undoable', () => {
    const old = mk({ title: 'Ancient HW', due: T0 - 20, sched: T0 - 20 });
    const edge = mk({ title: 'Two weeks flat', due: T0 - 14, sched: T0 - 14 });
    const oldDone = mk({ title: 'Old but done', due: T0 - 30, done: true, doneOn: T0 - 29 });
    const oldProj = mk({ title: 'Old project', multi: true, start: T0 - 40, end: T0 - 30, due: T0 - 30, stage: 'In progress' });
    useStore.setState(s => ({ tasks: [...s.tasks, old, edge, oldDone, oldProj] }));
    useStore.getState().sweepStale();
    const has = (t: { id: string }) => useStore.getState().tasks.some(x => x.id === t.id);
    expect(has(old)).toBe(false); expect(has(edge)).toBe(true); expect(has(oldDone)).toBe(true); expect(has(oldProj)).toBe(true);
    expect(useStore.getState().toast?.t).toContain('Cleared 1 stale overdue task');
    useStore.getState().undo(); expect(has(old)).toBe(true);
  });
  it('threshold is configurable; 0 turns it off', () => {
    const old = mk({ title: 'Ancient 2', due: T0 - 20, sched: T0 - 20 });
    useStore.setState(s => ({ tasks: [...s.tasks, old] }));
    useStore.getState().saveSettings({ staleDays: 0 }); useStore.getState().sweepStale();
    expect(useStore.getState().tasks.some(x => x.id === old.id)).toBe(true);
    useStore.getState().saveSettings({ staleDays: 7 }); useStore.getState().sweepStale();
    expect(useStore.getState().tasks.some(x => x.id === old.id)).toBe(false);
  });
});

describe('exam switch + today highlight', () => {
  it('Quick Add: Exam switch creates an exam without typing the word', () => {
    useStore.getState().openQuick(); render(<QuickAdd />);
    fireEvent.click(screen.getByText('Exam').closest('div[style*="cursor: pointer"]')!);
    expect(document.body.textContent).toContain('Flag');
    const inp = screen.getByPlaceholderText('Read chapter 4 tomorrow 5pm 70-340');
    fireEvent.change(inp, { target: { value: 'Organic chem tomorrow' } }); fireEvent.keyDown(inp, { key: 'Enter' });
    const t = useStore.getState().tasks.find(x => x.title === 'Organic chem')!;
    expect(t.exam).toBe(true); expect(t.due).toBe(T0 + 1); cleanup();
  });
  it('Calendar marks today with a TODAY badge in week, month and N-day views', () => {
    render(<CalendarView />); expect(document.body.textContent).toContain('TODAY');
    fireEvent.click(screen.getByText('Month')); expect(document.body.textContent).toContain('TODAY');
    fireEvent.click(screen.getByRole('button', { name: /^\d Days?/ })); fireEvent.click(screen.getByRole('option', { name: '1' })); expect(document.body.textContent).toContain('TODAY'); cleanup();
  });
});


describe('imported tasks are editable', () => {
  it('rename changes the title of an imported task and logs it', () => {
    const t = useStore.getState().tasks[0];
    useStore.setState(s => ({ tasks: s.tasks.map(x => x.id === t.id ? { ...x, source: 'Gradescope', externalId: 'gradescope-1-2' } : x) }));
    useStore.getState().rename(t.id, '  My own name  ');
    const after = useStore.getState().tasks.find(x => x.id === t.id)!;
    expect(after.title).toBe('My own name'); expect(after.log.at(-1)).toMatch(/^Renamed from/);
    useStore.getState().rename(t.id, '   ');
    expect(useStore.getState().tasks.find(x => x.id === t.id)!.title).toBe('My own name');
  });
});

describe('multi-day start and end', () => {
  it('createTasks uses the picked start and end', () => {
    const today = useStore.getState().today;
    useStore.getState().createTasks(['Essay draft'], { multi: true, repeat: 'None', days: [], until: false, day: null, course: null, startDay: today + 2, dueDay: today + 9 });
    const t = useStore.getState().tasks.find(x => x.title === 'Essay draft')!;
    expect([t.multi, t.start, t.end, t.due, t.sched]).toEqual([true, today + 2, today + 9, today + 9, today + 2]);
  });
  it('defaults to today → +3, and never ends before it starts', () => {
    const today = useStore.getState().today;
    useStore.getState().createTasks(['Proj A'], { multi: true, repeat: 'None', days: [], until: false, day: null, course: null });
    useStore.getState().createTasks(['Proj B'], { multi: true, repeat: 'None', days: [], until: false, day: null, course: null, startDay: today + 5, dueDay: today + 1 });
    const a = useStore.getState().tasks.find(x => x.title === 'Proj A')!, b = useStore.getState().tasks.find(x => x.title === 'Proj B')!;
    expect([a.start, a.end]).toEqual([today, today + 3]);
    expect([b.start, b.end]).toEqual([today + 5, today + 5]);
  });
  it('quick add shows Start and End pickers when Multi-day is chosen', async () => {
    const { render, screen, fireEvent } = await import('@testing-library/react');
    const QuickAdd = (await import('./components/QuickAdd')).default;
    useStore.getState().openQuick();
    render(<QuickAdd />);
    expect(screen.queryByText('Start')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Multi-day' }));
    expect(screen.getByText('Start')).toBeTruthy(); expect(screen.getByText('End (due)')).toBeTruthy();
    expect(screen.queryByText('Repeat')).toBeNull();
  });
});
