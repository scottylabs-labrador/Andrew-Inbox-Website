import { useMemo } from 'react';
import { useStore } from '../store';
import { CORAL, Page, Stat, useStats } from '../lib/ui';
import { FULLM, FULLWD, MONTHS, dayOfMonth, monthOf, wday, weekStart, wmd } from '../lib/dates';
import { computeBadges, weeklyRecap } from '../lib/badges';

const LV = ['#1d1d22', 'oklch(0.42 0.08 150)', 'oklch(0.56 0.12 150)', 'oklch(0.72 0.15 150)'];
const level = (n: number) => (n === 0 ? 0 : n >= 4 ? 3 : n >= 2 ? 2 : 1);

export default function Home() {
  const today = useStore(s => s.today), tasks = useStore(s => s.tasks), subs = useStore(s => s.subs), user = useStore(s => s.user);
  const { counts, streak, best, level: lv, left } = useStats();
  const hr = new Date().getHours();
  const greet = hr < 12 ? 'Good morning.' : hr < 18 ? 'Good afternoon.' : 'Good evening.';
  const date = `${FULLWD[wday(today)]}, ${FULLM[monthOf(today)]} ${dayOfMonth(today)}`;

  const heat = useMemo(() => {
    const first = weekStart(today) - 51 * 7; let total = 0, active = 0;
    const weeks = Array.from({ length: 52 }, (_, w) => {
      const s0 = first + w * 7; const prevM = monthOf(s0 - 7);
      const days = Array.from({ length: 7 }, (_, i) => {
        const d = s0 + i; const n = counts.get(d) || 0;
        if (d > today) return { bg: '#141417', outline: 'none', tip: wmd(d) };
        if (d < user.startedOn) return { bg: '#26262b', outline: 'none', tip: wmd(d) + ' · before you started' };
        total += n; if (n) active++;
        return { bg: LV[level(n)], outline: d === today ? '1.5px solid ' + CORAL : 'none', tip: `${n} task${n === 1 ? '' : 's'} · ${wmd(d)}` };
      });
      return { label: w === 0 || monthOf(s0) !== prevM ? MONTHS[monthOf(s0)] : '', days };
    });
    return { weeks, total, active };
  }, [counts, today, user.startedOn]);

  const subCounts = useMemo(() => { const m = new Map<string, number>(); subs.forEach(s => m.set(s.taskId, (m.get(s.taskId) || 0) + 1)); return m; }, [subs]);
  const badges = useMemo(() => computeBadges(tasks, streak, today, subCounts), [tasks, streak, today, subCounts]);
  const recap = useMemo(() => weeklyRecap(tasks, user, today), [tasks, user, today]);

  return (
    <Page label="Home" pad="36px 32px 64px">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20, flexWrap: 'wrap' }}>
        <div><div style={{ fontSize: 13, color: '#8d8d97', fontWeight: 500 }}>{date}</div><div style={{ fontSize: 32, fontWeight: 700, letterSpacing: '-0.025em', marginTop: 4 }}>{greet}</div></div>
        <button className="btn-acc" onClick={() => useStore.getState().go('today')} style={{ borderRadius: 10, padding: '10px 16px', fontSize: 13.5 }}>{left ? `${left} left today` : 'All clear today'} →</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12 }}>
        <Stat label="Current streak" value={`${streak} days`} color="oklch(0.8 0.14 60)" sub={`${user.freezes} streak freezes saved`} />
        <Stat label="Completed" value={heat.total.toLocaleString()} sub="tasks in the past year" />
        <Stat label="Longest run" value={`${best} days`} sub="consecutive active days" />
        <Stat label="Level" value={lv.name} sub={lv.xpLabel} />
      </div>
      <div className="card" style={{ borderRadius: 14, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 16, fontWeight: 600 }}>{heat.total.toLocaleString()} tasks completed in the past year</span>
            <span style={{ fontSize: 12.5, color: '#8d8d97' }}>{heat.active} active day{heat.active === 1 ? '' : 's'}</span>
          </div>
          <div style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: 11, color: '#6d6d77' }}>Less{LV.map(c => <div key={c} style={{ width: 11, height: 11, borderRadius: 3, background: c }} />)}More</div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <div style={{ minWidth: 780, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '26px repeat(52,minmax(0,1fr))', gap: 3, fontSize: 10.5, color: '#6d6d77' }}><span />{heat.weeks.map((w, i) => <span key={i} style={{ whiteSpace: 'nowrap', overflow: 'visible' }}>{w.label}</span>)}</div>
            <div style={{ display: 'grid', gridTemplateColumns: '26px repeat(52,minmax(0,1fr))', gap: 3 }}>
              <div style={{ display: 'grid', gridTemplateRows: 'repeat(7,1fr)', gap: 3, fontSize: 9.5, color: '#6d6d77', alignItems: 'center' }}><span>Mon</span><span /><span>Wed</span><span /><span>Fri</span><span /><span /></div>
              {heat.weeks.map((w, i) => (
                <div key={i} style={{ display: 'grid', gridTemplateRows: 'repeat(7,auto)', gap: 3 }}>
                  {w.days.map((d, j) => <div key={j} title={d.tip} style={{ aspectRatio: '1', borderRadius: 3, background: d.bg, outline: d.outline, outlineOffset: 1 }} />)}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      {user.settings.xp && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 12 }}>
          <div style={{ background: 'linear-gradient(160deg,#1a1416,#121215 60%)', border: '1px solid #2c2226', borderRadius: 12, padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ fontSize: 12, letterSpacing: '.08em', color: '#c9a3a6', fontWeight: 600 }}>WEEKLY RECAP</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              {[[String(recap.done), 'Tasks done'], ['+' + recap.xp, 'XP this week'], [recap.bestDay, 'Best day'], [streak + 'd', 'Streak']].map(([v, l]) => (
                <div key={l}><div style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>{v}</div><div style={{ fontSize: 11.5, color: '#8d8d97' }}>{l}</div></div>
              ))}
            </div>
          </div>
          <div className="card" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 14, fontWeight: 600 }}>Badges</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))', gap: 8 }}>
              {badges.map(b => (
                <div key={b.name} style={{ border: `1px solid ${b.earned ? '#2a2a31' : '#1e1e23'}`, background: b.earned ? '#16161a' : '#121215', borderRadius: 10, padding: 12, display: 'flex', flexDirection: 'column', gap: 8, opacity: b.earned ? 1 : 0.45 }}>
                  <div style={{ width: 26, height: 26, borderRadius: 8, transform: 'rotate(45deg)', background: b.earned ? `oklch(0.72 0.14 ${b.hue})` : '#2e2e36', display: 'grid', placeItems: 'center' }}><div style={{ width: 8, height: 8, borderRadius: 2, background: 'rgba(0,0,0,.35)' }} /></div>
                  <div style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.3 }}>{b.name}</div>
                  <div style={{ fontSize: 11, color: '#8d8d97' }}>{b.sub}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}
