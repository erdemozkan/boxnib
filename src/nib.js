/* Nib: the robot's mind. A tiny neural network of 6,839 numbers, trained for this robot by
 * training/train.py. It runs on the visitor's graphics card with WebGPU, or on the processor when
 * WebGPU isn't there (or fails). Nothing is downloaded: the weights (27 KB) ship inside the script.
 *
 * It drives the robot through the same interface as the dice mind:  mind.decide(observation) -> Promise<action>
 * Each answer carries a note (how sure the network was of the move it chose, 0 to 1) and its top three
 * moves with their odds, which the robot shows under its name.
 *
 * Use: Nib.attach(robot, {mind, memory, menu, webgpu}). BoxNib.start() does this for you.
 */
import { h, store, fill } from './util.js';
import { LINES, ABOUT } from './lines.js';
import { NibHD } from './nibhd.js';
import { instances } from './bot.js';

const ACTS = ['walk', 'look', 'say', 'wave', 'jump', 'idle', 'sleep'], SAYS = ['greet', 'muse', 'joke', 'invite', 'wake'];
const NB = 8, MAXI = 15, GD = 60, ID = 18;

/* ---------- features: a mirror of features() in train.py (check_parity.js keeps them equal) ---------- */
const clip = (v, a = -1, b = 1) => Math.max(a, Math.min(b, v));
function kindIx(k) {
  if (k === 'h1' || k === 'h2' || k === 'h3') return ['h1', 'h2', 'h3'].indexOf(k);
  if (['card', 'div', 'article', 'section', 'li', 'tr'].includes(k)) return 3;
  if (k === 'a' || k === 'button') return 4;
  if (['figure', 'pre', 'table', 'img', 'svg', 'canvas'].includes(k)) return 5;
  return 6;
}
const on = (c, v) => !!c && v.x <= c.x && c.x <= v.x + v.w && v.y <= c.y && c.y <= v.y + v.h;
const by = (c, v) => {
  if (!c || on(c, v)) return false;
  const dx = Math.max(v.x - c.x, 0, c.x - (v.x + v.w)), dy = Math.max(v.y - c.y, 0, c.y - (v.y + v.h));
  return Math.hypot(dx, dy) <= 80;
};
function features(o, m) {
  const W = o.view.w, H = o.view.h, x = o.self.x, t = o.t, c = o.cursor, vis = o.visible.slice(0, MAXI);
  const near = !!(c && c.near), just = near && !m.lastNear, scrolled = Math.abs(o.view.scrollY - m.lastScrollY) > 40;
  const hist = o.history.map(h => h.act), last = hist.length >= 1 ? hist[hist.length - 1] : null, prev = hist.length >= 2 ? hist[hist.length - 2] : null;
  const overAny = vis.some(v => on(c, v)), left = vis.filter(v => v.x + v.w / 2 < x).length;
  const g = [x / W, o.self.facing, +o.self.airborne, +(c != null), +near, +just,
    c ? clip((c.x - x) / W) : 0, c ? clip((c.y - (H - 60)) / H) : 0, +overAny,
    Math.min(vis.length, 15) / 15, vis.length ? left / vis.length : 0,
    +vis.some(v => v.kind === 'h1' || v.kind === 'h2' || v.kind === 'h3'), +scrolled,
    Math.min(t - m.lastSayT, 30) / 30, Math.min(t - m.lastLookT, 30) / 30, +(x / W < 0.12 || x / W > 0.88)];
  for (const a of ACTS) g.push(+(last === a));
  for (const a of ACTS) g.push(+(prev === a));
  g.push(Math.min(t, 120) / 120);
  // a coarse map: the width cut into 8 columns; unseen things, headings or cards, and the cursor in each
  const col = px => Math.min(NB - 1, Math.max(0, Math.floor(px / W * NB)));
  const unseen = Array(NB).fill(0), strong = Array(NB).fill(0), cur = Array(NB).fill(0);
  for (const v of vis) {
    if (m.looked.includes(v.text)) continue;
    const j = col(v.x + v.w / 2); unseen[j]++;
    if ([0, 1, 2, 3, 5].includes(kindIx(v.kind))) strong[j] = 1;
  }
  if (c) cur[col(c.x)] = 1;
  for (const u of unseen) g.push(Math.min(u, 3) / 3);
  g.push(...strong, ...cur);
  // the visitor: how long they have been still, cursor resting on the robot, a recent click, a selection
  const vz = o.visitor, ids = new Set(vis.map(v => v.id));
  const ck = vz.clicked && vz.clicked.ago < 8 && ids.has(vz.clicked.id) ? vz.clicked : null;
  const sel = vz.selected != null && ids.has(vz.selected) ? vz.selected : null;
  g.push(Math.min(vz.still, 60) / 60, +vz.onRobot, +(ck != null), ck ? Math.min(ck.ago, 8) / 8 : 1, +(sel != null));
  const items = vis.map(v => {
    const k = [0, 0, 0, 0, 0, 0, 0]; k[kindIx(v.kind)] = 1;
    const dx = clip((v.x + v.w / 2 - x) / W);
    return k.concat([dx, Math.abs(dx), clip((v.y + v.h / 2) / H, 0, 1), +m.looked.includes(v.text),
      +on(c, v), +by(c, v), Math.min(v.w * v.h / (W * H) * 4, 1), +(c != null), +scrolled,
      +(ck != null && ck.id === v.id), +(sel === v.id)]);
  });
  return { g, items, vis };
}

