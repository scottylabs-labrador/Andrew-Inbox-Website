import { useState } from 'react';
import { useStore } from '../store';
import { BLUE, Check, CORAL, DelBtn, GREEN, PURPLE, Page, Seg, TaskTitle, look, useCourseColor, useStats } from '../lib/ui';
import { colsOf, statusOf, upcomingExams } from '../lib/logic';
import type { Status } from '../lib/logic';
import { FULLM, FULLWD, dayOfMonth, monthOf, relLower, wday, wmd } from '../lib/dates';
import type { Task } from '../types';

interface Row {
  key: string; title: string; open: boolean; color: string; rank: number; order: number;
  tag: string; tagColor: string; tagW: number; canPush: boolean; rowBg: string; rowBorder: string; titleColor: string;
  done: boolean; /** ideal = nice-to-have, not counted */ bonus?: boolean; status: Status; setStatus: (s: Status) => void; pulse: boolean; taskId?: string; onToggle: () => void; onOpen: () => void; onPush?: () => void;
}

export default function Today() {
  const today = useStore(s => s.today), justDone = useStore(s => s.justDone), user = useStore(s => s.user), allTasks = useStore(s => s.tasks);
  const col = useCourseColor(); const { tc, streak } = useStats(); const st = useStore.getState;
  const [mode, setModeRaw] = useState<'list' | 'board'>(() => { try { return localStorage.getItem('today-mode') === 'board' ? 'board' : 'list'; } catch { return 'list'; } });
  const setMode = (m: 'list' | 'board') => { setModeRaw(m); try { localStorage.setItem('today-mode', m); } catch { /* noop */ } };
  const [over, setOver] = useState<Status | null>(null);
  const exams = upcomingExams(allTasks, today).filter(e => e.due - today <= 21).slice(0, 3);
  const date = `${FULLWD[wday(today)]}, ${FULLM[monthOf(today)]} ${dayOfMonth(today)}`;

  const simpleRow = (t: Task, i: number): Row => {
    const l = look(t, col(t.course), justDone); const span = t.multi; const od = !span && !l.done && t.due < today;
    if (t.ideal) {
      return { key: t.id, taskId: t.id, title: t.title, open: !l.done, color: l.edge, order: i, done: l.done, pulse: l.pulse, bonus: true,
        rank: 5, tag: 'Ideal · ' + (t.sched < today && !l.done ? 'since ' + relLower(t.sched, today) : 'bonus'), tagColor: l.done ? '#6d6d77' : PURPLE, tagW: 500,
        status: statusOf(t), setStatus: s => st().setStatus(t.id, s), canPush: !l.done, rowBg: l.rowBg, rowBorder: l.rowBorder, titleColor: l.titleColor,
        onToggle: () => st().toggle(t.id), onOpen: () => st().open(t.id), onPush: () => st().moveTo(t.id, Math.max(today, t.sched) + 1) };
    }
    const tag = span ? `Day ${today - t.start! + 1} of ${t.end! - t.start! + 1} · ${t.due === today ? 'due today' : 'due ' + relLower(t.due, today)}`
      : l.examOpen ? 'Exam' : od ? 'Overdue' : t.due === today ? 'Due today' : 'Due ' + relLower(t.due, today);
    return { key: t.id, taskId: t.id, title: t.title, open: !l.done, color: l.edge, order: i, done: l.done, pulse: l.pulse,
      rank: t.exam ? 0 : t.due < today ? 1 : t.due === today || span ? 2 : 4, tag,
      tagColor: l.examOpen ? '#fff' : od ? 'oklch(0.72 0.17 25)' : t.due === today ? CORAL : '#6d6d77', tagW: l.examOpen || od ? 600 : 400,
      status: statusOf(t), setStatus: s => st().setStatus(t.id, s), canPush: !l.done && !span, rowBg: l.rowBg, rowBorder: l.rowBorder, titleColor: l.titleColor,
      onToggle: () => st().toggle(t.id), onOpen: () => st().open(t.id), onPush: () => st().moveTo(t.id, Math.max(today, t.sched) + 1) };
  };
  const simple = [...tc.overdue, ...tc.due, ...tc.sch, ...tc.spans, ...tc.ideal].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map(simpleRow);
  const steps: Row[] = tc.steps.map(({ task, sub }, i) => {
    const d = sub.state === 'done'; const cols = colsOf(task); const first = cols[0].id;
    const doingCol = (cols.find(c => c.id === 'doing') || cols.find((c, ci) => ci > 0 && c.id !== 'done'))?.id ?? first;
    const status: Status = d ? 'done' : sub.state === first ? 'todo' : 'doing';
    const colFor = (s: Status) => (s === 'done' ? 'done' : s === 'doing' ? doingCol : first);
    const doing = status === 'doing';
    return { key: sub.id, status, setStatus: s => st().setSubState(sub.id, colFor(s)), title: sub.t, open: !d, color: d ? GREEN : doing ? BLUE : col(task.course), order: 1000 + i, rank: 3, tag: task.title, tagColor: '#6d6d77', tagW: 400, canPush: !d, done: d, pulse: false,
      onPush: () => {
        const nd = Math.max(today, sub.day) + 1;
        if (task.end != null && nd > task.end && !window.confirm(`Pushing this to ${wmd(nd)} is past the end of “${task.title}” (${wmd(task.end)}). Push it anyway?`)) return;
        st().setSubDay(sub.id, nd);
      },
      rowBg: d ? 'oklch(0.72 0.15 150 / .13)' : doing ? 'oklch(0.72 0.14 240 / .12)' : '#121215', rowBorder: d ? 'oklch(0.72 0.15 150 / .35)' : doing ? 'oklch(0.72 0.14 240 / .4)' : '#1e1e23', titleColor: d ? 'oklch(0.88 0.1 150)' : doing ? 'oklch(0.9 0.07 240)' : '#ececef',
      taskId: task.id, onToggle: () => st().toggleSub(task.id, sub.id), onOpen: () => st().open(task.id) };
  });
  const all = [...simple, ...steps];
  const rows = [...all].sort((a, b) => a.rank - b.rank || a.order - b.order); // stable: done rows stay where they were
  const left = all.filter(r => r.open && !r.bonus).length; const bonusLeft = all.filter(r => r.open && r.bonus).length;
  const pct = tc.wTotal ? Math.round((tc.wDone / tc.wTotal) * 100) : 0; // quick tasks weigh less
  const headline = left === 0 ? 'All clear.' : left === 1 ? 'One thing today.' : left + ' things today.';
  const allDone = tc.total > 0 && tc.doneCount === tc.total;

  return (
    <Page max={mode === 'board' ? 1040 : 720} pad="44px 32px 64px" gap={24} label="Today">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}><div><div style={{ fontSize: 13, color: '#8d8d97', fontWeight: 500 }}>{date}</div><div style={{ fontSize: 34, fontWeight: 700, letterSpacing: '-0.03em', marginTop: 4 }}>{headline}</div></div><Seg small items={[['list', 'List'], ['board', 'Board']]} value={mode} onChange={v => setMode(v as 'list' | 'board')} /></div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ flex: 1, height: 6, borderRadius: 6, background: '#1d1d22', overflow: 'hidden' }}><div style={{ height: '100%', width: pct + '%', background: GREEN, borderRadius: 6, transition: 'width .5s cubic-bezier(.3,1.4,.5,1)' }} /></div>
          <span style={{ fontSize: 12.5, color: '#8d8d97', whiteSpace: 'nowrap' }}>{tc.doneCount} of {tc.total} done{bonusLeft ? <span style={{ color: PURPLE }}>{` · +${bonusLeft} ideal`}</span> : ''}{user.settings.streaks ? ` · ${streak}-day streak` : ''}</span>
        </div>
      </div>
      {exams.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {exams.map(e => {
            const n = e.due - today; const soon = n <= 2;
            return (
              <button key={e.id} onClick={() => st().open(e.id)} className="hov" style={{ display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left', background: soon ? 'oklch(0.3 0.11 25)' : '#17141a', border: `1px solid ${soon ? 'oklch(0.5 0.17 25)' : '#2c2226'}`, borderRadius: 12, padding: '12px 16px' }}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'oklch(0.62 0.21 25)', flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14.5, fontWeight: 600 }}>{e.title} <span className="mono" style={{ fontSize: 12, color: '#a9a9b3', fontWeight: 400 }}>{e.course}</span></div>
                  <div style={{ fontSize: 12, color: '#a9a9b3', marginTop: 2 }}>{wmd(e.due)}{e.dueTime ? ' · ' + e.dueTime : ''}</div>
                </div>
                <span style={{ fontSize: 13, fontWeight: 700, color: soon ? '#fff' : 'oklch(0.78 0.14 25)', whiteSpace: 'nowrap' }}>{n === 0 ? 'Exam today' : n === 1 ? 'Exam tomorrow' : `Exam in ${n} days`}</span>
              </button>
            );
          })}
        </div>
      )}
      {allDone && (
        <div style={{ background: '#111a14', border: '1px solid oklch(0.45 0.08 150)', borderRadius: 16, padding: '44px 32px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, animation: 'rise .35s ease' }}>
          <div style={{ width: 56, height: 56, borderRadius: '50%', background: GREEN, display: 'grid', placeItems: 'center', color: '#0c0c0e', fontSize: 28, fontWeight: 700, animation: 'pop .5s ease' }}>✓</div>
          <div style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em', marginTop: 6 }}>Day cleared.</div>
          <div style={{ fontSize: 14, color: '#a9c2ad' }}>Everything scheduled is done.{user.settings.streaks ? ` ${streak}-day par streak.` : ''}</div>
          <button className="btn" onClick={() => { useStore.getState().go('calendar'); }} style={{ marginTop: 10, padding: '8px 14px', fontSize: 13 }}>Look ahead at tomorrow</button>
        </div>
      )}
      {tc.total === 0 && !tc.ideal.length && <div style={{ color: '#6d6d77', fontSize: 14, textAlign: 'center', padding: '24px 0' }}>Nothing scheduled today. Press <span className="mono">N</span> to add something.</div>}
      {mode === 'board' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 10, alignItems: 'start' }}>
          {([['todo', 'Not done', '#6d6d77'], ['doing', 'In progress', BLUE], ['done', 'Done', GREEN]] as [Status, string, string][]).map(([s, label, dot]) => {
            const items = rows.filter(r => r.status === s); const next: Status = s === 'todo' ? 'doing' : 'done'; const prev: Status = s === 'done' ? 'doing' : 'todo';
            return (
              <div key={s} onDragOver={e => { e.preventDefault(); setOver(s); }} onDragLeave={() => setOver(o => (o === s ? null : o))}
                onDrop={e => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/plain'); rows.find(r => r.key === id)?.setStatus(s); }}
                style={{ background: '#111114', border: `1px solid ${over === s ? dot : '#1e1e23'}`, borderRadius: 12, padding: 10, display: 'flex', flexDirection: 'column', gap: 8, minHeight: 200, transition: 'border-color .15s' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 4px' }}><div style={{ width: 8, height: 8, borderRadius: '50%', background: dot }} /><span style={{ fontSize: 13, fontWeight: 600, flex: 1 }}>{label}</span><span className="mono" style={{ fontSize: 12, color: '#6d6d77' }}>{items.length}</span></div>
                {items.map(k => (
                  <div key={k.key} draggable onDragStart={e => { try { e.dataTransfer.setData('text/plain', k.key); e.dataTransfer.effectAllowed = 'move'; } catch { /* noop */ } }}
                    className="hov" style={{ background: k.rowBg, border: `1px solid ${k.rowBorder}`, borderLeft: `3px solid ${k.color}`, borderRadius: 8, padding: '10px 10px 8px', cursor: 'grab', display: 'flex', flexDirection: 'column', gap: 8, animation: k.pulse ? 'donePulse .6s ease-out' : 'none' }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                      <Check done={k.done} size={18} radius={6} font={12} pulse={k.pulse} onClick={k.onToggle} />
                      <div onClick={k.onOpen} style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 500, color: k.titleColor, cursor: 'pointer', lineHeight: 1.3 }}><TaskTitle title={k.title} done={k.done} /></div>
                      {k.taskId && <DelBtn id={k.taskId} size={20} />}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ flex: 1, fontSize: 11.5, color: k.tagColor, fontWeight: k.tagW, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{k.tag}</span>
                      {s !== 'todo' && <button className="ghost" onClick={() => k.setStatus(prev)} title={'Move to ' + (prev === 'todo' ? 'Not done' : 'In progress')} style={{ width: 22, height: 22, padding: 0, fontSize: 12 }}>←</button>}
                      {s !== 'done' && <button className="ghost" onClick={() => k.setStatus(next)} title={'Move to ' + (next === 'doing' ? 'In progress' : 'Done')} style={{ width: 22, height: 22, padding: 0, fontSize: 12 }}>→</button>}
                    </div>
                  </div>
                ))}
                {!items.length && <div style={{ fontSize: 12, color: '#45454e', textAlign: 'center', padding: '18px 0' }}>Drop here</div>}
              </div>
            );
          })}
        </div>
      )}
      {mode === 'list' && <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {rows.map(k => (
          <div key={k.key} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '13px 14px 13px 16px', borderRadius: 12, background: k.rowBg, border: `1px solid ${k.rowBorder}`, transition: 'background .3s,border-color .3s', animation: k.pulse ? 'donePulse .6s ease-out' : 'none' }}>
            <Check done={k.done} size={24} radius={8} border={2} font={14} pulse={k.pulse} onClick={k.onToggle} />
            <div onClick={k.onOpen} style={{ flex: 1, minWidth: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: k.color, flexShrink: 0 }} />
              <div style={{ fontSize: 15, fontWeight: 500, color: k.titleColor, minWidth: 0 }}><TaskTitle title={k.title} done={k.done} /></div>
            </div>
            <span style={{ fontSize: 12, color: k.tagColor, fontWeight: k.tagW, whiteSpace: 'nowrap', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis' }}>{k.tag}</span>
            {k.taskId && <DelBtn id={k.taskId} size={28} />}
            {k.canPush && <button className="ghost" onClick={k.onPush} title="Push to tomorrow" style={{ flexShrink: 0, width: 28, height: 28, fontSize: 14, padding: 0 }}>→</button>}
          </div>
        ))}
      </div>}
    </Page>
  );
}
