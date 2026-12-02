import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { useStore } from '../store';
import type { Task } from '../types';
import { completionCounts, isDone, isOverdue, parStreak, scoreSeries, splitQuick, statusOf, todayCalc } from './logic';

export const ACC = 'oklch(0.47 0.17 25)', CORAL = 'oklch(0.72 0.15 30)', GREEN = 'oklch(0.72 0.15 150)', AMBER = 'oklch(0.8 0.14 75)', BLUE = 'oklch(0.72 0.14 240)', PURPLE = 'oklch(0.7 0.16 300)', RED = 'oklch(0.66 0.19 25)';
export const HUES = [300, 5, 90, 55, 150, 235, 195, 330];

export function useCourseColor() {
  const courses = useStore(s => s.courses);
  return (num: string) => { const c = courses.find(x => x.num === num); return c ? `oklch(0.7 0.14 ${c.hue})` : '#7d7d87'; };
}
/** Colors for a project's pace: green when fine, loud red when behind. */
export function paceStyle(state: 'done' | 'ahead' | 'ok' | 'behind') {
  if (state === 'behind') return { color: RED, icon: '!', bg: 'oklch(0.66 0.19 25 / .16)', border: 'oklch(0.66 0.19 25 / .6)', glow: 'oklch(0.66 0.19 25 / .25)' };
  if (state === 'ahead') return { color: BLUE, icon: '↑', bg: 'oklch(0.72 0.14 240 / .13)', border: 'oklch(0.72 0.14 240 / .5)', glow: 'oklch(0.72 0.14 240 / .2)' };
  return { color: GREEN, icon: '✓', bg: 'oklch(0.72 0.15 150 / .13)', border: 'oklch(0.72 0.15 150 / .5)', glow: 'oklch(0.72 0.15 150 / .2)' };
}
/** Dot color for a project column. */
export function colorOfCol(id: string, index: number) {
  return id === 'done' ? GREEN : index === 0 ? '#6d6d77' : `oklch(0.74 0.13 ${[235, 75, 300, 195, 330][(index - 1) % 5]})`;
}
export function useCourseHue() {
  const courses = useStore(s => s.courses);
  return (num: string) => courses.find(x => x.num === num)?.hue ?? null;
}

/** Shared derived stats (streak, level, counts, today). */
export function useStats() {
  const tasks = useStore(s => s.tasks), subs = useStore(s => s.subs), user = useStore(s => s.user), today = useStore(s => s.today);
  return useMemo(() => {
    const counts = completionCounts(tasks);
    // daily scores since you started (up to a year back): drive the par streak and Home
    const series = scoreSeries(tasks, subs, Math.max(user.startedOn, today - 370), today);
    const { streak, best } = parStreak(series, user.settings.par, user.freezes);
    const tc = todayCalc(tasks, subs, today);
    return { counts, series, streak, best, tc, left: tc.total - tc.doneCount };
  }, [tasks, subs, user, today]);
}

export interface Look {
  done: boolean; edge: string; cardBg: string; cardBorder: string; rowBg: string; rowBorder: string;
  titleColor: string; checkBg: string; checkBorder: string; checkMark: string; pulse: boolean; examOpen: boolean;
}
/** Visual state for a task: green when done (in place), deep red for exams, blue in progress, purple for ideal (nice-to-have). */
export function look(t: Task, color: string, justDone: string | null): Look {
  const done = isDone(t); const ex = !!t.exam && !done; const doing = !t.multi && !done && !ex && statusOf(t) === 'doing';
  const id = !done && !ex && !doing && !!t.ideal;
  return {
    done, examOpen: ex, pulse: done && justDone === t.id,
    edge: done ? GREEN : ex ? 'oklch(0.62 0.21 25)' : doing ? BLUE : id ? PURPLE : color,
    cardBg: done ? 'oklch(0.72 0.15 150 / .17)' : ex ? 'oklch(0.33 0.13 25)' : doing ? 'oklch(0.72 0.14 240 / .15)' : id ? 'oklch(0.7 0.16 300 / .14)' : '#1a1a1f',
    cardBorder: done ? 'oklch(0.72 0.15 150 / .5)' : ex ? 'oklch(0.55 0.19 25)' : doing ? 'oklch(0.72 0.14 240 / .5)' : id ? 'oklch(0.7 0.16 300 / .5)' : '#2a2a31',
    rowBg: done ? 'oklch(0.72 0.15 150 / .13)' : ex ? 'oklch(0.3 0.11 25)' : doing ? 'oklch(0.72 0.14 240 / .12)' : id ? 'oklch(0.7 0.16 300 / .11)' : '#121215',
    rowBorder: done ? 'oklch(0.72 0.15 150 / .35)' : ex ? 'oklch(0.5 0.17 25)' : doing ? 'oklch(0.72 0.14 240 / .4)' : id ? 'oklch(0.7 0.16 300 / .4)' : '#1e1e23',
    titleColor: done ? 'oklch(0.88 0.1 150)' : doing ? 'oklch(0.9 0.07 240)' : id ? 'oklch(0.9 0.07 300)' : '#ececef',
    checkBg: done ? GREEN : 'transparent', checkBorder: done ? GREEN : '#4a4a54', checkMark: done ? '✓' : '',
  };
}

