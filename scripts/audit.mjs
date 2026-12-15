// SPDX-License-Identifier: Apache-2.0
//
// Opens every page of the built site in headless Chrome and fails (exit 1) on:
//   - anything wider than the screen, or text running out of its box, at 320, 360, 390 and 1280 px
//   - JavaScript errors and console errors
//   - files that fail to load (404s for images, fonts, scripts)
//   - serious or critical accessibility problems found by axe-core (WCAG 2.2 A and AA)
//
// Usage, after `bundle exec jekyll build` and `npm ci`:
//   node scripts/audit.mjs                  # every page
//   node scripts/audit.mjs /try/ /compare/  # some pages
// Set CHROME to the browser binary if it is not found, and SITE_DIR to audit a build elsewhere.
//
// Needs Node 22 or newer (built-in fetch and WebSocket). No other packages besides axe-core.

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, readdir, stat, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = process.env.SITE_DIR || join(ROOT, '_site');
const WIDTHS = [320, 360, 390, 1280];
const AXE_WIDTHS = [390, 1280];

// Elements that scroll sideways on purpose, or are decoration.
const IGNORE = '[hidden],[aria-hidden="true"],script,style,noscript,.sr-only,.tp,.cmp-jump,.seg';
const SCROLLERS = 'pre,.shots-rail,.tp-shots,.cmp-jump,.home-grid,.seg,.tl-app,.doc-table';

// ---- a static server for _site --------------------------------------------------------------
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json',
  '.xml': 'application/xml', '.txt': 'text/plain', '.ico': 'image/x-icon' };

async function serve() {
  const server = createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let f = join(SITE, p);
    try { if ((await stat(f)).isDirectory()) f = join(f, 'index.html'); } catch { if (existsSync(f + '.html')) f += '.html'; }
    try {
      const body = await readFile(f);
      res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404, { 'content-type': 'text/html' });
      res.end(await readFile(join(SITE, '404.html')).catch(() => 'not found'));
    }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return server;
}

async function allPages(dir = SITE, base = '') {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.isDirectory()) out.push(...await allPages(join(dir, e.name), `${base}/${e.name}`));
    else if (e.name === 'index.html') out.push(`${base}/`);
    else if (e.name.endsWith('.html')) out.push(`${base}/${e.name}`);
  }
  return out.sort();
}

// ---- Chrome over the DevTools protocol ------------------------------------------------------
function findChrome() {
  const list = [process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium',
    '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
  const c = list.find(p => p && existsSync(p));
  if (!c) throw new Error('Chrome not found. Set CHROME to its path.');
  return c;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function chrome() {
  const profile = await mkdtemp(join(tmpdir(), 'pvot-audit-'));
  const proc = spawn(findChrome(), ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars',
    // Ubuntu 24.04 runners block the user namespaces Chrome's sandbox needs. Only our own pages load here.
    ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    proc.stderr.on('data', d => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) resolve(m[1]); });
    proc.on('exit', c => reject(new Error(`Chrome exited (${c}): ${buf}`)));
  });
  const port = new URL(wsUrl).port;
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch {}
    if (!target) await sleep(100);
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(r => { ws.onopen = r; });
  let id = 0;
  const pending = new Map(), listeners = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    else if (m.method) listeners.forEach(l => l(m));
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const i = ++id;
    pending.set(i, m => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  const close = async () => { ws.close(); proc.kill(); await sleep(200); await rm(profile, { recursive: true, force: true }); };
  return { send, on: l => listeners.push(l), close };
}

// ---- what runs in the page ------------------------------------------------------------------
const SETTLE = `(() => {
  const s = document.createElement('style');
  s.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}';
  document.head.appendChild(s);
  document.querySelectorAll('.rv').forEach(e => e.classList.add('in'));
  // Scroll-driven reveals, in the state a reader scrolls them into.
  document.querySelectorAll('.statement .w').forEach(e => e.classList.add('on'));
  document.querySelectorAll('details').forEach(d => { d.open = true; });
})()`;

