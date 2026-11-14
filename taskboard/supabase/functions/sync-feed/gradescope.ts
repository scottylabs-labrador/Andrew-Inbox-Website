// Gradescope import, ported from Andrew-Inbox (backend/gradescope.py + gradescopeapi).
// Andrew-Inbox signs in to Gradescope through Canvas's LTI launch using a Selenium browser. Here the
// same chain is followed with plain HTTP: follow redirects, keep cookies, and submit the page's
// auto-submit <form>s (that is all the browser was doing). Then the student assignment table is parsed.
// Kept free of Deno-only APIs and DOM globals so it can be unit tested.

// deno-lint-ignore no-explicit-any
export type Doc = any;
export type Parse = (html: string) => Doc;

export interface GsAssignment { id: string | null; name: string; due: Date | null; submitted: boolean }

/** "2026-09-08 23:59:00 -0400" (Gradescope) or ISO -> Date */
export function parseDatetime(s: string): Date | null {
  const m = s.trim().match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)\s*(Z|[+-]\d{2}:?\d{2})?$/);
  if (m) {
    const tz = !m[3] ? '' : m[3] === 'Z' ? 'Z' : m[3].replace(/^([+-]\d{2}):?(\d{2})$/, '$1:$2');
    const t = m[2].length === 5 ? m[2] + ':00' : m[2];
    const d = new Date(`${m[1]}T${t}${tz}`);
    return isNaN(+d) ? null : d;
  }
  const d = new Date(s);
  return isNaN(+d) ? null : d;
}

/** gradescopeapi.get_assignments_student_view, made more forgiving: it doesn't rely on a header/tail row
 *  being present (gradescopeapi's [1:-1] slice drops the last assignment when there's no tail row), reads any
 *  dated element in the row, and falls back to the release date for items with no due date (e.g. exams). */
export interface GsAssignmentEx extends GsAssignment { release: Date | null; status: string }
export function parseStudentAssignments(doc: Doc): GsAssignmentEx[] {
  const table = doc.querySelector('#assignments-student-table') ?? doc;
  const out: GsAssignmentEx[] = [];
  for (const row of [...table.querySelectorAll('tr')]) {
    if (row.closest?.('thead')) continue;
    const cells = [...row.children].filter((c: Doc) => /^(TH|TD)$/i.test(c.tagName));
    if (cells.length < 2) continue;                              // dropzone / tail rows
    if (!row.querySelector('td')) continue;                      // header row (all <th>)
    const first = cells[0];
    const btn = first.querySelector('button.js-submitAssignment, button[data-assignment-id]');
    const a = first.querySelector('a[href*="/assignments/"]') ?? first.querySelector('a[href]');
    const name = ((btn?.textContent || a?.textContent || first.textContent) || '').replace(/\s+/g, ' ').trim();
    if (!name || /^name$/i.test(name)) continue;
    const href = a ? (a.getAttribute('href') || '') : '';
    const id = href.match(/\/assignments\/(\d+)/)?.[1] ?? btn?.getAttribute('data-assignment-id') ?? null;
    const status = ((cells[1]?.textContent) || '').replace(/\s+/g, ' ').trim();
    const submitted = /^[\d.]+\s*\/\s*[\d.]+/.test(status) || /\bgraded\b/i.test(status) || (/submitted/i.test(status) && !/no submission/i.test(status));
    const dt = (sel: string) => { const el = row.querySelector(sel); const v = el?.getAttribute('datetime'); return v ? parseDatetime(v) : null; };
    let due = dt('.submissionTimeChart--dueDate');
    const release = dt('.submissionTimeChart--releaseDate');
    if (!due) { // any other dated element that isn't the release date
      for (const el of [...row.querySelectorAll('[datetime]')]) {
        if (/releaseDate/.test(el.getAttribute('class') || '')) continue;
        const d = parseDatetime(el.getAttribute('datetime')); if (d) { due = d; break; }
      }
    }
    out.push({ id, name, due, submitted, release, status });
  }
  return out;
}

