import { useStore } from '../store';
import { ACC, CORAL, RED, useStats } from '../lib/ui';
import { isDone, isOverdue } from '../lib/logic';
import { fmtClock } from './clock';
import type { View } from '../types';

const NAV: [View, string][] = [['home', 'Home'], ['today', 'Today'], ['focus', 'Focus'], ['calendar', 'Calendar'], ['all', 'All Tasks'], ['progress', 'Progress'], ['settings', 'Settings']];

export default function Sidebar() {
  const view = useStore(s => s.view), back = useStore(s => s.back), go = useStore(s => s.go);
  const tasks = useStore(s => s.tasks), today = useStore(s => s.today), now = useStore(s => s.now);
  const user = useStore(s => s.user), syncing = useStore(s => s.syncing);
  const { streak, level, left } = useStats();
  const open = tasks.filter(t => !t.archived && !isDone(t)).length;
  const od = tasks.filter(t => !t.archived && isOverdue(t, today)).length;
  const focusLeft = user.focus ? fmtClock(Math.max(0, user.focus.end - now)) : '';
  const badge: Record<string, [string, string]> = {
    today: [left ? String(left) : '', '#6d6d77'], all: [open ? String(open) : '', '#6d6d77'],
    progress: [od ? String(od) : '', RED], focus: [focusLeft, CORAL],
  };
  const ago = user.lastSync ? Math.round((now - user.lastSync) / 60000) : null;
  const syncLabel = syncing ? 'Syncing…' : ago == null ? 'Not synced yet' : ago < 1 ? 'Synced just now' : `Synced ${ago} min ago`;

  return (
    <aside className="side" style={{ width: 228, flexShrink: 0, height: '100vh', position: 'sticky', top: 0, background: '#0f0f12', borderRight: '1px solid #1d1d23', display: 'flex', flexDirection: 'column', padding: '18px 12px 14px', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 6px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <div style={{ width: 18, height: 18, borderRadius: 5, background: ACC, display: 'grid', placeItems: 'center' }}><div style={{ width: 6, height: 6, borderRadius: 2, background: '#0f0f12' }} /></div>
          <div style={{ fontWeight: 600, fontSize: 15, letterSpacing: '-0.01em' }}>Taskboard</div>
        </div>
        {user.settings.streaks && (
          <div title="Daily streak" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'oklch(0.8 0.14 60)', background: '#1a1613', border: '1px solid #3a2a1e', borderRadius: 999, padding: '3px 9px 3px 7px' }}>
            <div style={{ width: 8, height: 8, transform: 'rotate(45deg)', borderRadius: '2px 50% 2px 50%', background: 'oklch(0.75 0.17 50)' }} />{streak}
          </div>
        )}
      </div>
      <button className="btn-acc" onClick={() => useStore.getState().openQuick()} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 12px' }}>
        <span>+ Add task</span><span className="mono" style={{ fontSize: 11, fontWeight: 500, background: 'rgba(0,0,0,.22)', borderRadius: 5, padding: '2px 6px' }}>N</span>
      </button>
      {user.settings.xp && (
        <div className="side-extra" style={{ background: '#141418', border: '1px solid #222228', borderRadius: 10, padding: '11px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}><span style={{ fontWeight: 600 }}>Lv {level.n} · {level.name}</span><span className="mono" style={{ color: '#8d8d97' }}>{level.xpLabel}</span></div>
          <div style={{ height: 5, borderRadius: 5, background: '#24242a', overflow: 'hidden' }}><div style={{ height: '100%', width: level.pct, background: CORAL, borderRadius: 5, transition: 'width .4s' }} /></div>
          <div style={{ fontSize: 11, color: '#6d6d77' }}>{level.next}</div>
        </div>
      )}
      <nav style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {NAV.map(([k, l]) => {
          const on = view === k || (view === 'task' && back === k); const [b, bc] = badge[k] || ['', ''];
          return (
            <button key={k} className="row-hover" onClick={() => go(k)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, background: on ? '#1c1c21' : 'transparent', color: on ? '#fff' : '#a9a9b3', border: 0, borderRadius: 8, padding: '8px 10px', fontSize: 13.5, fontWeight: 500, textAlign: 'left' }}>
              <span>{l}</span><span className="mono" style={{ fontSize: 11, color: bc }}>{b}</span>
            </button>
          );
        })}
      </nav>
      <div className="side-extra" style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 4px', fontSize: 11.5, color: '#7d7d87' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}><div style={{ width: 7, height: 7, borderRadius: '50%', background: syncing ? 'oklch(0.8 0.14 75)' : 'oklch(0.72 0.15 150)' }} />{syncLabel}</div>
          <button onClick={() => void useStore.getState().syncNow()} style={{ background: 'none', border: 0, color: '#b9b9c2', fontSize: 11.5, padding: 2 }}>Sync now</button>
        </div>
      </div>
    </aside>
  );
}
