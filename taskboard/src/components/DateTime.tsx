import { useEffect, useRef, useState } from 'react';
import { ACC, CORAL } from '../lib/ui';
import { DOW, FULLM, dayOfMonth, fromYMD, monthOf, relTo, wday, yearOf } from '../lib/dates';
import { parseTime } from '../lib/parse';

const PRESETS = ['9:00 AM', '12:00 PM', '3:00 PM', '5:00 PM', '8:00 PM', '11:59 PM'];

interface Props {
  day: number; time: string | null; today: number;
  onDay: (d: number) => void; onClose?: () => void; onTime?: (t: string | null) => void; // omit onTime to hide the time part
}

/** In-app date + optional time chooser (no native date input). */
export default function DateTime({ day, time, today, onDay, onTime, onClose }: Props) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!onClose) return;
    // a click anywhere outside the picker (other than the button that opens it) dismisses it
    const h = (e: MouseEvent) => {
      const el = e.target as Element | null;
      if (root.current && el && !root.current.contains(el) && !el.closest('[data-dt-trigger]')) onClose();
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [onClose]);
  const [view, setView] = useState(() => fromYMD(yearOf(day), monthOf(day), 1));
  const [timeOpen, setTimeOpen] = useState(!!time); const [custom, setCustom] = useState('');
  const lead = wday(view), cells = 42, start = view - lead;
  const nextMon = today + (7 - wday(today));
  const quick: [string, number][] = [['Today', today], ['Tomorrow', today + 1], ['Next Mon', nextMon], ['In a week', today + 7]];
  const go = (n: number) => setView(fromYMD(yearOf(view), monthOf(view) + n, 1));
  const chip = (on: boolean) => ({ background: on ? ACC : '#18181c', border: `1px solid ${on ? ACC : '#2a2a31'}`, color: on ? '#fff' : '#c9c9d1', borderRadius: 999, padding: '5px 11px', fontSize: 12.5, fontWeight: 500 } as const);
  const applyCustom = () => { const t = parseTime(custom); if (t) { onTime?.(t); setCustom(''); } };

  return (
    <div ref={root} style={{ display: 'flex', flexDirection: 'column', gap: 12, background: '#101013', border: '1px solid #26262c', borderRadius: 12, padding: 12 }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {quick.map(([l, d]) => <button key={l} onClick={() => { onDay(d); setView(fromYMD(yearOf(d), monthOf(d), 1)); }} style={chip(day === d)}>{l}</button>)}
      </div>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
          <button onClick={() => go(-1)} aria-label="Previous month" className="ghost" style={{ width: 28, height: 28, fontSize: 16 }}>‹</button>
          <div style={{ fontSize: 13.5, fontWeight: 600 }}>{FULLM[monthOf(view)]} {yearOf(view)}</div>
          <button onClick={() => go(1)} aria-label="Next month" className="ghost" style={{ width: 28, height: 28, fontSize: 16 }}>›</button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 2, textAlign: 'center' }}>
          {DOW.map(d => <div key={d} style={{ fontSize: 10, letterSpacing: '.06em', color: '#6d6d77', fontWeight: 600, padding: '2px 0 4px' }}>{d[0]}</div>)}
          {Array.from({ length: cells }, (_, i) => {
            const d = start + i; const inM = monthOf(d) === monthOf(view); const sel = d === day; const isToday = d === today;
            return (
              <button key={i} onClick={() => onDay(d)} aria-label={relTo(d, today)} aria-pressed={sel}
                style={{ height: 32, borderRadius: 8, border: isToday && !sel ? `1px solid ${CORAL}` : '1px solid transparent', background: sel ? ACC : 'transparent', color: sel ? '#fff' : isToday ? CORAL : inM ? (d < today ? '#8d8d97' : '#ececef') : '#45454e', fontSize: 13, fontWeight: sel || isToday ? 700 : 500, padding: 0 }}>
                {dayOfMonth(d)}
              </button>
            );
          })}
        </div>
      </div>
      {onTime && (
        <div style={{ borderTop: '1px solid #222228', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {!timeOpen && !time ? (
            <button onClick={() => setTimeOpen(true)} style={{ alignSelf: 'flex-start', background: 'transparent', border: '1px dashed #2e2e36', borderRadius: 999, padding: '5px 12px', fontSize: 12.5, color: '#a9a9b3' }}>+ Add a time <span style={{ color: '#6d6d77' }}>(optional)</span></button>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12, color: '#8d8d97' }}>Time</span>
                {time ? <span className="mono" style={{ ...chip(true), padding: '4px 4px 4px 11px', display: 'flex', alignItems: 'center', gap: 6 }}>{time}<button onClick={() => { onTime(null); setTimeOpen(false); }} aria-label="Remove time" style={{ background: 'rgba(0,0,0,.25)', border: 0, borderRadius: '50%', width: 18, height: 18, color: '#fff', fontSize: 12, lineHeight: 1, padding: 0 }}>×</button></span>
                  : <span style={{ fontSize: 12.5, color: '#6d6d77' }}>none, due any time that day</span>}
                {!time && <button onClick={() => setTimeOpen(false)} className="ghost" style={{ marginLeft: 'auto', fontSize: 12, padding: '2px 8px' }}>Cancel</button>}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {PRESETS.map(t => <button key={t} onClick={() => onTime(t)} className="mono" style={{ ...chip(time === t), fontSize: 12 }}>{t}</button>)}
                <input value={custom} onChange={e => setCustom(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); applyCustom(); } }} onBlur={applyCustom}
                  placeholder="or type 4:30pm" aria-label="Custom time" className="inp mono" style={{ width: 120, padding: '5px 10px', fontSize: 12, borderRadius: 999 }} />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
