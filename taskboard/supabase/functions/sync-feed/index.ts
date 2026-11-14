// Imports school tasks into Taskboard. Ported from Andrew-Inbox:
//   1. Canvas: active-term courses -> assignments with due dates (backend/canvas.py)
//   2. Gradescope: sign in through Canvas LTI, read each course's assignment table (backend/gradescope.py),
//      then use the same Gradescope session to read every other current-term course on the account
//   3. 15-122: dates from the public course page, used when Gradescope returned nothing for that course
//   4. Optional: any JSON feed URL
// Merge rules live in SQL function public.import_items (fields the user edited are never overwritten).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { parseHTML } from 'npm:linkedom@0.16.11';
import { browse, CookieJar, getWithJar, parseAccountCourses, parseStudentAssignments } from './gradescope.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const TZ = 'America/New_York';
const ymd = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: TZ });
const hm = (d: Date) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
const parse = (html: string) => parseHTML(html).document;
const EXAM = /\b(exam|midterm|final)\b/i;
// Mask anything that looks like a token/secret before logging a page.
const scrub = (h: string) => h.replace(/[A-Za-z0-9_\-.~+\/=]{40,}/g, '<long-value>').replace(/(value|content)="[^"]{24,}"/gi, '$1="<masked>"');
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

interface Item {
  external_id: string; title: string; course: string | null; source: 'Canvas' | 'Gradescope';
  due: string; due_time?: string | null; link?: string | null; done?: boolean; done_on?: string | null; exam?: boolean;
}

// deno-lint-ignore no-explicit-any
type Any = any;

async function canvasGet(base: string, token: string, path: string): Promise<Any[]> {
  let url: string = base + path; const out: Any[] = [];
  while (url) {
    const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (r.status === 401) throw new Error('Canvas rejected the access token. Create a new one in Canvas → Account → Settings.');
    if (!r.ok) { const e = new Error(`Canvas returned HTTP ${r.status}`) as Error & { status: number }; e.status = r.status; throw e; }
    out.push(...(await r.json()));
    const m = (r.headers.get('link') || '').match(/<([^>]+)>;\s*rel="next"/);
    url = m ? m[1] : '';
  }
  return out;
}

const courseNumber = (c: Any): string | null => {
  const m = `${c.course_code || ''} ${c.name || ''}`.match(/\b(\d{2})-?(\d{3})\b/);
  return m ? `${m[1]}-${m[2]}` : null;
};
const courseKey = (c: Any) => courseNumber(c) || String(c.course_code || c.name || 'Canvas').slice(0, 24);
const isActive = (c: Any) => {
  if (!c.term) return false; // same rule as Andrew-Inbox: skip courses without a term
  if (!c.term.end_at) return true;
  return new Date(c.term.end_at) > new Date();
};

async function fromCanvas(base: string, token: string) {
  const courses = (await canvasGet(base, token, '/api/v1/courses?include[]=term&per_page=100')).filter(isActive);
  const items: Item[] = []; const labels = new Map<string, string>(); let complete = true; let in15122 = false;
  for (const c of courses) {
    const num = courseKey(c);
    labels.set(num, String(c.name || num));
    if (num === '15-122' || /Principles of Imperative/i.test(c.name || '')) in15122 = true;
    let assignments: Any[] = [];
    try {
      assignments = await canvasGet(base, token, `/api/v1/courses/${c.id}/assignments?per_page=100&include[]=submission`);
    } catch (e) {
      if ((e as { status?: number }).status === 403) { complete = false; continue; } // course hides assignments from API
      throw e;
    }
    for (const a of assignments) {
      if (!a.due_at) continue;
      const due = new Date(a.due_at); const sub = a.submission || {};
      const submittedAt = sub.submitted_at ? new Date(sub.submitted_at) : null;
      items.push({
        external_id: `canvas-${a.id}`, title: a.name, course: num, source: 'Canvas',
        due: ymd(due), due_time: hm(due), link: a.html_url || null,
        done: !!submittedAt || !!sub.excused, done_on: submittedAt ? ymd(submittedAt) : null,
        exam: EXAM.test(a.name || ''),
      });
    }
  }
  return { items, labels, complete, in15122, courses };
}

