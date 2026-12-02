import { useStore } from '../store';

export default function ToastView() {
  const toast = useStore(s => s.toast);
  if (!toast) return null;
  const bad = toast.t.startsWith('Couldn') || toast.t.includes('failed');
  return (
    <div role="status" style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 40, background: '#17191a', border: `1px solid ${bad ? 'oklch(0.5 0.15 25)' : 'oklch(0.45 0.08 150)'}`, borderRadius: 12, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12, boxShadow: '0 16px 40px rgba(0,0,0,.5)', animation: 'rise .25s ease', maxWidth: 'calc(100vw - 32px)' }}>
      <div style={{ width: 26, height: 26, borderRadius: '50%', background: bad ? 'oklch(0.66 0.19 25)' : 'oklch(0.72 0.15 150)', display: 'grid', placeItems: 'center', color: '#0c0c0e', fontWeight: 700, fontSize: 14, animation: 'pop .45s ease' }}>{bad ? '!' : '✓'}</div>
      <div><div style={{ fontSize: 13.5, fontWeight: 600 }}>{toast.t}</div><div style={{ fontSize: 12, color: '#a9a9b3', whiteSpace: 'pre-line', maxWidth: 520 }}>{toast.s}</div></div>
      {toast.undoable && <button onClick={() => useStore.getState().undo()} className="hov" style={{ marginLeft: 6, background: '#24242a', border: 0, borderRadius: 7, padding: '6px 11px', fontSize: 12.5, fontWeight: 600 }}>{toast.action || 'Undo'}</button>}
    </div>
  );
}
