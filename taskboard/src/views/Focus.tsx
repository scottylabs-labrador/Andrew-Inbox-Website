import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { ACC, CORAL, GREEN, look, useCourseColor, useStats } from '../lib/ui';
import { fmtDur, relLower, tm } from '../lib/dates';
import { fmtClock } from '../components/clock';

const ITEM = 42;

function Wheel<T extends string | number>({ values, value, onChange, label, width }: { values: T[]; value: T; onChange: (v: T) => void; label: (v: T) => string; width: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => { if (ref.current) ref.current.scrollTop = Math.max(0, values.indexOf(value)) * ITEM; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = values.indexOf(value);
  return (
    <div data-wheel="1" ref={ref}
      onScroll={e => {
        const el = e.currentTarget; clearTimeout(timer.current);
        timer.current = setTimeout(() => { const i = Math.max(0, Math.min(values.length - 1, Math.round(el.scrollTop / ITEM))); if (values[i] !== value) onChange(values[i]); }, 70);
      }}
      style={{ position: 'relative', width, height: 210, overflowY: 'scroll', scrollSnapType: 'y mandatory', scrollbarWidth: 'none', WebkitMaskImage: 'linear-gradient(transparent,#000 30%,#000 70%,transparent)', maskImage: 'linear-gradient(transparent,#000 30%,#000 70%,transparent)' }}>
      <div style={{ height: 84 }} />
      {values.map((v, i) => (
        <div key={String(v)} onClick={e => (e.currentTarget.parentElement as HTMLElement).scrollTo({ top: i * ITEM, behavior: 'smooth' })}
          style={{ height: ITEM, scrollSnapAlign: 'center', display: 'grid', placeItems: 'center', fontSize: 26, fontWeight: i === cur ? 600 : 400, color: i === cur ? '#fff' : '#55555e', fontFamily: "'Geist Mono'", cursor: 'pointer', transition: 'color .15s' }}>{label(v)}</div>
      ))}
      <div style={{ height: 84 }} />
    </div>
  );
}

function defEnd() {
  const d = new Date(Date.now() + 120 * 60000); let m = Math.ceil(d.getMinutes() / 5) * 5;
  if (m === 60) { d.setHours(d.getHours() + 1); m = 0; }
  const H = d.getHours(); return { h: H % 12 || 12, m, ap: (H >= 12 ? 'PM' : 'AM') as 'AM' | 'PM' };
}

export default function Focus() {
  const focus = useStore(s => s.user.focus), summary = useStore(s => s.focusSummary), now = useStore(s => s.now);
  const exit = () => useStore.getState().go('today');
  return (
    <div data-screen-label="Focus" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 28px' }}>
        <button onClick={exit} className="btn" style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#151519', border: '1px solid #26262c', padding: '7px 13px', fontSize: 13, color: '#c9c9d1' }}>← Exit focus</button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#6d6d77' }}><div style={{ width: 7, height: 7, borderRadius: '50%', background: CORAL }} />Focus</div>
      </div>
      {focus ? <Active now={now} /> : summary ? <Done /> : <Setup />}
    </div>
  );
}

function Setup() {
  const tasks = useStore(s => s.tasks), now = useStore(s => s.now); const col = useCourseColor(); const { tc } = useStats();
  const today = useStore(s => s.today);
  const d0 = useMemo(defEnd, []);
  const [h, setH] = useState(d0.h), [m, setM] = useState(d0.m), [ap, setAp] = useState<'AM' | 'PM'>(d0.ap);
  const [durSet, setDurSet] = useState(false); const [text, setText] = useState('');
  const [picks, setPicks] = useState<string[]>([]); const [newIds, setNewIds] = useState<string[]>([]);

  const h24 = (h % 12) + (ap === 'PM' ? 12 : 0);
  const nd = new Date(now); const wt = new Date(nd.getFullYear(), nd.getMonth(), nd.getDate(), h24, m);
  if (wt <= nd) wt.setDate(wt.getDate() + 1); // already passed today = tomorrow
  const end = wt.getTime(); const mins = Math.max(1, Math.round((end - now) / 60000));
  const label = `${h}:${String(m).padStart(2, '0')} ${ap}`;

  const open = tasks.filter(t => !t.multi && !t.done && !t.archived && !t.deletedAt && !picks.includes(t.id));
  const q = text.trim().toLowerCase();
  const sugg = q ? open.filter(t => t.title.toLowerCase().includes(q)).slice(0, 4) : [];
  const exact = q ? open.find(t => t.title.toLowerCase() === q) : undefined;
  const fromToday = q ? [] : [...tc.overdue, ...tc.due, ...tc.sch].filter(t => !t.done && !picks.includes(t.id)).slice(0, 6);
  const picked = picks.map(id => tasks.find(t => t.id === id)).filter(Boolean) as typeof tasks;

  const pick = (id: string) => { setPicks(p => [...p, id]); setText(''); };
  const add = () => {
    const v = text.trim(); if (!v) return;
    if (exact) { pick(exact.id); return; }
    const id = useStore.getState().focusAddNew(v); setNewIds(n => [...n, id]); pick(id);
  };

  return (
    <div style={{ maxWidth: 620, width: '100%', margin: '0 auto', padding: '28px 28px 60px', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div><div style={{ fontSize: 34, fontWeight: 700, letterSpacing: '-0.03em' }}>Fresh start.</div><div style={{ fontSize: 14, color: '#8d8d97', marginTop: 6 }}>Dump what you want to get through. Existing tasks show up as you type; anything new gets added for you.</div></div>
      {!durSet ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="eyebrow">FOCUS UNTIL</div>
          <div style={{ position: 'relative', display: 'flex', justifyContent: 'center', gap: 2, background: '#121215', border: '1px solid #26262c', borderRadius: 16, padding: '6px 0', userSelect: 'none' }}>
            <div style={{ position: 'absolute', left: 14, right: 14, top: '50%', height: 42, transform: 'translateY(-50%)', background: '#1d1d22', borderRadius: 10, pointerEvents: 'none' }} />
            <Wheel values={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]} value={h} onChange={setH} label={String} width={74} />
            <Wheel values={Array.from({ length: 60 }, (_, i) => i)} value={m} onChange={setM} label={v => String(v).padStart(2, '0')} width={74} />
            <Wheel values={['AM', 'PM'] as ('AM' | 'PM')[]} value={ap} onChange={setAp} label={v => v} width={70} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13, color: '#a9a9b3' }}>Until {label} · {fmtDur(mins)} from now</span>
            <button className="btn-acc" onClick={() => setDurSet(true)} style={{ padding: '8px 16px' }}>Set</button>
          </div>
        </div>
      ) : (
        <button onClick={() => setDurSet(false)} title="Change time" style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 8, background: '#1a1416', border: `1px solid ${ACC}`, borderRadius: 999, padding: '6px 13px', fontSize: 13, animation: 'rise .2s ease' }}>
          <span style={{ fontWeight: 600 }}>{fmtDur(mins)}</span><span style={{ color: CORAL }}>until {label}</span><span style={{ color: '#6d6d77', fontSize: 12 }}>Change</span>
        </button>
      )}
      <div style={{ background: '#121215', border: '1px solid #2a2a31', borderRadius: 14, overflow: 'hidden' }}>
        <input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} placeholder="Type a task and press Enter…" autoFocus
          style={{ width: '100%', background: 'transparent', border: 0, padding: '16px 18px', fontSize: 16, outline: 'none' }} />
        {sugg.map(t => (
          <div key={t.id} onClick={() => pick(t.id)} className="row-hover" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 18px', borderTop: '1px solid #1c1c21', cursor: 'pointer' }}>
            <div style={{ width: 3, height: 18, borderRadius: 3, background: col(t.course) }} /><div style={{ flex: 1, minWidth: 0, fontSize: 14 }}>{t.title}</div>
            <span className="mono" style={{ fontSize: 11.5, color: '#8d8d97' }}>{t.course}</span><span style={{ fontSize: 11.5, color: '#8d8d97' }}>Due {relLower(t.due, today)}</span>
          </div>
        ))}
        {!!q && !exact && (
          <div onClick={add} className="row-hover" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 18px', borderTop: '1px solid #1c1c21', cursor: 'pointer', fontSize: 13.5, color: '#a9a9b3' }}>
            <span className="mono" style={{ fontSize: 11, background: '#22222a', borderRadius: 4, padding: '2px 6px' }}>↵</span>Add “{text.trim()}” as a new task
          </div>
        )}
      </div>
      {fromToday.length > 0 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}><span style={{ fontSize: 12, color: '#6d6d77', marginRight: 2 }}>From today</span>
          {fromToday.map(t => <button key={t.id} onClick={() => pick(t.id)} style={{ background: 'transparent', border: '1px solid #26262c', borderRadius: 999, padding: '4px 10px', fontSize: 12, color: '#b9b9c2' }}>+ {t.title}</button>)}
        </div>
      )}
      {picked.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {picked.map(t => (
            <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 12, background: '#16161a', border: '1px solid #24242a', borderRadius: 10, padding: '11px 14px', animation: 'rise .18s ease' }}>
              <div style={{ width: 3, height: 20, borderRadius: 3, background: col(t.course) }} /><div style={{ flex: 1, minWidth: 0, fontSize: 14.5, fontWeight: 500 }}>{t.title}</div>
              <span style={{ fontSize: 11.5, color: '#8d8d97' }}>{newIds.includes(t.id) ? 'New' : 'Due ' + relLower(t.due, today)}</span>
              <button onClick={() => setPicks(p => p.filter(x => x !== t.id))} title="Remove" style={{ background: 'none', border: 0, color: '#55555e', fontSize: 15, padding: '0 2px' }}>×</button>
            </div>
          ))}
          <button className="btn-acc" onClick={() => useStore.getState().startFocus(picks, end, newIds)} style={{ marginTop: 6, borderRadius: 11, padding: 14, fontSize: 15 }}>Start · {picked.length} task{picked.length > 1 ? 's' : ''}</button>
        </div>
      )}
    </div>
  );
}

