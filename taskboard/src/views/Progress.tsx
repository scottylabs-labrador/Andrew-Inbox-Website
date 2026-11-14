import { useStore } from '../store';
import { DelBtn, GREEN, Page, Stat, useCourseColor, useStats } from '../lib/ui';
import { isDone, isOverdue } from '../lib/logic';
import { FULLM, dayOfMonth, md, monthOf, relTo, weekStart } from '../lib/dates';

const RED = 'oklch(0.66 0.19 25)', AMBER = 'oklch(0.8 0.14 75)';

export default function Progress() {
  const tasksAll = useStore(s => s.tasks), courses = useStore(s => s.courses), today = useStore(s => s.today), user = useStore(s => s.user);
  const col = useCourseColor(); const st = useStore.getState; const { streak, level } = useStats();
  const tasks = tasksAll.filter(t => !t.archived);
  const open = tasks.filter(t => !isDone(t)), od = open.filter(t => isOverdue(t, today));
  const behind = open.filter(t => !t.multi && !t.exam && t.sched < today);
  const slipped = open.filter(t => t.slips > 0).sort((a, b) => b.slips - a.slips);
  const ws = weekStart(today);
  const wk = tasks.filter(t => t.due >= ws && t.due <= ws + 6), wkDone = wk.filter(isDone).length;
  const sem = tasks.filter(t => t.due <= today), semDone = sem.filter(isDone).length;
  const b = od.length ? { t: `${od.length} overdue`, s: 'Overdue items are listed below. Reschedule or knock them out today.', c: RED, bg: '#1a1214', br: 'oklch(0.66 0.19 25 / .35)', r: 'oklch(0.66 0.19 25 / .18)' }
    : behind.length ? { t: `${behind.length} task${behind.length > 1 ? 's' : ''} behind`, s: 'Nothing is late yet, but some planned work slid past its day.', c: AMBER, bg: '#1a1712', br: 'oklch(0.8 0.14 75 / .3)', r: 'oklch(0.8 0.14 75 / .16)' }
    : { t: "You're up to date", s: 'Every past day is checked off and nothing is overdue.', c: GREEN, bg: '#111a14', br: 'oklch(0.72 0.15 150 / .3)', r: 'oklch(0.72 0.15 150 / .16)' };
  const pct = (a: number, n: number) => (n ? Math.round((a / n) * 100) : 0) + '%';

  return (
    <Page label="Progress">
      <div><div style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.025em' }}>Am I up to date?</div><div style={{ fontSize: 13, color: '#8d8d97', marginTop: 3 }}>Week of {FULLM[monthOf(ws)].slice(0, 3)} {dayOfMonth(ws)}</div></div>
      <div style={{ background: b.bg, border: `1px solid ${b.br}`, borderRadius: 14, padding: '20px 22px', display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ width: 12, height: 12, borderRadius: '50%', background: b.c, boxShadow: `0 0 0 5px ${b.r}` }} />
        <div style={{ flex: 1, minWidth: 200 }}><div style={{ fontSize: 22, fontWeight: 700, color: b.c }}>{b.t}</div><div style={{ fontSize: 13, color: '#b9b9c2', marginTop: 3 }}>{b.s}</div></div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 12 }}>
        <Stat big={30} label="This week" value={pct(wkDone, wk.length)} sub={`${wkDone} of ${wk.length} due this week`} />
        <Stat big={30} label="Semester" value={pct(semDone, sem.length)} sub={`${semDone} of ${sem.length} tasks to date`} />
        <Stat big={30} label="Streak" value={`${streak} days`} color="oklch(0.8 0.14 60)" sub={`${user.freezes} streak freezes saved`} />
        <Stat big={30} label="Level" value={level.name} sub={level.xpLabel} />
      </div>
      <div className="card" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>By course</div>
        {[...courses.map(c => ({ num: c.num, name: c.name })), { num: 'Personal', name: '' }].map(c => {
          const ts = tasks.filter(t => t.course === c.num); if (!ts.length) return null; const dn = ts.filter(isDone).length;
          return (
            <div key={c.num} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}><span><span className="mono">{c.num}</span> <span style={{ color: '#8d8d97' }}>{c.name}</span></span><span className="mono" style={{ color: '#a9a9b3' }}>{dn}/{ts.length}</span></div>
              <div style={{ height: 5, borderRadius: 5, background: '#24242a', overflow: 'hidden' }}><div style={{ height: '100%', width: pct(dn, ts.length), background: col(c.num) }} /></div>
            </div>
          );
        })}
        {!tasks.length && <div style={{ fontSize: 13, color: '#6d6d77' }}>No tasks yet.</div>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: 12 }}>
        <div className="card" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><div style={{ width: 7, height: 7, borderRadius: '50%', background: RED }} /><span style={{ fontSize: 14, fontWeight: 600 }}>Overdue</span></div>
          {od.map(t => (
            <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderTop: '1px solid #1c1c21' }}>
              <div style={{ width: 3, height: 26, borderRadius: 3, background: col(t.course) }} />
              <div onClick={() => st().open(t.id)} style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}><div style={{ fontSize: 13.5, fontWeight: 500 }}>{t.title}</div><div style={{ fontSize: 11.5, color: 'oklch(0.72 0.17 25)' }}>Was due {relTo(t.due, today)}</div></div>
              {!t.multi && <button className="btn" onClick={() => st().moveTo(t.id, today)} style={{ padding: '5px 9px', fontSize: 12 }}>Do today</button>}
              <button onClick={() => st().markDone([t.id])} className="btn" style={{ background: 'transparent', color: GREEN, padding: '5px 9px', fontSize: 12 }}>Done</button>
              <DelBtn id={t.id} />
            </div>
          ))}
          {!od.length && <div style={{ fontSize: 13, color: '#6d6d77', padding: '6px 0' }}>Nothing overdue.</div>}
        </div>
        <div className="card" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><div style={{ width: 7, height: 7, borderRadius: '50%', background: AMBER }} /><span style={{ fontSize: 14, fontWeight: 600 }}>Most slipped</span></div>
          {slipped.slice(0, 5).map(t => (
            <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderTop: '1px solid #1c1c21' }}>
              <div style={{ width: 3, height: 26, borderRadius: 3, background: col(t.course) }} />
              <div onClick={() => st().open(t.id)} style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}><div style={{ fontSize: 13.5, fontWeight: 500 }}>{t.title}</div><div style={{ fontSize: 11.5, color: '#8d8d97' }}>Now {relTo(t.sched, today)} · due {md(t.due)}</div></div>
              <span className="flag flag-sl">Slipped ×{t.slips}</span>
              {!t.multi && <button className="btn" onClick={() => st().moveTo(t.id, today)} style={{ padding: '5px 9px', fontSize: 12 }}>Do today</button>}
              <DelBtn id={t.id} />
            </div>
          ))}
          {!slipped.length && <div style={{ fontSize: 13, color: '#6d6d77', padding: '6px 0' }}>Nothing has slipped.</div>}
        </div>
      </div>
    </Page>
  );
}
