/* Nib HD: Nib (the tiny neural network in nib.js) with a hypervector memory on top.
 *
 * Every moment is written as a hypervector: 10,240 random-looking bits. Similar moments get similar
 * bits, so "have I been here before?" is just counting differing bits (XOR and popcount). With at most
 * 300 moments that takes about 0.2 ms on the processor; a WebGPU version measured 0.5 ms (most of it
 * getting the answer back), so the memory stays on the processor and only Nib's network uses the GPU.
 *
 * Two memories, both learnt while the page is open, with no training run:
 *   moments: after each move, how the visitor reacted (came closer, rested the cursor on it, clicked it
 *            or picked it up, clicked what it looked at: good; walked the cursor away: bad). In a moment
 *            like a remembered one, Nib leans towards the moves that went down well.
 *   taste:   the words of what the visitor clicked and selected, bundled into one hypervector. Things on
 *            the page whose words are close to it get looked at first, and Nib may point them out.
 *
 * Up to 300 moments are kept while the page is open; the latest 150, and the taste, are saved in this
 * browser's localStorage (about 270 KB) so it remembers the visitor next time. Nothing is sent anywhere.
 * "Forget me" in the robot's menu, or BoxNib.forget(), wipes it. With storage off it lasts one page view.
 */
import { store } from './util.js';
import { LINES } from './lines.js';

const N = 10240, WORDS = N / 32, CAP = 300, KEY = 'memory';
const ACTS = ['walk', 'look', 'say', 'wave', 'jump', 'idle', 'sleep'];

/* ---------- hypervectors: 10,240 bits as 320 32-bit words ---------- */
function rng(seed) {                                             // a small seeded generator, so every page draws the same vectors
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return (t ^ (t >>> 14)) >>> 0; };
}
function randHV(seed) { const r = rng(seed), v = new Uint32Array(WORDS); for (let i = 0; i < WORDS; i++) v[i] = r(); return v; }
function xor(a, b) { const v = new Uint32Array(WORDS); for (let i = 0; i < WORDS; i++) v[i] = a[i] ^ b[i]; return v; }
function pop(x) { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return Math.imul((x + (x >>> 4)) & 0x0F0F0F0F, 0x01010101) >>> 24; }
function ham(a, b) { let d = 0; for (let i = 0; i < WORDS; i++) d += pop(a[i] ^ b[i]); return d; }
const sim = (a, b) => 1 - 2 * ham(a, b) / N;                     // 1 = the same, 0 = unrelated, -1 = opposite
const TIE = randHV(0xB17E);
function addTo(c, v, w) { for (let i = 0; i < WORDS; i++) { const x = v[i]; for (let b = 0; b < 32; b++) c[i * 32 + b] += (x >>> b) & 1 ? w : -w; } }
function fromCounts(c) {                                         // each bit takes the vote; a tie goes to a fixed random bit
  const v = new Uint32Array(WORDS);
  for (let i = 0; i < WORDS; i++) {
    let x = 0;
    for (let b = 0; b < 32; b++) { const k = c[i * 32 + b]; if (k > 0 || (k === 0 && (TIE[i] >>> b) & 1)) x |= 1 << b; }
    v[i] = x >>> 0;
  }
  return v;
}
function bundle(hvs) {
  const c = new Float32Array(N); for (const v of hvs) addTo(c, v, 1);
  if (hvs.length % 2 === 0 && hvs.length) {                      // an even vote can tie: add one more vector, random but
    let seed = 0x9E3779B9;                                       // fixed by what is in the bundle, so no two bundles share it
    for (const v of hvs) seed = Math.imul(seed ^ v[0] ^ (v[7] << 1), 0x85EBCA6B) >>> 0;
    addTo(c, randHV(seed), 1);
  }
  return fromCounts(c);
}