function Active({ now }: { now: number }) {
  const f = useStore(s => s.user.focus)!; const tasks = useStore(s => s.tasks), justDone = useStore(s => s.justDone);
  const col = useCourseColor();
  const list = f.picks.map(id => tasks.find(t => t.id === id)).filter(Boolean) as typeof tasks;
  const rem = Math.max(0, f.end - now); const done = list.filter(t => t.done).length;
  const el = now - f.start; const pct = f.end > f.start ? Math.min(100, (el / (f.end - f.start)) * 100) : 0;
  return (
    <div style={{ maxWidth: 620, width: '100%', margin: '0 auto', padding: '10px 28px 60px', display: 'flex', flexDirection: 'column', gap: 26 }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 13, color: '#8d8d97' }}>Until {tm(f.end)}</div>
        <div className="mono" style={{ fontSize: 76, fontWeight: 600, letterSpacing: '-0.04em', marginTop: 4, color: rem < 600000 ? CORAL : '#ececef' }}>{fmtClock(rem)}</div>
        <div style={{ height: 4, borderRadius: 4, background: '#1d1d22', overflow: 'hidden', marginTop: 12 }}><div style={{ height: '100%', width: pct + '%', background: CORAL, transition: 'width 1s linear' }} /></div>
        <div style={{ fontSize: 13, color: '#a9a9b3', marginTop: 12 }}>{done} of {list.length} done</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {list.map(t => {
          const l = look(t, col(t.course), justDone);
          return (
            <div key={t.id} onClick={() => useStore.getState().toggle(t.id)} className="hov" style={{ display: 'flex', alignItems: 'center', gap: 16, background: l.cardBg, border: `1px solid ${l.cardBorder}`, borderRadius: 14, padding: '18px 20px', cursor: 'pointer', transition: 'background .25s', animation: l.pulse ? 'donePulse .6s ease-out' : 'none' }}>
              <div style={{ width: 30, height: 30, borderRadius: 9, border: `2px solid ${l.done ? GREEN : '#4a4a54'}`, background: l.checkBg, color: '#0c0c0e', fontSize: 17, fontWeight: 700, display: 'grid', placeItems: 'center', animation: l.pulse ? 'pop .4s cubic-bezier(.3,1.6,.5,1)' : 'none' }}>{l.checkMark}</div>
              <div style={{ flex: 1 }}><div style={{ fontSize: 17, fontWeight: 600, color: l.titleColor }}>{t.title}</div><div className="mono" style={{ fontSize: 12, color: '#8d8d97', marginTop: 3 }}>{t.course}</div></div>
            </div>
          );
        })}
      </div>
      <button className="btn" onClick={() => useStore.getState().endFocus()} style={{ alignSelf: 'center', background: '#151519', border: '1px solid #26262c', borderRadius: 9, padding: '10px 18px', fontSize: 13.5 }}>End focus</button>
    </div>
  );
}

function Done() {
  const sum = useStore(s => s.focusSummary)!;
  return (
    <div style={{ maxWidth: 520, width: '100%', margin: '40px auto', padding: '0 28px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, animation: 'rise .35s ease' }}>
      <div style={{ width: 60, height: 60, borderRadius: '50%', background: GREEN, display: 'grid', placeItems: 'center', color: '#0c0c0e', fontSize: 30, fontWeight: 700, animation: 'pop .5s ease' }}>✓</div>
      <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em', marginTop: 8 }}>You finished {sum.done} of {sum.n}</div>
      <div style={{ fontSize: 14, color: '#8d8d97' }}>in {sum.time}</div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button className="btn" onClick={() => useStore.getState().clearFocusSummary()} style={{ padding: '10px 16px', fontSize: 13.5 }}>New session</button>
        <button className="btn-acc" onClick={() => { useStore.getState().clearFocusSummary(); useStore.getState().go('today'); }} style={{ padding: '10px 16px', fontSize: 13.5 }}>Back to Today</button>
      </div>
    </div>
  );
}