/** Gradescope's /account page: the student's course boxes, grouped by term (newest term first). */
export interface GsCourse { id: string; short: string; name: string; term: string }
export function parseAccountCourses(doc: Doc): GsCourse[] {
  const out: GsCourse[] = [];
  for (const termEl of [...doc.querySelectorAll('.courseList--term')]) {
    const term = (termEl.textContent || '').replace(/\s+/g, ' ').trim();
    let box = termEl.nextElementSibling;
    const boxes: Doc[] = [];
    while (box && !/courseList--term/.test(box.getAttribute('class') || '')) {
      if (box.matches?.('a.courseBox, a[href*="/courses/"]')) boxes.push(box);
      boxes.push(...box.querySelectorAll('a.courseBox, a[href^="/courses/"]'));
      box = box.nextElementSibling;
    }
    for (const b of boxes) {
      const id = (b.getAttribute('href') || '').match(/\/courses\/(\d+)/)?.[1];
      if (!id || out.some((c) => c.id === id)) continue;
      out.push({ id, term, short: (b.querySelector('.courseBox--shortname')?.textContent || '').trim(), name: (b.querySelector('.courseBox--name')?.textContent || '').trim() });
    }
  }
  return out;
}

/* ---------- minimal cookie jar ---------- */
export class CookieJar {
  private m = new Map<string, Map<string, string>>(); // domain -> name -> value
  set(host: string, setCookies: string[]) {
    for (const sc of setCookies) {
      const parts = sc.split(';').map((p) => p.trim());
      const i = parts[0].indexOf('='); if (i < 1) continue;
      const name = parts[0].slice(0, i), value = parts[0].slice(i + 1);
      let domain = host; let expired = false;
      for (const p of parts.slice(1)) {
        const [k, v = ''] = p.split('='); const key = k.toLowerCase();
        if (key === 'domain') domain = v.replace(/^\./, '').toLowerCase();
        if (key === 'max-age' && Number(v) <= 0) expired = true;
        if (key === 'expires' && !isNaN(+new Date(v)) && +new Date(v) < Date.now()) expired = true;
      }
      const bucket = this.m.get(domain) ?? this.m.set(domain, new Map()).get(domain)!;
      if (expired) bucket.delete(name); else bucket.set(name, value);
    }
  }
  header(host: string): string {
    const out: string[] = [];
    for (const [d, b] of this.m) if (host === d || host.endsWith('.' + d)) for (const [k, v] of b) out.push(`${k}=${v}`);
    return out.join('; ');
  }
}

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

