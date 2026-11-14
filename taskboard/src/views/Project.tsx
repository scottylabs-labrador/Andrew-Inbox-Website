import { useState } from 'react';
import { useStore } from '../store';
import { GREEN, Seg, colorOfCol, paceStyle, useCourseColor } from '../lib/ui';
import { colsOf, colWeight, paceOf, progressLabel } from '../lib/logic';
import { md, relTo, wmd } from '../lib/dates';
import DateTime from '../components/DateTime';
import type { Sub } from '../types';

type D = { mode: 'sub'; i: number } | { mode: 'card'; id: string } | null;
let drag: D = null;

export default function Project() {
  const id = useStore(s => s.taskId), tasks = useStore(s => s.tasks), allSubs = useStore(s => s.subs), today = useStore(s => s.today), back = useStore(s => s.back);
  const col = useCourseColor(); const st = useStore.getState;
  const [pickSub, setPickSub] = useState<string | null>(null); const [dueOpen, setDueOpen] = useState(false); const [view, setView] = useState<'board' | 'list'>('board'); const [newSub, setNewSub] = useState(''); const [drafts, setDrafts] = useState<Record<string, string>>({});
  const T = tasks.find(t => t.id === id);
  if (!T || !T.multi) return <div style={{ padding: 40, color: '#8d8d97' }}>Project not found. <button className="btn" onClick={() => st().go('calendar')}>Back</button></div>;

  const subs = allSubs.filter(s => s.taskId === T.id).sort((a, b) => a.pos - b.pos);
  const cols = colsOf(T); const p = progressLabel(T, subs);
  const late = subs.filter(s => s.day < today && s.state !== 'done').length;
  const od = T.stage !== 'Done' && T.due < today; const complete = T.stage === 'Done';
  const color = complete ? GREEN : col(T.course);
  const pace = paceOf(T, subs, today); const pc = paceStyle(pace.state);
  const backLabel = ({ home: 'Home', today: 'Today', calendar: 'Calendar', all: 'All Tasks', progress: 'Progress', focus: 'Focus', settings: 'Settings', task: 'Calendar' } as Record<string, string>)[back];
  const hasLink = !!T.link && (T.source === 'Canvas' || T.source === 'Gradescope');

  const dropOn = (colId: string) => ({ onDragOver: (e: React.DragEvent) => e.preventDefault(), onDrop: (e: React.DragEvent) => { e.preventDefault(); const g = drag; drag = null; if (g && g.mode === 'card') st().setSubState(g.id, colId); } });
  const cardDrag = (s: Sub) => ({ draggable: true, onDragStart: (e: React.DragEvent) => { drag = { mode: 'card', id: s.id }; try { e.dataTransfer.setData('text/plain', 's'); } catch { /* noop */ } } });

  return (
    <div data-screen-label="Task Page" style={{ maxWidth: 1080, margin: '0 auto', padding: '24px 32px 64px', display: 'flex', flexDirection: 'column', gap: 22 }}>
      <button onClick={() => st().goBack()} style={{ alignSelf: 'flex-start', background: 'none', border: 0, color: '#8d8d97', fontSize: 13, padding: '4px 0' }}>← Back to {backLabel}</button>
      <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ width: 4, alignSelf: 'stretch', borderRadius: 4, background: color }} />
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 12, color: '#8d8d97' }}><select value={T.course} onChange={e => st().setCourseOf(T.id, e.target.value)} className="mono" style={{ background: 'transparent', border: 0, color: '#8d8d97', fontSize: 12, padding: 0 }}>{[...new Set(['Personal', ...useStore.getState().courses.map(c => c.num), T.course])].map(c => <option key={c} value={c}>{c}</option>)}</select><span>·</span><span>{T.source}</span><span>·</span><span>Multi-day</span></div>
          <input key={T.id + T.title} defaultValue={T.title} aria-label="Project title" className="title-edit" spellCheck={false}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = T.title; e.currentTarget.blur(); } }}
            onBlur={e => st().rename(T.id, e.currentTarget.value)}
            style={{ display: 'block', width: '100%', background: 'transparent', border: '1px solid transparent', borderRadius: 8, padding: '2px 6px', margin: '6px -7px 0', outline: 'none', color: '#ececef', fontFamily: 'inherit', fontSize: 30, fontWeight: 700, letterSpacing: '-0.025em' }} />
        </div>
        <button className="btn-del" onClick={() => st().requestDelete(T.id)} style={{ padding: '8px 12px', fontSize: 13 }}>Delete</button>
        {hasLink && <a className="btn" href={T.link!} target="_blank" rel="noreferrer" style={{ fontSize: 13, padding: '8px 12px' }}>Open in {T.source} ↗</a>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 10 }}>
        <div data-dt-trigger className="card hov" onClick={() => setDueOpen(o => !o)} style={{ borderRadius: 10, padding: '12px 14px', cursor: 'pointer' }}><div style={{ fontSize: 11.5, color: '#8d8d97' }}>Due <span style={{ color: '#6d6d77' }}>✎</span></div><div style={{ fontSize: 15, fontWeight: 600, marginTop: 4, color: od ? 'oklch(0.66 0.19 25)' : '#ececef' }}>{wmd(T.due)}{T.dueTime ? ' · ' + T.dueTime : ''}</div></div>
        <div className="card" style={{ borderRadius: 10, padding: '12px 14px' }}><div style={{ fontSize: 11.5, color: '#8d8d97' }}>Scheduled</div><div style={{ fontSize: 15, fontWeight: 600, marginTop: 4 }}>{md(T.start!)} → {md(T.end!)}</div></div>
        <div className="card" style={{ borderRadius: 10, padding: '12px 14px' }}><div style={{ fontSize: 11.5, color: '#8d8d97' }}>Progress</div><div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}><div style={{ flex: 1, height: 5, borderRadius: 5, background: '#24242a', overflow: 'hidden' }}><div style={{ height: '100%', width: p.pct + '%', background: color, transition: 'width .3s' }} /></div><span className="mono" style={{ fontSize: 12 }}>{p.full}</span></div></div>
        <div role="status" style={{ gridColumn: 'span 2', background: pc.bg, border: `1px solid ${pc.border}`, boxShadow: `0 0 26px ${pc.glow}`, borderRadius: 10, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 40, height: 40, borderRadius: '50%', background: pc.color, color: '#0c0c0e', display: 'grid', placeItems: 'center', fontSize: 22, fontWeight: 800, flexShrink: 0, animation: pace.state === 'behind' ? 'donePulse 1.6s ease-out infinite' : 'none' }}>{pc.icon}</div>
          <div><div style={{ fontSize: 11.5, color: '#8d8d97' }}>Pace</div><div style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em', color: pc.color, lineHeight: 1.2 }}>{pace.label}</div><div style={{ fontSize: 12.5, color: '#b9b9c2', marginTop: 2 }}>{pace.msg}</div></div>
        </div>
      </div>
      {dueOpen && <div style={{ maxWidth: 360 }}><DateTime day={T.due} time={T.dueTime} today={today} onClose={() => setDueOpen(false)} onDay={d => st().setDue(T.id, d, T.dueTime)} onTime={tm => st().setDue(T.id, T.due, tm)} /></div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ fontSize: 15, fontWeight: 600 }}>Subtasks <span style={{ fontSize: 12, color: '#6d6d77', fontWeight: 400 }}>Drag cards between columns · rename or add columns</span></div>
          <Seg small items={[['board', 'Board'], ['list', 'List']]} value={view} onChange={v => setView(v as 'board' | 'list')} />
        </div>
        {view === 'list' && (
          <div className="card" style={{ overflow: 'hidden' }}>
            {subs.map((s, i) => { const d = s.state === 'done'; return (
              <div key={s.id} draggable onDragStart={e => { drag = { mode: 'sub', i }; try { e.dataTransfer.setData('text/plain', 's'); } catch { /* noop */ } }} onDragOver={e => e.preventDefault()}
                onDrop={e => { e.preventDefault(); const g = drag; drag = null; if (g && g.mode === 'sub') st().reorderSubs(T.id, g.i, i); }}
                className="row-hover" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: '10px 14px', borderTop: '1px solid #1c1c21' }}>
                <span style={{ color: '#45454e', cursor: 'grab', fontSize: 12, letterSpacing: -2 }}>⋮⋮</span>
                <button onClick={() => st().toggleSub(T.id, s.id)} aria-label="Toggle" style={{ flexShrink: 0, width: 20, height: 20, borderRadius: 6, border: `2px solid ${d ? GREEN : '#4a4a54'}`, background: d ? GREEN : 'transparent', color: '#0c0c0e', fontSize: 12, fontWeight: 700, display: 'grid', placeItems: 'center', padding: 0 }}>{d ? '✓' : ''}</button>
                <span style={{ flex: 1, fontSize: 14, color: d ? 'oklch(0.88 0.1 150)' : '#ececef' }}>{s.t}</span>
                {!d && s.day < today && <span className="flag flag-sl">Behind</span>}
                <button data-dt-trigger onClick={() => setPickSub(p => (p === s.id ? null : s.id))} className="btn" style={{ padding: '4px 8px', fontSize: 12 }}>📅 {relTo(s.day, today)}</button>
                <button onClick={() => st().removeSub(s.id)} title="Remove" style={{ background: 'none', border: 0, color: '#55555e', fontSize: 14 }}>×</button>
                {pickSub === s.id && <div style={{ flexBasis: '100%', maxWidth: 360, marginLeft: 32 }}><DateTime day={s.day} time={null} today={today} onClose={() => setPickSub(null)} onDay={dd => { st().setSubDay(s.id, dd); setPickSub(null); }} /></div>}
              </div>); })}
            <div style={{ display: 'flex', gap: 8, padding: '10px 14px', borderTop: '1px solid #1c1c21' }}>
              <input value={newSub} onChange={e => setNewSub(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && newSub.trim()) { st().addSub(T.id, newSub.trim()); setNewSub(''); } }} placeholder="Add a subtask and press Enter" style={{ flex: 1, background: 'transparent', border: 0, outline: 'none', fontSize: 14 }} />
            </div>
          </div>
        )}
        {view === 'board' && (
          <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 6, alignItems: 'flex-start' }}>
            {cols.map((c, ci) => {
              const items = subs.filter(s => s.state === c.id);
              return (
                <div key={c.id} {...dropOn(c.id)} style={{ flex: '1 0 210px', maxWidth: 300, background: '#111114', border: '1px solid #1e1e23', borderRadius: 12, padding: 10, display: 'flex', flexDirection: 'column', gap: 8, minHeight: 300 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: colorOfCol(c.id, ci), flexShrink: 0, marginLeft: 4 }} />
                    <input defaultValue={c.name} key={c.id + c.name} title="Rename column" onBlur={e => { const v = e.target.value.trim(); if (v && v !== c.name) st().setCols(T.id, a => a.map(y => (y.id === c.id ? { ...y, name: v } : y))); }}
                      onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                      style={{ flex: 1, minWidth: 0, background: 'transparent', border: '1px solid transparent', borderRadius: 6, padding: '3px 5px', fontSize: 13, fontWeight: 600, outline: 'none' }} />
                    <span className="mono" style={{ fontSize: 12, color: '#6d6d77' }}>{items.length}</span>
                    <span title="How much a card in this column counts toward progress" className="mono" style={{ fontSize: 10.5, color: '#8d8d97', background: '#1a1a1f', borderRadius: 4, padding: '1px 5px' }}>{Math.round(colWeight(cols, ci, c.id) * 100)}%</span>
                    {c.id !== 'done' && ci !== 0 && !items.length && <button onClick={() => st().setCols(T.id, a => a.filter(y => y.id !== c.id))} title="Delete empty column" style={{ background: 'none', border: 0, color: '#55555e', fontSize: 14, padding: '0 2px' }}>×</button>}
                  </div>
                  {items.map(s => { const d = s.state === 'done'; return (
                    <div key={s.id} {...cardDrag(s)} className="hov" style={{ background: d ? 'oklch(0.72 0.15 150 / .17)' : '#1a1a1f', border: `1px solid ${d ? 'oklch(0.72 0.15 150 / .5)' : '#2a2a31'}`, borderLeft: `3px solid ${d ? GREEN : color}`, borderRadius: 8, padding: 10, cursor: 'grab', fontSize: 13, display: 'flex', flexDirection: 'column', gap: 6, transition: 'background .25s' }}>
                      <span style={{ fontWeight: 500, color: d ? 'oklch(0.88 0.1 150)' : '#ececef' }}>{s.t}</span>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <button data-dt-trigger onClick={() => setPickSub(p => (p === s.id ? null : s.id))} title="Change date" className="mono" style={{ fontSize: 11, color: '#a9a9b3', background: '#222228', border: '1px solid #2e2e36', borderRadius: 6, padding: '2px 7px' }}>📅 {relTo(s.day, today)}</button>
                        {!d && s.day < today && <span className="flag flag-sl">Behind</span>}
                        <button onClick={() => st().removeSub(s.id)} title="Remove card" className="ghost" style={{ fontSize: 13, padding: '0 4px', border: 0, marginLeft: 'auto' }}>×</button>
                      </div>
                      {pickSub === s.id && <DateTime day={s.day} time={null} today={today} onClose={() => setPickSub(null)} onDay={dd => { st().setSubDay(s.id, dd); setPickSub(null); }} />}
                    </div>); })}
                  <input value={drafts[c.id] || ''} onChange={e => setDrafts(d => ({ ...d, [c.id]: e.target.value }))} placeholder="+ Add a card"
                    onKeyDown={e => { if (e.key !== 'Enter') return; const v = (drafts[c.id] || '').trim(); if (!v) return; st().addSub(T.id, v, c.id); setDrafts(d => ({ ...d, [c.id]: '' })); }}
                    style={{ background: 'transparent', border: '1px dashed #26262c', borderRadius: 8, padding: '8px 10px', fontSize: 12.5, outline: 'none' }} />
                </div>
              );
            })}
            <button onClick={() => st().setCols(T.id, a => { const di = a.findIndex(y => y.id === 'done'); const n = a.slice(); n.splice(di < 0 ? n.length : di, 0, { id: 'c' + Date.now().toString(36), name: 'New column' }); return n; })}
              style={{ flex: '0 0 150px', height: 44, border: '1px dashed #2e2e36', background: 'transparent', borderRadius: 12, color: '#8d8d97', fontSize: 13 }}>+ Add column</button>
          </div>
        )}
        <div style={{ fontSize: 15, fontWeight: 600, marginTop: 10 }}>Notes</div>
        <textarea value={T.notes} onChange={e => st().setNotes(T.id, e.target.value)} placeholder="Notes, links, anything useful…" style={{ minHeight: 120, background: '#121215', border: '1px solid #222228', borderRadius: 12, padding: '12px 14px', fontSize: 14, lineHeight: 1.55, resize: 'vertical', outline: 'none' }} />
      </div>
      <div className="card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="eyebrow">ACTIVITY</div>
        {[...T.log].reverse().map((l, i) => <div key={i} style={{ display: 'flex', gap: 10, fontSize: 12.5, color: '#b9b9c2', lineHeight: 1.4 }}><div style={{ width: 6, height: 6, borderRadius: '50%', background: '#3a3a42', marginTop: 6, flexShrink: 0 }} />{l}</div>)}
      </div>
    </div>
  );
}