/** Gradescope courses are reached through Canvas's LTI launch (what Andrew-Inbox drives Selenium for).
 *  Once one launch has signed us in, the same Gradescope session reads /account, so courses that aren't
 *  linked from Canvas (or whose Canvas launch fails) are picked up too. */
const GS = 'https://www.gradescope.com';
function gsItems(rows: ReturnType<typeof parseStudentAssignments>, num: string, gsCourse: string): Item[] {
  const out: Item[] = [];
  for (const a of rows) {
    const when = a.due ?? a.release;           // exams often have no due date, only a release/exam date
    if (!when) continue;
    out.push({
      external_id: `gradescope-${gsCourse}-${a.id ?? norm(a.name)}`, title: a.name, course: num, source: 'Gradescope',
      due: ymd(when), due_time: a.due ? hm(a.due) : null, done: a.submitted, exam: EXAM.test(a.name),
      link: a.id ? `${GS}/courses/${gsCourse}/assignments/${a.id}` : `${GS}/courses/${gsCourse}`,
    });
  }
  return out;
}

async function fromGradescope(base: string, token: string, courses: Any[]) {
  const items: Item[] = []; const notes: string[] = []; const withItems = new Set<string>(); let failed = false; let courseCount = 0;
  const done = new Set<string>(); const session: { jar: CookieJar | null } = { jar: null };
  await Promise.all(courses.map(async (c) => {
    const num = courseKey(c);
    try {
      let tools: Any[] = [];
      try { tools = await canvasGet(base, token, `/api/v1/courses/${c.id}/external_tools/visible_course_nav_tools`); }
      catch (e) { if ((e as { status?: number }).status === 403) return; throw e; }
      const tool = tools.find((t) => /gradescope lti 1\.3/i.test(t.name || '')) ?? tools.find((t) => /gradescope/i.test(t.name || ''));
      if (!tool) return;
      courseCount++;
      const lr = await fetch(`${base}/api/v1/courses/${c.id}/external_tools/sessionless_launch?url=${encodeURIComponent(tool.url || '')}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!lr.ok) { notes.push(`Gradescope ${num}: Canvas launch HTTP ${lr.status}`); return; }
      const launchUrl = (await lr.json()).url as string | undefined;
      if (!launchUrl) { notes.push(`Gradescope ${num}: no launch URL`); return; }
      const page = await browse(launchUrl, parse);
      if (!page.ok) { console.log('GS_DIAG', num, page.status, page.url.split('?')[0], page.trace.join(' | '), '\n', scrub(page.html).slice(0, 3000)); notes.push(`Gradescope ${num}: sign-in stopped at ${page.trace.slice(-1).join('')}`); return; }
      session.jar ??= page.jar;
      const gsCourse = new URL(page.url).pathname.match(/\/courses\/(\d+)/)?.[1] ?? String(c.id);
      done.add(gsCourse);
      const rows = gsItems(parseStudentAssignments(parse(page.html)), num, gsCourse);
      items.push(...rows); if (rows.length) withItems.add(num);
    } catch (e) { notes.push(`Gradescope ${num}: ${(e as Error).message}`); }
  }));

  // Every other current-term course on the Gradescope account
  const jar = session.jar;
  if (jar) {
    try {
      const acct = await getWithJar(`${GS}/account`, jar);
      const all = acct.status === 200 ? parseAccountCourses(parse(acct.html)) : [];
      const term = all[0]?.term;
      const extra = all.filter((x) => x.term === term && !done.has(x.id));
      await Promise.all(extra.map(async (x) => {
        const num = `${x.short} ${x.name}`.match(/\b(\d{2})-?(\d{3})\b/)?.slice(1, 3).join('-') ?? (x.short || x.name).slice(0, 24);
        try {
          const pg = await getWithJar(`${GS}/courses/${x.id}`, jar);
          if (pg.status !== 200) { notes.push(`Gradescope ${num}: HTTP ${pg.status}`); return; }
          courseCount++; done.add(x.id);
          const rows = gsItems(parseStudentAssignments(parse(pg.html)), num, x.id);
          items.push(...rows); if (rows.length) withItems.add(num);
        } catch (e) { notes.push(`Gradescope ${num}: ${(e as Error).message}`); }
      }));
    } catch (e) { notes.push(`Gradescope account page: ${(e as Error).message}`); }
  }
  // Only block archiving when a course we know about couldn't be read at all
  failed = notes.length > 0;
  return { items, notes, failed, withItems, courseCount };
}

/** Canvas: when does the saved token expire? `:id` accepts the token hint (its first characters). */
async function tokenExpiry(base: string, token: string): Promise<string | null | undefined> {
  const hints = [...new Set([token.slice(0, 5), token.includes('~') ? token.split('~')[0] + '~' + token.split('~')[1].slice(0, 5) : ''])].filter(Boolean);
  for (const h of hints) {
    try {
      const r = await fetch(`${base}/api/v1/users/self/tokens/${encodeURIComponent(h)}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) continue;
      const j = await r.json();
      if (j && 'expires_at' in j) return j.expires_at ?? null;   // null = never expires
    } catch { /* try next */ }
  }
  return undefined; // unknown
}

/** 15-122 page stores due dates in C.addHw('PR', y, m, d, ...) calls inside <script> tags. */
async function from15122(): Promise<Item[]> {
  const r = await fetch('https://www.cs.cmu.edu/~15122/');
  if (!r.ok) return [];
  const html = await r.text();
  const src = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join('\n').replace(/^\s*\/\/.*$/gm, '');
  const re = /C\.addHw\(\s*['"]([^'"]+)['"]\s*,\s*(\d{4})\s*,\s*(\d{1,2})\s*,\s*(\d{1,2})/g;
  const first: Record<string, [string, number]> = { PR: ['PR', 0], PG: ['PG', 1], CH: ['CH', 1] };
  const by: Record<string, string[]> = {}; let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    if (!first[m[1]]) continue;
    (by[m[1]] ||= []).push(`${m[2]}-${m[3].padStart(2, '0')}-${m[4].padStart(2, '0')}`);
  }
  const out: Item[] = [];
  for (const t of Object.keys(by)) {
    by[t].sort().forEach((d, i) => {
      const name = `${first[t][0]}${first[t][1] + i}`;
      out.push({ external_id: `15122-${name}`, title: name, course: '15-122', source: 'Gradescope', due: d, link: 'https://www.cs.cmu.edu/~15122/' });
    });
  }
  return out;
}

/** Optional generic feed: JSON array or { items: [...] } with flexible field names. */
function normaliseFeed(raw: Any): Item | null {
  const due = raw.due ?? raw.due_date ?? raw.due_at ?? raw.dueDate ?? raw.deadline ?? raw.date;
  const d = due ? new Date(due) : null; if (!d || isNaN(d.getTime())) return null;
  const src = String(raw.source ?? raw.platform ?? '').toLowerCase();
  const id = String(raw.external_id ?? raw.id ?? raw.assignment_id ?? raw.uid ?? raw.url ?? raw.link ?? '');
  const title = raw.title ?? raw.name ?? raw.assignment ?? raw.assignment_name; if (!id || !title) return null;
  const dateOnly = typeof due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(due);
  const course = raw.course ?? raw.course_number ?? raw.courseNumber ?? raw.course_name ?? null;
  const num = course ? (String(course).match(/\b(\d{2})-?(\d{3})\b/)?.slice(1, 3).join('-') ?? String(course)) : null;
  return {
    external_id: `feed-${id}`, title, course: num, source: src.includes('gradescope') ? 'Gradescope' : 'Canvas',
    due: dateOnly ? due : ymd(d), due_time: dateOnly ? null : hm(d), link: raw.link ?? raw.url ?? raw.html_url ?? null,
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const auth = req.headers.get('Authorization') ?? '';
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return json({ error: 'not authenticated' }, 401);
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    const { data: st } = await supabase.from('user_state').select('feed_url, canvas_base_url').maybeSingle();
    const { data: sec, error: secErr } = await admin.from('integration_secrets').select('canvas_token').eq('user_id', u.user.id).maybeSingle();
    if (secErr) return json({ error: `Could not read the saved Canvas token: ${secErr.message}` }, 500);
    const token = sec?.canvas_token as string | undefined;
    const feedUrl = st?.feed_url as string | undefined;
    if (!token && !feedUrl) return json({ error: 'Nothing to sync yet. Add your Canvas token (or a feed URL) in Settings → Sync.' }, 400);

    let items: Item[] = []; const labels = new Map<string, string>(); let archiveOk = true; const notes: string[] = [];

    if (token) {
      const base = String(st?.canvas_base_url || 'https://canvas.cmu.edu').replace(/\/+$/, '');
      let c;
      try { c = await fromCanvas(base, token); }
      catch (e) {
        if (/rejected the access token/.test((e as Error).message)) {
          await supabase.from('user_state').update({ canvas_token_status: 'invalid' }).eq('user_id', u.user.id);
          return json({ error: (e as Error).message, code: 'canvas_token_invalid' }, 401);
        }
        throw e;
      }
      const exp = await tokenExpiry(base, token);
      const patch: Record<string, unknown> = { canvas_token_status: 'ok' };
      if (exp !== undefined) patch.canvas_token_expires_at = exp;
      await supabase.from('user_state').update(patch).eq('user_id', u.user.id);
      c.labels.forEach((v, k) => labels.set(k, v)); archiveOk &&= c.complete;
      if (!c.courses.length) notes.push('Canvas returned no current-term courses');

      const gs = await fromGradescope(base, token, c.courses);
      if (gs.failed) archiveOk = false;
      notes.push(...gs.notes);
      if (gs.courseCount) notes.push(`Gradescope: ${gs.items.length} assignments from ${gs.withItems.size} course${gs.withItems.size === 1 ? '' : 's'} (${[...gs.withItems].sort().join(', ')})`);

      // the same assignment often shows up in both; keep the Gradescope copy (better link, real submission state)
      const seen = new Set(gs.items.map((i) => `${i.course}|${norm(i.title)}`));
      items = [...c.items.filter((i) => !seen.has(`${i.course}|${norm(i.title)}`)), ...gs.items];

      if (c.in15122 && !gs.withItems.has('15-122')) {
        try { items.push(...(await from15122())); } catch { archiveOk = false; notes.push('15-122 page unreachable'); }
      }
    }
    if (feedUrl) {
      try {
        const r = await fetch(feedUrl, { headers: { Accept: 'application/json' } });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const j = await r.json(); const arr = Array.isArray(j) ? j : (j.items ?? j.tasks ?? j.assignments ?? []);
        items.push(...(arr as Any[]).map(normaliseFeed).filter((x): x is Item => !!x));
      } catch (e) { archiveOk = false; notes.push(`feed failed: ${(e as Error).message}`); }
    }
    if (!items.length) return json({ new: 0, updated: 0, archived: 0, notes: ['no usable items; nothing archived', ...notes] });

    // make sure every imported course exists (so it gets a color and shows in filters)
    const nums = [...new Set(items.map((i) => i.course).filter(Boolean) as string[])];
    if (nums.length) {
      const { data: have } = await supabase.from('courses').select('num, hue');
      const known = new Set((have || []).map((c: Any) => c.num)); let hueIdx = (have || []).length;
      const HUES = [300, 5, 90, 55, 150, 235, 195, 330];
      const add = nums.filter((n) => !known.has(n)).map((n) => ({ num: n, name: labels.get(n) || '', hue: HUES[hueIdx++ % HUES.length] }));
      if (add.length) await supabase.from('courses').insert(add);
    }

    const { data, error } = await supabase.rpc('import_items', { items, archive_missing: archiveOk });
    if (error) return json({ error: error.message }, 500);
    return json({ ...data, notes });
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