/* ---------- weights ---------- */
function unpack(b64) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Float32Array(u.buffer); }
function loadBrain(json) {
  const L = {};
  for (const k in json.layers) { const l = json.layers[k]; L[k] = { in: l.in, out: l.out, W: unpack(l.W), b: unpack(l.b) }; }
  return L;
}

/* ---------- the network on the processor ---------- */
function dense(x, rows, l, relu) {
  const y = new Float32Array(rows * l.out);
  for (let r = 0; r < rows; r++) for (let o = 0; o < l.out; o++) {
    let s = l.b[o];
    for (let k = 0; k < l.in; k++) s += x[r * l.in + k] * l.W[k * l.out + o];
    y[r * l.out + o] = relu && s < 0 ? 0 : s;
  }
  return y;
}
function cpu(L, g, items) {
  const out = dense(dense(dense(Float32Array.from(g), 1, L.a1, true), 1, L.a2, true), 1, L.a3, false);
  const n = Math.min(items.length, MAXI); let scores = new Float32Array(0);
  if (n) { const X = new Float32Array(n * ID); for (let i = 0; i < n; i++) X.set(items[i], i * ID); scores = dense(dense(X, n, L.i1, true), n, L.i2, false); }
  return { out, scores };
}

/* ---------- the same network on the graphics card (WebGPU) ---------- */
// One kernel does every layer: each thread computes one output of one row, y = relu?(x·W + b).
const WGSL = `
struct Dims { rows: u32, inDim: u32, outDim: u32, relu: u32 };
@group(0) @binding(0) var<storage, read> X: array<f32>;
@group(0) @binding(1) var<storage, read> Wt: array<f32>;
@group(0) @binding(2) var<storage, read> B: array<f32>;
@group(0) @binding(3) var<storage, read_write> Y: array<f32>;
@group(0) @binding(4) var<uniform> d: Dims;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
let i = gid.x;
if (i >= d.rows * d.outDim) { return; }
let r = i / d.outDim;
let o = i % d.outDim;
var s = B[o];
for (var k = 0u; k < d.inDim; k = k + 1u) { s = s + X[r * d.inDim + k] * Wt[k * d.outDim + o]; }
if (d.relu == 1u) { s = max(s, 0.0); }
Y[i] = s;
}`;
async function makeGPU(L) {
  if (typeof navigator === 'undefined' || !navigator.gpu) return null;
  const adapter = await navigator.gpu.requestAdapter(); if (!adapter) return null;
  const device = await adapter.requestDevice();
  const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code: WGSL }), entryPoint: 'main' } });
  const U = GPUBufferUsage, buf = (bytes, usage) => device.createBuffer({ size: Math.max(16, Math.ceil(bytes / 16) * 16), usage });
  const upload = arr => { const b = buf(arr.byteLength, U.STORAGE | U.COPY_DST); device.queue.writeBuffer(b, 0, arr); return b; };
  const w = {}; for (const k in L) w[k] = { W: upload(L[k].W), b: upload(L[k].b) };
  const gIn = buf(GD * 4, U.STORAGE | U.COPY_DST), xIn = buf(MAXI * ID * 4, U.STORAGE | U.COPY_DST);
  const OUT = L.a3.out * 4;
  const h = { a1: buf(L.a1.out * 4, U.STORAGE), a2: buf(L.a2.out * 4, U.STORAGE), a3: buf(OUT, U.STORAGE | U.COPY_SRC),
    i1: buf(MAXI * L.i1.out * 4, U.STORAGE), i2: buf(MAXI * 4, U.STORAGE | U.COPY_SRC) };
  const readA = buf(OUT, U.MAP_READ | U.COPY_DST), readI = buf(MAXI * 4, U.MAP_READ | U.COPY_DST);
  const plan = [['a1', gIn, false, true], ['a2', h.a1, false, true], ['a3', h.a2, false, false], ['i1', xIn, true, true], ['i2', h.i1, true, false]];
  const dims = {}, groups = {};
  for (const [k, input] of plan) {
    dims[k] = buf(16, U.UNIFORM | U.COPY_DST);
    groups[k] = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [
      { binding: 0, resource: { buffer: input } }, { binding: 1, resource: { buffer: w[k].W } }, { binding: 2, resource: { buffer: w[k].b } },
      { binding: 3, resource: { buffer: h[k] } }, { binding: 4, resource: { buffer: dims[k] } }] });
  }
  let lost = false; device.lost.then(() => { lost = true; });
  return {
    get ok() { return !lost; },
    destroy() { lost = true; try { device.destroy(); } catch (e) { /* already gone */ } },
    async run(g, items) {
      const n = Math.min(items.length, MAXI);
      device.queue.writeBuffer(gIn, 0, Float32Array.from(g));
      if (n) { const X = new Float32Array(n * ID); for (let i = 0; i < n; i++) X.set(items[i], i * ID); device.queue.writeBuffer(xIn, 0, X); }
      const enc = device.createCommandEncoder(), pass = enc.beginComputePass();
      pass.setPipeline(pipeline);
      for (const [k, , perItem, relu] of plan) {
        const rows = perItem ? n : 1; if (!rows) continue;
        device.queue.writeBuffer(dims[k], 0, new Uint32Array([rows, L[k].in, L[k].out, relu ? 1 : 0]));
        pass.setBindGroup(0, groups[k]); pass.dispatchWorkgroups(Math.ceil(rows * L[k].out / 64));
      }
      pass.end();
      enc.copyBufferToBuffer(h.a3, 0, readA, 0, OUT);
      if (n) enc.copyBufferToBuffer(h.i2, 0, readI, 0, n * 4);
      device.queue.submit([enc.finish()]);
      try { await Promise.all([readA.mapAsync(GPUMapMode.READ), readI.mapAsync(GPUMapMode.READ)]); } catch (e) {
        for (const b of [readA, readI]) try { if (b.mapState === 'mapped') b.unmap(); } catch (err) { /* nothing to undo */ }
        throw e;
      }
      const out = new Float32Array(readA.getMappedRange().slice(0, OUT)), scores = new Float32Array(readI.getMappedRange().slice(0, n * 4));
      readA.unmap(); readI.unmap();
      return { out, scores };
    }
  };
}

