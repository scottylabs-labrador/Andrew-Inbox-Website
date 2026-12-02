import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { AMBER, CORAL, GREEN, PURPLE, Page, RED, Seg, useStats } from '../lib/ui';
import { scoreRecords, weekCompare } from '../lib/logic';
import type { DayScore } from '../lib/logic';
import { FULLM, FULLWD, MONTHS, dayOfMonth, monthOf, wday, weekStart, wmd } from '../lib/dates';

const LV = ['#1d1d22', 'oklch(0.42 0.08 150)', 'oklch(0.56 0.12 150)', 'oklch(0.72 0.15 150)'];
const level = (n: number) => (n === 0 ? 0 : n >= 4 ? 3 : n >= 2 ? 2 : 1);
const GOLD = 'oklch(0.86 0.14 90)', STREAK = 'oklch(0.8 0.14 60)', MID = 'oklch(0.72 0.15 150 / .42)';
/** bar colour by band: at/above par, below par, under half */
const band = (s: number, par: number) => (s >= par ? GREEN : s >= 50 ? MID : RED);
const bandName = (s: number, par: number) => (s >= par ? 'at par' : s >= 50 ? 'below par' : 'under 50%');

export default function Home() {
  const today = useStore(s => s.today), user = useStore(s => s.user);
  const { counts, series, streak, left } = useStats();
  const par = user.settings.par;
  const hr = new Date().getHours();
  const greet = hr < 12 ? 'Good morning.' : hr < 18 ? 'Good afternoon.' : 'Good evening.';
  const date = `${FULLWD[wday(today)]}, ${FULLM[monthOf(today)]} ${dayOfMonth(today)}`;

  const byDay = useMemo(() => new Map(series.map(x => [x.day, x])), [series]);
  const wk = useMemo(() => weekCompare(series, today), [series, today]);
  const rec = useMemo(() => scoreRecords(series, today), [series, today]);
  const now = series.at(-1);

  const heat = useMemo(() => {
    const first = weekStart(today) - 51 * 7; let total = 0, active = 0;
    const weeks = Array.from({ length: 52 }, (_, w) => {
      const s0 = first + w * 7; const prevM = monthOf(s0 - 7);
      const days = Array.from({ length: 7 }, (_, i) => {
        const d = s0 + i; const n = counts.get(d) || 0; const sc = byDay.get(d);
        if (d > today) return { bg: '#141417', outline: 'none', tip: wmd(d) };
        if (d < user.startedOn) return { bg: '#26262b', outline: 'none', tip: wmd(d) + ' · before you started' };
        total += n; if (n) active++;
        const clean = !!sc?.clean && !sc.live;
        return { bg: LV[level(n)], outline: d === today ? '1.5px solid ' + CORAL : clean ? '1.5px solid ' + GOLD : 'none',
          tip: `${n} task${n === 1 ? '' : 's'} · ${wmd(d)}${sc?.score != null ? ` · ${sc.score}%` : ''}${clean ? ' · clean day' : ''}` };
      });
      return { label: w === 0 || monthOf(s0) !== prevM ? MONTHS[monthOf(s0)] : '', days };
    });
    return { weeks, total, active };
  }, [counts, byDay, today, user.startedOn]);

  // personal best: the nearest record you could beat
  const best = wk.now != null && rec.bestWeek != null
    ? (wk.now > rec.bestWeek ? { v: `${wk.now}%`, s: `New best week (was ${rec.bestWeek}%)`, glow: true } : { v: `${rec.bestWeek}%`, s: `Best week · you're at ${wk.now}%`, glow: false })
    : { v: `${rec.cleanRun}`, s: 'Most clean days in a row', glow: false };

  return (
    <Page label="Home" pad="30px 32px 56px" gap={16}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20, flexWrap: 'wrap' }}>
        <div><div style={{ fontSize: 13, color: '#8d8d97', fontWeight: 500 }}>{date}</div><div style={{ fontSize: 32, fontWeight: 700, letterSpacing: '-0.025em', marginTop: 4 }}>{greet}</div></div>
        <button className="btn-acc" onClick={() => useStore.getState().go('today')} style={{ borderRadius: 10, padding: '10px 16px', fontSize: 13.5 }}>{left ? `Today · ${left} left` : 'All clear today'} →</button>
      </div>

      <div className="home-top">
        <TodayCard d={now} par={par} />
        <Tile label="Par streak" value={`${streak} day${streak === 1 ? '' : 's'}`} color={STREAK} sub={`${user.freezes} freeze${user.freezes === 1 ? '' : 's'} saved · par ${par}%`} />
        <Tile label="This week" value={wk.now != null ? `${wk.now}%` : '—'}
          sub={wk.delta == null ? 'No score last week to compare' : <span style={{ color: wk.delta >= 0 ? GREEN : RED }}>{wk.delta >= 0 ? '▲' : '▼'} {Math.abs(wk.delta)} pts vs last week</span>} />
        <Tile label="Clean days" value={`${rec.cleanMonth}`} sub={`this month · best run ${rec.cleanRun}`} color={rec.cleanMonth ? GOLD : undefined} />
        <Tile label="Personal best" value={best.v} sub={best.s} glow={best.glow} />
      </div>

      <div className="card" style={{ borderRadius: 14, padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 15, fontWeight: 600 }}>{heat.total.toLocaleString()} tasks completed in the past year</span>
            <span style={{ fontSize: 12.5, color: '#8d8d97' }}>{heat.active} active day{heat.active === 1 ? '' : 's'}</span>
          </div>
          <div style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: 11, color: '#6d6d77' }}>
            Less{LV.map(c => <div key={c} style={{ width: 11, height: 11, borderRadius: 3, background: c }} />)}More
            <div style={{ width: 11, height: 11, borderRadius: 3, background: LV[2], outline: '1.5px solid ' + GOLD, outlineOffset: 1, marginLeft: 10 }} /><span style={{ marginLeft: 3 }}>Clean day</span>
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <div style={{ minWidth: 720, display: 'flex', flexDirection: 'column', gap: 5 }}>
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

      <ScoreChart series={series} par={par} />
    </Page>
  );
}

