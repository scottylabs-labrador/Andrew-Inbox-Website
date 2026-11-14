import { useState } from 'react';
import { useStore } from '../store';
import { tokenInfo } from '../lib/token';

const KEY = 'tb.tokenAlertDismissed';
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const write = (v: string) => { try { localStorage.setItem(KEY, v); } catch { /* ignore */ } };

/** Popup when the Canvas token has stopped working or expires within a week. Dismissing hides it for a day
 *  (an invalid token comes back on the next failed sync). */
export default function TokenAlert() {
  const user = useStore(s => s.user), now = useStore(s => s.now), view = useStore(s => s.view);
  const [dismissed, setDismissed] = useState(read());
  const info = tokenInfo(user, now);
  if (view === 'settings' || view === 'focus') return null;
  if (info.level !== 'invalid' && info.level !== 'expired' && info.level !== 'soon') return null;
  const key = `${info.level}|${user.tokenExpiresAt ?? ''}|${new Date(now).toDateString()}`;
  if (dismissed === key) return null;
  const bad = info.level !== 'soon';
  const close = () => { write(key); setDismissed(key); };

  return (
    <div role="alertdialog" aria-labelledby="tok-title" style={{ position: 'fixed', right: 20, bottom: 20, zIndex: 40, width: 'min(380px, calc(100vw - 32px))', background: '#141418', border: `1px solid ${bad ? 'oklch(0.66 0.19 25 / .55)' : 'oklch(0.8 0.14 75 / .5)'}`, borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,.55)', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10, animation: 'rise .2s ease' }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <div style={{ width: 8, height: 8, borderRadius: '50%', marginTop: 6, flexShrink: 0, background: bad ? 'oklch(0.66 0.19 25)' : 'oklch(0.8 0.14 75)' }} />
        <div style={{ flex: 1 }}>
          <div id="tok-title" style={{ fontSize: 14, fontWeight: 600 }}>{bad ? 'Canvas sync has stopped' : 'Canvas token expires soon'}</div>
          <div style={{ fontSize: 12.5, color: '#a9a9b3', marginTop: 3, lineHeight: 1.45 }}>
            {info.text}. {bad ? 'Canvas and Gradescope won’t update until you add a new token.' : 'Make a new one before then so syncing keeps working.'}
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button className="btn" onClick={close}>Later</button>
        <button className="btn-acc" onClick={() => { close(); useStore.getState().go('settings'); }}>Replace token</button>
      </div>
    </div>
  );
}