/* ---------- writing a moment as a hypervector ---------- */
// 8 levels for a number from 0 to 1. Neighbouring levels share most bits; level 0 and level 7 share half (unrelated).
const LEVELS = 8, LV = [randHV(0x1E7E0)];
{
  const r = rng(0x1E7E1), perm = Array.from({ length: N }, (_, i) => i);
  for (let i = N - 1; i > 0; i--) { const j = r() % (i + 1); const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
  const chunk = Math.floor(N / 2 / (LEVELS - 1));
  for (let q = 1; q < LEVELS; q++) {
    const v = LV[q - 1].slice();
    for (let k = (q - 1) * chunk; k < q * chunk; k++) { const bit = perm[k]; v[bit >>> 5] ^= 1 << (bit & 31); }
    LV.push(v);
  }
}
// A moment is a bundle of only what is going on: where the cursor is (off the page, on it, near the robot, on the
// robot), the robot's last move, how long the visitor has been still, where the cursor is relative to the robot,
// how long since it last spoke and looked, and flags only when they are set (cursor just arrived, cursor over a
// thing, page scrolled, a click, a selection). Things that are not happening add nothing, so they can't make
// unrelated moments look alike.
const ID = {}, part = k => ID[k] || (ID[k] = randHV(fnv0('id:' + k)));
function fnv0(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const level = v => LV[Math.max(0, Math.min(LEVELS - 1, Math.round(v * (LEVELS - 1))))];
const LASTS = ['walk', 'look', 'say', 'wave', 'jump', 'idle', 'sleep'];
function moment(g) {
  const c = [];
  const cursor = g[56] ? 'robot' : g[4] ? 'near' : g[3] ? 'page' : 'none';
  c.push(xor(part('cursor'), part('cursor=' + cursor)));
  const li = LASTS.findIndex((_, i) => g[16 + i] > 0);
  c.push(xor(part('last'), part('last=' + (li < 0 ? 'none' : LASTS[li]))));
  c.push(xor(part('still'), level(Math.sqrt(g[55]))));                    // square root: seconds matter most early on
  if (g[3]) { c.push(xor(part('dx'), level((g[6] + 1) / 2))); c.push(xor(part('dy'), level((g[7] + 1) / 2))); }
  c.push(xor(part('sinceSay'), level(g[13]))); c.push(xor(part('sinceLook'), level(g[14])));
  for (const [k, i] of [['just', 5], ['over', 8], ['scrolled', 12], ['clicked', 57], ['selected', 59]]) if (g[i] > 0) c.push(part(k));
  return bundle(c);
}

/* ---------- writing text as a hypervector: one random vector per word, bundled ---------- */
const STOP = new Set('the and for are its this that with from your you not but what how why when all can just more most one into than then they them their there here about also has have had was were will would could should our out who too very'.split(' '));
const words = s => s.toLowerCase().replace(/(\d),(\d)/g, '$1$2').replace(/[^a-z0-9]+/g, ' ').split(' ')
  .filter(w => w.length > 2 && !STOP.has(w)).map(w => (w.length > 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));
const fnv = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
// Each browser gets its own random salt for the word vectors, kept with the memory. Without it, anyone who
// could read the stored taste could test dictionary words against it with the public seeds.
let salt = '';
const newSalt = () => { try { return Array.from(crypto.getRandomValues(new Uint32Array(4)), x => x.toString(36)).join(''); } catch (e) { return Math.random().toString(36).slice(2) + Date.now().toString(36); } };
// small caches with a cap, so an endless feed of new text can't grow them for ever
const MAXC = 2000, wordHV = new Map(), textHV = new Map();
const put = (m, k, v) => { if (m.size >= MAXC) m.delete(m.keys().next().value); m.set(k, v); return v; };
const hvOfWord = w => wordHV.get(w) || put(wordHV, w, randHV(fnv(salt + w)));
function hvOfText(t) {
  ensure();
  if (!textHV.has(t)) { const ws = [...new Set(words(t))]; put(textHV, t, ws.length ? bundle(ws.map(hvOfWord)) : null); }
  return textHV.get(t);
}

/* ---------- the memory, shared by every robot on the page ---------- */
const mem = { eps: new Array(CAP), n: 0, taste: new Float32Array(N), tasteN: 0, tasteHV: null };
const size = () => Math.min(mem.n, CAP);
function remember(hv, a, r) {
  const slot = mem.n % CAP; mem.eps[slot] = { hv, a, r }; mem.n++;
  save();
}
function addTaste(text, w) {
  const h = hvOfText(text); if (!h) return;
  addTo(mem.taste, h, w); mem.tasteN++; mem.tasteHV = fromCounts(mem.taste);
  save();
}

function recall(q) {                                             // similarity of this moment to every remembered one
  const n = size(), out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = sim(q, mem.eps[i].hv);
  return out;
}

/* ---------- keeping it on this device ---------- */
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
const DAYS = 90;                                                // a memory not touched for this long is dropped
let saveT = 0, dirty = false, hooked = false;
// at most one write every 30 s, plus one when the visitor leaves or switches tabs
function save() {
  dirty = true;
  if (!hooked && typeof addEventListener === 'function') {
    hooked = true;
    addEventListener('pagehide', flush);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  }
  if (!saveT) saveT = setTimeout(flush, 30000);
}
function flush() {
  clearTimeout(saveT); saveT = 0;
  if (!dirty) return;
  dirty = false;
  {
    try {
      const keep = [], n = size(), start = mem.n > CAP ? mem.n % CAP : 0;
      for (let k = Math.max(0, n - 150); k < n; k++) { const e = mem.eps[(start + k) % CAP]; keep.push([b64(new Uint8Array(e.hv.buffer.slice(0))), e.a, e.r]); }
      const t = new Int8Array(N); for (let i = 0; i < N; i++) t[i] = Math.max(-127, Math.min(127, Math.round(mem.taste[i])));
      store.set(KEY, JSON.stringify({ v: 2, at: Date.now(), salt, eps: keep, taste: b64(new Uint8Array(t.buffer)), tasteN: mem.tasteN }));
    } catch (e) { /* storage blocked or full: keep it for this visit only */ }
  }
}
function load() {
  salt = newSalt();
  let s = null;
  try { s = JSON.parse(store.get(KEY) || 'null'); } catch (e) { /* not JSON */ }
  // older formats, other shapes and memories past their date are dropped, not half-read
  if (!s || s.v !== 2 || typeof s.salt !== 'string' || !Array.isArray(s.eps) || !(Date.now() - s.at < DAYS * 864e5)) { if (s) store.remove(KEY); return; }
  salt = s.salt;
  for (const e of s.eps) {
    try {
      const u = unb64(e[0]), a = e[1], r = e[2];
      if (u.length !== WORDS * 4 || !(a >= 0 && a < ACTS.length) || typeof r !== 'number') continue;
      const slot = mem.n % CAP; mem.eps[slot] = { hv: new Uint32Array(u.buffer), a, r }; mem.n++;
    } catch (err) { /* skip a bad entry */ }
  }
  try {
    const t = new Int8Array(unb64(s.taste).buffer);
    if (t.length === N) { for (let i = 0; i < N; i++) mem.taste[i] = t[i]; mem.tasteN = +s.tasteN || 0; if (mem.tasteN) mem.tasteHV = fromCounts(mem.taste); }
  } catch (e) { /* no usable taste */ }
}
const resets = new Set();                                       // each Nib HD mind's own short-term state
function forget() {
  mem.eps = new Array(CAP); mem.n = 0; mem.taste = new Float32Array(N); mem.tasteN = 0; mem.tasteHV = null;
  clearTimeout(saveT); saveT = 0; dirty = false; store.remove(KEY); loaded = true;
  salt = newSalt(); wordHV.clear(); textHV.clear();               // new word vectors: nothing old can be matched
  for (const r of resets) r();
}
let loaded = false;                                             // read the saved memory the first time a robot needs it
const ensure = () => { if (!loaded) { loaded = true; load(); } };

/* ---------- Nib HD: the memory's hooks into Nib ---------- */
const NEAR = 0.55;                                              // how alike two moments must be to count as "like this one"

function make(bot, makeMind) {
  ensure();
  let pending = null, cur = null;
  const suggest = () => (bot.options && bot.options.lines && bot.options.lines.suggest) || LINES.suggest;
  const seen = new Set();
  resets.add(() => { pending = null; seen.clear(); });
  function learn(o, vis) {
    const vz = o.visitor, near = !!(o.cursor && o.cursor.near);
    if (pending) {                                               // how did the visitor react to the last move?
      let r = 0;
      const dt = o.t - pending.t;
      if (o.self.pokes > pending.pokes) r += 1;                  // clicked it or picked it up
      if (vz.onRobot) r += 1;                                    // cursor resting on it
      if (near && !pending.near) r += 1;                         // came closer
      if (!near && pending.near) r -= 1;                         // moved away
      if (vz.clicked && vz.clicked.ago <= dt) {                  // clicked something, best of all what it looked at
        r += 0.5; const v = vis.find(v => v.id === vz.clicked.id); if (v && v.text === pending.looked) r += 1;
      }
      remember(pending.hv, pending.a, Math.max(-1, Math.min(2, r)));
      pending = null;
    }
    // what they read: the words of what they clicked and selected
    const take = (id, tag) => { const v = vis.find(v => v.id === id); if (!v) return; const k = tag + v.text; if (!seen.has(k)) { seen.add(k); addTaste(v.text, 2); } };
    if (vz.clicked) take(vz.clicked.id, 'c' + (vz.clicked.n != null ? vz.clicked.n : Math.round(o.t - vz.clicked.ago)) + ':');   // one click counts once
    if (vz.selected != null) take(vz.selected, 's:');
  }
  const mind = makeMind(bot, {
    name: 'Nib HD',
    async adjust({ o, g, vis, out, scores }) {
      learn(o, vis);
      const q = moment(g); cur = { q };
      // moves that went down well in moments like this one get a nudge (and moves that went badly, a push away)
      const sims = recall(q), bias = new Array(ACTS.length).fill(0), used = new Array(ACTS.length).fill(0);
      for (let a = 0; a < ACTS.length; a++) {
        const nb = [];
        for (let i = 0; i < sims.length; i++) if (mem.eps[i].a === a && sims[i] >= NEAR) nb.push([sims[i], mem.eps[i].r]);
        if (!nb.length) continue;
        nb.sort((x, y) => y[0] - x[0]); const top = nb.slice(0, 6);
        let sw = 0, sr = 0; for (const [s, r] of top) { const w = (s - NEAR) / (1 - NEAR) + 0.05; sw += w; sr += w * r; }
        bias[a] = (sr / sw) * Math.min(1, top.length / 3); used[a] = top.length;
        out[a] += 1.6 * bias[a];
      }
      // things whose words are close to the visitor's taste are looked at first
      if (mem.tasteHV) vis.forEach((v, i) => { const h = hvOfText(v.text); if (h) scores[i] += 3 * Math.max(0, sim(h, mem.tasteHV)); });
      const k = used.reduce((x, y) => x + y, 0);
      let memo = '';
      if (k) { const best = bias.reduce((bi, b, i) => (Math.abs(b) > Math.abs(bias[bi]) ? i : bi), 0); memo = `mem ${k}` + (Math.abs(bias[best]) > 0.05 ? ` · ${ACTS[best]} ${bias[best] > 0 ? '↑' : '↓'}` : ''); }
      else if (mem.tasteN) memo = `taste ${mem.tasteN}`;
      cur.memo = memo;
      return { memo };
    },
    remark({ v, i, items }) {                                     // point out things that match their taste
      if (!mem.tasteHV || mem.tasteN < 2 || items[i][16] || items[i][17]) return null;
      const h = hvOfText(v.text);
      const pool = suggest();
      return h && pool.length && sim(h, mem.tasteHV) > 0.12 && Math.random() < 0.6 ? pool[Math.floor(Math.random() * pool.length)] : null;
    },
    chosen({ o, vis, a }) {
      pending = { hv: cur.q, a: ACTS.indexOf(a.act), t: o.t, near: !!(o.cursor && o.cursor.near), pokes: o.self.pokes,
        looked: a.act === 'look' ? (vis.find(v => v.id === a.id) || {}).text : null };
    }
  });
  mind.stats = () => {
    const n = size(), liked = mem.eps.slice(0, n).filter(e => e.r > 0).length;
    return n || mem.tasteN ? `So far it remembers ${n} moment${n === 1 ? '' : 's'} (${liked} you liked) and ${mem.tasteN} thing${mem.tasteN === 1 ? '' : 's'} you read.` : 'It has no memories of you yet.';
  };
  mind.forget = forget;
  return mind;
}

// the memory on its own (the old BWNibHD global)
export const NibHD = {
  make, mem, forget, flush,
  _: { randHV, sim, ham, bundle, moment, hvOfText, words, LV, remember, addTaste, recall, N, NEAR }
};