/* one shared network per page; robots take turns on the GPU */
let L = null, gpu = null, gpuTried = null, queue = Promise.resolve(), useGPU = true, BRAIN = null, gen = 0;
// a GPU set up for weights that have since been replaced is thrown away, never used
function release() { gen++; if (gpu) gpu.destroy(); gpu = null; gpuTried = null; }
// the weights: BoxNib passes in the ones it ships with; window.BW_BRAIN still works for old pages.
// One set per page: every robot shares it.
export function setBrain(json) { if (json === BRAIN) return; BRAIN = json; L = null; release(); }
const brainJSON = () => BRAIN || (typeof window !== 'undefined' && window.BW_BRAIN) || null;
function brain() { const j = brainJSON(); if (!L && j) L = loadBrain(j); return L; }
function initGPU() {
  if (!gpuTried) {
    const mine = gen;
    gpuTried = (useGPU ? makeGPU(brain()) : Promise.resolve(null))
      .then(g => { if (mine !== gen) { if (g) g.destroy(); return null; } gpu = g; return g; }).catch(() => null);
  }
  return gpuTried;
}
const where = () => (gpu && gpu.ok ? 'gpu' : 'cpu');
function run(g, items) {
  // a GPU that fails once is dropped for good (the label then says cpu), and this answer comes from the CPU
  const p = queue.then(async () => (gpu && gpu.ok ? gpu.run(g, items).catch(() => { if (gpu) { gpu.destroy(); gpu = null; } return cpu(brain(), g, items); }) : cpu(brain(), g, items)));
  queue = p.catch(() => {});
  return p;
}

