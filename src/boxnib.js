/* Box & Nib: a small robot for any web page, with a tiny neural network for a mind.
 *
 *   <script src="boxnib.min.js"></script>
 *   <script>BoxNib.start({ skin: 'box' })</script>
 *
 * or with no script of your own, which also works under a strict Content-Security-Policy:
 *
 *   <script src="boxnib.min.js" data-boxnib data-skin="pixel" data-accent="#ff5b1f"></script>
 *
 * The pieces: bot.js (Box, the body), nib.js (Nib, the network), nibhd.js (Nib HD, the memory),
 * lines.js (what it says), style.js (its CSS, inside a shadow root), util.js.
 */
import BRAIN from './brain.json' with { type: 'json' };
import { store } from './util.js';
import { LINES, ABOUT } from './lines.js';
import { Bot, RandomMind, makeDice, DEFAULTS, instances, skins } from './bot.js';
import { Nib, setBrain } from './nib.js';
import { NibHD } from './nibhd.js';

export const version = '0.1.1';
setBrain(BRAIN);

// options that belong to the mind rather than the body
const MIND = ['mind', 'memory', 'menu', 'webgpu', 'storage', 'storageKey', 'brain', 'about', 'aboutDefaults'];

// a robot inside opts.container (an element or a selector), or on the whole page if there is none
function create(opts) {
  opts = Object.assign({}, opts);
  store.configure(opts);
  if (opts.brain && opts.brain.layers) setBrain(opts.brain);
  const bot = Bot.create(opts);
  const m = opts.mind === undefined || opts.mind === '' ? 'nibhd' : opts.mind;
  if (m && typeof m === 'object') return bot;                        // a mind of your own, used as it is
  if (m === 'random' && opts.menu === false) return bot;             // dice and nothing else
  bot.ready.then(() => Nib.attach(bot, { mind: m, memory: opts.memory !== false, menu: opts.menu !== false, webgpu: opts.webgpu !== false }));
  return bot;
}
// a robot on the whole page
function start(opts) { return create(Object.assign({}, opts, { container: null })); }

// <script src="boxnib.min.js" data-skin="wire" data-container="#hero"> starts a robot by itself.
// Values: "true"/"false" become booleans, size/radius/bottom/z-index numbers, and JSON ({...} or [...])
// is parsed, so data-lines='{"greet":["Hi!"]}' works too. An empty attribute means true for the on/off
// options (data-memory is the same as data-memory="true") and is ignored for the rest.
const NUM = ['size', 'radius', 'bottom', 'zIndex'];
const BOOL = ['annotate', 'closable', 'showButton', 'rememberHidden', 'announce', 'memory', 'menu', 'webgpu', 'storage', 'aboutDefaults'];
function fromData(ds) {
  const o = {};
  for (const k in ds) {
    if (k === 'boxnib') continue;
    let v = ds[k];
    if (v === '') { if (BOOL.includes(k)) o[k] = true; continue; }
    if (v === 'true') v = true;
    else if (v === 'false') v = false;
    else if (NUM.includes(k) && isFinite(+v)) v = +v;
    else if (/^[[{]/.test(v)) { try { v = JSON.parse(v); } catch (e) { /* not JSON: keep the text */ } }
    o[k] = v;
  }
  return o;
}
function autostart(script) {
  if (!script || !script.dataset) return null;
  const ds = script.dataset, known = Object.keys(DEFAULTS).concat(MIND);
  if (!('boxnib' in ds) && !Object.keys(ds).some(k => known.includes(k))) return null;
  const o = fromData(ds);
  return o.container ? create(o) : start(o);
}

export const BoxNib = {
  version, start, create, autostart,
  instances, skins, defaults: DEFAULTS, lines: LINES, about: ABOUT, brain: BRAIN,
  hide() { instances.forEach(b => b.hide()); },
  show() { instances.forEach(b => b.show()); },
  stop() { instances.slice().forEach(b => b.destroy()); Nib.release(); },   // also lets go of the GPU
  // wipe everything kept in this browser: the memory, the visitor's choice of mind, "hidden"
  forget() { NibHD.forget(); store.remove('mind'); store.remove('hidden'); },
  RandomMind, makeDice, Bot, Nib, NibHD
};
export default BoxNib;
