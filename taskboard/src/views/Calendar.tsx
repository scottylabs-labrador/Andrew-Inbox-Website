import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { useStore } from '../store';
import { ACC, AMBER, Check, CORAL, GREEN, RED, paceStyle, DelBtn, Flags, TaskTitle, look, useCourseColor, useCourseHue } from '../lib/ui';
import { DOW, FULLM, FULLWD, dayOfMonth, fromYMD, md, monthOf, relTo, wday, weekStart, yearOf, toUTC } from '../lib/dates';
import { isDone, isOverdue, paceOf, progressLabel, rank } from '../lib/logic';
import type { Task } from '../types';

type Drag = { id: string; mode: 'move' | 'extend' } | null;
let drag: Drag = null;

/** "N days" picker: a themed popover (no native select) offering 1–9 days. */
function DaysMenu({ n, active, onPick }: { n: number; active: boolean; onPick: (n: number) => void }) {
  const [open, setOpen] = useState(false); const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, [open]);
  return (
    <div ref={root} style={{ position: 'relative' }}>
      <button onClick={() => setOpen(o => !o)} aria-haspopup="listbox" aria-expanded={open} style={{ background: active ? ACC : 'transparent', color: active ? '#fff' : '#a9a9b3', display: 'flex', alignItems: 'center', gap: 6 }}>
        {n} {n === 1 ? 'Day' : 'Days'}<span style={{ fontSize: 9, opacity: .7, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>▼</span>
      </button>
      {open && (
        <div role="listbox" aria-label="Days to show" style={{ position: 'absolute', top: 'calc(100% + 8px)', right: 0, zIndex: 30, background: '#101013', border: '1px solid #26262c', borderRadius: 12, padding: 8, boxShadow: '0 12px 32px rgba(0,0,0,.5)', display: 'grid', gridTemplateColumns: 'repeat(3,44px)', gap: 4 }}>
          {Array.from({ length: 9 }, (_, i) => i + 1).map(v => (
            <button key={v} role="option" aria-selected={active && v === n} onClick={() => { onPick(v); setOpen(false); }}
              style={{ height: 38, borderRadius: 8, border: '1px solid transparent', background: active && v === n ? ACC : 'transparent', color: active && v === n ? '#fff' : '#ececef', fontSize: 14, fontWeight: 600, padding: 0 }}>{v}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function CalendarView() {
  const today = useStore(s => s.today), tasksAll = useStore(s => s.tasks), subs = useStore(s => s.subs), justDone = useStore(s => s.justDone);
  const planning = useStore(s => s.planning);
  const col = useCourseColor(), hue = useCourseHue(); const st = useStore.getState;
  const [mode, setMode] = useState<'days' | 'week' | 'month'>('week'), [nDays, setNDays] = useState(3);
  const [weekOff, setWeekOff] = useState(0), [monthOff, setMonthOff] = useState(0), [tri, setTri] = useState(today);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      const tag = ((e.target as HTMLElement)?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      const s = useStore.getState(); if (s.quick.open || s.panelId) return;
      e.preventDefault();
      const n = e.key === 'ArrowRight' ? 1 : -1;
      if (mode === 'week') setWeekOff(w => w + n); else if (mode === 'days') setTri(x => x + n * nDays); else setMonthOff(m => m + n);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, nDays]);

  // two-finger horizontal trackpad swipe = same as the arrow keys (one step per gesture)
  useEffect(() => {
    let acc = 0, lock = 0, idle: ReturnType<typeof setTimeout> | undefined;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || e.ctrlKey) return; // vertical scroll / pinch: leave alone
      const s = useStore.getState(); if (s.quick.open || s.panelId) return;
      const el = e.target as HTMLElement | null; if (el?.closest?.('.cal-week')?.parentElement && (el.closest('.cal-week')!.parentElement!.scrollWidth > el.closest('.cal-week')!.parentElement!.clientWidth + 1)) return; // real overflow: let it scroll natively
      e.preventDefault();
      clearTimeout(idle); idle = setTimeout(() => { acc = 0; }, 160);
      if (Date.now() < lock) return;
      acc += e.deltaX;
      if (Math.abs(acc) < 50) return;
      const n = acc > 0 ? 1 : -1; acc = 0; lock = Date.now() + 450;
      if (mode === 'week') setWeekOff(w => w + n); else if (mode === 'days') setTri(x => x + n * nDays); else setMonthOff(m => m + n);
    };
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => { window.removeEventListener('wheel', onWheel); clearTimeout(idle); };
  }, [mode, nDays]);

  const courses = useStore(s => s.courses);
  const [picked, setPicked] = useState<string[]>([]); // empty = all classes
  const [filterOpen, setFilterOpen] = useState(false);
  useEffect(() => { st().setCalFilter(picked); return () => st().setCalFilter([]); }, [picked]); // eslint-disable-line react-hooks/exhaustive-deps
  const classes = [...courses.map(c => c.num), 'Personal'].filter(n => tasksAll.some(t => !t.archived && t.course === n));
  const tasks = tasksAll.filter(t => !t.archived && (!picked.length || picked.includes(t.course)));
  const simple = tasks.filter(t => !t.multi), multis = tasks.filter(t => t.multi);
  const span = mode === 'days' ? nDays : 7;
  const ws = mode === 'days' ? tri : weekStart(today) + weekOff * 7;
  const colStyle = (d: number) => (d === today ? { bg: 'oklch(0.235 0.05 30)', border: 'oklch(0.66 0.16 30)' } : { bg: '#111114', border: '#1d1d22' });
  const dropOn = (d: number) => ({
    onDragOver: (e: React.DragEvent) => e.preventDefault(),
    onDrop: (e: React.DragEvent) => { e.preventDefault(); const g = drag; drag = null; if (!g) return; if (g.mode === 'move') st().moveTo(g.id, d); else st().extend(g.id, d); },
  });

  const bar = (t: Task, wStart: number, n = 7) => {
    const p = progressLabel(t, subs.filter(s => s.taskId === t.id)); const h = hue(t.course);
    const spanLen = Math.min(t.end!, wStart + n - 1) - Math.max(t.start!, wStart);
    const done = isDone(t); const pace = paceOf(t, subs.filter(s => s.taskId === t.id), today); const ps = paceStyle(pace.state); const behind = pace.state === 'behind';
    return { t, ...p, done, pace, ps, behind, color: done ? GREEN : behind ? RED : col(t.course), bg: done ? 'oklch(0.72 0.15 150 / .17)' : behind ? ps.bg : h == null ? '#1e1e23' : `oklch(0.7 0.14 ${h} / .13)`, border: done ? 'oklch(0.72 0.15 150 / .5)' : behind ? ps.border : h == null ? '#2e2e36' : `oklch(0.7 0.14 ${h} / .3)`,
      titleColor: done ? 'oklch(0.88 0.1 150)' : '#ececef', pulse: done && justDone === t.id,
      overdue: t.stage !== 'Done' && t.due < today, wide: spanLen >= 2, narrow: spanLen < 2,
      gc: `${Math.max(t.start!, wStart) - wStart + 1} / ${Math.min(t.end!, wStart + n - 1) - wStart + 2}` };
  };

  const card = (t: Task, size: 'sm' | 'lg') => {
    const l = look(t, col(t.course), justDone);
    const base: CSSProperties = { background: l.cardBg, border: `1px solid ${l.cardBorder}`, borderLeft: `3px solid ${l.edge}`, cursor: size === 'sm' ? 'grab' : 'pointer', transition: 'background .25s,border-color .25s', animation: l.pulse ? 'donePulse .6s ease-out' : 'none' };
    const handlers = { draggable: true, onDragStart: (e: React.DragEvent) => { drag = { id: t.id, mode: 'move' }; try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.id); } catch { /* noop */ } }, onClick: () => st().open(t.id) };
    if (size === 'sm') return (
      <div key={t.id} className="hov" {...handlers} style={{ ...base, borderRadius: 8, padding: '9px 10px 8px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
          <div style={{ marginTop: 1 }}><Check done={l.done} size={16} radius={5} pulse={l.pulse} font={11} onClick={() => st().toggle(t.id)} /></div>
          <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.3, color: l.titleColor, flex: 1, minWidth: 0 }}><TaskTitle title={t.title} done={l.done} /></div>
          <DelBtn id={t.id} size={20} />
        </div>
        {(t.exam || t.ideal || t.slips > 0 || isOverdue(t, today) || t.dueChanged) && !l.done && <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}><Flags t={t} today={today} /></div>}
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '2px 6px', fontSize: 11, color: '#8d8d97' }}><span className="mono">{t.course}</span><span>{t.dueTime ? t.dueTime : t.source}</span></div>
      </div>
    );
    return (
      <div key={t.id} className="hov" {...handlers} style={{ ...base, borderRadius: 10, padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 14 }}>
        <Check done={l.done} size={20} radius={6} pulse={l.pulse} font={13} onClick={() => st().toggle(t.id)} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: l.titleColor }}><TaskTitle title={t.title} done={l.done} /></div>
          <div style={{ display: 'flex', gap: 10, fontSize: 12, color: '#8d8d97', marginTop: 4, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="mono">{t.course}</span><span>{t.source}</span><span>Due {relTo(t.due, today)}{t.dueTime ? ' · ' + t.dueTime : ''}</span><Flags t={t} today={today} />
          </div>
        </div>
        <DelBtn id={t.id} size={26} />
      </div>
    );
  };

  const shift = (n: number) => (mode === 'week' ? setWeekOff(w => w + n) : mode === 'days' ? setTri(d => d + n * nDays) : setMonthOff(m => m + n));
  const mFirst = fromYMD(yearOf(today), monthOf(today) + monthOff, 1);
  const mLead = wday(mFirst); const mDim = new Date(Date.UTC(yearOf(mFirst), monthOf(mFirst) + 1, 0)).getUTCDate();
  const mStart = mFirst - mLead; const nCells = Math.ceil((mLead + mDim) / 7) * 7;

  const dueWeek = tasks.filter(t => t.due >= ws && t.due <= ws + span - 1), openWeek = dueWeek.filter(t => !isDone(t)).length;
  const title = mode === 'month' ? `${FULLM[monthOf(mFirst)]} ${yearOf(mFirst)}` : mode === 'days' && nDays === 1 ? `${FULLWD[wday(ws)]}, ${FULLM[monthOf(ws)]} ${dayOfMonth(ws)}` : `${md(ws)} – ${md(ws + span - 1)}`;
  const sub = mode === 'month' ? `${tasks.filter(t => monthOf(t.due) === monthOf(mFirst) && yearOf(t.due) === yearOf(mFirst)).length} due this month`
    : `${dueWeek.length} due ${mode === 'days' ? (nDays === 1 ? (ws === today ? 'today' : 'this day') : `in these ${nDays} days`) : 'this week'} · ${openWeek} open`;

  const weekBars = multis.filter(t => t.end! >= ws && t.start! <= ws + span - 1).sort((a, b) => a.start! - b.start!).map(t => bar(t, ws, span));
  const nb = weekBars.length;

  return (
    <div data-screen-label="Calendar" style={{ display: 'flex', flexDirection: 'column', minHeight: '100%', boxSizing: 'border-box', border: planning ? `3px solid ${AMBER}` : '3px solid transparent', boxShadow: planning ? `inset 0 0 40px oklch(0.8 0.14 75 / .12)` : 'none', transition: 'border-color .2s, box-shadow .2s' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, padding: '26px 28px 20px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            {['‹', '›'].map((a, i) => <button key={a} onClick={() => shift(i ? 1 : -1)} aria-label={i ? 'Next' : 'Previous'} className="btn" style={{ width: 32, height: 32, borderRadius: 8, background: '#151519', border: '1px solid #26262c', fontSize: 16, padding: 0 }}>{a}</button>)}
          </div>
          <div><div style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.025em', lineHeight: 1.1, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>{title}{mode === 'days' && nDays === 1 && ws === today && <span style={{ background: CORAL, color: '#1a0f0c', borderRadius: 6, padding: '3px 9px', fontSize: 12, fontWeight: 800, letterSpacing: '.08em' }}>TODAY</span>}</div><div style={{ fontSize: 13, color: '#8d8d97', marginTop: 3 }}>{sub}</div></div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <label title="While on, moving a task re-plans it and never counts as a slip" style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13, fontWeight: 600, padding: '6px 12px', borderRadius: 8, border: `1px solid ${planning ? AMBER : '#26262c'}`, background: planning ? 'oklch(0.8 0.14 75 / .14)' : '#151519', color: planning ? AMBER : '#c9c9d1', userSelect: 'none' }}>
            <input type="checkbox" checked={planning} onChange={e => st().setPlanning(e.target.checked)} style={{ accentColor: AMBER, width: 15, height: 15, margin: 0, cursor: 'pointer' }} />
            Planning mode{planning && <span style={{ fontWeight: 500, fontSize: 12, opacity: .85 }}> · moves won’t count as slips</span>}
          </label>
          {classes.length > 1 && <button className="btn" onClick={() => setFilterOpen(o => !o)} aria-expanded={filterOpen} title="Filter by class" style={{ background: picked.length ? 'oklch(0.7 0.14 285 / .18)' : '#151519', border: `1px solid ${picked.length ? ACC : '#26262c'}`, fontSize: 13, padding: '7px 12px' }}>Filter{picked.length ? ` · ${picked.length}` : ''}</button>}
          <button className="btn" onClick={() => { setWeekOff(0); setMonthOff(0); setTri(today); }} style={{ background: '#151519', border: '1px solid #26262c', fontSize: 13, padding: '7px 12px' }}>Today</button>
          <div className="seg">
            <button onClick={() => st().go('today')} title="Open today's view" style={{ background: 'transparent', color: '#a9a9b3' }}>Day</button>
            <DaysMenu n={nDays} active={mode === 'days'} onPick={v => { setNDays(v); setMode('days'); }} />
            <button onClick={() => setMode('week')} style={{ background: mode === 'week' ? ACC : 'transparent', color: mode === 'week' ? '#fff' : '#a9a9b3' }}>Week</button>
            <button onClick={() => setMode('month')} style={{ background: mode === 'month' ? ACC : 'transparent', color: mode === 'month' ? '#fff' : '#a9a9b3' }}>Month</button>
          </div>
        </div>
      </div>

      {classes.length > 1 && (filterOpen || picked.length > 0) && (
        <div role="group" aria-label="Filter by class" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', padding: '0 28px 16px' }}>
          <button onClick={() => setPicked([])} aria-pressed={!picked.length} style={{ borderRadius: 999, padding: '4px 12px', fontSize: 12.5, fontWeight: 600, border: `1px solid ${!picked.length ? ACC : '#2a2a31'}`, background: !picked.length ? ACC : '#18181c', color: !picked.length ? '#fff' : '#a9a9b3' }}>All classes</button>
          {classes.map(n => { const on = picked.includes(n); return (
            <button key={n} onClick={() => setPicked(on ? picked.filter(x => x !== n) : [...picked, n])} aria-pressed={on} className="mono"
              style={{ display: 'flex', alignItems: 'center', gap: 6, borderRadius: 999, padding: '4px 12px', fontSize: 12.5, fontWeight: 600, border: `1px solid ${on ? col(n) : '#2a2a31'}`, background: on ? 'rgba(255,255,255,.08)' : '#18181c', color: on ? '#fff' : '#a9a9b3' }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: col(n) }} />{n}
            </button>); })}
        </div>
      )}

      {(mode === 'week' || mode === 'days') && (
        <div style={{ padding: '0 28px 28px', flex: 1, display: 'flex', overflowX: 'auto' }}>
          <div className="cal-week" style={{ flex: 1, minWidth: mode === 'days' ? Math.max(200, nDays * 120) : 860, display: 'grid', gridTemplateColumns: `repeat(${span},minmax(0,1fr))`, gridTemplateRows: `auto ${'auto '.repeat(nb)}1fr`, columnGap: 8 }}>
            {Array.from({ length: span }, (_, i) => { const d = ws + i; const c = colStyle(d); return <div key={'bg' + i} {...dropOn(d)} style={{ gridColumn: i + 1, gridRow: '1 / -1', background: c.bg, border: `1px solid ${c.border}`, borderRadius: 12, boxShadow: d === today ? '0 0 0 1px oklch(0.66 0.16 30), 0 0 28px oklch(0.6 0.15 30 / .22)' : 'none' }} />; })}
            {Array.from({ length: span }, (_, i) => { const d = ws + i; return (
              <div key={'h' + i} {...dropOn(d)} style={{ gridColumn: i + 1, gridRow: 1, padding: '14px 14px 10px', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', position: 'relative' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, letterSpacing: '0.08em', color: d === today ? CORAL : '#6d6d77', fontWeight: 700 }}>{DOW[wday(d)]}{d === today && <span style={{ background: CORAL, color: '#1a0f0c', borderRadius: 4, padding: '1px 5px', fontSize: 9.5, letterSpacing: '.06em' }}>TODAY</span>}</div>
                  {d === today
                    ? <div style={{ marginTop: 2, width: 44, height: 44, borderRadius: '50%', background: CORAL, color: '#1a0f0c', display: 'grid', placeItems: 'center', fontSize: 24, fontWeight: 800, letterSpacing: '-0.03em' }}>{dayOfMonth(d)}</div>
                    : <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.15, color: '#ececef' }}>{dayOfMonth(d)}</div>}
                </div>
                <button className="ghost" onClick={() => st().openQuick(d)} title="Add task" style={{ width: 24, height: 24, fontSize: 15, lineHeight: 1 }}>+</button>
              </div>); })}
            {weekBars.map((b, j) => (
              <div key={b.t.id} className="hov" draggable onDragStart={e => { drag = { id: b.t.id, mode: 'move' }; try { e.dataTransfer.setData('text/plain', 'm'); } catch { /* noop */ } }} onClick={() => st().open(b.t.id)}
                style={{ gridColumn: b.gc, gridRow: j + 2, margin: '0 6px 6px', position: 'relative', zIndex: 1, background: b.bg, border: `1px solid ${b.border}`, borderLeft: `3px solid ${b.color}`, borderRadius: 8, padding: '7px 22px 7px 10px', overflow: 'hidden', cursor: 'grab', display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, transition: 'background .25s,border-color .25s', animation: b.pulse ? 'donePulse .6s ease-out' : 'none' }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: b.titleColor, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 60, flex: '1 1 auto' }}><TaskTitle title={b.t.title} done={b.done} /></div>
                {b.wide && <div className="mono" style={{ fontSize: 11, color: '#a9a9b3', flexShrink: 0 }}>{b.t.course}</div>}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto', flexShrink: 0 }}>
                  {b.wide && <div style={{ width: 40, height: 4, borderRadius: 4, background: 'rgba(255,255,255,.1)', overflow: 'hidden' }}><div style={{ height: '100%', width: b.pct + '%', background: b.color }} /></div>}
                  <span className="mono" style={{ fontSize: 11, color: '#c9c9d1' }}>{b.prog}</span>
                  {b.overdue && <span className="flag flag-od">Overdue</span>}
                  {!b.done && <span title={b.pace.msg} style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.02em', color: '#0c0c0e', background: b.ps.color, borderRadius: 999, padding: '1px 7px', whiteSpace: 'nowrap' }}>{b.behind ? `${b.pace.late} behind` : b.wide ? `${b.ps.icon} ${b.pace.label}` : b.ps.icon}</span>}
                  <DelBtn id={b.t.id} size={18} />
                </div>
                {b.narrow && <div style={{ position: 'absolute', left: 0, bottom: 0, height: 3, width: b.pct + '%', background: b.color }} />}
                <div draggable onDragStart={e => { e.stopPropagation(); drag = { id: b.t.id, mode: 'extend' }; try { e.dataTransfer.setData('text/plain', 'x'); } catch { /* noop */ } }} title="Drag to extend" style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 14, cursor: 'ew-resize', display: 'grid', placeItems: 'center' }}><div style={{ width: 3, height: 14, borderRadius: 3, background: 'rgba(255,255,255,.28)' }} /></div>
              </div>
            ))}
            {Array.from({ length: span }, (_, i) => { const d = ws + i; return (
              <div key={'c' + i} {...dropOn(d)} style={{ gridColumn: i + 1, gridRow: nb + 2, padding: '4px 8px 12px', display: 'flex', flexDirection: 'column', gap: 8, minHeight: 240 }}>
                {simple.filter(t => t.sched === d).sort((a, b) => rank(a) - rank(b)).map(t => card(t, 'sm'))}
              </div>); })}
          </div>
        </div>
      )}

      {mode === 'month' && (
        <div style={{ padding: '0 28px 28px', overflowX: 'auto' }}>
          <div style={{ minWidth: 820, display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: 6 }}>
            {DOW.map(d => <div key={d} style={{ fontSize: 11, letterSpacing: '.08em', color: '#6d6d77', fontWeight: 600, padding: '0 8px 4px' }}>{d}</div>)}
            {Array.from({ length: nCells }, (_, i) => {
              const d = mStart + i; const inM = monthOf(d) === monthOf(mFirst); const c = colStyle(d);
              const items = [...multis.filter(t => t.start! <= d && t.end! >= d), ...simple.filter(t => t.sched === d)].sort((a, b) => (b.exam && !isDone(b) ? 1 : 0) - (a.exam && !isDone(a) ? 1 : 0));
              return (
                <div key={i} onClick={() => { setTri(d); setNDays(1); setMode('days'); }} style={{ minHeight: 118, background: c.bg, border: `1px solid ${c.border}`, borderRadius: 10, padding: 8, display: 'flex', flexDirection: 'column', gap: 4, cursor: 'pointer', opacity: inM ? 1 : 0.4, borderWidth: d === today ? 2 : 1, boxShadow: d === today ? '0 0 28px oklch(0.6 0.15 30 / .28)' : 'none' }}>
                  {d === today
                    ? <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}><span style={{ width: 26, height: 26, borderRadius: '50%', background: CORAL, color: '#1a0f0c', display: 'grid', placeItems: 'center', fontSize: 14, fontWeight: 800 }}>{dayOfMonth(d)}</span><span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', color: CORAL }}>TODAY</span></div>
                    : <div style={{ fontSize: 14, fontWeight: 700, color: '#ececef', marginBottom: 2 }}>{dayOfMonth(d)}</div>}
                  {items.slice(0, 3).map(t => { const ex = !!t.exam && !isDone(t); const idl = !ex && !!t.ideal && !isDone(t); return (
                    <div key={t.id} style={{ fontSize: 11, fontWeight: ex ? 600 : 500, padding: '3px 6px', borderRadius: 5, background: ex ? 'oklch(0.33 0.13 25)' : idl ? 'oklch(0.7 0.16 300 / .14)' : '#1c1c21', color: ex ? '#fff' : idl ? 'oklch(0.9 0.07 300)' : '#ececef', borderLeft: `2px solid ${ex ? 'oklch(0.62 0.21 25)' : idl ? 'oklch(0.7 0.16 300)' : col(t.course)}`, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', opacity: isDone(t) ? 0.45 : 1, textDecoration: isDone(t) ? 'line-through' : 'none' }}>{ex ? 'EXAM · ' : ''}<TaskTitle title={t.title} done={isDone(t)} /></div>); })}
                  {items.length > 3 && <div style={{ fontSize: 11, color: '#8d8d97', paddingLeft: 6 }}>+{items.length - 3} more</div>}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
void toUTC;
