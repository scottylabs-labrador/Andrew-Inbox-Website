import { useEffect } from 'react';
import { supabase } from './lib/supabase';
import { useStore } from './store';
import Auth from './components/Auth';
import Sidebar from './components/Sidebar';
import TaskPanel from './components/TaskPanel';
import QuickAdd from './components/QuickAdd';
import ToastView from './components/ToastView';
import DeleteDialog from './components/DeleteDialog';
import TokenAlert from './components/TokenAlert';
import Home from './views/Home';
import Today from './views/Today';
import Focus from './views/Focus';
import CalendarView from './views/Calendar';
import AllTasks from './views/AllTasks';
import Progress from './views/Progress';
import SettingsView from './views/Settings';
import Project from './views/Project';

export default function App() {
  const ready = useStore(s => s.ready), userId = useStore(s => s.userId), view = useStore(s => s.view), error = useStore(s => s.error);
  const freq = useStore(s => s.user.settings.freq), feed = useStore(s => s.user.feedUrl), canvas = useStore(s => s.user.canvasConnected);

  useEffect(() => {
    void useStore.getState().boot();
    const { data: sub } = supabase.auth.onAuthStateChange((ev, sess) => {
      if (ev === 'SIGNED_IN' && sess && useStore.getState().userId !== sess.user.id) {
        useStore.setState({ userId: sess.user.id, email: sess.user.email ?? null });
        void useStore.getState().reload();
      }
      // arrived from a password-reset email: send them to Settings to pick a new password
      if (ev === 'PASSWORD_RECOVERY') {
        useStore.setState({ view: 'settings', pwRecovery: true });
        setTimeout(() => useStore.getState().showToast('Set a new password', 'Scroll to Account in Settings and choose a new password.'), 300);
      }
    });
    const iv = setInterval(() => useStore.getState().tick(), 1000);
    const onKey = (e: KeyboardEvent) => {
      const tag = ((e.target as HTMLElement)?.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
      const st = useStore.getState();
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); st.openQuick(); return; }
      if (e.key === 'Escape') { const overlay = st.quick.open || !!st.panelId; st.closeQuick(); st.closePanel(); if (!overlay && st.view === 'focus') st.go('today'); return; }
      if (!typing && !e.metaKey && !e.ctrlKey && e.key.toLowerCase() === 'n' && !st.quick.open) { e.preventDefault(); st.openQuick(); }
    };
    window.addEventListener('keydown', onKey);
    const onVis = () => { if (document.visibilityState === 'visible' && useStore.getState().userId) useStore.getState().tick(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { sub.subscription.unsubscribe(); clearInterval(iv); window.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onVis); };
  }, []);

  // auto-sync: when the app opens (if the last sync is older than the interval) and then on the interval
  useEffect(() => {
    if (!userId || !ready || (!feed && !canvas) || freq === 'Manual') return;
    const ms = freq === '15 min' ? 15 * 60e3 : freq === 'Hourly' ? 60 * 60e3 : 30 * 60e3;
    const due = () => { const l = useStore.getState().user.lastSync; return !l || Date.now() - l >= ms; };
    if (due()) void useStore.getState().syncNow(true);
    const iv = setInterval(() => { if (due()) void useStore.getState().syncNow(true); }, 60e3);
    return () => clearInterval(iv);
  }, [userId, ready, feed, canvas, freq]);

  if (!ready) return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#6d6d77' }}>Loading…</div>;
  if (!userId) return <Auth />;
  if (error) return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <div className="card" style={{ padding: 24, maxWidth: 420 }}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>Couldn’t load your data</div>
        <div style={{ color: '#8d8d97', fontSize: 13, marginBottom: 14 }}>{error}</div>
        <button className="btn-acc" onClick={() => void useStore.getState().reload()}>Retry</button>
      </div>
    </div>
  );

  const chrome = view !== 'focus';
  return (
    <div className="shell" style={{ minHeight: '100vh', display: 'flex' }}>
      {chrome && <Sidebar />}
      <main className="main" style={{ flex: 1, minWidth: 0, height: '100vh', overflow: 'auto' }}>
        {view === 'home' && <Home />}
        {view === 'today' && <Today />}
        {view === 'focus' && <Focus />}
        {view === 'calendar' && <CalendarView />}
        {view === 'all' && <AllTasks />}
        {view === 'progress' && <Progress />}
        {view === 'settings' && <SettingsView />}
        {view === 'task' && <Project />}
      </main>
      <TaskPanel />
      <QuickAdd />
      <DeleteDialog />
      <TokenAlert />
      <ToastView />
    </div>
  );
}
