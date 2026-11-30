// Opens every example in headless Chrome, checks that the robot started, drew itself, used Nib, leaked
// nothing onto the page and logged no errors, and saves a screenshot of each in test/screenshots/.
// No npm packages: it drives Chrome over the DevTools protocol with Node's own WebSocket (Node 22+).
//
// Run: node test/browser.mjs            CHROME=/path/to/chrome node test/browser.mjs
import { spawn } from 'node:child_process';
import http from 'node:http';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, dirname, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'test', 'screenshots');
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- a static server for the repository ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
// only files inside the repository: the path is checked after decoding, as a relative path
const inside = p => { const r = relative(ROOT, p); return !r.startsWith('..') && !isAbsolute(r); };
const server = http.createServer((req, res) => {
  let path;
  try { path = join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)); } catch (e) { res.writeHead(400); res.end(); return; }
  if (inside(path) && existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
  if (!inside(path) || !existsSync(path)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(readFileSync(path));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

/* ---------- Chrome ---------- */
const CHROME = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => existsSync(p));
if (!CHROME) { console.log('No Chrome found. Set CHROME=/path/to/chrome.'); process.exit(2); }
const profile = mkdtempSync(join(tmpdir(), 'boxnib-chrome-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
  '--no-default-browser-check', '--disable-extensions', '--mute-audio', '--hide-scrollbars', '--window-size=1280,800', 'about:blank'],
{ stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((res, rej) => {
  let buf = '';
  chrome.stderr.on('data', d => { buf += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf); if (m) res(m[1]); });
  chrome.on('exit', c => rej(new Error('Chrome exited with ' + c)));
  setTimeout(() => rej(new Error('Chrome did not start')), 30000);
});
const ws = new WebSocket(wsUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let nextId = 1;
const pending = new Map(), listeners = new Set();
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.rej(new Error(m.error.message)); else p.res(m.result); }
  else for (const l of listeners) l(m);
};
const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
  const id = nextId++; pending.set(id, { res, rej });
  ws.send(JSON.stringify({ id, method, params, sessionId }));
});

/* ---------- what runs in the page ---------- */
// before the page: remember its globals, and record any CSP violation
const BEFORE = `(() => {
  const t = window[Symbol.for('boxnib-test')] = { before: new Set(Object.getOwnPropertyNames(window)), csp: [] };
  document.addEventListener('securitypolicyviolation', e => t.csp.push(e.violatedDirective + ' ' + e.blockedURI));
})();`;
const NO_GPU = `try { Object.defineProperty(Navigator.prototype, 'gpu', { get() { return undefined; }, configurable: true }); } catch (e) {}`;
const NO_STORAGE = `try { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); }, configurable: true }); } catch (e) {}`;
// after it has run for a while: what the robots look like from the outside
const INSPECT = `(async () => {
  const t = window[Symbol.for('boxnib-test')];
  const robots = [...document.querySelectorAll('boxnib-robot')].map(h => {
    const r = h.shadowRoot, q = s => r && r.querySelector(s), c = q('canvas');
    let ink = 0;
    try { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) ink++; } catch (e) {}
    return { shadow: !!r, mind: q('.bwb-mind') ? q('.bwb-mind').textContent : null, state: q('.bwb-state') ? q('.bwb-state').textContent : null,
      styled: !!q('.bwb-tags') && getComputedStyle(q('.bwb-tags')).position === 'absolute', ink,
      position: getComputedStyle(h).position, z: getComputedStyle(h).zIndex };
  });
  let storage = null; try { storage = Object.keys(localStorage).sort(); } catch (e) { storage = 'blocked'; }
  return { robots, csp: t ? t.csp : [], globals: t ? Object.getOwnPropertyNames(window).filter(k => !t.before.has(k)) : null,
    styleTags: document.querySelectorAll('style').length, adopted: (document.adoptedStyleSheets || []).length, storage,
    thoughts: window.BoxNib ? window.BoxNib.instances.map(b => b.host && !b.host.shadowRoot.querySelector('.bwb-think').hidden) : null };
})()`;
// Nib's thoughts show only between moves; sample a few times so a check doesn't land between two
const THOUGHTS = `(() => [...document.querySelectorAll('boxnib-robot')].some(h => !h.shadowRoot.querySelector('.bwb-think').hidden))()`;
const X = `(() => window.BoxNib ? window.BoxNib.instances.map(b => b.observe() && b.observe().self.x) : [])()`;
// the menu: open it from the mind tag, read it, press "Forget me"
const MENU = `(async () => {
  const r = document.querySelector('boxnib-robot').shadowRoot;
  // make sure there is something to forget (a slow first minute can leave the memory empty), then save it now
  if (window.BoxNib) { const H = BoxNib.NibHD._; H.remember(H.randHV(1), 0, 1); BoxNib.NibHD.flush(); }
  let before = null; try { before = Object.keys(localStorage).sort(); } catch (e) {}
  r.querySelector('.bwb-mind').click();
  const pop = r.querySelector('.bwm-pop'); if (!pop) return { pop: false };
  const text = pop.textContent, buttons = [...pop.querySelectorAll('button')].map(b => b.textContent);
  const forget = [...pop.querySelectorAll('button')].find(b => b.textContent === 'Forget me');
  if (forget) forget.click();
  const said = r.querySelector('.bwb-bubble').textContent;
  await new Promise(r => setTimeout(r, 1200));
  let after = null; try { after = Object.keys(localStorage).sort(); } catch (e) {}
  return { pop: true, text, buttons, closed: !r.querySelector('.bwm-pop'), said, before, after };
})()`;