/** A page whose only inputs are hidden ones is an auto-submitting launch form (LTI login / id_token post). */
function findAutoForm(doc: Doc): { action: string; method: string; params: URLSearchParams } | null {
  for (const form of [...doc.querySelectorAll('form')]) {
    const inputs = [...form.querySelectorAll('input')];
    const hidden = inputs.filter((i: Doc) => (i.getAttribute('type') || '').toLowerCase() === 'hidden' && i.getAttribute('name'));
    const visible = inputs.filter((i: Doc) => !['hidden', 'submit', 'button'].includes((i.getAttribute('type') || 'text').toLowerCase()));
    if (!hidden.length || visible.length) continue;
    const params = new URLSearchParams();
    for (const i of hidden) params.append(i.getAttribute('name'), i.getAttribute('value') ?? '');
    return { action: form.getAttribute('action') || '', method: (form.getAttribute('method') || 'get').toLowerCase(), params };
  }
  if (/\.submit\s*\(/.test(doc.documentElement?.outerHTML ?? '')) {
    const form = [...doc.querySelectorAll('form')].find((f: Doc) => f.getAttribute('action'));
    if (form) {
      const params = new URLSearchParams();
      for (const i of [...form.querySelectorAll('input[name]')]) params.append(i.getAttribute('name'), i.getAttribute('value') ?? '');
      return { action: form.getAttribute('action') || '', method: (form.getAttribute('method') || 'get').toLowerCase(), params };
    }
  }
  return null;
}

const unescapeJs = (s: string) => s.replace(/\\\//g, '/').replace(/\\u0026/gi, '&').replace(/\\x26/gi, '&').replace(/&amp;/g, '&');

/** Pages that bounce you onward without a redirect status: <meta refresh>, location.href = "...", location.replace("..."). */
export function findRedirect(html: string, base: string): string | null {
  const abs = (u: string) => { try { return new URL(unescapeJs(u), base).href; } catch { return null; } };
  const meta = html.match(/<meta[^>]+http-equiv\s*=\s*["']?refresh["']?[^>]*content\s*=\s*["']?\s*\d+\s*;\s*url\s*=\s*['"]?([^"'>\s]+)/i);
  if (meta) return abs(meta[1]);
  const js = html.match(/location(?:\.href)?\s*=\s*["'`]([^"'`\s]+)["'`]/) || html.match(/location\.(?:replace|assign)\(\s*["'`]([^"'`\s]+)["'`]\s*\)/);
  if (js && !/^javascript:/i.test(js[1])) return abs(js[1]);
  // Turnitin's LTI hop (Gradescope's parent): `let redirect_url = new URL("https:\/\/www.gradescope.com\/auth\/lti\/1_3\/…\/login?…")`
  // followed by `window.location = redirect_url` — the address lives in a variable, not next to `location =`.
  const varUrl = html.match(/redirect_?url\s*=\s*(?:new\s+URL\(\s*)?["'`]([^"'`]+)["'`]/i);
  if (varUrl) return abs(varUrl[1]);
  // any other script string pointing at Gradescope's LTI login
  const gsLogin = html.match(/["'`](https?:(?:\\?\/){2}(?:www\.)?gradescope\.com(?:\\?\/)auth(?:\\?\/)lti[^"'`]*)["'`]/i);
  if (gsLogin) return abs(gsLogin[1]);
  return null;
}

/** Last resort: a page with exactly one link to gradescope.com is a "click here to continue" page. */
function findOnlyGradescopeLink(doc: Doc, base: string): string | null {
  const links = [...doc.querySelectorAll('a[href]')].map((a: Doc) => a.getAttribute('href') as string)
    .filter((h: string) => /gradescope\.com/i.test(h));
  if (links.length !== 1) return null;
  try { return new URL(links[0], base).href; } catch { return null; }
}

export interface BrowseResult { url: string; status: number; html: string; trace: string[]; ok: boolean; jar: CookieJar }
export interface BrowseOpts {
  isFinal?: (u: URL, html: string) => boolean; maxHops?: number; timeoutMs?: number;
}
const defaultFinal = (u: URL) => u.hostname.endsWith('gradescope.com') && /^\/courses\/\d+\/?$/.test(u.pathname);

/** Follow a Canvas -> Gradescope LTI launch like a browser would, returning the landing page. */
export async function browse(startUrl: string, parse: Parse, opts: BrowseOpts = {}): Promise<BrowseResult> {
  const jar = new CookieJar(); const trace: string[] = [];
  const isFinal = opts.isFinal ?? defaultFinal; const maxHops = opts.maxHops ?? 20;
  let url = startUrl; let method = 'GET'; let body: URLSearchParams | undefined;
  let status = 0; let html = '';
  for (let hop = 0; hop < maxHops; hop++) {
    const u = new URL(url);
    const headers: Record<string, string> = { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml', Cookie: jar.header(u.hostname) };
    if (body) headers['Content-Type'] = 'application/x-www-form-urlencoded';
    const r = await fetch(url, { method, headers, body: body?.toString(), redirect: 'manual', signal: AbortSignal.timeout(opts.timeoutMs ?? 20000) });
    status = r.status; jar.set(u.hostname, r.headers.getSetCookie?.() ?? []);
    trace.push(`${method} ${u.hostname}${u.pathname} -> ${status}`);
    const loc = r.headers.get('location');
    if (status >= 300 && status < 400 && loc) { await r.arrayBuffer().catch(() => null); url = new URL(loc, url).href; method = 'GET'; body = undefined; continue; }
    html = await r.text();
    if (status === 200 && isFinal(u, html)) return { url, status, html, trace, ok: true, jar };
    const doc = status === 200 ? parse(html) : null;
    const form = doc ? findAutoForm(doc) : null;
    if (!form) {
      const next = doc ? (findRedirect(html, url) ?? findOnlyGradescopeLink(doc, url)) : null;
      if (!next || next === url) return { url, status, html, trace, ok: false, jar };
      trace.push(`(page redirect) -> ${new URL(next).hostname}`);
      url = next; method = 'GET'; body = undefined; continue;
    }
    const target = new URL(form.action || url, url);
    if (form.method === 'post') { url = target.href; method = 'POST'; body = form.params; }
    else { form.params.forEach((v, k) => target.searchParams.set(k, v)); url = target.href; method = 'GET'; body = undefined; }
  }
  return { url, status, html, trace, ok: false, jar };
}

/** GET a page with an existing session (follows redirects, keeps cookies). */
export async function getWithJar(url: string, jar: CookieJar, timeoutMs = 20000): Promise<{ url: string; status: number; html: string }> {
  for (let hop = 0; hop < 8; hop++) {
    const u = new URL(url);
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml', Cookie: jar.header(u.hostname) }, redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
    jar.set(u.hostname, r.headers.getSetCookie?.() ?? []);
    const loc = r.headers.get('location');
    if (r.status >= 300 && r.status < 400 && loc) { await r.arrayBuffer().catch(() => null); url = new URL(loc, url).href; continue; }
    return { url, status: r.status, html: await r.text() };
  }
  return { url, status: 0, html: '' };
}
