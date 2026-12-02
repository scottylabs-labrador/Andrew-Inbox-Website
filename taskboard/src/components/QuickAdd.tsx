import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { ACC, Seg, Toggle, useCourseColor } from '../lib/ui';
import { parseQuick } from '../lib/parse';
import { relTo, wmd } from '../lib/dates';
import DateTime from './DateTime';

const REPEATS: [string, string][] = [['None', 'None'], ['Daily', 'Daily'], ['Weekdays', 'Weekdays'], ['Weekly', 'Weekly']];

export default function QuickAdd() {
  const q = useStore(s => s.quick), today = useStore(s => s.today);
  const [text, setText] = useState(''); const [multi, setMulti] = useState(false);
  const [repeat, setRepeat] = useState('None'); const [days, setDays] = useState<number[]>([]); const [until, setUntil] = useState(true);
  const [added, setAdded] = useState<string[]>([]);
  const [dueDay, setDueDay] = useState<number | null>(null); const [dueTime, setDueTime] = useState<string | null | undefined>(undefined); const [dueOpen, setDueOpen] = useState(false);
  const [ideal, setIdeal] = useState(false); const [lenDraft, setLenDraft] = useState<string | null>(null);
  const [exam, setExam] = useState<boolean | null>(null); // null = auto-detect from the text; true/false = your explicit choice
  const [startDay, setStartDay] = useState<number | null>(null); const [startOpen, setStartOpen] = useState(false);
  const [course, setCourse] = useState<string | null>(null); // null = from the text, else Personal
  const courses = useStore(s => s.courses); const col = useCourseColor();
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (q.open) { setText(''); setMulti(false); setRepeat('None'); setDays([]); setAdded([]); { const f = useStore.getState().calFilter[0]; setCourse(f && f !== 'Personal' ? f : null); } setExam(null); setIdeal(false); setDueDay(null); setDueTime(undefined); setDueOpen(false); setStartDay(null); setStartOpen(false); setTimeout(() => ref.current?.focus(), 30); }
  }, [q.open]);
  if (!q.open) return null;

  const p = parseQuick(text, today, q.day);
  const chips: [string, string][] = [];
  if (p.title) chips.push(['Task', p.title]);
  const effTime = dueTime !== undefined ? dueTime : p.time;
  // multi-day: start defaults to today (or the end, if that's in the past); end defaults to start + 3
  const pickedEnd = dueDay ?? p.day;
  const effStart = startDay ?? (pickedEnd != null && pickedEnd < today ? pickedEnd : today);
  const effDay = multi ? Math.max(effStart, pickedEnd ?? effStart + 3) : (pickedEnd ?? today);
  if (multi) chips.push(['Dates', `${wmd(effStart)} → ${wmd(effDay)}`]);
  else chips.push(['Date', relTo(effDay, today)]);
  if (effTime) chips.push(['Time', effTime]);
  chips.push(['Course', course || p.course || 'Personal']);
  if (repeat !== 'None' && !multi) chips.push(['Repeats', repeat]);
  const isExam = exam ?? p.exam;
  if (isExam) chips.push(['Flag', 'Exam']);
  const isIdeal = ideal && !multi && !isExam;
  if (isIdeal) chips.push(['Flag', 'Ideal']);

  const create = (list?: string[]) => {
    const labels = useStore.getState().createTasks(list || [text], { multi, repeat: multi ? 'None' : repeat, days, until, day: q.day, course, dueDay: multi ? effDay : dueDay, startDay: multi ? effStart : null, time: dueTime, exam: isExam, ideal: isIdeal });
    if (!labels.length) return;
    setAdded(a => [...a, ...labels]); setText('');
    setTimeout(() => ref.current?.focus(), 0);
  };
  const close = () => useStore.getState().closeQuick();
  const dayLetters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  return (
    <>
      <div onClick={close} style={{ position: 'fixed', inset: 0, background: 'rgba(5,5,7,.6)', backdropFilter: 'blur(3px)', zIndex: 30 }} />
      <div data-screen-label="Quick add" role="dialog" style={{ position: 'fixed', top: '14vh', left: '50%', transform: 'translateX(-50%)', width: 'min(600px,calc(100vw - 32px))', background: '#141418', border: '1px solid #2e2e36', borderRadius: 16, zIndex: 31, boxShadow: '0 30px 80px rgba(0,0,0,.6)', overflow: 'hidden', animation: 'rise .18s ease', maxHeight: '80vh', overflowY: 'auto' }}>
        <div style={{ padding: '16px 18px 12px' }}>
          <input ref={ref} value={text} onChange={e => setText(e.target.value)} placeholder="Read chapter 4 tomorrow 5pm 70-340"
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); create(); } if (e.key === 'Escape') close(); }}
            onPaste={e => {
              const tx = e.clipboardData.getData('text');
              if (!/\n/.test(tx.trim())) return;
              e.preventDefault(); create(tx.split(/\r?\n/).map(l => l.replace(/^\s*([-*•]|\d+[.)])\s*/, '')));
            }}
            style={{ width: '100%', background: 'transparent', border: 0, outline: 'none', fontSize: 19, fontWeight: 500 }} />
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12, minHeight: 24 }}>
            {chips.map(([k, v]) => <span key={k} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, background: '#1e1e24', border: '1px solid #2e2e36', borderRadius: 6, padding: '3px 8px', color: '#d8d8de' }}><span style={{ color: '#6d6d77' }}>{k}</span>{v}</span>)}
          </div>
        </div>
        {added.length > 0 && (
          <div style={{ borderTop: '1px solid #222228', padding: '10px 18px', display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 150, overflow: 'auto', background: '#121215' }}>
            {added.map((a, i) => <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#c9c9d1', animation: 'rise .18s ease' }}><span style={{ flexShrink: 0, width: 16, height: 16, borderRadius: 5, background: 'oklch(0.72 0.15 150)', color: '#0c0c0e', fontSize: 10, fontWeight: 700, display: 'grid', placeItems: 'center' }}>✓</span>{a}</div>)}
          </div>
        )}
        <div style={{ borderTop: '1px solid #222228', padding: '12px 18px 0', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <span style={{ fontSize: 13, color: '#a9a9b3' }}>Length</span>
            <Seg small items={[['one', 'Single day'], ['multi', 'Multi-day']]} value={multi ? 'multi' : 'one'} onChange={v => { setMulti(v === 'multi'); setDueOpen(false); setStartOpen(false); }} />
          </div>
          {multi && <>
            <DateRow label="Start" open={startOpen} onToggle={() => { setStartOpen(o => !o); setDueOpen(false); }} text={relTo(effStart, today)} />
            {startOpen && <DateTime day={effStart} time={null} today={today} onClose={() => setStartOpen(false)} onDay={d => { setStartDay(d); if (pickedEnd != null && pickedEnd < d) setDueDay(d); }} />}
          </>}
          <DateRow label={multi ? 'End (due)' : 'Due'} open={dueOpen} onToggle={() => { setDueOpen(o => !o); setStartOpen(false); }} text={relTo(effDay, today)} time={effTime} />
          {dueOpen && <DateTime day={effDay} time={effTime} today={today} onClose={() => setDueOpen(false)} onDay={d => { setDueDay(d); if (multi && d < effStart) setStartDay(d); }} onTime={setDueTime} />}
          {multi && <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <span style={{ fontSize: 13, color: '#a9a9b3' }}>Days</span>
            <input value={lenDraft ?? String(effDay - effStart + 1)} inputMode="numeric" aria-label="Number of days" className="inp mono"
              onFocus={e => e.target.select()}
              onChange={e => {
                const s = e.target.value.replace(/\D/g, '').slice(0, 3); setLenDraft(s);
                const n = parseInt(s, 10); if (n >= 1) { setDueDay(effStart + n - 1); setDueOpen(false); }
              }}
              onBlur={() => setLenDraft(null)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); setLenDraft(null); create(); } }}
              style={{ width: 64, padding: '5px 10px', fontSize: 13, borderRadius: 8, textAlign: 'center' }} />
          </div>}
          {multi && <div style={{ fontSize: 11.5, color: '#6d6d77' }}>{effDay - effStart + 1} day{effDay === effStart ? '' : 's'} · type a number or pick the end date · shows as a bar on the calendar, with subtasks and stages</div>}
        </div>
        <div style={{ padding: '12px 18px 0', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13, color: '#a9a9b3', marginRight: 2 }}>Course</span>
          {['Personal', ...courses.map(c => c.num)].map(c => {
            const eff = course || p.course || 'Personal'; const on = eff === c;
            return (
              <button key={c} onClick={() => setCourse(c === 'Personal' ? null : on && course === c ? null : c)} className="mono"
                style={{ display: 'flex', alignItems: 'center', gap: 6, background: on ? '#22222a' : 'transparent', border: `1px solid ${on ? '#44444e' : '#26262c'}`, borderRadius: 999, padding: '4px 10px', fontSize: 12, color: '#d8d8de' }}>
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: col(c) }} />{c}
              </button>
            );
          })}
        </div>
        <div style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {!multi && <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13, color: '#a9a9b3' }}>Repeat</span><Seg small items={REPEATS} value={repeat} onChange={setRepeat} />
          </div>}
          {!multi && repeat === 'Weekly' && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}><span style={{ fontSize: 13, color: '#a9a9b3' }}>On</span>
              <div style={{ display: 'flex', gap: 4 }}>{dayLetters.map((l, i) => { const on = days.includes(i); return <button key={i} onClick={() => setDays(on ? days.filter(x => x !== i) : [...days, i])} style={{ width: 30, height: 30, borderRadius: 8, background: on ? ACC : '#18181c', border: `1px solid ${on ? ACC : '#2a2a31'}`, color: on ? '#fff' : '#a9a9b3', fontSize: 12, fontWeight: 600 }}>{l}</button>; })}</div>
            </div>
          )}
          {!multi && repeat !== 'None' && (
            <div onClick={() => setUntil(!until)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
              <div><div style={{ fontSize: 13, color: '#d8d8de' }}>Until end of semester</div><div style={{ fontSize: 11.5, color: '#6d6d77', marginTop: 2 }}>Each occurrence is its own task. Missed ones show as overdue.</div></div>
              <Toggle on={until} />
            </div>
          )}
          <div onClick={() => setExam(!isExam)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
            <div><div style={{ fontSize: 13, color: '#d8d8de' }}>Exam</div><div style={{ fontSize: 11.5, color: '#6d6d77', marginTop: 2 }}>Shown as a heads-up on Today, deep red on the calendar</div></div>
            <Toggle on={isExam} />
          </div>
          {!multi && !isExam && (
            <div onClick={() => setIdeal(!ideal)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
              <div><div style={{ fontSize: 13, color: '#d8d8de' }}>Ideal</div><div style={{ fontSize: 11.5, color: '#6d6d77', marginTop: 2 }}>Nice to get done today, fine if not. Purple, never overdue or slipped</div></div>
              <Toggle on={ideal} />
            </div>
          )}
        </div>
        <div style={{ borderTop: '1px solid #222228', padding: '12px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#111114', gap: 10 }}>
          <span style={{ fontSize: 11.5, color: '#6d6d77' }}>Enter adds it and stays open for the next one. Paste a list to add many at once.</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={close} style={{ background: 'transparent', border: 0, color: '#8d8d97', fontSize: 13, whiteSpace: 'nowrap' }}>{added.length ? `Done (${added.length} added)` : 'Esc'}</button>
            <button onClick={() => create()} style={{ background: p.title ? ACC : '#2a2a31', border: 0, borderRadius: 8, padding: '8px 14px', fontSize: 13, fontWeight: 600, color: '#fff' }}>Add task ↵</button>
          </div>
        </div>
      </div>
    </>
  );
}

function DateRow({ label, open, onToggle, text, time }: { label: string; open: boolean; onToggle: () => void; text: string; time?: string | null }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
      <span style={{ fontSize: 13, color: '#a9a9b3' }}>{label}</span>
      <button data-dt-trigger onClick={onToggle} aria-expanded={open} style={{ display: 'flex', alignItems: 'center', gap: 8, background: open ? '#22222a' : '#18181c', border: `1px solid ${open ? '#44444e' : '#2a2a31'}`, borderRadius: 999, padding: '5px 12px', fontSize: 13, color: '#ececef' }}>
        <span style={{ fontWeight: 600 }}>{text}</span>{time && <span className="mono" style={{ color: 'oklch(0.72 0.15 30)' }}>{time}</span>}<span style={{ color: '#6d6d77', fontSize: 11 }}>{open ? '▴' : '▾'}</span>
      </button>
    </div>
  );
}