// W is the screen width we asked for. On a phone, innerWidth grows to fit content that overflows,
// so it would hide exactly what we are looking for.
const MEASURE = (W) => `(() => {
  const W = ${W}, out = [];
  const label = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + [...e.classList].slice(0, 2).map(c => '.' + c).join('');
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let n;
  while ((n = walker.nextNode())) {
    if (!n.data.trim()) continue;
    const e = n.parentElement;
    if (!e || e.closest(${JSON.stringify(IGNORE)}) || e.closest(${JSON.stringify(SCROLLERS)})) continue;
    const cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.textOverflow === 'ellipsis') continue;
    range.selectNodeContents(n);
    const rects = [...range.getClientRects()].filter(b => b.width > 0);
    const text = JSON.stringify(n.data.trim().slice(0, 32));
    if (rects.some(b => b.right > W + 0.5 || b.left < -0.5)) { out.push('off screen: ' + label(e) + ' ' + text); continue; }
    for (let a = e; a && a !== document.body; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const box = a.getBoundingClientRect();
      if (rects.some(b => b.right > box.right + 1 || b.left < box.left - 1)) out.push('cut off by ' + label(a) + ': ' + text);
      break;
    }
  }
  return { overflow: document.documentElement.scrollWidth - W, issues: [...new Set(out)].slice(0, 10) };
})()`;

// ---- run ------------------------------------------------------------------------------------
const server = await serve();
const base = `http://127.0.0.1:${server.address().port}`;
const paths = process.argv.slice(2).length ? process.argv.slice(2) : await allPages();
const axePath = join(ROOT, 'node_modules', 'axe-core', 'axe.min.js');
const axeSource = existsSync(axePath) ? await readFile(axePath, 'utf8') : null;
if (!axeSource) console.warn('axe-core is not installed (npm ci): skipping accessibility checks.');

const b = await chrome();
const problems = new Map(); // path -> Set of messages
const add = (path, msg) => { if (!problems.has(path)) problems.set(path, new Set()); problems.get(path).add(msg); };

let current = null, loaded = null;
b.on(m => {
  if (!current) return;
  if (m.method === 'Page.loadEventFired' && loaded) loaded();
  if (m.method === 'Runtime.exceptionThrown') add(current, 'JS error: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).split('\n')[0]);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') add(current, 'console error: ' + m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 160));
  if (m.method === 'Network.responseReceived' && m.params.response.status >= 400 && m.params.response.url.startsWith(base)) {
    // A page that is meant to 404 (the 404 page itself) is fine.
    if (!m.params.response.url.endsWith('/404.html')) add(current, `${m.params.response.status}: ${m.params.response.url.slice(base.length)}`);
  }
});
await b.send('Page.enable');
await b.send('Runtime.enable');
await b.send('Network.enable');
await b.send('Network.setCacheDisabled', { cacheDisabled: false });

const evaluate = async (expression) => {
  const r = await b.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};

for (const w of WIDTHS) {
  await b.send('Emulation.setDeviceMetricsOverride', { width: w, height: w < 600 ? 780 : 900, deviceScaleFactor: 1, mobile: w < 600 });
  for (const path of paths) {
    current = path;
    const done = new Promise(r => { loaded = r; });
    await b.send('Page.navigate', { url: base + path });
    await Promise.race([done, sleep(10000)]);
    await sleep(250); // fonts and the first glass frame
    await evaluate(SETTLE);
    await sleep(50);
    const r = await evaluate(MEASURE(w));
    if (r.overflow > 0) add(path, `${w}px: the page is ${r.overflow}px wider than the screen`);
    r.issues.forEach(i => add(path, `${w}px: ${i}`));
    if (axeSource && AXE_WIDTHS.includes(w)) {
      const found = await evaluate(`(async () => {
        if (!window.axe) { ${axeSource} }
        const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }, resultTypes: ['violations'] });
        return r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical')
          .map(v => v.id + ': ' + v.help + ' (' + v.nodes.length + 'x, e.g. ' + v.nodes[0].target.join(' ') + ')');
      })()`);
      found.forEach(f => add(path, `${w}px a11y: ${f}`));
    }
  }
}
current = null;
await b.close();
server.close();

if (problems.size === 0) {
  console.log(`audit.mjs: ${paths.length} pages at ${WIDTHS.join(', ')} px${axeSource ? ', with axe' : ''}: all clear`);
} else {
  for (const [path, msgs] of problems) {
    console.log(`\n${path}`);
    [...msgs].forEach(m => console.log('  ' + m));
  }
  console.log(`\n${problems.size} of ${paths.length} pages have problems.`);
  process.exit(1);
}
