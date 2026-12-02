import { useStore } from '../store';
import { Check, GREEN, Toggle, look, useCourseColor } from '../lib/ui';
import { relTo, relLower, wmd } from '../lib/dates';
import { isOverdue } from '../lib/logic';
import { useState } from 'react';
import DateTime from './DateTime';

export default function TaskPanel() {
  const id = useStore(s => s.panelId), tasks = useStore(s => s.tasks), today = useStore(s => s.today), justDone = useStore(s => s.justDone);
  const st = useStore.getState; const col = useCourseColor();
  const [editing, setEditing] = useState<'due' | 'sched' | null>(null);
  const t = id ? tasks.find(x => x.id === id) : null;
  if (!t) return null;
  const l = look(t, col(t.course), justDone);
  const od = isOverdue(t, today); const sl = !l.done && t.slips > 0;
  const hasLink = !!t.link && (t.source === 'Canvas' || t.source === 'Gradescope');
  const courses = useStore.getState().courses;

  return (
    <>
      <div onClick={() => st().closePanel()} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.35)', zIndex: 20 }} />
      <aside data-screen-label="Task panel" style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: 'min(420px,100vw)', background: '#111114', borderLeft: '1px solid #26262c', zIndex: 21, display: 'flex', flexDirection: 'column', boxShadow: '-20px 0 60px rgba(0,0,0,.5)', animation: 'rise .2s ease' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 18px', borderBottom: '1px solid #1e1e23' }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, color: '#8d8d97' }}>
            <div style={{ width: 8, height: 8, borderRadius: 2, background: col(t.course) }} /><span className="mono">{t.course}</span><span>·</span><span>{t.source}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button className="btn-del" onClick={() => st().requestDelete(t.id)}>Delete</button>
            <button onClick={() => st().closePanel()} aria-label="Close" style={{ background: 'none', border: 0, color: '#8d8d97', fontSize: 20, lineHeight: 1 }}>×</button>
          </div>
        </div>
        <div style={{ flex: 1, overflow: 'auto', padding: '20px 18px', display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <div style={{ marginTop: 2 }}><Check done={l.done} size={26} radius={8} border={2} font={15} pulse={l.pulse} onClick={() => st().toggle(t.id)} /></div>
            <textarea key={t.id + t.title} defaultValue={t.title} aria-label="Task title" rows={1} spellCheck={false}
              onInput={e => { const el = e.currentTarget; el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }}
              ref={el => { if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } }}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } if (e.key === 'Escape') { e.currentTarget.value = t.title; e.currentTarget.blur(); e.stopPropagation(); } }}
              onBlur={e => st().rename(t.id, e.currentTarget.value)}
              className="title-edit"
              style={{ flex: 1, resize: 'none', overflow: 'hidden', background: 'transparent', border: '1px solid transparent', borderRadius: 8, padding: '2px 6px', margin: '-3px -7px', outline: 'none', color: '#ececef', fontFamily: 'inherit', fontSize: 21, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.25, textDecoration: l.done ? 'line-through' : 'none', textDecorationColor: GREEN }} />
          </div>
          {(od || sl || (t.dueChanged && !l.done)) && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {od && <div style={{ fontSize: 12.5, color: 'oklch(0.78 0.14 25)', background: 'oklch(0.66 0.19 25 / .1)', border: '1px solid oklch(0.66 0.19 25 / .3)', borderRadius: 8, padding: '9px 11px' }}><b>Overdue</b> · was due {relLower(t.due, today)}</div>}
              {sl && <div style={{ fontSize: 12.5, color: 'oklch(0.85 0.12 75)', background: 'oklch(0.8 0.14 75 / .08)', border: '1px solid oklch(0.8 0.14 75 / .28)', borderRadius: 8, padding: '9px 11px' }}><div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}><span><b>Slipped ×{t.slips}</b> · originally planned for {wmd(t.orig)}</span><span style={{ display: 'flex', gap: 6, flexShrink: 0 }}><button className="btn" title="Keep this day and clear the slip — for when the first date was a mistake" onClick={() => st().forgiveSlip(t.id)} style={{ padding: '3px 9px' }}>Not a slip</button><button className="btn" title={'Move back to ' + wmd(Math.max(today, t.orig))} onClick={() => st().unslip(t.id)} style={{ padding: '3px 9px' }}>Move back</button></span></div></div>}
              {t.dueChanged && !l.done && <div style={{ fontSize: 12.5, color: '#c9c9d1', background: '#1a1a1f', border: '1px solid #2e2e36', borderRadius: 8, padding: '9px 11px' }}><b>Due date changed upstream</b> · {t.dueChanged}</div>}
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: '110px 1fr', gap: '12px 10px', fontSize: 13 }}>
            <span style={{ color: '#8d8d97' }}>Due</span>
            <button data-dt-trigger onClick={() => setEditing(editing === 'due' ? null : 'due')} className="hov" style={{ justifySelf: 'start', background: editing === 'due' ? '#22222a' : 'transparent', border: '1px solid #26262c', borderRadius: 8, padding: '3px 9px', fontSize: 13, color: od ? 'oklch(0.72 0.17 25)' : '#ececef' }}>{wmd(t.due)}{t.dueTime ? ' · ' + t.dueTime : ''} <span style={{ color: '#6d6d77', fontSize: 11 }}>✎</span></button>
            {editing === 'due' && <div style={{ gridColumn: '1 / -1' }}><DateTime day={t.due} time={t.dueTime} today={today} onClose={() => setEditing(null)} onDay={d => st().setDue(t.id, d, t.dueTime)} onTime={tm => st().setDue(t.id, t.due, tm)} /></div>}
            <span style={{ color: '#8d8d97' }}>Working day</span>
            <button data-dt-trigger onClick={() => setEditing(editing === 'sched' ? null : 'sched')} className="hov" style={{ justifySelf: 'start', background: editing === 'sched' ? '#22222a' : 'transparent', border: '1px solid #26262c', borderRadius: 8, padding: '3px 9px', fontSize: 13, color: '#ececef' }}>{wmd(t.sched)} <span style={{ color: '#6d6d77', fontSize: 11 }}>✎</span></button>
            {editing === 'sched' && <div style={{ gridColumn: '1 / -1' }}><DateTime day={t.sched} time={null} today={today} onClose={() => setEditing(null)} onDay={d => st().moveTo(t.id, d)} /></div>}
            <span style={{ color: '#8d8d97' }}>Course</span>
            <select value={t.course} onChange={e => st().setCourseOf(t.id, e.target.value)} className="btn mono" style={{ padding: '3px 6px', fontSize: 12.5, justifySelf: 'start' }}>
              {[...new Set(['Personal', ...courses.map(c => c.num), t.course])].map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <span style={{ color: '#8d8d97' }}>Status</span><span>{t.done ? 'Done' : t.stage === 'In progress' ? 'In progress' : 'To do'}</span>
            <span style={{ color: '#8d8d97' }}>Reminder</span>
            <span onClick={() => st().setRemind(t.id)} style={{ cursor: 'pointer', color: '#d8d8de', textDecoration: 'underline', textDecorationColor: '#3a3a42', textUnderlineOffset: 3 }}>{t.remind}</span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button className="btn" onClick={() => st().moveTo(t.id, Math.max(today, t.sched) + 1)}>Move to tomorrow</button>
            {hasLink && <a className="btn" href={t.link!} target="_blank" rel="noreferrer">Open in {t.source} ↗</a>}
          </div>
          <div onClick={() => st().setExam(t.id)} className="hov" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#16161a', border: '1px solid #24242a', borderRadius: 10, padding: '12px 14px', cursor: 'pointer' }}>
            <div><div style={{ fontSize: 13.5, fontWeight: 500 }}>Exam</div><div style={{ fontSize: 12, color: '#8d8d97', marginTop: 2 }}>Pinned to the top of its day, in deep red</div></div>
            <Toggle on={t.exam} />
          </div>
          {!t.multi && !t.exam && (
            <div onClick={() => st().setIdeal(t.id)} className="hov" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#16161a', border: '1px solid #24242a', borderRadius: 10, padding: '12px 14px', cursor: 'pointer' }}>
              <div><div style={{ fontSize: 13.5, fontWeight: 500 }}>Ideal</div><div style={{ fontSize: 12, color: '#8d8d97', marginTop: 2 }}>Nice to get done today, fine if not. Purple, never overdue or slipped</div></div>
              <Toggle on={t.ideal} />
            </div>
          )}
          <div onClick={() => st().convertToMulti(t.id)} className="hov" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#16161a', border: '1px solid #24242a', borderRadius: 10, padding: '12px 14px', cursor: 'pointer' }}>
            <div><div style={{ fontSize: 13.5, fontWeight: 500 }}>Multi-day</div><div style={{ fontSize: 12, color: '#8d8d97', marginTop: 2 }}>Convert to a project with subtasks and stages</div></div>
            <Toggle on={false} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="eyebrow">HISTORY</div>
            {[...t.log].reverse().map((x, i) => (
              <div key={i} style={{ display: 'flex', gap: 10, fontSize: 12.5, color: '#b9b9c2' }}><div style={{ width: 6, height: 6, borderRadius: '50%', background: '#3a3a42', marginTop: 6, flexShrink: 0 }} />{x}</div>
            ))}
          </div>
        </div>
      </aside>
    </>
  );
}