/* ---------- one page ---------- */
async function visit(name, path, o = {}) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p) => send(m, p, sessionId);
  const problems = [];
  const listen = m => {
    if (m.sessionId !== sessionId) return;
    const p = m.params;
    if (m.method === 'Runtime.exceptionThrown') problems.push('exception: ' + ((p.exceptionDetails.exception && p.exceptionDetails.exception.description) || p.exceptionDetails.text));
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning', 'assert'].includes(p.type)) problems.push(`console.${p.type}: ${p.args.map(a => a.value !== undefined ? a.value : a.description).join(' ')}`);
    if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(p.entry.level) && !/favicon/.test(p.entry.url || '')) problems.push(`${p.entry.source} ${p.entry.level}: ${p.entry.text}`);
  };
  listeners.add(listen);
  await s('Runtime.enable'); await s('Log.enable'); await s('Page.enable');
  const [w, h] = o.size || [1280, 800];
  await s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: o.mobile ? 2 : 1, mobile: !!o.mobile });
  if (o.mobile) await s('Emulation.setTouchEmulationEnabled', { enabled: true });
  if (o.reduced) await s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  for (const src of [BEFORE].concat(o.before || [])) await s('Page.addScriptToEvaluateOnNewDocument', { source: src });
  await s('Page.navigate', { url: BASE + path });
  const ev = async expr => (await s('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result.value;
  let thoughts = false, x0 = null;
  for (let k = 0; k < (o.secs || 6) * 2; k++) {
    await sleep(500);
    if (k === 2) x0 = await ev(X);
    thoughts = thoughts || await ev(THOUGHTS);
  }
  const res = await ev(INSPECT);
  res.thoughts = thoughts; res.moved = JSON.stringify(x0) !== JSON.stringify(await ev(X));
  const shot = await s('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(join(OUT, name + '.png'), Buffer.from(shot.data, 'base64'));
  if (o.menu) res.menu = await ev(MENU);
  if (o.custom) res.custom = JSON.parse(await ev('document.body.dataset.results || "{}"'));
  await sleep(200);
  listeners.delete(listen);
  await send('Target.closeTarget', { targetId });
  return { res, problems };
}

/* ---------- the checks ---------- */
const PAGES = [
  ['minimal', '/examples/minimal.html', { menu: true, secs: 8 }],
  ['styled', '/examples/styled.html'],
  ['container', '/examples/container.html'],
  ['csp', '/examples/csp.html'],
  ['esm', '/examples/esm.html'],
  ['lineup', '/examples/lineup.html', { size: [1280, 2240] }],
  ['index', '/examples/'],
  ['mobile', '/examples/minimal.html', { size: [390, 844], mobile: true }],
  ['no-webgpu-no-storage', '/examples/minimal.html', { before: [NO_GPU, NO_STORAGE], menu: true }],
  ['reduced-motion', '/examples/minimal.html', { reduced: true, secs: 8 }],
  ['options', '/test/pages/options.html', { custom: true }]
];
const COUNT = { lineup: 5, options: 8 };
mkdirSync(OUT, { recursive: true });
let failed = 0;
try {
  for (const [name, path, o = {}] of PAGES) {
    const { res, problems } = await visit(name, path, o);
    // the options page expects exactly one warning, for its robot whose container doesn't exist
    const fails = problems.filter(p => !(o.custom && /container not found: #nowhere/.test(p)));
    if (o.custom && fails.length === problems.length) fails.push('no warning for the missing container');
    const n = COUNT[name] || 1;
    if (res.robots.length !== n) fails.push(`expected ${n} robot(s), found ${res.robots.length}`);
    res.robots.forEach((r, i) => {
      if (!r.shadow) fails.push(`robot ${i}: no shadow root`);
      if (!r.styled) fails.push(`robot ${i}: its CSS did not apply`);
      if (r.ink < 200) fails.push(`robot ${i}: nothing drawn on its canvas`);
      if (!o.custom && !/^mind · Nib/.test(r.mind || '')) fails.push(`robot ${i}: mind is "${r.mind}", not Nib`);
    });
    if (!res.thoughts) fails.push('Nib never showed its thoughts (no decisions?)');
    if (res.csp.length) fails.push('CSP violations: ' + res.csp.join('; '));
    const wantGlobals = name === 'esm' ? '' : 'BoxNib';
    if ((res.globals || []).join() !== wantGlobals) fails.push(`new globals: [${res.globals}] (expected [${wantGlobals}])`);
    if (res.adopted) fails.push('a stylesheet was adopted by the page itself');
    if (o.reduced && res.moved) fails.push('it walked although the visitor prefers reduced motion');
    if (o.custom) for (const [k, v] of Object.entries(res.custom)) if (v !== true) fails.push(`option check failed: ${k}`);
    if (o.custom && Object.keys(res.custom).length < 13) fails.push('the options page did not report');
    if (o.menu) {
      const m = res.menu;
      if (!m.pop) fails.push('the mind menu did not open');
      else {
        if (!m.buttons.includes('Forget me')) fails.push('no "Forget me" in the menu: ' + m.buttons.join(', '));
        if (!m.closed) fails.push('the menu did not close');
        if (!/Forgotten/.test(m.said)) fails.push('it did not say it forgot');
        if (Array.isArray(m.after) && m.after.includes('boxnib:memory')) fails.push('the memory is still in localStorage after "Forget me"');
        if (Array.isArray(m.before) && !m.before.includes('boxnib:memory')) fails.push('the memory was never saved, so "Forget me" was not really tested');
      }
    }
    const mind = [...new Set(res.robots.map(r => r.mind))].join(', ');
    const extra = o.menu && res.menu.pop ? `; storage before/after Forget me: ${JSON.stringify(res.menu.before)} -> ${JSON.stringify(res.menu.after)}` : '';
    console.log(`${fails.length ? 'FAIL' : 'ok  '} ${name.padEnd(22)} ${res.robots.length} robot(s), ${mind}, z-index ${res.robots[0] && res.robots[0].z}, moved: ${res.moved}${extra}`);
    for (const f of fails) console.log('       - ' + f);
    if (fails.length) failed++;
  }
} finally {
  ws.close(); chrome.kill(); server.close();
  await sleep(300);
  try { rmSync(profile, { recursive: true, force: true }); } catch (e) { /* Chrome may still hold it */ }
}
console.log(failed ? `\n${failed} page(s) failed.` : `\nAll ${PAGES.length} pages passed. Screenshots in test/screenshots/.`);
process.exit(failed ? 1 : 0);