/* ---------- what it says (the network picks the kind of remark; the words are in lines.js) ---------- */
const linesOf = bot => (bot.options && bot.options.lines) || LINES;
// the site's own `about` entries first (they also match links), then the built-in ones (headings only)
function aboutOf(bot) {
  if (bot._about) return bot._about;
  const o = bot.options || {}, list = [];
  const add = (e, links) => {
    const pair = Array.isArray(e), pat = pair ? e[0] : e && e.match, lines = pair ? e[1] : e && e.lines;
    if (!pat || !lines || !lines.length) return;
    const re = pat instanceof RegExp ? pat : new RegExp(String(pat).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    list.push({ re, lines: [].concat(lines), links: !pair && e.links !== undefined ? !!e.links : links });
  };
  for (const e of [].concat(o.about || [])) add(e, true);
  if (o.aboutDefaults !== false) for (const e of ABOUT) add(e, false);
  return (bot._about = list);
}
const KIND = { figure: 'figure', img: 'figure', svg: 'figure', canvas: 'figure', pre: 'pre', table: 'table' };
const short = s => s.length > 28 ? s.slice(0, 26).replace(/\s+\S*$/, '') + '…' : s;
const params = () => { const j = brainJSON(); return j && j.params ? j.params.toLocaleString('en') : 'a few thousand'; };
// a remark only when one really fits; '' means look without a word
function remarkFor(bot, v, recent, clicked) {
  const lines = linesOf(bot);
  if (v.selection) return fresh(bot, lines.selected, recent);
  const text = v.text.replace(/^\d+(\.\d+)*\s*(?=[A-Z])/, ''), link = v.kind === 'a' || v.kind === 'button';
  const hit = aboutOf(bot).find(e => (link ? e.links : true) && e.re.test(text));
  const pool = hit ? hit.lines : link ? lines.link : lines[KIND[v.kind]] || (clicked ? lines.clicked : null);
  return fresh(bot, pool, recent, { text: short(text) });
}
// a line from the pool, not one of the last few it said; {name}, {n} and {text} filled in
function fresh(bot, pool, recent, vars) {
  if (!pool || !pool.length) return '';
  const all = pool.map(l => fill(l, Object.assign({ name: bot.name, n: params() }, vars)));
  const left = all.filter(l => !recent.includes(l)), from = left.length ? left : all;
  return from[Math.floor(Math.random() * from.length)];
}

/* ---------- turning the network's outputs into a move ---------- */
const softmax = (z, temp = 1) => { const m = Math.max(...z), e = z.map(v => Math.exp((v - m) / temp)), s = e.reduce((a, b) => a + b, 0); return e.map(v => v / s); };
const sample = p => { let r = Math.random(); for (let i = 0; i < p.length; i++) { r -= p[i]; if (r <= 0) return i; } return p.length - 1; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const cfg = { beat: [180, 320] };                                 // the pause between moves, in ms (tests set it to 0)

// hooks let a memory sit on top of Nib (see nibhd.js):
//   adjust({o, g, items, vis, out, scores}) -> {memo}   nudge the move logits and the item scores in place
//   remark({o, v, i, items}) -> string | null          a remark of its own for the thing it looks at
//   chosen({o, g, items, vis, a})                      told what was chosen
export function makeMind(bot, hooks = {}) {
  const m = { lastNear: false, lastScrollY: null, lastSayT: -999, lastLookT: -999, looked: [], lines: [] };
  return {
    name: hooks.name || 'Nib',
    async decide(o) {
      if (m.lastScrollY === null) m.lastScrollY = o.view.scrollY;
      await sleep(cfg.beat[0] + Math.random() * cfg.beat[1]);        // a beat between moves
      const { g, items, vis } = features(o, m);
      const r = await run(g, items), out = Array.from(r.out), scores = Array.from(r.scores);
      const info = hooks.adjust ? await hooks.adjust({ o, g, items, vis, out, scores }) : null;
      const pAct = softmax(out.slice(0, 7));
      // no move three times in a row (dozing excepted), and no looking at the same thing twice running
      const hist = o.history.map(h => h.act), last = hist[hist.length - 1], prev = hist[hist.length - 2];
      const pick = softmax(out.slice(0, 7), 0.7);
      if (last && last === prev && last !== 'sleep') pick[ACTS.indexOf(last)] = 0;
      if (!vis.length) pick[1] = 0;
      // never doze while the visitor is busy: active in the last 12 s, cursor near, or a click or selection to look at
      const vz = o.visitor;
      if (vz.still < 12 || (o.cursor && o.cursor.near) || vz.onRobot || vz.clicked || vz.selected != null) pick[6] = 0;
      let ai = sample(pick.map(v => v / pick.reduce((a, b) => a + b, 0))), act = ACTS[ai];
      const recentLooks = m.looked.slice(-2), keep = i => items[i][11] || items[i][16] || items[i][17];   // over, clicked, selected
      const sc = scores.slice(), allowed = vis.map((v, i) => keep(i) || !recentLooks.includes(v.text));
      if (allowed.some(Boolean)) vis.forEach((v, i) => { if (!allowed[i]) sc[i] = -1e9; });
      const pItem = vis.length ? softmax(sc, 0.8) : [];
      let a;
      if (act === 'walk') {
        const b = sample(softmax(out.slice(7, 15), 0.8));            // which of the 8 columns to walk to
        a = { act, x: clip((b + 0.2 + Math.random() * 0.6) / NB, 0.05, 0.95) * o.view.w };
      } else if (act === 'look') {
        const i = sample(pItem), v = vis[i], react = sample(softmax(out.slice(20, 22))) === 1;
        const own = hooks.remark ? hooks.remark({ o, v, i, items }) : null;
        a = { act, id: v.id, text: own != null ? own : react ? remarkFor(bot, v, m.lines, !!items[i][16]) : '' };
        m.lastLookT = o.t; m.looked = m.looked.concat(v.text).slice(-6);
      } else if (act === 'say') {
        const kind = SAYS[sample(softmax(out.slice(15, 20), 0.7))];
        a = { act, text: fresh(bot, linesOf(bot)[kind], m.lines) };
      } else if (act === 'idle') a = { act, ms: 1200 + Math.random() * 1400 };
      else if (act === 'sleep') a = { act };
      else a = { act };
      if (a.text) { m.lastSayT = o.t; m.lines = m.lines.concat(a.text).slice(-8); }
      m.lastNear = !!(o.cursor && o.cursor.near); m.lastScrollY = o.view.scrollY;
      a.note = pAct[ai].toFixed(2);                                   // how sure it was of this move
      a.thoughts = ACTS.map((k, i) => ({ k, p: pAct[i], on: i === ai })).sort((x, y) => y.p - x.p).slice(0, 3);
      if (!a.thoughts.some(x => x.on)) a.thoughts[2] = { k: ACTS[ai], p: pAct[ai], on: true };
      if (info && info.memo) a.memo = info.memo;
      if (hooks.chosen) hooks.chosen({ o, g, items, vis, a });
      return a;
    }
  };
}

/* ---------- the menu on the robot's mind tag ---------- */
const MODES = { nibhd: 'hd', hd: 'hd', nib: 'nib', random: 'dice', dice: 'dice' };

export function attach(bot, opts) {
  opts = opts || {};
  if (!bot || bot._nib || !brain()) return null;
  bot._nib = true;
  if (opts.webgpu === false && useGPU) { useGPU = false; release(); }   // page-wide: the CPU for every robot
  const sig = bot.signal ? { signal: bot.signal } : {};
  const dice = bot.getMind(), net = makeMind(bot);
  const hd = opts.memory !== false ? NibHD.make(bot, makeMind) : null;
  const menu = opts.menu !== false;
  let pop = null;
  const close = () => { if (pop) { pop.remove(); pop = null; } };
  // parts: strings, or ['b', text] for bold
  const open = (tag, parts, buttons) => {
    close();
    const p = h('p', null, ...parts.map(x => (Array.isArray(x) ? h('b', { text: x[1] }) : x)));
    const row = h('div', { class: 'r' });
    pop = h('div', { class: 'bwm-pop', role: 'dialog', 'aria-label': 'Robot mind' }, p, row);
    for (const [label, fn, go] of buttons) {
      const b = h('button', { type: 'button', class: go ? 'go' : null, text: label });
      b.addEventListener('click', e => { e.stopPropagation(); close(); if (fn) fn(); });
      row.appendChild(b);
    }
    bot.el.appendChild(pop);
    const R = bot.el.getBoundingClientRect(), r = tag.getBoundingClientRect();
    const x = Math.max(8, Math.min(r.left - R.left, R.width - pop.offsetWidth - 8));
    const y = r.top - R.top - pop.offsetHeight - 8 > 8 ? r.top - R.top - pop.offsetHeight - 8 : r.bottom - R.top + 8;
    pop.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    pop.querySelector('button').focus({ preventScroll: true });
  };
  // the menu lives in the robot's shadow root, so a click inside it reaches the page as a click on the robot
  addEventListener('pointerdown', e => { if (pop && !(e.composedPath ? e.composedPath().includes(pop) : false)) close(); }, sig);
  addEventListener('keydown', e => { if (e.key === 'Escape') close(); }, sig);
  const minds = { hd, nib: net, dice }, names = { hd: 'Nib HD', nib: 'Nib' };
  let mode = 'dice', shown = '';
  const relabel = () => { if (mode === 'dice') return; const t = names[mode] + ' · ' + where(); if (t !== shown) { shown = t; bot.setMindLabel(t); } };
  for (const m of [net, hd]) if (m) { const decide = m.decide; m.decide = async o => { const a = await decide.call(m, o); relabel(); return a; }; }
  const use = (k, save) => {
    if (!minds[k]) k = 'nib';
    mode = k; shown = ''; bot.setMind(minds[k]);
    if (save) store.set('mind', k);                                 // only the visitor's own choice is kept
    if (k !== 'dice') { bot.setMindLabel(names[k]); initGPU().then(() => { if (mode === k) relabel(); }); }
  };
  const about = () => `a tiny neural network (${params()} numbers, trained for this robot, running on your ${where() === 'gpu' ? 'graphics card with WebGPU' : 'processor'})`;
  const kept = () => (store.enabled ? 'Kept on this device only.' : 'Forgotten when you leave the page.');
  if (menu) bot.onMindClick(tag => {
    if (mode === 'hd') open(tag, [`${bot.name} decides with `, ['b', 'Nib HD'], `: ${about()} plus a hypervector memory of 10,240 bits per moment. It remembers when you reacted to it and what you read, and leans that way. ${hd.stats()} ${kept()}`],
      [['Forget me', () => { hd.forget(); bot.say('Forgotten. Nice to meet you.'); }], ['Plain Nib', () => { use('nib', true); bot.say('Just Nib now. No memory.'); }], ['Keep it', null, true]]);
    else if (mode === 'nib') open(tag, [`${bot.name} decides with `, ['b', 'Nib'], `, ${about()}. Nothing leaves this page. Under its name: what it chose, how sure it was, and its top three options.`],
      (hd ? [['Add memory (Nib HD)', () => { use('hd', true); bot.say('Nib HD. I will remember.'); }, true]] : []).concat([['Back to dice', () => { use('dice', true); bot.say('Back to dice. Still me.'); }], ['Keep it', null, !hd]]));
    else open(tag, [`${bot.name} is rolling dice to decide what to do. Its mind, `, ['b', hd ? 'Nib HD' : 'Nib'], ', is right here, no download needed.'],
      [[hd ? 'Wake Nib HD' : 'Wake Nib', () => { use(hd ? 'hd' : 'nib', true); bot.say('Back. Thinking again.'); }, true], ['Not now', null]]);
  });
  const saved = menu ? store.get('mind') : null;
  use(MODES[saved] || MODES[opts.mind] || 'hd');
  return { use, get mode() { return mode; } };
}

// attach Nib to every robot on the page (the old BWNet.attachAll)
export function attachAll(opts) { instances.forEach(b => b.ready.then(() => attach(b, opts))); }

// Nib on its own (the old BWNet global)
export const Nib = {
  attach, attachAll, makeMind, setBrain, release, cfg, ACTS,
  get mode() { return where(); },
  get brain() { return brainJSON(); },
  _features: features, _cpu: (g, items) => cpu(brain(), g, items),
  _gpu: async (g, items) => { const x = await initGPU(); if (!x) return null; const p = queue.then(() => x.run(g, items)); queue = p.catch(() => {}); return p; }
};
