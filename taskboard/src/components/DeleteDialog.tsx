import { useStore } from '../store';
import { md } from '../lib/dates';

/** Shown only for recurring tasks: delete this one, this and the following ones, or the whole series. */
export default function DeleteDialog() {
  const id = useStore(s => s.deletePrompt), tasks = useStore(s => s.tasks);
  const t = id ? tasks.find(x => x.id === id) : null;
  if (!t) return null;
  const sibs = tasks.filter(x => x.source === 'Recurring' && x.title === t.title);
  const following = sibs.filter(x => x.sched >= t.sched).length;
  const pick = (s: 'one' | 'following' | 'all' | null) => useStore.getState().resolveDelete(s);
  const opt = (label: string, sub: string, scope: 'one' | 'following' | 'all') => (
    <button className="btn row-hover" onClick={() => pick(scope)} style={{ textAlign: 'left', padding: '11px 14px', borderRadius: 10, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span style={{ fontSize: 13.5, fontWeight: 600 }}>{label}</span><span style={{ fontSize: 12, color: '#8d8d97' }}>{sub}</span>
    </button>
  );
  return (
    <>
      <div onClick={() => pick(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(5,5,7,.6)', backdropFilter: 'blur(3px)', zIndex: 50 }} />
      <div role="dialog" style={{ position: 'fixed', top: '30vh', left: '50%', transform: 'translateX(-50%)', width: 'min(400px,calc(100vw - 32px))', background: '#141418', border: '1px solid #2e2e36', borderRadius: 16, zIndex: 51, padding: 18, display: 'flex', flexDirection: 'column', gap: 8, boxShadow: '0 30px 80px rgba(0,0,0,.6)', animation: 'rise .18s ease' }}>
        <div style={{ fontSize: 15, fontWeight: 600 }}>Delete “{t.title}”</div>
        <div style={{ fontSize: 12.5, color: '#8d8d97', marginBottom: 6 }}>This is a repeating task ({sibs.length} occurrences).</div>
        {opt('Just this one', md(t.sched), 'one')}
        {following > 1 && opt('This and following', `${following} occurrences from ${md(t.sched)} on`, 'following')}
        {opt('Entire series', `All ${sibs.length} occurrences`, 'all')}
        <button onClick={() => pick(null)} style={{ background: 'transparent', border: 0, color: '#8d8d97', fontSize: 13, padding: 8 }}>Cancel</button>
      </div>
    </>
  );
}
