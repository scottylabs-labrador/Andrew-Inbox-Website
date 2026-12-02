// Dates are handled as integer "day numbers" (days since 1970-01-01, local calendar date).
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const FULLM = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const FULLWD = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const DOW = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

export const fromYMD = (y: number, m: number, d: number) => Math.round(Date.UTC(y, m, d) / 864e5);
export const todayNum = () => { const n = new Date(); return fromYMD(n.getFullYear(), n.getMonth(), n.getDate()); };
export const fromDate = (x: Date) => fromYMD(x.getFullYear(), x.getMonth(), x.getDate());
export const toUTC = (n: number) => new Date(n * 864e5);
/** weekday index, Monday = 0 */
export const wday = (n: number) => (((n + 3) % 7) + 7) % 7;
export const dayOfMonth = (n: number) => toUTC(n).getUTCDate();
export const monthOf = (n: number) => toUTC(n).getUTCMonth();
export const yearOf = (n: number) => toUTC(n).getUTCFullYear();
export const weekStart = (n: number) => n - wday(n);

export const toISO = (n: number) => toUTC(n).toISOString().slice(0, 10);
export const fromISO = (s: string) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return fromYMD(y, m - 1, d); };

export const md = (n: number) => MONTHS[monthOf(n)] + ' ' + dayOfMonth(n);
export const wmd = (n: number) => WD[wday(n)] + ' ' + md(n);

export const relTo = (d: number, today: number) =>
  d === today ? 'Today' : d === today + 1 ? 'Tomorrow' : d === today - 1 ? 'Yesterday' : wmd(d);
export const relLower = (d: number, today: number) => {
  const r = relTo(d, today);
  return ['Today', 'Tomorrow', 'Yesterday'].includes(r) ? r.toLowerCase() : r;
};

export const fmtDur = (m: number) =>
  m < 60 ? m + ' min' : Math.floor(m / 60) + (m % 60 ? 'h ' + (m % 60) + 'm' : m < 120 ? ' hour' : ' hours');
export const tm = (ms: number) => {
  const x = new Date(ms); let h = x.getHours(); const m = x.getMinutes(); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
  return h + ':' + String(m).padStart(2, '0') + ' ' + ap;
};
export const fp = (x: number) => String(Math.round(x * 100) / 100);
/** "just now" / "5 min ago" / "3 hours ago" / "2 days ago" */
export const ago = (ms: number) => {
  const m = Math.floor(ms / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return m + ' min ago';
  const h = Math.floor(m / 60); if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago');
  const d = Math.floor(h / 24); return d + (d === 1 ? ' day ago' : ' days ago');
};
