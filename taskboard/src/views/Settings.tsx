import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { ACC, HUES, Page, Seg, Toggle } from '../lib/ui';
import { supabase } from '../lib/supabase';
import type { Settings } from '../types';
import { tokenInfo } from '../lib/token';
import { fromISO, toISO } from '../lib/dates';
import DateTime from '../components/DateTime';

type BoolKey = 'tonight' | 'digest' | 'nudge' | 'quiet' | 'streaks' | 'xp' | 'celebrate';
const GROUPS: { title: string; items: [BoolKey, string, string][] }[] = [
  { title: 'NOTIFICATIONS', items: [
    ['tonight', 'Due tonight reminder', 'Email at 6:00 PM if something due tonight is unchecked'],
    ['digest', 'Morning digest', 'Today’s tasks plus anything overdue, at 8:00 AM'],
    ['nudge', 'Overdue nudge', 'Next-morning email for anything past its due date'],
    ['quiet', 'Quiet hours', 'No emails 11 PM – 8 AM']] },
  { title: 'GAMIFICATION', items: [
    ['streaks', 'Par streak', 'Counts days your daily score hits par. Rest days don’t break it; freezes cover a miss'],
    ['celebrate', 'Celebrations', 'Animation and recap when you clear the day']] },
];

export default function SettingsView() {
  const courses = useStore(s => s.courses), user = useStore(s => s.user), syncing = useStore(s => s.syncing), now = useStore(s => s.now), email = useStore(s => s.email);
  const tasks = useStore(s => s.tasks); const st = useStore.getState; const set = user.settings;
  const [feed, setFeed] = useState(user.feedUrl);
  const [newNum, setNewNum] = useState(''), [newName, setNewName] = useState('');
  const [token, setToken] = useState(''); const [canvasUrl, setCanvasUrl] = useState(user.canvasBaseUrl); const [expOpen, setExpOpen] = useState(false);
  const today = useStore(s => s.today); const tok = tokenInfo(user, now);
  useEffect(() => setFeed(user.feedUrl), [user.feedUrl]);
  useEffect(() => setCanvasUrl(user.canvasBaseUrl), [user.canvasBaseUrl]);
  const ago = user.lastSync ? Math.round((now - user.lastSync) / 60000) : null;
  const imported = tasks.filter(t => t.source === 'Canvas' || t.source === 'Gradescope').length;

  const addCourse = async () => {
    const num = newNum.trim(); if (!num) return;
    const { data, error } = await supabase.from('courses').insert({ num, name: newName.trim(), hue: HUES[courses.length % HUES.length] }).select('*').single();
    if (error) { st().showToast('Couldn’t add course', error.message.includes('duplicate') ? 'That course already exists' : error.message); return; }
    useStore.setState(s => ({ courses: [...s.courses, { id: data.id, num: data.num, name: data.name, hue: data.hue, archived: false }] }));
    setNewNum(''); setNewName('');
  };

  return (
    <Page max={820} pad="28px 28px 64px" gap={26} label="Settings">
      <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.025em' }}>Settings</div>
      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="eyebrow">COURSES</div>
        <div className="card" style={{ overflow: 'hidden' }}>
          {courses.map(c => (
            <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 16px', borderTop: '1px solid #1c1c21', flexWrap: 'wrap' }}>
              <div style={{ width: 4, height: 30, borderRadius: 4, background: `oklch(0.7 0.14 ${c.hue})` }} />
              <div style={{ flex: 1, minWidth: 180 }}><div className="mono" style={{ fontSize: 13, fontWeight: 500 }}>{c.num}</div>
                <input defaultValue={c.name} onBlur={e => { if (e.target.value !== c.name) st().saveCourse(c.id, { name: e.target.value }); }} placeholder="Course name" style={{ background: 'transparent', border: 0, outline: 'none', fontSize: 12.5, color: '#8d8d97', padding: 0, width: '100%' }} /></div>
              <div style={{ display: 'flex', gap: 5 }}>{HUES.map(h => <button key={h} aria-label={`Hue ${h}`} onClick={() => st().saveCourse(c.id, { hue: h })} style={{ width: 18, height: 18, borderRadius: '50%', background: `oklch(0.7 0.14 ${h})`, border: `2px solid ${h === c.hue ? '#fff' : 'transparent'}`, padding: 0 }} />)}</div>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 8, padding: '12px 16px', borderTop: '1px solid #1c1c21', flexWrap: 'wrap' }}>
            <input className="inp mono" value={newNum} onChange={e => setNewNum(e.target.value)} placeholder="15-150" style={{ width: 100, padding: '7px 10px' }} />
            <input className="inp" value={newName} onChange={e => setNewName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void addCourse(); }} placeholder="Course name" style={{ flex: 1, minWidth: 160, padding: '7px 10px' }} />
            <button className="btn" onClick={() => void addCourse()}>Add course</button>
          </div>
        </div>
      </section>
      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="eyebrow">SYNC</div>
        <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ width: 9, height: 9, borderRadius: '50%', background: syncing ? 'oklch(0.8 0.14 75)' : user.canvasConnected || user.feedUrl ? 'oklch(0.72 0.15 150)' : '#55555e' }} />
            <div style={{ flex: 1 }}><div style={{ fontSize: 14, fontWeight: 500 }}>Canvas + Gradescope</div>
              <div style={{ fontSize: 12, color: '#8d8d97', marginTop: 2 }}>{syncing ? 'Pulling new items…' : user.canvasConnected || user.feedUrl ? `Connected · last synced ${ago == null ? 'never' : ago < 1 ? 'just now' : ago + ' min ago'} · ${imported} imported tasks` : 'No feed connected yet'}</div></div>
            <button className="btn" disabled={syncing} onClick={() => void st().syncNow()} style={{ padding: '7px 12px', fontSize: 13 }}>{syncing ? 'Syncing…' : 'Sync now'}</button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 13.5 }}>Canvas access token <span style={{ fontSize: 12, color: user.canvasConnected ? 'var(--green)' : '#6d6d77' }}>{user.canvasConnected ? '· saved (hidden)' : '· not set'}</span></div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input className="inp" type="password" value={token} onChange={e => setToken(e.target.value)} placeholder={user.canvasConnected ? 'Paste a new token to replace it' : 'Paste your Canvas token'} autoComplete="off" style={{ flex: 1, minWidth: 240, padding: '8px 10px', fontSize: 13 }} />
              <input className="inp mono" value={canvasUrl} onChange={e => setCanvasUrl(e.target.value)} style={{ width: 210, padding: '8px 10px', fontSize: 12.5 }} aria-label="Canvas URL" />
              <button className="btn" disabled={!token.trim() && canvasUrl === user.canvasBaseUrl} onClick={async () => { await st().saveCanvas(token || '', canvasUrl); setToken(''); if (token.trim()) void st().syncNow(); }}>Save{token.trim() ? ' & sync' : ''}</button>
              {user.canvasConnected && <button className="btn-del" onClick={() => void st().saveCanvas(null, canvasUrl)}>Remove</button>}
            </div>
            <div style={{ fontSize: 12, color: '#6d6d77', lineHeight: 1.5 }}>In Canvas: Account → Settings → “New Access Token”. It is stored write-only: the app can never read it back, only the sync job uses it. Pulls assignments with due dates from your current-term courses, marks ones you already submitted as done, and adds 15-122 PR / PG / Check-in dates from the course website when you’re enrolled.</div>
          </div>
          {user.canvasConnected && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid #1c1c21', paddingTop: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div><div style={{ fontSize: 13.5 }}>Token expiry</div>
                  <div style={{ fontSize: 12, color: { invalid: 'oklch(0.72 0.17 25)', expired: 'oklch(0.72 0.17 25)', soon: 'oklch(0.85 0.12 75)', ok: '#a9a9b3', none: '#6d6d77' }[tok.level], marginTop: 2 }}>{tok.text}</div></div>
                <button className="btn" onClick={() => setExpOpen(o => !o)}>{expOpen ? 'Done' : 'Set date'}</button>
              </div>
              {expOpen && <div style={{ maxWidth: 360 }}><DateTime day={user.tokenExpiresAt ? fromISO(user.tokenExpiresAt) : today + 120} time={null} today={today}
                onDay={d => st().saveUser({ tokenExpiresAt: toISO(d) + 'T23:59:00' })} /></div>}
              <div style={{ fontSize: 12, color: '#6d6d77', lineHeight: 1.5 }}>Read from Canvas on every sync. You’ll get a popup a week before it expires, and right away if Canvas stops accepting it. Tip: when making the token in Canvas, leave the expiry date blank and it won’t expire.</div>
            </div>
          )}
          <div style={{ fontSize: 12, color: '#6d6d77', lineHeight: 1.5, borderTop: '1px solid #1c1c21', paddingTop: 12 }}>Gradescope comes along automatically: the sync signs in through Canvas, then reads every current-term course on your Gradescope account. Nothing needs to run on your computer.</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input className="inp" value={feed} onChange={e => setFeed(e.target.value)} placeholder="Optional extra JSON feed URL" style={{ flex: 1, minWidth: 240, padding: '8px 10px', fontSize: 13 }} />
            <button className="btn" onClick={() => st().saveUser({ feedUrl: feed.trim() })} disabled={feed.trim() === user.feedUrl}>Save URL</button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}><span style={{ fontSize: 13.5 }}>Sync frequency</span>
            <Seg small items={[['15 min', '15 min'], ['30 min', '30 min'], ['Hourly', 'Hourly'], ['Manual', 'Manual']]} value={set.freq} onChange={v => st().saveSettings({ freq: v })} /></div>
          <div style={{ fontSize: 12, color: '#6d6d77', lineHeight: 1.5 }}>Imported tasks are fully editable. Anything you change yourself (title, due date, course, done) is kept and never overwritten by a sync. Untouched fields follow Canvas / Gradescope: new due dates are flagged, submitted work gets checked off, items removed upstream are archived, and tasks you delete stay deleted.</div>
        </div>
      </section>
      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="eyebrow">DAILY SCORE</div>
        <div className="card" style={{ padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div><div style={{ fontSize: 14, fontWeight: 500 }}>Par</div><div style={{ fontSize: 12, color: '#8d8d97', marginTop: 2 }}>The share of each day’s plan you aim to finish. Slipped tasks count as not done.</div></div>
          <Seg small items={[['60', '60%'], ['70', '70%'], ['80', '80%'], ['90', '90%'], ['100', '100%']]} value={String(set.par)} onChange={v => st().saveSettings({ par: +v })} />
        </div>
      </section>
      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="eyebrow">CLEAN-UP</div>
        <div className="card" style={{ padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div><div style={{ fontSize: 14, fontWeight: 500 }}>Auto-delete stale overdue tasks</div><div style={{ fontSize: 12, color: '#8d8d97', marginTop: 2 }}>Unchecked tasks more than this many days past due are deleted (with Undo). Projects are never auto-deleted.</div></div>
          <Seg small items={[['0', 'Off'], ['7', '7 days'], ['14', '14 days'], ['30', '30 days']]} value={String(set.staleDays)} onChange={v => { st().saveSettings({ staleDays: +v }); setTimeout(() => st().sweepStale(), 0); }} />
        </div>
      </section>
      {GROUPS.map(g => (
        <section key={g.title} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="eyebrow">{g.title}</div>
          <div className="card" style={{ overflow: 'hidden' }}>
            {g.items.map(([k, label, sub]) => (
              <div key={k} onClick={() => st().saveSettings({ [k]: !set[k] } as Partial<Settings>)} className="row-hover" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '13px 16px', borderTop: '1px solid #1c1c21', cursor: 'pointer' }}>
                <div><div style={{ fontSize: 14, fontWeight: 500 }}>{label}</div><div style={{ fontSize: 12, color: '#8d8d97', marginTop: 2 }}>{sub}</div></div><Toggle on={set[k]} />
              </div>
            ))}
          </div>
          {g.title === 'NOTIFICATIONS' && <div style={{ fontSize: 12, color: '#6d6d77' }}>Preferences are saved. Email delivery needs a mail provider connected to the backend and is not active yet.</div>}
        </section>
      ))}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="eyebrow">APPEARANCE &amp; ACCOUNT</div>
        <div className="card" style={{ padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><span style={{ fontSize: 14, fontWeight: 500 }}>Theme</span>
          <div className="seg" style={{ padding: 2, borderRadius: 8 }}><button style={{ background: ACC, color: '#fff', padding: '5px 12px', fontSize: 12.5 }}>Dark</button><button disabled style={{ background: 'transparent', color: '#6d6d77', padding: '5px 12px', fontSize: 12.5, cursor: 'not-allowed' }}>Light</button></div></div>
        <div className="card" style={{ padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}><span style={{ fontSize: 13.5, color: '#a9a9b3' }}>{email}</span>
          <button className="btn" onClick={() => void st().signOut()}>Sign out</button></div>
        <PasswordCard />
      </section>
    </Page>
  );
}

function PasswordCard() {
  const recovering = useStore(s => s.pwRecovery);
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null), [busy, setBusy] = useState(false);
  const save = async () => {
    if (pw.length < 6) return setMsg({ ok: false, t: 'Use at least 6 characters.' });
    if (pw !== pw2) return setMsg({ ok: false, t: 'The two passwords don’t match.' });
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setMsg({ ok: false, t: error.message });
    setPw(''); setPw2(''); setMsg({ ok: true, t: 'Password updated. Use it next time you sign in.' }); useStore.setState({ pwRecovery: false });
  };
  return (
    <div className="card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10, borderColor: recovering ? 'oklch(0.8 0.14 75 / .5)' : undefined }}>
      <div style={{ fontSize: 14, fontWeight: 500 }}>{recovering ? 'Choose a new password' : 'Change password'}</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input className="inp" type="password" value={pw} onChange={e => setPw(e.target.value)} placeholder="New password" autoComplete="new-password" autoFocus={recovering} style={{ flex: 1, minWidth: 160, padding: '8px 10px', fontSize: 13 }} />
        <input className="inp" type="password" value={pw2} onChange={e => setPw2(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void save(); }} placeholder="Repeat it" autoComplete="new-password" style={{ flex: 1, minWidth: 160, padding: '8px 10px', fontSize: 13 }} />
        <button className="btn" disabled={busy || !pw} onClick={() => void save()}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
      {msg && <div style={{ fontSize: 12.5, color: msg.ok ? 'var(--green)' : 'oklch(0.72 0.17 25)' }}>{msg.t}</div>}
    </div>
  );
}
