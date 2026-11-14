import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Check, CORAL, Flags, GREEN, Page, Seg, look, useCourseColor, useStats } from '../lib/ui';
import { isDone, isOverdue } from '../lib/logic';
import { relLower, relTo, wmd } from '../lib/dates';
import type { Task } from '../types';

const GROUPS = ['Overdue', 'Today', 'Tomorrow', 'Later this week', 'Next week & beyond', 'Earlier'];

export default function AllTasks() {
  const tasksAll = useStore(s => s.tasks), courses = useStore(s => s.courses), today = useStore(s => s.today), justDone = useStore(s => s.justDone);
  const col = useCourseColor(); const st = useStore.getState; const { counts } = useStats();
  const [mode, setMode] = useState<'list' | 'table'>('list'); const [groupBy, setGroupBy] = useState('due');
  const [search, setSearch] = useState(''); const [status, setStatus] = useState<'Open' | 'Done' | 'All'>('Open');
  const [course, setCourse] = useState('All'); const [multiOnly, setMultiOnly] = useState(false);
  const [sel, setSel] = useState<Record<string, true>>({});

  const tasks = tasksAll.filter(t => !t.archived);
  const q = search.trim().toLowerCase();
  const list = useMemo(() => tasks.filter(t => (status === 'All' || (status === 'Open' ? !isDone(t) : isDone(t))) && (course === 'All' || t.course === course) && (!multiOnly || t.multi) && (!q || (t.title + ' ' + t.course + ' ' + t.source).toLowerCase().includes(q))).sort((a, b) => a.due - b.due),
    [tasks, status, course, multiOnly, q]);

  const bucket = (t: Task) => {
    if (groupBy === 'course') return t.course; if (groupBy === 'source') return t.source;
    if (groupBy === 'status') return t.multi ? t.stage : t.done ? 'Done' : 'To do';
    if (t.due < today) return isOverdue(t, today) ? 'Overdue' : 'Earlier';
    if (t.due === today) return 'Today'; if (t.due === today + 1) return 'Tomorrow';
    if (t.due <= today - ((today + 3) % 7) + 6) return 'Later this week';
    return 'Next week & beyond';
  };
  const groups = useMemo(() => {
    const m = new Map<string, Task[]>(); list.forEach(t => { const k = bucket(t); (m.get(k) || m.set(k, []).get(k)!).push(t); });
    return [...m.entries()].sort((a, b) => (groupBy === 'due' ? GROUPS.indexOf(a[0]) - GROUPS.indexOf(b[0]) : 0));
  }, [list, groupBy, today]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = tasks.filter(t => !isDone(t));
  const od = open.filter(t => isOverdue(t, today)), behind = open.filter(t => !t.multi && !t.exam && t.sched < today), slipped = open.filter(t => t.slips > 0);
  const wk = tasks.filter(t => t.due >= today - ((today + 3) % 7) && t.due <= today - ((today + 3) % 7) + 6);
  const wkPct = wk.length ? Math.round((wk.filter(isDone).length / wk.length) * 100) : 0;
  const banner = od.length ? { t: `${od.length} overdue`, c: 'oklch(0.66 0.19 25)', bg: '#1a1214', b: 'oklch(0.66 0.19 25 / .35)' }
    : behind.length ? { t: `${behind.length} behind`, c: 'oklch(0.8 0.14 75)', bg: '#1a1712', b: 'oklch(0.8 0.14 75 / .3)' }
    : { t: 'Up to date', c: GREEN, bg: '#111a14', b: 'oklch(0.72 0.15 150 / .3)' };
  void counts;

  const selIds = Object.keys(sel); const toggleSel = (id: string) => setSel(s => { const n = { ...s }; if (n[id]) delete n[id]; else n[id] = true; return n; });
  const dueText = (t: Task) => (isOverdue(t, today) ? 'Was due ' + relLower(t.due, today) : t.due === today ? 'Due today' : 'Due ' + relLower(t.due, today));
  const dueColor = (t: Task) => (isDone(t) ? 'oklch(0.75 0.1 150)' : isOverdue(t, today) ? 'oklch(0.72 0.17 25)' : t.due === today ? CORAL : '#8d8d97');

  const Row = ({ t }: { t: Task }) => {
    const l = look(t, col(t.course), justDone);
    return (
      <div className="row-hover" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderTop: '1px solid #1c1c21', opacity: l.done ? 0.85 : 1 }}>
        <button onClick={() => toggleSel(t.id)} title="Select" style={{ flexShrink: 0, width: 15, height: 15, borderRadius: 4, border: `1.5px solid ${sel[t.id] ? CORAL : '#3a3a42'}`, background: sel[t.id] ? CORAL : 'transparent', padding: 0 }} />
        <Check done={l.done} size={18} radius={9} font={11} pulse={l.pulse} onClick={() => st().toggle(t.id)} />
        <div style={{ width: 3, height: 22, borderRadius: 3, background: l.edge }} />
        <div onClick={() => st().open(t.id)} style={{ flex: 1, minWidth: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 14, fontWeight: 500, color: l.titleColor }}>{t.title}</span>
          {t.multi && <span style={{ fontSize: 10.5, color: '#a9a9b3', background: '#22222a', borderRadius: 4, padding: '2px 6px' }}>{t.stage}</span>}
          <Flags t={t} today={today} />
        </div>
        <span className="mono" style={{ fontSize: 12, color: '#8d8d97', width: 58 }}>{t.course}</span>
        <span style={{ fontSize: 12, color: '#8d8d97', width: 82 }}>{t.source}</span>
        <span style={{ fontSize: 12, color: dueColor(t), width: 120, textAlign: 'right', whiteSpace: 'nowrap' }}>{dueText(t)}</span>
        <button className="ghost del" onClick={() => st().requestDelete(t.id)} title="Delete task" style={{ flexShrink: 0, width: 26, height: 26, fontSize: 15, padding: 0, color: '#4a4a54' }}>×</button>
      </div>
    );
  };

  return (
    <Page max={1240} pad="28px 28px 64px" label="All Tasks">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div><div style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.025em' }}>All Tasks</div><div style={{ fontSize: 13, color: '#8d8d97', marginTop: 3 }}>{list.length} tasks</div></div>
        <Seg items={[['list', 'List'], ['table', 'Table']]} value={mode} onChange={v => setMode(v as 'list' | 'table')} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 10 }}>
        <div style={{ background: banner.bg, border: `1px solid ${banner.b}`, borderRadius: 12, padding: '14px 16px' }}><div style={{ fontSize: 12, color: '#a9a9b3' }}>Status</div><div style={{ fontSize: 18, fontWeight: 700, marginTop: 4, color: banner.c }}>{banner.t}</div></div>
        <div className="card" style={{ padding: '14px 16px' }}><div style={{ fontSize: 12, color: '#a9a9b3' }}>This week</div><div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>{wkPct}% complete</div><div style={{ height: 4, borderRadius: 4, background: '#24242a', marginTop: 10, overflow: 'hidden' }}><div style={{ height: '100%', width: wkPct + '%', background: GREEN }} /></div></div>
        <div className="card" style={{ padding: '14px 16px' }}><div style={{ fontSize: 12, color: '#a9a9b3' }}>Overdue</div><div style={{ fontSize: 18, fontWeight: 700, marginTop: 4, color: od.length ? 'oklch(0.66 0.19 25)' : GREEN }}>{od.length}</div></div>
        <div className="card" style={{ padding: '14px 16px' }}><div style={{ fontSize: 12, color: '#a9a9b3' }}>Slipped</div><div style={{ fontSize: 18, fontWeight: 700, marginTop: 4, color: 'oklch(0.82 0.14 75)' }}>{slipped.length}</div></div>
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <input className="inp" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search tasks…" style={{ flex: 1, minWidth: 220 }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#8d8d97' }}>Group
          <select value={groupBy} onChange={e => setGroupBy(e.target.value)} className="btn" style={{ background: '#151519', border: '1px solid #26262c', padding: '7px 8px', fontSize: 13 }}><option value="due">Due date</option><option value="course">Course</option><option value="source">Source</option><option value="status">Status</option></select>
        </div>
        <Seg small items={[['Open', 'Open'], ['Done', 'Done'], ['All', 'All']]} value={status} onChange={v => setStatus(v as typeof status)} />
        <button className="btn" onClick={() => setMultiOnly(!multiOnly)} style={{ background: multiOnly ? '#22222a' : 'transparent', borderColor: multiOnly ? '#44444e' : '#26262c' }}>Multi-day only</button>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {['All', ...courses.map(c => c.num), 'Personal'].map(c => (
          <button key={c} onClick={() => setCourse(c)} className="mono" style={{ display: 'flex', alignItems: 'center', gap: 7, background: course === c ? '#22222a' : 'transparent', border: `1px solid ${course === c ? '#44444e' : '#26262c'}`, borderRadius: 999, padding: '5px 11px', fontSize: 12, color: '#d8d8de' }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: c === 'All' ? '#ececef' : col(c) }} />{c}
          </button>
        ))}
      </div>
      {selIds.length > 0 && (
        <div style={{ position: 'sticky', top: 12, zIndex: 5, display: 'flex', alignItems: 'center', gap: 10, background: '#1d1d22', border: '1px solid #34343c', borderRadius: 10, padding: '8px 10px 8px 14px', boxShadow: '0 10px 30px rgba(0,0,0,.4)' }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{selIds.length} selected</span>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button className="btn" onClick={() => { selIds.forEach(id => { const t = tasks.find(x => x.id === id); if (t && !t.multi) st().moveTo(id, Math.max(today, t.sched) + 1); }); setSel({}); }} style={{ background: '#26262c', border: 0 }}>Move to tomorrow</button>
            <button onClick={() => { st().markDone(selIds); setSel({}); }} style={{ background: GREEN, color: '#0c0c0e', border: 0, borderRadius: 7, padding: '6px 11px', fontSize: 12.5, fontWeight: 600 }}>Mark done</button>
            <button className="btn-del" onClick={() => { st().deleteMany(selIds); setSel({}); }} style={{ padding: '6px 11px', borderRadius: 7 }}>Delete</button>
            <button onClick={() => setSel({})} style={{ background: 'transparent', border: 0, padding: '6px 9px', fontSize: 12.5, color: '#8d8d97' }}>Clear</button>
          </div>
        </div>
      )}
      {mode === 'list' && groups.map(([title, ts]) => (
        <div key={title} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '6px 4px 2px' }}><span style={{ fontSize: 13, fontWeight: 600 }}>{title}</span><span className="mono" style={{ fontSize: 12, color: '#6d6d77' }}>{ts.length}</span></div>
          <div className="card" style={{ overflow: 'hidden' }}>{ts.map((t, i) => <div key={t.id} style={i === 0 ? { marginTop: -1 } : undefined}><Row t={t} /></div>)}</div>
        </div>
      ))}
      {mode === 'table' && (
        <div className="card" style={{ overflow: 'auto' }}>
          <div style={{ minWidth: 860 }}>
            {(() => { const g = '36px minmax(220px,2fr) 90px 100px 120px 120px 110px minmax(120px,1fr)'; return (<>
              <div style={{ display: 'grid', gridTemplateColumns: g, fontSize: 11, letterSpacing: '.06em', color: '#6d6d77', fontWeight: 600, padding: '10px 12px', borderBottom: '1px solid #222228' }}><span /><span>TITLE</span><span>COURSE</span><span>SOURCE</span><span>DUE</span><span>SCHEDULED</span><span>STATUS</span><span>FLAGS</span></div>
              {list.map(t => (
                <div key={t.id} className="row-hover" style={{ display: 'grid', gridTemplateColumns: g, alignItems: 'center', fontSize: 13, padding: '9px 12px', borderTop: '1px solid #1a1a1f', opacity: isDone(t) ? 0.6 : 1 }}>
                  <button onClick={() => toggleSel(t.id)} style={{ width: 15, height: 15, borderRadius: 4, border: `1.5px solid ${sel[t.id] ? CORAL : '#3a3a42'}`, background: sel[t.id] ? CORAL : 'transparent', padding: 0 }} />
                  <span onClick={() => st().open(t.id)} style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer', fontWeight: 500, minWidth: 0 }}><span style={{ width: 3, height: 16, borderRadius: 3, background: col(t.course), flexShrink: 0 }} /><span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textDecoration: isDone(t) ? 'line-through' : 'none' }}>{t.title}</span></span>
                  <span className="mono" style={{ fontSize: 12, color: '#a9a9b3' }}>{t.course}</span><span style={{ color: '#a9a9b3' }}>{t.source}</span>
                  <span style={{ color: dueColor(t) }}>{relTo(t.due, today) === wmd(t.due) ? wmd(t.due) : relTo(t.due, today)}</span><span style={{ color: '#a9a9b3' }}>{relTo(t.sched, today)}</span>
                  <span style={{ color: '#a9a9b3' }}>{t.multi ? t.stage : t.done ? 'Done' : 'To do'}</span><span style={{ display: 'flex', gap: 5 }}><Flags t={t} today={today} /></span>
                </div>
              ))}</>); })()}
          </div>
        </div>
      )}
      {!list.length && <div style={{ textAlign: 'center', color: '#6d6d77', fontSize: 14, padding: '48px 0' }}>{tasks.length ? 'No tasks match these filters.' : 'No tasks yet. Press N to add your first one.'}</div>}
    </Page>
  );
}
