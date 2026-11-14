// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { parseHTML } from 'linkedom';
import { browse, parseDatetime, parseStudentAssignments } from '../supabase/functions/sync-feed/gradescope';

const parse = (h: string) => parseHTML(h).document;

// Shaped like Gradescope's student course page (see gradescopeapi.get_assignments_student_view)
const COURSE_PAGE = `<html><body><table id="assignments-student-table"><tbody>
<tr role="row"><th>Name</th><th>Status</th><th>Released / Due</th></tr>
<tr role="row"><th class="table--primaryLink" scope="row"><a href="/courses/555/assignments/9001">PA 3: Clac</a></th><td>88.0 / 100.0</td>
  <td><span class="submissionTimeChart--releaseDate" datetime="2026-09-01 00:00:00 -0400">Sep 1</span><span class="submissionTimeChart--dueDate" datetime="2026-09-08 23:59:00 -0400">Sep 8</span><span class="submissionTimeChart--dueDate" datetime="2026-09-10 23:59:00 -0400">late</span></td></tr>
<tr role="row"><th scope="row"><button class="js-submitAssignment" data-assignment-id="9002">Written HW 4</button></th><td>No Submission</td>
  <td><span class="submissionTimeChart--dueDate" datetime="2026-11-20 23:59:00 -0500">Nov 20</span></td></tr>
<tr role="row"><th scope="row"><a href="/courses/555/assignments/9003">Check-in 7</a></th><td>Submitted</td><td></td></tr>
<tr role="row"><td class="dropzonePreview--fileNameHeader"></td></tr>
</tbody></table><form action="/logout" method="post"><input type="hidden" name="authenticity_token" value="x"><input type="submit"></form></body></html>`;