function Tile({ label, value, sub, color, glow }: { label: string; value: string; sub: React.ReactNode; color?: string; glow?: boolean }) {
  return (
    <div className="card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0, ...(glow ? { borderColor: GOLD, boxShadow: `0 0 0 3px oklch(0.86 0.14 90 / .14)`, animation: 'rise .4s ease' } : {}) }}>
      <div style={{ fontSize: 12, color: '#8d8d97' }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.03em', color }}>{value}</div>
      <div style={{ fontSize: 11.5, color: '#8d8d97', lineHeight: 1.35 }}>{sub}</div>
    </div>
  );
}

/** Today's live score as a ring, with a tick at par and a one-line nudge. */
function TodayCard({ d, par }: { d?: DayScore; par: number }) {
  const s = d?.score ?? null; const R = 27, C = 2 * Math.PI * R;
  const need = d && d.plan ? Math.max(0, Math.ceil((par * d.plan) / 100 - d.done)) : 0;
  const nudge = !d || !d.plan ? 'Nothing planned. Rest day.'
    : d.done === d.plan ? (d.slipped ? 'All done. Slips kept it off 100%.' : 'Clean day. Nice.')
    : need > 0 ? `${need} more to hit par` : !d.slipped ? `At par. ${d.plan - d.done} left for a clean day.` : 'At par. Keep going.';
  const a = (par / 100) * 2 * Math.PI - Math.PI / 2;
  return (
    <div className="card home-today" style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 16, minWidth: 0 }}>
      <svg width="70" height="70" viewBox="0 0 70 70" role="img" aria-label={s == null ? 'No score today' : `Today ${s}%`} style={{ flexShrink: 0 }}>
        <circle cx="35" cy="35" r={R} fill="none" stroke="#24242a" strokeWidth="6" />
        {s != null && <circle cx="35" cy="35" r={R} fill="none" stroke={band(s, par)} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${(s / 100) * C} ${C}`} transform="rotate(-90 35 35)" style={{ transition: 'stroke-dasharray .5s' }} />}
        <line x1={35 + Math.cos(a) * (R - 5)} y1={35 + Math.sin(a) * (R - 5)} x2={35 + Math.cos(a) * (R + 5)} y2={35 + Math.sin(a) * (R + 5)} stroke="#ececef" strokeWidth="2" strokeLinecap="round" />
        <text x="35" y="40" textAnchor="middle" fill="#ececef" fontSize="15" fontWeight="700" fontFamily="Geist Mono, monospace">{s == null ? '—' : s + '%'}</text>
      </svg>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 12, color: '#8d8d97' }}>Today</div>
        <div style={{ fontSize: 14, fontWeight: 600, marginTop: 2 }}>
          {d ? `${d.done} of ${d.plan} done` : '—'}
          {!!d?.slipped && <span style={{ color: AMBER, fontWeight: 500 }}> · {d.slipped} slipped</span>}
          {!!d?.ideal && <span style={{ color: PURPLE, fontWeight: 500 }}> · +{d.ideal} ideal</span>}
        </div>
        <div style={{ fontSize: 12, color: '#a9a9b3', marginTop: 3 }}>{nudge}</div>
      </div>
    </div>
  );
}

const RANGES: [string, string, number][] = [['14', '2W', 14], ['30', '1M', 30], ['90', '3M', 90]];

/** One bar per day: score %, with the share lost to slips as a hatched amber cap. Dashed par line, 7-day average line, hover tooltip. */
function ScoreChart({ series, par }: { series: DayScore[]; par: number }) {
  const [range, setRange] = useState('30');
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null); const [w, setW] = useState(800);
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const m = () => setW(Math.max(280, el.clientWidth)); m();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(m); ro.observe(el); return () => ro.disconnect();
  }, []);

  const n = RANGES.find(r => r[0] === range)![2];
  const data = series.slice(-n);
  const avg7 = data.map((_, i) => {
    const all = series.slice(0, series.length - data.length + i + 1).slice(-7).filter(x => x.score != null && !x.live);
    return all.length ? all.reduce((a, x) => a + x.score!, 0) / all.length : null;
  });
  const scored = data.filter(x => x.score != null);
  const mean = scored.length ? Math.round(scored.reduce((a, x) => a + x.score!, 0) / scored.length) : null;
  const atPar = scored.filter(x => x.score! >= par).length, clean = data.filter(x => x.clean).length;

  const H = 150, L = 34, Rt = 10, T = 14, B = 20; const iw = w - L - Rt;
  const step = iw / Math.max(1, data.length); const bw = Math.max(2, step - 2);
  const y = (v: number) => T + (1 - v / 100) * (H - T - B);
  const x0 = (i: number) => L + i * step + (step - bw) / 2;
  const r = Math.min(4, bw / 2);
  const topRound = (x: number, yy: number, ww: number, hh: number) => hh <= r ? `M${x},${yy + hh}V${yy}H${x + ww}V${yy + hh}Z`
    : `M${x},${yy + hh}V${yy + r}Q${x},${yy} ${x + r},${yy}H${x + ww - r}Q${x + ww},${yy} ${x + ww},${yy + r}V${yy + hh}Z`;
  const line = avg7.map((v, i) => (v == null ? null : `${L + i * step + step / 2},${y(v)}`));
  const path = line.reduce((acc, p, i) => (p ? acc + (i && line[i - 1] ? 'L' : 'M') + p : acc), '');
  const hd = hover != null ? data[hover] : null;
  const lastIdx = data.length - 1;

  return (
    <div className="card" style={{ borderRadius: 14, padding: '16px 20px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 600 }}>Daily score</div>
          <div style={{ fontSize: 12, color: '#8d8d97', marginTop: 2 }}>Share of each day’s plan you finished. Slipped tasks count as not done.</div>
        </div>
        <Seg small items={RANGES.map(([k, l]) => [k, l] as [string, string])} value={range} onChange={setRange} />
      </div>
      <div ref={box} style={{ position: 'relative' }} onMouseLeave={() => setHover(null)}>
        <svg width={w} height={H} role="img" aria-label={`Daily score, last ${n} days. Average ${mean ?? '—'}%, ${atPar} days at par, ${clean} clean.`} style={{ display: 'block' }}>
          <defs>
            <pattern id="slipHatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="4" fill="oklch(0.8 0.14 75 / .18)" /><rect width="2" height="4" fill={AMBER} /></pattern>
          </defs>
          {[0, 50, 100].map(v => <g key={v}><line x1={L} x2={w - Rt} y1={y(v)} y2={y(v)} stroke="#1f1f25" /><text x={L - 6} y={y(v) + 3.5} textAnchor="end" fontSize="10" fill="#6d6d77">{v}%</text></g>)}
          {hover != null && <rect x={L + hover * step} y={T - 6} width={step} height={H - T - B + 6} fill="#ffffff08" rx="3" />}
          {data.map((d, i) => {
            const x = x0(i);
            if (d.score == null) return <rect key={d.day} x={x} y={y(0) - 3} width={bw} height={3} rx={1} fill="#2a2a31" />;
            const top = y(d.score), base = y(0); const slipPct = d.plan ? (d.slipped / d.plan) * 100 : 0;
            const c = band(d.score, par);
            return (
              <g key={d.day}>
                {d.score > 0 && (d.live
                  ? <path d={topRound(x + 0.75, top + 0.75, bw - 1.5, base - top - 0.75)} fill="none" stroke={c} strokeWidth="1.5" />
                  : <path d={topRound(x, top, bw, base - top)} fill={c} />)}
                {slipPct > 0 && <rect x={x} y={y(Math.min(100, d.score + slipPct))} width={bw} height={Math.max(2, y(d.score) - y(Math.min(100, d.score + slipPct)) - 2)} rx={Math.min(2, bw / 2)} fill="url(#slipHatch)" />}
                {d.clean && !d.live && <circle cx={x + bw / 2} cy={top - 6} r={Math.min(3, Math.max(2, bw / 3))} fill={GOLD} />}
              </g>
            );
          })}
          <line x1={L} x2={w - Rt} y1={y(par)} y2={y(par)} stroke="#c9c9d1" strokeWidth="1" strokeDasharray="4 4" opacity=".55" />
          <text x={w - Rt} y={y(par) - 4} textAnchor="end" fontSize="10" fill="#a9a9b3">par {par}%</text>
          {path && <path d={path} fill="none" stroke="#ececef" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" opacity=".8" />}
          {data.map((d, i) => (i === 0 || i === lastIdx || (n > 14 ? wday(d.day) === 0 : true)) && (
            <text key={'l' + d.day} x={L + i * step + step / 2} y={H - 5} textAnchor={i === 0 ? 'start' : i === lastIdx ? 'end' : 'middle'} fontSize="10" fill="#6d6d77">{i === lastIdx ? 'Today' : `${MONTHS[monthOf(d.day)]} ${dayOfMonth(d.day)}`}</text>
          ))}
          {data.map((d, i) => <rect key={'h' + d.day} x={L + i * step} y={0} width={step} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />)}
        </svg>
        {hd && hover != null && (
          <div style={{ position: 'absolute', top: 0, left: Math.min(Math.max(0, L + hover * step + step / 2 - 110), w - 220), width: 220, pointerEvents: 'none', background: '#18181c', border: '1px solid #2e2e36', borderRadius: 9, padding: '8px 10px', fontSize: 12, boxShadow: '0 10px 30px rgba(0,0,0,.5)', zIndex: 2 }}>
            <div style={{ fontWeight: 600 }}>{wmd(hd.day)}{hd.live ? ' · so far' : ''}{hd.score != null ? ` · ${hd.score}%` : ''}</div>
            <div style={{ color: '#a9a9b3', marginTop: 2 }}>
              {hd.score == null ? 'Rest day · nothing planned' : `${hd.done}/${hd.plan} done · ${bandName(hd.score, par)}`}
              {!!hd.slipped && <span style={{ color: AMBER }}> · {hd.slipped} slipped</span>}
              {!!hd.ideal && <span style={{ color: PURPLE }}> · +{hd.ideal} ideal</span>}
              {hd.clean && !hd.live && <span style={{ color: GOLD }}> · clean</span>}
            </div>
          </div>
        )}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', fontSize: 11.5, color: '#8d8d97' }}>
        <span>Avg <b style={{ color: '#ececef' }}>{mean ?? '—'}{mean != null ? '%' : ''}</b> · {atPar} day{atPar === 1 ? '' : 's'} at par · {clean} clean</span>
        <span style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          {([[GREEN, 'At par'], [MID, 'Below par'], [RED, 'Under 50%']] as [string, string][]).map(([c, l]) => <span key={l} style={{ display: 'flex', gap: 5, alignItems: 'center' }}><span style={{ width: 9, height: 9, borderRadius: 2, background: c }} />{l}</span>)}
          <span style={{ display: 'flex', gap: 5, alignItems: 'center' }}><svg width="9" height="9"><rect width="9" height="9" rx="2" fill="url(#slipHatch)" /></svg>Slipped</span>
          <span style={{ display: 'flex', gap: 5, alignItems: 'center' }}><span style={{ width: 7, height: 7, borderRadius: '50%', background: GOLD }} />Clean</span>
          <span style={{ display: 'flex', gap: 5, alignItems: 'center' }}><span style={{ width: 12, height: 2, background: '#ececef', opacity: 0.8 }} />7-day avg</span>
        </span>
      </div>
    </div>
  );
}
