import { wday } from './dates';

export interface Parsed { title: string; day: number | null; time: string | null; course: string | null; exam: boolean }
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

/** Natural-language quick add: "Read chapter 4 tomorrow 5pm 70-340" */
export function parseQuick(txt: string, today: number, defaultDay: number | null = null): Parsed {
  let s = ' ' + txt + ' '; let day = defaultDay; let time: string | null = null; let course: string | null = null;
  if (/\btoday\b/i.test(s)) { day = today; s = s.replace(/\btoday\b/i, ' '); }
  else if (/\b(tomorrow|tmr)\b/i.test(s)) { day = today + 1; s = s.replace(/\b(tomorrow|tmr)\b/i, ' '); }
  else {
    const m = s.match(/\b(mon|tue|wed|thu|fri|sat|sun)(day|sday|nesday|rsday|urday)?\b/i);
    if (m) {
      const i = DAYS.indexOf(m[1].toLowerCase());
      day = today + ((i - wday(today) + 7) % 7);
      s = s.replace(m[0], ' ');
    }
  }
  const t = s.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (t) { time = t[1] + ':' + (t[2] || '00') + ' ' + t[3].toUpperCase(); s = s.replace(t[0], ' '); }
  const c = s.match(/\b\d{2}-\d{3}\b/);
  if (c) { course = c[0]; s = s.replace(c[0], ' '); }
  s = s.replace(/\s+/g, ' ').trim().replace(/\s+(at|on|by|due)$/i, '').replace(/\s+(at|on|by|due)$/i, '').trim();
  return { title: s, day, time, course, exam: /\b(exam|midterm|final)\b/i.test(txt) };
}

/** "5pm", "5:30 pm", "17:30" -> "5:30 PM". Returns null if it isn't a time. */
export function parseTime(s: string): string | null {
  const m = s.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)?$/i);
  if (!m) return null;
  let h = +m[1]; const min = m[2] ? +m[2] : 0; const ap = m[3]?.toLowerCase();
  if (min > 59) return null;
  if (ap) { if (h < 1 || h > 12) return null; return `${h}:${String(min).padStart(2, '0')} ${ap.startsWith('a') ? 'AM' : 'PM'}`; }
  if (h > 23) return null;
  const pm = h >= 12; h = h % 12 || 12;
  return `${h}:${String(min).padStart(2, '0')} ${pm ? 'PM' : 'AM'}`;
}
