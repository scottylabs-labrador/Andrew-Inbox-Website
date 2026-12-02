import { useStore } from '../store';
import { AMBER, DelBtn, GREEN, Page, RED, TaskTitle, useCourseColor } from '../lib/ui';
import { isDone, isOverdue, weightOf } from '../lib/logic';
import { FULLM, dayOfMonth, md, monthOf, relLower, weekStart } from '../lib/dates';
import type { Task } from '../types';

const small = { padding: '4px 9px', fontSize: 12 };

export default function Progress() {
  const tasksAll = useStore(s => s.tasks), courses = useStore(s => s.courses), today = useStore(s => s.today);
  const col = useCourseColor(); const st = useStore.getState;
  const tasks = tasksAll.filter(t => !t.archived);
  const open = tasks.filter(t => !isDone(t) && !t.ideal); // ideal tasks are optional: never "need attention"
  const od = open.filter(t => isOverdue(t, today)).sort((a, b) => a.due - b.due);
  const behind = open.filter(t => !t.multi && !t.exam && t.sched < today && !isOverdue(t, today));
  const slipped = open.filter(t => t.slips > 0 && !isOverdue(t, today)).sort((a, b) => b.slips - a.slips);
  const attention: { t: Task; why: string; c: string }[] = [
    ...od.map(t => ({ t, why: 'Overdue · was due ' + relLower(t.due, today), c: RED })),
    ...behind.filter(t => !t.slips).map(t => ({ t, why: 'Planned for ' + relLower(t.sched, today) + ' · due ' + md(t.due), c: AMBER })),
    ...slipped.map(t => ({ t, why: `Slipped ×${t.slips} · now ${relLower(t.sched, today)} · due ${md(t.due)}`, c: AMBER })),
  ];

  const ws = weekStart(today);
  const wk = tasks.filter(t => !t.ideal && t.due >= ws && t.due <= ws + 6), wkDone = wk.filter(isDone).length;
  const wkW = wk.reduce((a, t) => a + weightOf(t), 0), wkDoneW = wk.filter(isDone).reduce((a, t) => a + weightOf(t), 0); // quick tasks weigh less
  const pctN = wkW ? Math.round((wkDoneW / wkW) * 100) : 0;
  const status = od.length ? { t: `${od.length} overdue`, c: RED }
    : attention.length ? { t: `${attention.length} need${attention.length === 1 ? 's' : ''} a look`, c: AMBER }
    : { t: "You're up to date", c: GREEN };
  const byCourse = [...courses.map(c => c.num), 'Personal'].map(num => {
    const ts = tasks.filter(t => t.course === num); return { num, n: ts.length, dn: ts.filter(isDone).length };
  }).filter(c => c.n);

  return (
    <Page label="Progress" max={860}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 13, color: '#8d8d97' }}>Week of {FULLM[monthOf(ws)].slice(0, 3)} {dayOfMonth(ws)}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 4 }}>
            <div style={{ width: 10, height: 10, borderRadius: '50%', background: status.c, boxShadow: `0 0 0 4px color-mix(in oklch, ${status.c} 20%, transparent)` }} />
            <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.025em' }}>{status.t}</div>
          </div>
        </div>
      </div>

      <div className="card" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>This week</span>
          <span style={{ fontSize: 13, color: '#a9a9b3' }}><b style={{ color: '#ececef' }}>{wkDone}</b> of {wk.length} due · {pctN}%</span>
        </div>
        <div style={{ height: 8, borderRadius: 8, background: '#24242a', overflow: 'hidden' }}><div style={{ height: '100%', width: pctN + '%', background: GREEN, borderRadius: 8, transition: 'width .4s' }} /></div>
      </div>

      <div className="card" style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column' }}>
        <div style={{ fontSize: 14, fontWeight: 600, paddingBottom: 6 }}>Needs attention</div>
        {attention.map(({ t, why, c }) => (
          <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0', borderTop: '1px solid #1c1c21', flexWrap: 'wrap' }}>
            <div style={{ width: 3, alignSelf: 'stretch', minHeight: 26, borderRadius: 3, background: col(t.course) }} />
            <div onClick={() => st().open(t.id)} style={{ flex: 1, minWidth: 160, cursor: 'pointer' }}>
              <div style={{ fontSize: 13.5, fontWeight: 500 }}><TaskTitle title={t.title} /></div>
              <div style={{ fontSize: 11.5, color: c }}>{why}</div>
            </div>
            {t.slips > 0 && <button className="btn" title="The first date was a mistake — clear the slip and keep this day" onClick={() => st().forgiveSlip(t.id)} style={small}>Not a slip</button>}
            {!t.multi && t.sched !== today && <button className="btn" onClick={() => st().moveTo(t.id, today)} style={small}>Do today</button>}
            <button className="btn" onClick={() => st().markDone([t.id])} style={{ ...small, background: 'transparent', color: GREEN }}>Done</button>
            <DelBtn id={t.id} />
          </div>
        ))}
        {!attention.length && <div style={{ fontSize: 13, color: '#6d6d77', padding: '8px 0', borderTop: '1px solid #1c1c21' }}>Nothing overdue or slipping.</div>}
      </div>

      {byCourse.length > 0 && (
        <div className="card" style={{ padding: '14px 18px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(220px,1fr))', gap: '12px 24px' }}>
          {byCourse.map(c => (
            <div key={c.num} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}><span className="mono">{c.num}</span><span className="mono" style={{ color: '#8d8d97' }}>{c.dn}/{c.n}</span></div>
              <div style={{ height: 4, borderRadius: 4, background: '#24242a', overflow: 'hidden' }}><div style={{ height: '100%', width: (c.dn / c.n) * 100 + '%', background: col(c.num) }} /></div>
            </div>
          ))}
        </div>
      )}
    </Page>
  );
}