let server: http.Server; let base = '';
const hits: string[] = [];

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const url = new URL(req.url!, base); const cookie = req.headers.cookie || ''; hits.push(`${req.method} ${url.pathname}`);
    let body = ''; req.on('data', (c) => (body += c)); req.on('end', () => {
      const send = (code: number, h: Record<string, string | string[]>, text = '') => { res.writeHead(code, h); res.end(text); };
      if (url.pathname === '/login/session_token') return send(302, { Location: '/retrieve', 'Set-Cookie': 'canvas_session=ok; Path=/; HttpOnly' });
      if (url.pathname === '/retrieve') {
        if (!cookie.includes('canvas_session=ok')) return send(401, {}, 'no session');
        return send(200, { 'Content-Type': 'text/html' }, `<form id="f" action="/gs/login" method="post"><input type="hidden" name="client_id" value="abc"><input type="hidden" name="login_hint" value="u1"></form><script>f.submit()</script>`);
      }
      if (url.pathname === '/gs/login' && req.method === 'POST') {
        const p = new URLSearchParams(body); if (p.get('client_id') !== 'abc') return send(400, {}, 'bad');
        return send(302, { Location: '/authorize?state=s1&login_hint=' + p.get('login_hint') });
      }
      if (url.pathname === '/authorize') return send(200, { 'Content-Type': 'text/html' }, `<form action="/gs/launch" method="post"><input type="hidden" name="id_token" value="jwt123"><input type="hidden" name="state" value="${url.searchParams.get('state')}"></form>`);
      if (url.pathname === '/gs/launch' && req.method === 'POST') {
        const p = new URLSearchParams(body); if (p.get('id_token') !== 'jwt123') return send(400, {}, 'bad token');
        return send(302, { Location: '/courses/555', 'Set-Cookie': ['_gs_session=GS1; Path=/'] });
      }
      if (url.pathname === '/courses/555') return cookie.includes('_gs_session=GS1') ? send(200, { 'Content-Type': 'text/html' }, COURSE_PAGE) : send(401, {}, 'login required');
      send(404, {}, 'nope');
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => { server.close(); });

describe('gradescope import', () => {
  it('parses Gradescope datetimes', () => {
    expect(parseDatetime('2026-09-08 23:59:00 -0400')!.toISOString()).toBe('2026-09-09T03:59:00.000Z');
    expect(parseDatetime('2026-09-08T23:59:00Z')!.toISOString()).toBe('2026-09-08T23:59:00.000Z');
    expect(parseDatetime('garbage')).toBeNull();
  });
  it('parses the student assignment table (ids from link or button, status, first dueDate)', () => {
    const a = parseStudentAssignments(parse(COURSE_PAGE));
    expect(a.map((x) => x.name)).toEqual(['PA 3: Clac', 'Written HW 4', 'Check-in 7']);
    expect(a.map((x) => x.id)).toEqual(['9001', '9002', '9003']);
    expect(a.map((x) => x.submitted)).toEqual([true, false, true]);
    expect(a[0].due!.toISOString()).toBe('2026-09-09T03:59:00.000Z');      // first dueDate, not the late one
    expect(a[1].due!.toISOString()).toBe('2026-11-21T04:59:00.000Z');
    expect(a[2].due).toBeNull();
  });
  it('follows the Canvas -> Gradescope LTI chain (redirects, cookies, auto-submit forms) to the course page', async () => {
    const r = await browse(base + '/login/session_token', parse, { isFinal: (u) => /^\/courses\/\d+$/.test(u.pathname) });
    expect(r.ok).toBe(true); expect(r.url).toBe(base + '/courses/555');
    expect(hits).toEqual(expect.arrayContaining(['GET /login/session_token', 'POST /gs/login', 'POST /gs/launch', 'GET /courses/555']));
    expect(parseStudentAssignments(parse(r.html)).length).toBe(3);
  });
  it('reports where the chain stopped when login fails', async () => {
    const r = await browse(base + '/retrieve', parse, { isFinal: () => false });   // no canvas session cookie
    expect(r.ok).toBe(false); expect(r.status).toBe(401); expect(r.trace.at(-1)).toContain('/retrieve -> 401');
  });
});

import { findRedirect } from '../supabase/functions/sync-feed/gradescope';
describe('pages that redirect without a 3xx', () => {
  it('finds meta refresh and JS location redirects', () => {
    expect(findRedirect('<meta http-equiv="refresh" content="0; url=/courses/9">', 'https://www.gradescope.com/x')).toBe('https://www.gradescope.com/courses/9');
    expect(findRedirect('<script>window.location.href = "https:\/\/www.gradescope.com\/courses\/7?a=1\u0026b=2";</script>', 'https://lti.int.turnitin.com/launch')).toBe('https://www.gradescope.com/courses/7?a=1&b=2');
    expect(findRedirect('<script>location.replace("/go")</script>', 'https://a.com/x')).toBe('https://a.com/go');
    expect(findRedirect('<p>nothing here</p>', 'https://a.com')).toBeNull();
  });
  it('browse follows a 200 page that JS-redirects to the course (the Turnitin launch case)', async () => {
    const srv = http.createServer((req, res) => {
      if (req.url === '/launch') { res.writeHead(200, { 'Set-Cookie': '_gs_session=GS1; Path=/' }); return res.end('<html><script>window.location.href="/courses/555"</script></html>'); }
      if (req.url === '/courses/555') { return req.headers.cookie?.includes('GS1') ? (res.writeHead(200), res.end(COURSE_PAGE)) : (res.writeHead(401), res.end('no')); }
      res.writeHead(404); res.end();
    });
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
    const b = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
    const r = await browse(b + '/launch', parse, { isFinal: (u) => /^\/courses\/\d+$/.test(u.pathname) });
    srv.close(); expect(r.ok).toBe(true); expect(parseStudentAssignments(parse(r.html)).length).toBe(3);
  });
});

describe('Turnitin LTI hop (real page shape from the sync log)', () => {
  const TURNITIN = `<!DOCTYPE html><html><head><title>Redirecting to Turnitin</title>
<script type="text/javascript" src="/lti/js/lti-postmessage.js"></script></head><body>
<iframe id="launch-frame" name="launch-frame"></iframe>
<script>
  !function() {
    window.top.postMessage({subject: 'lti.hideRightSideWrapper'}, '*');
    let platform_origin = new URL("https:\/\/sso.canvaslms.com\/api\/lti\/authorize_redirect");
    let redirect_url = new URL("https:\/\/www.gradescope.com\/auth\/lti\/1_3\/6781278d-4049\/login?iss=https%3A%2F%2Fsupport.turnitin.com\u0026login_hint=abc\u0026target_link_uri=https%3A%2F%2Fwww.gradescope.com%2Fauth%2Flti%2F1_3%2Fcallback\u0026debug=false");
    let state = "717a9ebe";
    if (document.cookie.indexOf('LTI_1P3_STATE_' + state + '=' + state) >= 0) { window.location = redirect_url; }
  }();
</script></body></html>`;
  it('extracts the Gradescope login URL from the redirect_url variable (not the canvas platform_origin)', () => {
    const u = findRedirect(TURNITIN, 'https://lti.int.turnitin.com/launch')!;
    expect(u.startsWith('https://www.gradescope.com/auth/lti/1_3/6781278d-4049/login?iss=')).toBe(true);
    expect(new URL(u).searchParams.get('login_hint')).toBe('abc');
    expect(new URL(u).searchParams.get('target_link_uri')).toBe('https://www.gradescope.com/auth/lti/1_3/callback');
  });
});

import { parseAccountCourses, getWithJar } from '../supabase/functions/sync-feed/gradescope';
describe('better Gradescope scraping', () => {
  it('keeps the last assignment when the table has no tail row, and uses the release date for undated exams', () => {
    const html = `<table id="assignments-student-table"><thead><tr role="row"><th>Name</th><th>Status</th><th>Dates</th></tr></thead><tbody>
      <tr role="row"><th scope="row"><a href="/courses/1/assignments/11">Midterm 1</a></th><td>Graded</td><td><time class="submissionTimeChart--releaseDate" datetime="2026-10-08 18:30:00 -0400">Oct 8</time></td></tr>
      <tr role="row"><th scope="row">HW 9</th><td>No Submission</td><td><time class="submissionTimeChart--dueDate" datetime="2026-11-20 22:00:00 -0500">Nov 20</time></td></tr>
    </tbody></table>`;
    const a = parseStudentAssignments(parse(html));
    expect(a.map((x) => x.name)).toEqual(['Midterm 1', 'HW 9']);
    expect(a[0].due).toBeNull(); expect(a[0].release!.toISOString()).toBe('2026-10-08T22:30:00.000Z'); expect(a[0].submitted).toBe(true);
    expect(a[1].id).toBeNull(); expect(a[1].submitted).toBe(false); expect(a[1].due).not.toBeNull();
  });
  it('"Ungraded" is not treated as submitted', () => {
    const a = parseStudentAssignments(parse(`<table><tr><th>Name</th><th>S</th></tr><tr><th>Quiz</th><td>Ungraded</td><td></td></tr></table>`));
    expect(a[0].submitted).toBe(false);
  });
  it('lists courses from the account page, newest term first', () => {
    const html = `<div id="account-show"><h2 class="pageHeading">Student Courses</h2><div class="courseList">
      <div class="courseList--term">Fall 2026</div><div class="courseList--coursesForTerm">
        <a class="courseBox" href="/courses/111"><h3 class="courseBox--shortname">67-262</h3><div class="courseBox--name">Database Design</div></a>
        <a class="courseBox" href="/courses/222"><h3 class="courseBox--shortname">21-241</h3><div class="courseBox--name">Matrices</div></a></div>
      <div class="courseList--term">Spring 2026</div><div class="courseList--coursesForTerm">
        <a class="courseBox" href="/courses/9"><h3 class="courseBox--shortname">15-112</h3><div class="courseBox--name">Fundamentals</div></a></div></div></div>`;
    const c = parseAccountCourses(parse(html));
    expect(c.map((x) => [x.id, x.short, x.term])).toEqual([['111', '67-262', 'Fall 2026'], ['222', '21-241', 'Fall 2026'], ['9', '15-112', 'Spring 2026']]);
  });
  it('browse hands back its cookie jar so the same session can read more pages', async () => {
    const srv = http.createServer((req, res) => {
      if (req.url === '/launch') { res.writeHead(302, { Location: '/courses/1', 'Set-Cookie': 's=GS; Path=/' }); return res.end(); }
      const ok = req.headers.cookie?.includes('s=GS');
      if (req.url === '/courses/1') { res.writeHead(200); return res.end('<table></table>'); }
      if (req.url === '/account') { res.writeHead(ok ? 200 : 401); return res.end(ok ? 'acct' : 'no'); }
      res.writeHead(404); res.end();
    });
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
    const b = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
    const r = await browse(b + '/launch', parse, { isFinal: (u) => /^\/courses\/\d+$/.test(u.pathname) });
    const acct = await getWithJar(b + '/account', r.jar);
    srv.close(); expect(acct.status).toBe(200); expect(acct.html).toBe('acct');
  });
});
