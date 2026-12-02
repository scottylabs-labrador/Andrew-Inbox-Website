import { useStore } from '../store';
import { ACC, CORAL, RED, useStats } from '../lib/ui';
import { isOverdue } from '../lib/logic';
import { ago } from '../lib/dates';
import { fmtClock } from './clock';
import type { View } from '../types';

const NAV: [View, string][] = [['home', 'Home'], ['calendar', 'Calendar'], ['today', 'Today'], ['focus', 'Focus'], ['progress', 'Progress']];

function Gear() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

export default function Sidebar() {
  const view = useStore(s => s.view), back = useStore(s => s.back), go = useStore(s => s.go);
  const tasks = useStore(s => s.tasks), today = useStore(s => s.today), now = useStore(s => s.now);
  const user = useStore(s => s.user), syncing = useStore(s => s.syncing);
  const { streak, left } = useStats();
  const od = tasks.filter(t => !t.archived && isOverdue(t, today)).length;
  const focusLeft = user.focus ? fmtClock(Math.max(0, user.focus.end - now)) : '';
  const badge: Record<string, [string, string]> = {
    today: [left ? String(left) : '', '#6d6d77'],
    progress: [od ? String(od) : '', RED], focus: [focusLeft, CORAL],
  };
  const syncLabel = syncing ? 'Syncing…' : user.lastSync == null ? 'Not synced yet' : 'Synced ' + ago(now - user.lastSync);
  const onSettings = view === 'settings' || (view === 'task' && back === 'settings');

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
      <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '0 2px 0 4px', fontSize: 11.5, color: '#7d7d87' }}>
        <div className="side-extra" style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
          <div style={{ width: 7, height: 7, borderRadius: '50%', flexShrink: 0, background: syncing ? 'oklch(0.8 0.14 75)' : 'oklch(0.72 0.15 150)' }} />
          <button onClick={() => void useStore.getState().syncNow()} title="Sync now" className="hov" style={{ background: 'none', border: 0, color: 'inherit', fontSize: 11.5, padding: 2, textAlign: 'left', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{syncLabel} · <span style={{ color: '#b9b9c2' }}>Sync</span></button>
        </div>
        <button onClick={() => go('settings')} title="Settings" aria-label="Settings" className="row-hover"
          style={{ display: 'grid', placeItems: 'center', width: 30, height: 30, flexShrink: 0, borderRadius: 8, border: 0, padding: 0, background: onSettings ? '#1c1c21' : 'transparent', color: onSettings ? '#fff' : '#8d8d97' }}>
          <Gear />
        </button>
      </div>
    </aside>
  );
}