export const GOLD = 'oklch(0.82 0.15 85)';
/** A task title; a leading "5 min:" is drawn in gold so quick wins stand out. */
export function TaskTitle({ title, done }: { title: string; done?: boolean }) {
  const q = splitQuick(title);
  if (!q.quick) return <>{title}</>;
  return <><span style={{ color: done ? 'inherit' : GOLD, fontWeight: 800 }}>{q.prefix}</span>{' '}{q.rest}</>;
}

export function Check({ done, size = 20, radius = 6, border = 1.5, onClick, pulse, font }: {
  done: boolean; size?: number; radius?: number; border?: number; onClick?: (e: React.MouseEvent) => void; pulse?: boolean; font?: number;
}) {
  return (
    <button onClick={e => { e.stopPropagation(); onClick?.(e); }} aria-label={done ? 'Mark not done' : 'Mark done'}
      style={{ flexShrink: 0, width: size, height: size, borderRadius: radius, border: `${border}px solid ${done ? GREEN : '#4a4a54'}`, background: done ? GREEN : 'transparent', color: '#0c0c0e', fontSize: font ?? size * 0.6, fontWeight: 700, display: 'grid', placeItems: 'center', padding: 0, animation: pulse ? 'pop .4s cubic-bezier(.3,1.6,.5,1)' : 'none', transition: 'background .15s,border-color .15s' }}>
      {done ? '✓' : ''}
    </button>
  );
}

export function DelBtn({ id, size = 24 }: { id: string; size?: number }) {
  return (
    <button className="ghost del" title="Delete task" aria-label="Delete task"
      onClick={e => { e.stopPropagation(); useStore.getState().requestDelete(id); }}
      onMouseDown={e => e.stopPropagation()} draggable={false}
      style={{ flexShrink: 0, width: size, height: size, fontSize: size * 0.62, lineHeight: 1, padding: 0, color: '#55555e' }}>×</button>
  );
}

export function Toggle({ on, onClick }: { on: boolean; onClick?: () => void }) {
  return (
    <div onClick={onClick} role="switch" aria-checked={on} style={{ width: 36, height: 20, borderRadius: 20, background: on ? ACC : '#2a2a31', position: 'relative', transition: 'background .2s', flexShrink: 0, cursor: 'pointer' }}>
      <div style={{ position: 'absolute', top: 2, left: on ? 18 : 2, width: 16, height: 16, borderRadius: '50%', background: '#fff', transition: 'left .2s' }} />
    </div>
  );
}

export function Seg<T extends string>({ items, value, onChange, small }: { items: [T, string][]; value: T; onChange: (v: T) => void; small?: boolean }) {
  return (
    <div className="seg" style={small ? { padding: 2, borderRadius: 8 } : undefined}>
      {items.map(([v, l]) => (
        <button key={v} onClick={() => onChange(v)} style={{ background: v === value ? ACC : 'transparent', color: v === value ? '#fff' : '#a9a9b3', padding: small ? '5px 11px' : undefined, fontSize: small ? 12.5 : undefined }}>{l}</button>
      ))}
    </div>
  );
}

export function Flags({ t, today }: { t: Task; today: number }) {
  const done = isDone(t);
  return (
    <>
      {t.exam && !done && <span className="flag flag-ex">EXAM</span>}
      {isOverdue(t, today) && <span className="flag flag-od">Overdue</span>}
      {!done && !t.multi && statusOf(t) === 'doing' && <span className="flag flag-ip">In progress</span>}
      {!done && t.ideal && <span className="flag flag-id">Ideal</span>}
      {!done && t.slips > 0 && <span className="flag flag-sl">Slipped ×{t.slips}</span>}
      {!!t.dueChanged && !done && <span className="flag flag-dc">Due changed</span>}
    </>
  );
}

export function Page({ children, max = 1120, pad = '28px 28px 64px', gap = 18, label }: { children: ReactNode; max?: number; pad?: string; gap?: number; label?: string }) {
  return <div data-screen-label={label} style={{ maxWidth: max, margin: '0 auto', padding: pad, display: 'flex', flexDirection: 'column', gap }}>{children}</div>;
}
export function Stat({ label, value, sub, color, big = 28 }: { label: string; value: ReactNode; sub?: ReactNode; color?: string; big?: number }) {
  return (
    <div className="card" style={{ padding: 16 }}>
      <div style={{ fontSize: 12, color: '#8d8d97' }}>{label}</div>
      <div style={{ fontSize: big, fontWeight: 700, letterSpacing: '-0.03em', marginTop: 4, color }}>{value}</div>
      {sub && <div style={{ fontSize: 12, color: '#8d8d97' }}>{sub}</div>}
    </div>
  );
}
