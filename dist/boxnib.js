/*! Box & Nib v0.1.1 | MIT licence | https://github.com/erdemozkan/boxnib */
(function () {
const __m = {};
/* ---- src/util.js ---- */
__m.util = (function () {
'use strict';
/* Small helpers shared by the modules: building elements without innerHTML, and localStorage that
 * never throws. */

// h('div', {class: 'a', text: 'hi', 'aria-label': 'x'}, child, child)
// Builds elements with createElement only, so it works under Trusted Types and a strict CSP.
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const k in props || {}) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'hidden') el.hidden = !!v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids) if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return el;
}

// One small key-value store for the whole page. Every call is wrapped, so a browser with storage
// blocked (private mode, sandboxed frames, cookies off) just gets nothing back.
let enabled = true, prefix = 'boxnib:';
const store = {
  configure(o) {
    if (o.storage !== undefined) enabled = o.storage !== false;
    if (o.storageKey) prefix = String(o.storageKey) + ':';
  },
  get enabled() { return enabled; },
  get(k) { if (!enabled) return null; try { return localStorage.getItem(prefix + k); } catch (e) { return null; } },
  set(k, v) { if (!enabled) return false; try { localStorage.setItem(prefix + k, v); return true; } catch (e) { return false; } },
  remove(k) { try { localStorage.removeItem(prefix + k); } catch (e) { /* blocked: nothing to remove */ } }
};

// Text with {name} and {n} filled in.
function fill(s, vars) {
  return String(s).replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
}
return { h, store, fill };
})();

/* ---- src/lines.js ---- */
__m.lines = (function () {
'use strict';
/* What the robot says. Nib (the network) only picks the kind of remark; the words come from here.
 * Override any list with the `lines` option, and add your own remarks about things on your page with
 * the `about` option (see the README). In any line, {name} becomes the robot's name, {n} the number
 * of weights in its network, and in `link` lines {text} becomes the link's text. */

const LINES = {
  // the five kinds of remark Nib chooses between
  greet: ['Oh, hello!', 'Hi there. Welcome in.', 'A visitor! Hello.', 'Hello. Have a look around.',
    'Hi! {name} here. I was hoping someone would come.', 'Oh! You startled me. Hello.', 'Hello, human. Nice cursor.'],
  muse: ['Quiet in here. I like it.', 'I wonder what gets built next.', 'Somebody made all of this. By hand, I think.',
    'I think in {n} numbers. It is enough.', 'My mind is called Nib. Small, but sharp.',
    'I live at the bottom of the page. Nice view.', 'I read every heading. Twice.',
    'Nothing I think leaves this page. I just watch, politely.', 'Some of these ideas are older than me.'],
  joke: ['Beep. That was a joke.', 'My favourite number is 10,240.', 'I would tell a UDP joke, but you might not get it.',
    'I tried to read a PDF once. Once.', 'I am not lazy. I am in idle mode.', 'There are 10 kinds of robots. I forget the other one.',
    'I asked my network for a joke. It said walk.', 'My other body is a toaster.'],
  invite: ['Click me. I jump.', 'Drag me somewhere. I don\'t mind.', 'Have a look around. I\'ll follow.',
    'Scroll down. There might be more.', 'Pick something. Anything.', 'Select some text. I will read along.'],
  wake: ['Oh! I was just resting my eyes.', 'Huh? I am awake. Totally awake.', 'Zz... oh, hello again.', 'Back online.'],

  // when it looks at a thing, by kind ({text} is the link's text)
  link: ['{text}. Worth a click.', 'That way to {text}.', '{text}? Go on.'],
  figure: ['A picture! I like this one.', 'Nice figure.', 'Worth a closer look.'],
  pre: ['Code. I can almost read it.', 'Some code. Neat.', 'I speak a little JavaScript.'],
  table: ['A table. Rows of truth.', 'Numbers in neat rows.', 'I love a good table.'],
  // when it looks at what the visitor selected or clicked
  selected: ['Good bit to highlight.', 'I would underline that too.', 'Copying that? Good choice.', 'That line is a keeper.'],
  clicked: ['Good pick.', 'Ooh, you clicked that.', 'Let us see what is in there.'],
  // Nib HD pointing out something close to what the visitor has been reading
  suggest: ['You might like this one.', 'This one is your kind of thing.', 'Going by what you read: this.', 'Related to what you picked.'],

  // the body's own reactions
  poke: ['Hey!', 'Boing.', 'Beep boop.', 'Again!', 'That tickles.'],
  carried: ['Whoa!', 'Put me down!', 'I can see my house.', 'Wheee.'],
  landed: ['Oof.', 'Ta-da.', 'Systems normal.'],
  // what it says when its mind is dice
  dice: ['Just strolling.', 'My mind is dice for now.', 'Rolling dice. Wish me luck.', 'Nice page. Very tidy.',
    'Reading over your shoulder.', 'I like this bit.', 'Beep. That was a joke.']
};

// Remarks about headings, matched on their text (first match wins). Links and buttons are left out,
// so a menu link called "About" doesn't get a remark meant for an About section.
const ABOUT = [
  [/introduction|getting started|overview|^\d*intro$/i, ['A good place to start.', 'Start here. I did.']],
  [/how it works|under the hood/i, ['Here is the clever part.', 'Read this bit slowly.']],
  [/install|set ?up|quick ?start/i, ['A few steps. That is it.', 'Copy, paste, done. Hopefully.']],
  [/example|demo/i, ['A demo! Like me.', 'Examples are the best docs.']],
  [/results|benchmark|performance/i, ['Numbers! My favourite.', 'Let us see how it did.']],
  [/limit|caveat|known issues/i, ['Honest limits. Good.', 'Every tool has limits. Even me.']],
  [/features/i, ['Features! Bullet points! Joy.', 'All the good bits, listed.']],
  [/faq|questions/i, ['Questions. I have a few too.', 'Someone asked. Someone answered.']],
  [/pricing|plans/i, ['I cost nothing. Just saying.', 'Numbers with currency signs.']],
  [/contact|get in touch/i, ['Say hello. I did.', 'There are humans behind this.']],
  [/^\d*about/i, ['The story behind it all.', 'Who made this? Let us see.']],
  [/footnotes|references|^\d*notes$/i, ['The fine print lives down here.', 'The fine print.']],
  [/related|see also|similar/i, ['More like this. Follow me.', 'Related things. Handy.']],
  [/changelog|release notes|what.s new/i, ['New things! Shiny.', 'Changes get written down. Good habit.']],
  [/licen[cs]e/i, ['I read the licence. Mostly.', 'The legal bit. Important.']],
  [/robot|\bnib\b/i, ['Is that about me?', 'Robots! My people.']]
];
return { LINES, ABOUT };
})();

/* ---- src/style.js ---- */
__m.style = (function () {
'use strict';
/* The robot's styles. They live inside the robot's shadow root, so nothing here can reach the page and
 * the page's own CSS can't reach in. They are attached with a constructed stylesheet
 * (adoptedStyleSheets), which a strict Content-Security-Policy allows without 'unsafe-inline'. Old
 * browsers without it get a <style> element instead (pass the page's CSP nonce as the `nonce` option). */

const CSS = `
:host{all:initial}
.bwb-layer{all:initial;position:absolute;inset:0;display:block;pointer-events:none;overflow:hidden;font:600 10px/1 var(--bwb-font);letter-spacing:.06em;text-transform:uppercase;-webkit-user-select:none;user-select:none;transition:opacity .25s;-webkit-tap-highlight-color:transparent}
.bwb-layer canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.bwb-tags{position:absolute;left:0;top:0;display:flex;flex-direction:column;gap:3px;align-items:flex-start;will-change:transform}
.bwb-row{display:flex;gap:3px}
.bwb-row[hidden]{display:none}
.bwb-think .bwb-t{background:linear-gradient(90deg,color-mix(in srgb,var(--bwb-accent) 30%,var(--bwb-paper)) var(--p),var(--bwb-paper) var(--p))}
.bwb-think .bwb-t.on{box-shadow:inset 0 0 0 1.5px var(--bwb-accent)}
.bwb-t{background:var(--bwb-ink);color:var(--bwb-paper);padding:3px 6px;border-radius:var(--bwb-r);white-space:nowrap;margin:0}
.bwb-t.k{background:var(--bwb-paper);color:var(--bwb-ink);box-shadow:inset 0 0 0 1px var(--bwb-ink)}
.bwb-t.a{background:var(--bwb-accent)}
.bwb-x{pointer-events:auto;cursor:pointer;border:0;margin:0;font:inherit;background:var(--bwb-paper);color:var(--bwb-ink);box-shadow:inset 0 0 0 1px var(--bwb-ink);border-radius:var(--bwb-r);padding:3px 6px}
.bwb-mind{pointer-events:auto;cursor:pointer;border:0;font:inherit;letter-spacing:inherit;text-transform:inherit}
.bwb-x:focus-visible,.bwb-show:focus-visible,.bwb-hit:focus-visible,.bwb-mind:focus-visible{outline:2px solid var(--bwb-accent);outline-offset:2px}
.bwb-plain .bwb-row:first-child>:not(.bwb-x),.bwb-plain .bwb-row:not(:first-child){display:none}
.bwb-bubble{position:absolute;left:0;top:0;max-width:220px;padding:8px 11px;background:var(--bwb-paper);color:var(--bwb-ink);border:1.5px solid var(--bwb-ink);border-radius:var(--bwb-br);font:500 13px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;letter-spacing:0;text-transform:none;opacity:0;transition:opacity .15s;will-change:transform}
.bwb-bubble.on{opacity:1}
.bwb-bubble::after{content:"";position:absolute;left:var(--tail,24px);bottom:-7px;width:10px;height:10px;background:var(--bwb-paper);border-right:1.5px solid var(--bwb-ink);border-bottom:1.5px solid var(--bwb-ink);transform:rotate(45deg)}
.bwb-look{position:absolute;left:0;top:0;opacity:0;will-change:transform}
.bwb-look.on{opacity:1}
.bwb-hit{position:absolute;left:0;top:0;pointer-events:auto;cursor:grab;background:none;border:0;margin:0;padding:0;touch-action:none}
.bwb-hit:active{cursor:grabbing}
.bwb-layer.bwb-sm{font-size:9px}
.bwb-sm .bwb-t,.bwb-sm .bwb-x{padding:2px 5px}
.bwb-sm .bwb-think{display:none}
.bwb-sm .bwb-bubble{max-width:170px;font-size:12px;padding:6px 9px}
.bwb-layer.bwb-sm.bwb-fade{opacity:.3}
.bwb-show{all:initial;position:absolute;right:calc(12px + env(safe-area-inset-right,0px));bottom:calc(12px + env(safe-area-inset-bottom,0px));pointer-events:auto;cursor:pointer;font:600 10px/1 var(--bwb-font);letter-spacing:.06em;text-transform:uppercase;background:var(--bwb-ink);color:var(--bwb-paper);padding:6px 10px;border-radius:var(--bwb-r)}
.bwb-show[hidden]{display:none}
.bwm-pop{position:absolute;left:0;top:0;width:min(280px,calc(100% - 16px));box-sizing:border-box;pointer-events:auto;background:var(--bwb-paper);color:var(--bwb-ink);border:1.5px solid var(--bwb-ink);border-radius:var(--bwb-br);padding:11px 12px 12px;font:500 13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;letter-spacing:0;text-transform:none;box-shadow:0 8px 24px rgba(0,0,0,.14);z-index:2;-webkit-user-select:text;user-select:text}
.bwm-pop b{font-weight:650}
.bwm-pop p{margin:0 0 10px}
.bwm-pop .r{display:flex;gap:6px;flex-wrap:wrap}
.bwm-pop button{font:600 11px/1 var(--bwb-font);letter-spacing:.06em;text-transform:uppercase;border:0;margin:0;border-radius:var(--bwb-r);padding:8px 11px;cursor:pointer;background:var(--bwb-paper);color:var(--bwb-ink);box-shadow:inset 0 0 0 1px var(--bwb-ink)}
.bwm-pop button.go{background:var(--bwb-ink);color:var(--bwb-paper);box-shadow:none}
.bwm-pop button:focus-visible{outline:2px solid var(--bwb-accent);outline-offset:2px}
@media print{.bwb-layer,.bwb-show{display:none!important}}
`;

let sheet = null;
function adopt(root, nonce) {
  try {
    if ('adoptedStyleSheets' in root && typeof CSSStyleSheet === 'function' && 'replaceSync' in CSSStyleSheet.prototype) {
      if (!sheet) { sheet = new CSSStyleSheet(); sheet.replaceSync(CSS); }
      root.adoptedStyleSheets = [sheet];
      return;
    }
  } catch (e) { /* fall through to a <style> element */ }
  const s = document.createElement('style');
  if (nonce) s.nonce = nonce;
  s.textContent = CSS;
  root.appendChild(s);
}
return { CSS, adopt };
})();

/* ---- src/bot.js ---- */
__m.bot = (function () {
'use strict';
/* Box: a small robot that strolls along the bottom of a page (or of one box on a page).
 *
 * Bodies ("skins"): box (tin robot on legs), pixel (screen face on one wheel), wire (line robot with
 * joint markers), doodle (a sketchbook robot with chunky limbs) and puppet (a muppet-style one).
 *
 * The body (drawing, physics, gait) is separate from the mind (decisions). Anything with this method
 * can drive it:
 *
 *   mind.decide(observation) -> Promise<action>
 *
 *   observation = {
 *     t,                         seconds since the robot started
 *     self:   {x, facing, airborne, pokes},
 *     view:   {w, h, scrollY},
 *     cursor: {x, y, near} | null,
 *     visible: [{id, kind, text, x, y, w, h}],   elements on screen it could look at
 *     history: [{act, ...}]      the last few actions it took
 *     visitor: {still, onRobot, clicked: {id, ago} | null, selected: id | null}
 *                                seconds since the visitor last moved, clicked, typed or scrolled;
 *                                whether their cursor rests on the robot; what they clicked and selected
 *   }
 *   action = {act:'walk', x} | {act:'idle', ms} | {act:'look', id, text?} | {act:'say', text}
 *          | {act:'wave'} | {act:'jump'} | {act:'sleep'}   (dozes until the visitor moves)
 *
 * The dice mind (makeDice) is here; Nib, the tiny neural network, is in nib.js.
 * Everything the robot draws lives in the shadow root of one <boxnib-robot> element, so the page's CSS
 * and the robot's can't touch each other.
 */
const { h, store } = __m.util;
const { adopt } = __m.style;
const { LINES } = __m.lines;

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const find = sel => { try { return document.querySelector(sel); } catch (e) { return null; } };

// The simplest mind: dice.
function makeDice(lines) {
  return {
    name: 'random',
    lines: lines || LINES.dice,
    async decide(o) {
      await new Promise(r => setTimeout(r, rnd(150, 500)));            // a moment of "thinking"
      if (o.cursor && o.cursor.near && Math.random() < 0.45) return { act: 'wave' };
      const r = Math.random();
      if (r < 0.40) return { act: 'walk', x: rnd(0.08, 0.92) * o.view.w };
      if (r < 0.62 && o.visible.length) return { act: 'look', id: pick(o.visible).id };
      if (r < 0.76) return { act: 'say', text: pick(this.lines) };
      if (r < 0.84) return { act: 'wave' };
      return { act: 'idle', ms: rnd(1200, 3200) };
    }
  };
}
const RandomMind = makeDice(LINES.dice);

const skins = ['box', 'pixel', 'wire', 'doodle', 'puppet'];
const NAMES = { box: 'BOX-1', pixel: 'PIX-2', wire: 'WIRE-3', doodle: 'DOO-4', puppet: 'PUP-5' };
const DEFAULTS = {
  skin: 'box', id: '01', name: '', font: 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace',
  ink: '#16151f', paper: '#ffffff', accent: '#4433ff', radius: 999,
  face: '',                       // pixel skin: colour of the face on its screen (default: paper)
  // puppet skin colours
  body: '#5b4cff', bodyDark: '#2b1f9e', belly: '#8a7fff', nose: '#ff8a3d', shoe: '#22212b',
  mouth: '#2a0f1a', tongue: '#ef5d7a', panel: '#17161f', led: ['#7ef0d4', '#ffd57a', '#ff9bb0'],
  chest: 'leds',                  // 'leds' or 'glyph' (shows the fingerprint of what it looks at)
  selectors: 'h1,h2,h3,a[href],button,figure,img,pre,table,article,.card,[data-boxnib-look]',
  cards: 'article,.card,[data-boxnib-card]',   // things it treats as cards (big, worth a look)
  annotate: true,                 // the name tags, the detection box and the "mind" button
  container: null,                // an element (or selector) to live in, instead of the whole page
  size: 0,                        // robot height in px (default: 112, or 74 on narrow screens)
  bottom: 0,                      // lift the robot this many px (above a cookie bar or a bottom menu)
  zIndex: null,                   // default 1000 on the page, 5 inside a container
  closable: true,                 // the × that hides it
  showButton: true,               // the "Show robot" button that brings it back
  rememberHidden: true,           // stay hidden on the next page once the visitor hid it (needs storage)
  reducedMotion: 'auto',          // 'auto': stays put if the visitor prefers reduced motion; 'hide'; 'ignore'
  announce: false,                // true: screen readers read out what it says (a polite live region)
  nonce: '',                      // CSP nonce, only used by old browsers without constructed stylesheets
  lines: null, text: null
};
const TEXT = { show: 'Show robot', hide: 'Hide the robot', robot: 'Robot. Click to make it jump, drag to pick it up.', mind: 'What decides its moves' };

function make(opts) {
  opts = opts || {};
  const O = Object.assign({}, DEFAULTS, opts);
  if (!skins.includes(O.skin)) O.skin = 'box';
  if (!O.name) O.name = NAMES[O.skin];
  O.lines = Object.assign({}, LINES, opts.lines);
  O.text = Object.assign({}, TEXT, opts.text);
  O.size = +O.size || 0; O.bottom = +O.bottom || 0; O.radius = isFinite(+O.radius) ? +O.radius : 999;
  O.id = String(O.id); O.name = String(O.name);
  let box = null, scope = document;
  let mind = O.mind && typeof O.mind.decide === 'function' ? O.mind : makeDice(O.lines.dice);
  let host, cv, ctx, layer, tags, stateTag, confTag, mindTag, closeBtn, thinkRow, bubble, lookTag, hit, showBtn, K, ro, io;
  let W = 0, Hh = 0, dpr = 1, S = 1, last = 0, T = 0, raf = 0, hidden = false, reduced = false, ox = 0, oy = 0;
  let mounted = false, dead = false, offscreen = false, showTags = false, readyResolve;
  let drawn = null, clickN = 0, vio = null, ioReady = false, candAt = 0, selT = 0, lastLook = '';
  const onscreen = new Set(), watched = new WeakSet();
  const ready = new Promise(r => { readyResolve = r; });
  // every listener goes through on(), so destroy() can take them all away at once
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  const on = (t, ev, fn, o) => t.addEventListener(ev, fn, Object.assign({}, o, ac ? { signal: ac.signal } : null));
  const st = {
    x: 0, y: 0, vx: 0, vy: 0, f: 1, fc: 1, ph: 0, amp: 0, sq: 0, blink: 0, nextBlink: 2,
    mouth: 0, talk: null, talkT: 0, cur: null, thinking: false, conf: 0.97, history: [],
    cursor: null, drag: null, lookEl: null, lookText: '', visible: [], roll: 0, acc: 0,
    hands: { n: { x: 12, y: -34, vx: 0, vy: 0 }, f: { x: -8, y: -34, vx: 0, vy: 0 } },
    pupil: { x: 0, y: 0, vx: 0, vy: 0 }, ant: { x: 0, y: 0, vx: 0, vy: 0 }, tilt: { x: 0, y: 0, vx: 0, vy: 0 }
  };

  /* ---------- setup ---------- */
  function mount() {
    if (mounted || dead || !document.body) return;
    box = O.container ? (typeof O.container === 'string' ? find(O.container) : O.container) : null;
    if (O.container && !box) { console.warn('[BoxNib] container not found:', O.container); destroy(); return; }
    scope = box || document;
    try { setup(); } catch (e) { console.warn('[BoxNib] the robot could not start:', e); destroy(); return; }
    mounted = true; api.el = layer; api.host = host;
    readyResolve(api);
  }

  function setup() {
    K = SKINS[O.skin];
    if (O.reducedMotion !== 'ignore' && window.matchMedia) {
      const mq = matchMedia('(prefers-reduced-motion: reduce)');
      reduced = mq.matches;
      if (mq.addEventListener) on(mq, 'change', e => { reduced = e.matches; });
    }
    if (box && getComputedStyle(box).position === 'static') box.style.position = 'relative';   // the robot is placed inside it
    // the host element: one box over the page (or the container) that lets every click through
    host = document.createElement('boxnib-robot');
    const z = O.zIndex != null && O.zIndex !== '' ? String(O.zIndex) : box ? '5' : '1000';
    for (const [k, v] of [['position', box ? 'absolute' : 'fixed'], ['top', '0'], ['right', '0'], ['bottom', '0'], ['left', '0'],
      ['z-index', z], ['pointer-events', 'none'], ['display', 'block'], ['margin', '0'], ['padding', '0'], ['border', '0'],
      ['width', 'auto'], ['height', 'auto'], ['min-width', '0'], ['min-height', '0'], ['max-width', 'none'], ['max-height', 'none'],
      ['background', 'none'], ['transform', 'none'], ['opacity', '1'], ['visibility', 'visible'], ['overflow', 'visible']])
      host.style.setProperty(k, v, 'important');
    const root = host.attachShadow({ mode: 'open' });
    adopt(root, O.nonce);
    showTags = !!(O.annotate || O.closable);
    cv = h('canvas', { 'aria-hidden': 'true' });
    lookTag = h('div', { class: 'bwb-look', 'aria-hidden': 'true' }, h('span', { class: 'bwb-t a' }));
    bubble = h('div', O.announce ? { class: 'bwb-bubble', role: 'status', 'aria-live': 'polite' } : { class: 'bwb-bubble', 'aria-hidden': 'true' });
    mindTag = h('button', { class: 'bwb-t a bwb-mind', type: 'button', title: O.text.mind, text: 'mind · ' + (mind.name || 'custom') });
    closeBtn = O.closable ? h('button', { class: 'bwb-x', type: 'button', 'aria-label': O.text.hide, text: '×' }) : null;
    stateTag = h('span', { class: 'bwb-t k bwb-state', text: 'idle' });
    confTag = h('span', { class: 'bwb-t k bwb-conf', text: '0.97' });
    thinkRow = h('div', { class: 'bwb-row bwb-think', hidden: true, title: 'Its top three options and their odds' });
    tags = h('div', { class: 'bwb-tags' },
      h('div', { class: 'bwb-row' }, h('span', { class: 'bwb-t k', text: O.id }), h('span', { class: 'bwb-t', text: O.name }), mindTag, closeBtn),
      h('div', { class: 'bwb-row' }, stateTag, confTag), thinkRow);
    hit = h('button', { class: 'bwb-hit', type: 'button', 'aria-label': O.text.robot });
    layer = h('div', { class: 'bwb-layer' + (O.annotate ? '' : ' bwb-plain') }, cv, lookTag, bubble, tags, hit);
    showBtn = h('button', { class: 'bwb-show', type: 'button', text: O.text.show, hidden: true });
    if (!showTags) tags.style.display = 'none';
    for (const el of [layer, showBtn]) {
      el.style.setProperty('--bwb-ink', O.ink); el.style.setProperty('--bwb-paper', O.paper); el.style.setProperty('--bwb-accent', O.accent);
      el.style.setProperty('--bwb-r', O.radius + 'px'); el.style.setProperty('--bwb-br', Math.min(O.radius, 14) + 'px'); el.style.setProperty('--bwb-font', O.font);
    }
    root.append(layer, showBtn);
    (box || document.body).appendChild(host);
    ctx = cv.getContext('2d');
    if (!ctx) throw new Error('no 2D canvas');
    if (closeBtn) on(closeBtn, 'click', () => setHidden(true));
    on(showBtn, 'click', () => setHidden(false));
    if (box) {
      ro = new ResizeObserver(resize); ro.observe(box);
      // a robot in a box that has scrolled out of view stops drawing
      if (window.IntersectionObserver) { io = new IntersectionObserver(es => { offscreen = !es[es.length - 1].isIntersecting; }); io.observe(box); }
    } else on(window, 'resize', resize);
    resize();
    st.x = W * rnd(0.55, 0.8);
    // the visitor: when they last did anything, and what they last clicked
    st.activeAt = performance.now(); st.clicked = null;
    let fadeT = 0;
    const active = () => {
      st.activeAt = performance.now();
      if (st.cur && st.cur.act === 'sleep' && st.cur.t > 0.8) { finish(); label('waking'); }
    };
    for (const ev of ['pointerdown', 'click', 'keydown', 'wheel', 'touchstart', 'selectionchange']) on(ev === 'selectionchange' ? document : window, ev, active, { passive: true, capture: true });
    on(window, 'scroll', () => {
      active();
      if (W < 600) { layer.classList.add('bwb-fade'); clearTimeout(fadeT); fadeT = setTimeout(() => layer.classList.remove('bwb-fade'), 1200); }   // out of the way while reading on a phone
    }, { passive: true, capture: true });
    // a click or a selection interrupts a stroll or a rest, so the mind can react straight away
    const mine = e => (e.composedPath ? e.composedPath().includes(host) : e.target === host);
    const react = () => { if (st.cur && (st.cur.act === 'walk' || st.cur.act === 'idle')) finish(); };
    on(document, 'click', e => { if (!mine(e)) { st.clicked = { el: e.target, at: performance.now(), n: ++clickN }; react(); } }, { capture: true });
    // the selection is read once it settles, not on every decision (Ctrl+A on a long page is a lot of text)
    on(document, 'selectionchange', () => { clearTimeout(selT); selT = setTimeout(readSelection, 150); });
    on(window, 'pointermove', e => {
      org(); const x = e.clientX - ox, y = e.clientY - oy; active();
      st.cursor = box && (x < 0 || y < 0 || x > W || y > Hh) ? null : { x, y };
      if (st.drag) dragMove(x, y);
    }, { passive: true });
    on(box || document, 'pointerleave', () => { if (!st.drag) st.cursor = null; });
    on(hit, 'pointerdown', dragStart);
    on(window, 'pointerup', dragEnd);
    on(window, 'pointercancel', dragEnd);
    on(hit, 'keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); poke(); } });
    const startHidden = (O.reducedMotion === 'hide' && reduced) || (!box && O.rememberHidden && store.get('hidden') === '1');
    if (startHidden) setHidden(true, true);
    else { last = performance.now(); raf = requestAnimationFrame(frame); }
  }

  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = box ? box.clientWidth : innerWidth; Hh = box ? box.clientHeight : innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr);
    S = (O.size || (W < 600 ? 74 : 112)) / 120;   // the robot is drawn in a 120-unit-tall box
    layer.classList.toggle('bwb-sm', W < 600);
    st.x = clamp(st.x, 30, Math.max(30, W - 30));
    drawn = null;                                                   // a resized canvas is blank: draw it all
  }
  const ground = () => Hh - 10 - O.bottom;
  function org() { if (!box) return; const r = box.getBoundingClientRect(); ox = r.left + box.clientLeft; oy = r.top + box.clientTop; }
  function rect(el) { const r = el.getBoundingClientRect(); return { left: r.left - ox, top: r.top - oy, right: r.right - ox, bottom: r.bottom - oy, width: r.width, height: r.height }; }
  // the first 60 or so characters of an element's text, without building the whole string of a big block
  function textOf(el) {
    const a = el.getAttribute('aria-label') || el.getAttribute('alt');
    if (a) return a;
    let t = '', prev = null;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (t.length < 120 && w.nextNode()) {
      const par = w.currentNode.parentElement;
      // a space between blocks ("Projects" + "Things I built"), none inside a word split by <b> or <a>
      if (prev && par !== prev && !(INLINE.test(par.tagName) && INLINE.test(prev.tagName))) t += ' ';
      t += w.currentNode.nodeValue; prev = par;
    }
    return t;
  }
  const INLINE = /^(A|ABBR|B|BDI|BDO|CITE|CODE|DATA|DFN|EM|I|KBD|MARK|Q|S|SAMP|SMALL|SPAN|STRONG|SUB|SUP|TIME|U|VAR)$/;
  const ignored = el => !!el.closest('[data-boxnib-ignore]');
  // what could be on screen: an IntersectionObserver keeps the set, so a page with thousands of links
  // isn't measured on every decision. The page is searched again every few seconds for new things.
  function candidates() {
    const now = performance.now();
    if (!vio && window.IntersectionObserver) vio = new IntersectionObserver(es => {
      ioReady = true;
      for (const e of es) { if (e.isIntersecting) onscreen.add(e.target); else onscreen.delete(e.target); }
    });
    let all = null;
    if (!vio || !ioReady || now - candAt > 3000) {
      candAt = now;
      try { all = [...scope.querySelectorAll(O.selectors)]; } catch (e) { all = []; /* a bad selector: nothing to look at */ }
      if (vio) for (const el of all) if (!watched.has(el)) { watched.add(el); vio.observe(el); }
    }
    if (vio && ioReady) {
      const list = [];
      for (const el of onscreen) { if (el.isConnected) list.push(el); else onscreen.delete(el); }
      return list.sort((a, b) => (a.compareDocumentPosition(b) & 2 ? 1 : -1));   // page order
    }
    return all || [];
  }
  function readSelection() {
    const s = document.getSelection ? document.getSelection() : null;
    st.sel = null;
    if (!s || s.isCollapsed || !s.anchorNode || s.anchorNode === host) return;
    const node = s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement, act = document.activeElement;
    // nothing typed into a form, and nothing the site asked it to ignore
    if (!node || ignored(node) || node.isContentEditable || (act && (act.tagName === 'INPUT' || act.tagName === 'TEXTAREA' || act.isContentEditable))) return;
    const text = s.toString().slice(0, 400).replace(/\s+/g, ' ').trim();
    if (text.length > 2) st.sel = { node, text };
    if (st.cur && (st.cur.act === 'walk' || st.cur.act === 'idle')) finish();
  }
  function kindOf(el) {
    let card = false;
    try { card = !!O.cards && el.matches(O.cards); } catch (e) { /* a bad selector: no cards */ }
    return card ? 'card' : el.tagName.toLowerCase();
  }

  function setHidden(hd, quiet) {
    hidden = hd; layer.style.display = hd ? 'none' : ''; showBtn.hidden = !hd || !O.showButton;
    if (!box && O.rememberHidden && !quiet) { if (hd) store.set('hidden', '1'); else store.remove('hidden'); }
    cancelAnimationFrame(raf);
    if (!hd) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }

  /* ---------- the mind loop ---------- */
  function observe() {
    org();
    const els = candidates().filter(el => el !== host && !ignored(el));
    const vis = [];
    for (const el of els) {
      const r = rect(el);
      if (r.width < 30 || r.height < 12 || r.bottom < 30 || r.top > ground() - 130 * S || r.right < 0 || r.left > W) continue;
      const text = textOf(el).replace(/\s+/g, ' ').trim().slice(0, 60);
      if (!text) continue;
      vis.push({ id: vis.length, kind: kindOf(el), text, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), el });
      if (vis.length >= 40) break;
    }
    // what the visitor clicked or selected goes first, so a mind that reads only the first few sees it
    const now = performance.now();
    let clickedV = null, selV = null;
    if (st.clicked && now - st.clicked.at < 12000) clickedV = vis.find(v => v.el.contains(st.clicked.el) || st.clicked.el.contains(v.el)) || null;
    if (st.sel && !st.sel.node.isConnected) st.sel = null;
    if (st.sel) {
      const node = st.sel.node, selText = st.sel.text;
      selV = (node && vis.find(v => v.el.contains(node))) || null;
      if (!selV && node && scope.contains(node) && node !== host) {          // selected plain text: something to look at too
        const blk = node.closest('p,li,blockquote,td,figcaption,h1,h2,h3,h4,pre') || node, r = rect(blk);
        if (r.width >= 30 && r.height >= 12 && r.bottom > 30 && r.top < ground() - 130 * S)
          vis.push(selV = { id: -1, kind: 'p', text: selText.slice(0, 60), selection: true, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), el: blk });
      }
    }
    for (const v of [selV, clickedV]) if (v) { vis.splice(vis.indexOf(v), 1); vis.unshift(v); }
    vis.forEach((v, i) => { v.id = i; });
    st.visible = vis;
    const onRobot = !!st.cursor && Math.abs(st.cursor.x - st.x) < K.half * S * 0.8 && st.cursor.y > ground() - st.y + K.top * S && st.cursor.y < ground() - st.y + 4;
    return {
      t: +(T.toFixed(1)),
      self: { x: Math.round(st.x), facing: st.f, airborne: st.y > 0, pokes: st.pokes || 0 },   // pokes: times it was clicked or picked up
      view: { w: W, h: Hh, scrollY: Math.round(box ? box.scrollTop : scrollY) },
      cursor: st.cursor ? { x: Math.round(st.cursor.x), y: Math.round(st.cursor.y), near: near() } : null,
      visible: vis.map(({ el, ...v }) => v),
      history: st.history.slice(-5),
      visitor: { still: +((now - st.activeAt) / 1000).toFixed(1), onRobot,
        clicked: clickedV ? { id: clickedV.id, ago: +((now - st.clicked.at) / 1000).toFixed(1), n: st.clicked.n } : null, selected: selV ? selV.id : null }
    };
  }
  const near = () => !!st.cursor && Math.hypot(st.cursor.x - st.x, st.cursor.y - (ground() - 60 * S)) < 170;

  async function think() {
    if (dead || st.thinking || st.cur || st.drag) return;
    st.thinking = true; label('thinking');
    let a;
    try { a = await mind.decide(observe()); } catch (e) { a = null; }
    st.thinking = false;
    if (dead) return;
    if (!st.cur && !st.drag) begin(a && a.act ? a : { act: 'idle', ms: 1000 });
  }

  const KNOWN = ['walk', 'look', 'say', 'wave', 'idle', 'jump', 'sleep'];
  function begin(a) {
    a = Object.assign({ t: 0 }, a);
    if (!KNOWN.includes(a.act)) a = { act: 'idle', ms: 1000, t: 0, then: a.then };   // a move the body doesn't know: pause instead of freezing
    // with reduced motion it stays put, but keeps what its mind showed and what it meant to say next
    const still = ms => ({ act: 'idle', ms, t: 0, then: a.then, note: a.note, thoughts: a.thoughts, memo: a.memo });
    if (a.act === 'walk') { a.x = clamp(+a.x || st.x, 40, Math.max(40, W - 40)); if (reduced) a = still(1500); }
    if (a.act === 'look') {
      const v = st.visible.find(v => v.id === a.id);
      if (!v) a = { act: 'idle', ms: 800, t: 0 }; else { st.lookEl = v.el; st.lookText = v.text; a.dur = 2.8; }
    }
    if (a.act === 'say' && !String(a.text || '').trim()) a = { act: 'idle', ms: 1200, t: 0, note: a.note };
    if (a.act === 'say') { a.text = String(a.text || '').slice(0, 120); say(a.text); a.dur = clamp(a.text.length * 0.06 + 1.4, 2, 5.5); }
    if (a.act === 'look' && st.lookEl && a.text) { a.text = String(a.text).slice(0, 120); say(a.text); a.dur = clamp(a.text.length * 0.06 + 1.6, 2.8, 5.5); }
    if (a.act === 'wave') a.dur = 1.9;
    if (a.act === 'idle') a.dur = clamp((+a.ms || 1500) / 1000, 0.3, 8);
    if (a.act === 'jump') { if (reduced) a = still(400); else { st.vy = 330; a.dur = 3; } }
    if (a.act === 'sleep') a.dur = 60;                              // dozes until the visitor moves, a minute at most
    st.cur = a; st.conf = rnd(0.9, 0.99); st.note = a.note || '';
    st.history.push(Object.fromEntries(Object.entries(a).filter(([k]) => !['t', 'dur', 'then', 'note', 'thoughts', 'memo'].includes(k))));
    // a mind may show its top options; moves the robot makes by itself (a jump when poked) hide them
    thinkRow.hidden = !a.thoughts;
    if (a.thoughts) thinkRow.replaceChildren(...a.thoughts.map(th => {
      const el = document.createElement('span'), pc = Math.round(th.p * 100);
      el.className = 'bwb-t k' + (th.on ? ' on' : ''); el.style.setProperty('--p', pc + '%'); el.textContent = `${th.k} ${pc}%`;
      return el;
    }), ...(a.memo ? [Object.assign(document.createElement('span'), { className: 'bwb-t a', textContent: a.memo, title: 'What its memory added' })] : []));
    if (st.history.length > 12) st.history.shift();
    label({ walk: K.wheel ? 'rolling' : 'walking', look: 'looking', say: 'talking', wave: 'waving', idle: 'idle', jump: 'jumping', sleep: 'dozing' }[a.act] || a.act);
  }
  function finish() {
    const then = st.cur && st.cur.then;
    if (st.cur && st.cur.act === 'look') { st.lookEl = null; lookTag.classList.remove('on'); }
    st.cur = null;
    if (then) begin(then);
  }
  function label(s) { stateTag.textContent = s; confTag.textContent = st.note || st.conf.toFixed(2); }

  let sayTimer = 0;
  function say(text) {
    bubble.textContent = text; bubble.classList.add('on');
    st.talk = text; st.talkT = 0;
    clearTimeout(sayTimer); sayTimer = setTimeout(() => { bubble.classList.remove('on'); st.talk = null; }, clamp(text.length * 60 + 1400, 2000, 5500));
  }

  function poke() {
    st.pokes = (st.pokes || 0) + 1;
    if (st.cur && st.cur.act === 'look') { st.lookEl = null; lookTag.classList.remove('on'); }
    st.cur = null;
    begin({ act: 'jump', then: { act: 'say', text: pick(O.lines.poke) } });
  }

  /* ---------- dragging ---------- */
  function dragStart(e) {
    e.preventDefault();
    try { hit.setPointerCapture(e.pointerId); } catch (err) { /* a pointer the browser no longer tracks */ }
    org(); const x = e.clientX - ox, y = e.clientY - oy;
    st.drag = { sx: x, sy: y, ox: st.x - x, moved: false, px: x, t: performance.now() };
  }
  function dragMove(x, y) {
    const d = st.drag; if (!d) return;
    if (!d.moved && Math.hypot(x - d.sx, y - d.sy) > 5) {
      d.moved = true; st.pokes = (st.pokes || 0) + 1; st.cur = null; st.lookEl = null; lookTag.classList.remove('on'); label('carried');
      say(pick(O.lines.carried));
    }
    if (!d.moved) return;
    const now = performance.now(), dt = Math.max(1, now - d.t) / 1000;
    st.vx = (x - d.px) / dt * 0.4; d.px = x; d.t = now;
    st.x = clamp(x + d.ox, 30, W - 30);
    st.y = clamp(ground() - y - 40 * S, 0, Hh);
    st.vy = 0;
  }
  function dragEnd() {
    const d = st.drag; if (!d) return; st.drag = null;
    if (!d.moved) { poke(); return; }
    st.falling = true; label('falling');
  }

  /* ---------- simulation ---------- */
  function spring(p, tx, ty, k, damp, dt) {
    p.vx += (tx - p.x) * k * dt; p.vy += (ty - p.y) * k * dt;
    const f = Math.exp(-damp * dt); p.vx *= f; p.vy *= f;
    p.x += p.vx * dt; p.y += p.vy * dt;
  }

  function update(dt) {
    T += dt; org();
    const vmax = 70 * S * 1.1, prevVx = st.vx, a = st.cur;
    if (!a && !st.drag) think();
    if (a) a.t += dt;

    // locomotion
    if (st.drag) { /* position set by the pointer */ }
    else if (a && a.act === 'walk') {
      const dx = clamp(a.x, 30, Math.max(30, W - 30)) - st.x;
      if (Math.abs(dx) < 3 || a.t > 20) { st.vx *= 0.5; finish(); }
      else { st.f = Math.sign(dx); const want = Math.sign(dx) * Math.min(vmax, Math.abs(dx) * 2.2); st.vx += (want - st.vx) * Math.min(1, dt * 4); }
    } else st.vx *= Math.exp(-dt * 6);
    if (!st.drag) st.x = clamp(st.x + st.vx * dt, 30, W - 30);

    // gravity
    if (!st.drag && (st.y > 0 || st.vy > 0)) {
      st.vy -= 1100 * dt; st.y += st.vy * dt;
      if (st.y <= 0) {
        st.sq = clamp(-st.vy / 500, 0.15, 1); st.y = 0; st.vy = 0;
        if (a && a.act === 'jump') finish();
        else if (st.falling) { st.falling = false; label('idle'); say(pick(O.lines.landed)); }
      }
    }
    st.sq *= Math.exp(-dt * 9);

    // facing
    if (a && a.act === 'look' && st.lookEl) { const r = rect(st.lookEl); if (Math.abs(r.left + r.width / 2 - st.x) > 20) st.f = Math.sign(r.left + r.width / 2 - st.x); }
    else if ((!a || a.act !== 'walk') && st.cursor && near() && Math.abs(st.cursor.x - st.x) > 20) st.f = Math.sign(st.cursor.x - st.x);
    st.fc += (st.f - st.fc) * Math.min(1, dt * 14);

    // gait (legs) and roll (wheel)
    const speed = Math.abs(st.vx);
    st.amp += (clamp(speed / vmax, 0, 1) - st.amp) * Math.min(1, dt * 8);
    st.ph += speed * dt / (26 * S) * Math.PI;
    st.roll += st.vx * st.fc * dt / (12 * S);
    const acc = (st.vx - prevVx) / Math.max(dt, 1e-3);
    st.acc = acc;

    // timed actions
    if (a && a.dur && a.act !== 'walk' && a.act !== 'jump' && a.t >= a.dur) finish();

    // blink
    st.nextBlink -= dt; if (st.nextBlink < 0) { st.blink = 1; st.nextBlink = rnd(1.8, 5); }
    st.blink = Math.max(0, st.blink - dt * 7);
    if (a && a.act === 'sleep') st.blink = 1;                       // eyes shut

    // mouth
    if (st.talk) {
      st.talkT += dt; const i = Math.floor(st.talkT / 0.055);
      const ch = i < st.talk.length ? st.talk[i].toLowerCase() : ' ';
      const want = i >= st.talk.length ? 0 : /[aeiouy]/.test(ch) ? 0.95 : /[ .,!?]/.test(ch) ? 0.05 : 0.5;
      st.mouth += (want - st.mouth) * Math.min(1, dt * 30);
    } else st.mouth += ((st.drag ? 0.7 : 0) - st.mouth) * Math.min(1, dt * 12);

    // hands (local units, before flipping); each skin says where its hands rest, wave and point
    const H = K.h, bob = K.bob(), sw = Math.sin(st.ph) * H.swing * st.amp;
    let hn = { x: H.rest[0][0] - sw, y: H.rest[0][1] + bob }, hf = { x: H.rest[1][0] + sw, y: H.rest[1][1] + bob };
    if (st.drag) { hn = { x: H.up[0][0] + Math.sin(T * 17) * 4, y: H.up[0][1] }; hf = { x: H.up[1][0] + Math.cos(T * 15) * 4, y: H.up[1][1] }; }
    else if (a && a.act === 'wave') hn = { x: H.wave[0] + Math.sin(T * 13) * 5, y: H.wave[1] + Math.cos(T * 13) * 3 };
    else if (a && a.act === 'look' && st.lookEl) {
      const r = rect(st.lookEl), sx = st.x + st.fc * H.sh[0] * S, sy = ground() - st.y + H.sh[1] * S;
      const dx = (r.left + r.width / 2 - sx) * st.fc, dy = r.top + r.height / 2 - sy, L = Math.hypot(dx, dy) || 1;
      hn = { x: H.sh[0] + dx / L * H.reach, y: H.sh[1] + dy / L * H.reach };
      if (hn.y < H.clear[0]) hn.x = Math.max(hn.x, H.clear[1]);
    } else if (st.talk) hn = { x: H.talk[0], y: H.talk[1] + Math.sin(T * 7) * 4 };
    spring(st.hands.n, hn.x, hn.y, 160, 9, dt); spring(st.hands.f, hf.x, hf.y, 140, 8, dt);

    // eyes: look at the target, the cursor, or ahead; wobble with acceleration
    let lx = 1, ly = 0.15;
    const ex = st.x + st.fc * K.eye[0] * S, ey = ground() - st.y + K.eye[1] * S;
    let tgt = null;
    if (st.lookEl) { const r = rect(st.lookEl); tgt = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
    else if (st.cursor && near()) tgt = st.cursor;
    if (tgt) { const dx = (tgt.x - ex) * st.fc, dy = tgt.y - ey, L = Math.hypot(dx, dy) || 1; lx = dx / L; ly = dy / L; }
    if (st.drag) { lx = Math.sin(T * 9); ly = Math.cos(T * 7); }
    st.pupil.vx -= acc * 0.0009 * st.fc; st.pupil.vy -= st.sq * 6 * dt * 20;
    spring(st.pupil, lx * 3.4, ly * 3.4, 220, 7, dt);
    st.ant.vx -= acc * 0.004 * st.fc; st.ant.vy += st.amp * Math.cos(st.ph * 2) * 18 * dt;
    spring(st.ant, 0, 0, 90, 4, dt);
    // lean (the wheel robot balances: it leans into acceleration, then rights itself)
    const lean = st.drag ? clamp(st.vx * 0.0015, -0.5, 0.5) : clamp(st.vx * st.fc / vmax * 0.1 + acc * st.fc * 0.0006, -0.35, 0.35);
    spring(st.tilt, lean, 0, 70, 6, dt);
  }

  /* ---------- drawing helpers ---------- */
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
  function blob(fill, stroke, lw) { if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.lineWidth = lw || 2.2; ctx.strokeStyle = stroke; ctx.stroke(); } }
  function seg(pts, color, lw, cap) {
    ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.lineCap = cap || 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke();
  }
  function dot(x, y, r, fill, stroke, lw) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); blob(fill, stroke, lw); }
  // two-bone IK; side says which way the joint should point (+1 away from the body on the near side)
  function ik(hx, hy, fx, fy, l1, l2, side) {
    const dx = fx - hx, dy = fy - hy, d = clamp(Math.hypot(dx, dy), 1, l1 + l2 - 0.01);
    const a = Math.atan2(dy, dx), b = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    const p = { x: hx + Math.cos(a - b) * l1, y: hy + Math.sin(a - b) * l1 }, q = { x: hx + Math.cos(a + b) * l1, y: hy + Math.sin(a + b) * l1 };
    if (side === undefined) return p;
    return (p.x * side > q.x * side) ? p : q;
  }
  const surprised = () => st.drag || st.y > 4;
  const waving = () => st.cur && st.cur.act === 'wave';
  // a foot target for a walking leg: phase -> {x, y}
  function foot(hipX, ph, stride, lift, ankle) {
    if (st.drag) return { x: hipX + Math.sin(T * 6 + hipX) * 2, y: -ankle + 2 };
    return { x: hipX + Math.sin(ph) * stride * st.amp, y: -Math.max(0, Math.cos(ph)) * lift * st.amp - ankle };
  }
  function glyphCells(x, y, cw, ch, gap, color) {
    const h = hash(st.lookText);
    for (let i = 0; i < 12; i++) if ((h >>> i) & 1) { ctx.fillStyle = color; ctx.fillRect(x + (i % 4) * (cw + gap), y + Math.floor(i / 4) * (ch + gap), cw, ch); }
  }

  /* ---------- the bodies ---------- */
  const SKINS = {
    /* 1 · Box: a tin-toy robot. Square head, round LED eyes, grille mouth, claw hands, stiff legs. */
    box: {
      top: -126, half: 32, eye: [5, -91], squash: 0.35,
      h: { rest: [[25, -37], [-25, -37]], swing: 5, up: [[24, -104], [-24, -104]], wave: [34, -108], talk: [27, -54], sh: [19, -62], reach: 27, clear: [-72, 30] },
      bob: () => -Math.abs(Math.sin(st.ph)) * 1.6 * st.amp,
      draw(bob) {
        const ink = O.ink, pap = O.paper, acc = O.accent;
        const leg = (hipX, ph) => {
          const hy = -30 + bob, f = foot(hipX, ph, 8, 5, 5), k = ik(hipX, hy, f.x, f.y, 12.7, 12.7, -1);
          seg([hipX, hy, k.x, k.y, f.x, f.y], ink, 3, 'butt');
          dot(k.x, k.y, 2.1, pap, ink, 1.5);
          rr(f.x - 5, f.y, 13, 5, 1.2); blob(ink);
        };
        const arm = (sx, h, side) => {
          const sy = -62 + bob, k = ik(sx, sy, h.x, h.y, 13, 13, side);
          seg([sx, sy, k.x, k.y, h.x, h.y], ink, 2.6, 'butt');
          dot(k.x, k.y, 1.9, pap, ink, 1.4); dot(sx, sy, 2.6, ink);
          const th = Math.atan2(h.y - k.y, h.x - k.x), open = 0.75 + (waving() ? Math.sin(T * 13) * 0.25 : 0);
          ctx.beginPath(); ctx.arc(h.x + Math.cos(th) * 2.4, h.y + Math.sin(th) * 2.4, 3.6, th + open, th - open + Math.PI * 2);
          ctx.lineCap = 'butt'; ctx.strokeStyle = ink; ctx.lineWidth = 2.3; ctx.stroke();
        };
        leg(-7, st.ph + Math.PI);
        arm(-19, st.hands.f, -1);
        leg(7, st.ph);
        // torso
        rr(-18, -66 + bob, 36, 36, 3); blob(pap, ink, 2.4);
        rr(-10, -60 + bob, 20, 11, 1.5); blob(ink);
        if (O.chest === 'glyph' && st.lookEl) glyphCells(-7.6, -58.4 + bob, 2.8, 2, 1, acc === ink ? pap : acc);
        else for (let i = 0; i < 3; i++) { const on = st.thinking ? Math.sin(T * 14 + i * 2) > 0 : Math.sin(T * (1.6 + i * 0.7) + i * 2) > -0.3; rr(-6.5 + i * 5, -56.5 + bob, 3, 3, 0.6); blob(on ? acc : 'rgba(255,255,255,.18)'); }
        seg([-9, -42 + bob, 9, -42 + bob], ink, 1.6, 'butt'); seg([-9, -38 + bob, 9, -38 + bob], ink, 1.6, 'butt');
        // neck and head (the head tilts a little towards what it looks at and while it talks)
        rr(-5, -72 + bob, 10, 6.5, 1); blob(ink);
        ctx.save(); ctx.translate(0, -72 + bob);
        ctx.rotate(clamp(st.pupil.y * 0.025, -0.08, 0.08) + (st.talk ? Math.sin(T * 8) * 0.035 : 0)); ctx.translate(0, 72 - bob);
        rr(-24, -95 + bob, 4.5, 13, 1); blob(ink); rr(19.5, -95 + bob, 4.5, 13, 1); blob(ink);
        // antenna
        const ax = 2 + st.ant.x * 0.6, ay = -118 + st.ant.y * 0.3 + bob;
        seg([2, -105 + bob, ax, ay], ink, 2, 'butt');
        rr(-2, -107 + bob, 8, 3.5, 1); blob(ink);
        dot(ax, ay, 3.2, acc, ink, 1.6);
        if (st.thinking) dot(ax, ay, 6 + Math.sin(T * 12) * 1.1, null, acc, 1.2);
        rr(-20, -105 + bob, 40, 33, 4); blob(pap, ink, 2.4);
        // eyes: lit discs with a pupil; a line when blinking; wider when surprised
        const big = surprised() ? 1.2 : 1, px = clamp(st.pupil.x * 0.7, -2.2, 2.2), py = clamp(st.pupil.y * 0.7, -2.2, 2.2);
        for (const ex of [-4, 12]) {
          if (st.blink > 0.45) { seg([ex - 5, -92 + bob, ex + 5, -92 + bob], ink, 2.2); continue; }
          dot(ex, -92 + bob, 5.4 * big, acc, ink, 2);
          dot(ex + px, -92 + bob + py, 2.1 / big, ink);
        }
        // grille mouth: bars light up while it talks
        rr(-2, -83 + bob, 17, 6.5, 1.2); blob(pap, ink, 1.8);
        for (let i = 0; i < 4; i++) {
          const x = 0.6 + i * 3.8;
          if (st.talk && st.mouth > 0.08) { const hgt = 1 + 3.6 * st.mouth * (0.55 + 0.45 * Math.sin(T * 31 + i * 1.9)); ctx.fillStyle = acc; ctx.fillRect(x, -79.75 + bob - hgt / 2, 2.2, hgt); }
          else seg([x + 1.1, -81.5 + bob, x + 1.1, -78 + bob], ink, 1.2, 'butt');
        }
        ctx.restore();
        arm(19, st.hands.n, 1);
      }
    },

    /* 2 · Pixel: a screen for a face, on one wheel. It balances, leaning into every start and stop. */
    pixel: {
      top: -122, half: 32, eye: [4, -83], squash: 0.25, wheel: true,
      h: { rest: [[19, -33], [-19, -33]], swing: 0, up: [[22, -78], [-22, -78]], wave: [41, -97], talk: [23, -46], sh: [13, -50], reach: 22, clear: [-64, 32] },
      bob: () => Math.sin(T * 1.9) * 0.6,
      draw(bob) {
        const ink = O.ink, pap = O.paper, acc = O.accent, face = O.face || O.paper;
        // wheel (does not lean)
        dot(0, -12, 11.5, pap, ink, 3);
        for (let i = 0; i < 3; i++) { const a = st.roll + i * Math.PI * 2 / 3; seg([0, -12, Math.cos(a) * 8.5, -12 + Math.sin(a) * 8.5], ink, 1.6); }
        ctx.save(); ctx.translate(0, -12); ctx.rotate(st.tilt.x); ctx.translate(0, 12);
        const arm = (sx, h, side) => {
          const sy = -50 + bob, k = ik(sx, sy, h.x, h.y, 11, 11, side);
          seg([sx, sy, k.x, k.y, h.x, h.y], ink, 2.2);
          dot(h.x, h.y, 2.8, pap, ink, 1.8);
        };
        seg([0, -12, 0, -31 + bob], ink, 3.2, 'butt');
        dot(0, -12, 3, ink);
        arm(-13, st.hands.f, -1);
        // body
        rr(-13, -57 + bob, 26, 26, 7); blob(pap, ink, 2.4);
        dot(6, -49 + bob, 2.1, (st.thinking ? Math.sin(T * 14) > 0 : Math.sin(T * 2.4) > -0.5) ? acc : pap, ink, 1.2);
        seg([-7, -39 + bob, 4, -39 + bob], ink, 1.6, 'butt');
        seg([0, -57 + bob, 0, -63 + bob], ink, 2.6, 'butt');
        // antenna
        const ax = 14 + st.ant.x * 0.5, ay = -113 + st.ant.y * 0.3 + bob;
        seg([12, -101 + bob, ax, ay], ink, 1.8, 'butt'); dot(ax, ay, 2.7, acc, ink, 1.4);
        if (st.thinking) dot(ax, ay, 5.5 + Math.sin(T * 12) * 1.1, null, acc, 1.2);
        // the screen: a paper bezel round a dark glass
        rr(-25, -101 + bob, 50, 39, 9); blob(pap, ink, 2.4);
        rr(-21, -97 + bob, 42, 31, 5.5); blob(ink);
        ctx.save(); rr(-21, -97 + bob, 42, 31, 5.5); ctx.clip();
        ctx.fillStyle = 'rgba(255,255,255,.05)'; for (let y = -96; y < -66; y += 3) ctx.fillRect(-21, y + bob, 42, 1);
        // pixel face, snapped to a 2.6-unit grid
        const p = 2.6, cx = Math.round((3 + clamp(st.pupil.x * 1.2, -4, 4)) / p) * p, cy = Math.round((-84 + clamp(st.pupil.y * 0.9, -3, 3)) / p) * p + bob;
        ctx.fillStyle = face;
        const px = (gx, gy, w, h) => ctx.fillRect(cx + gx * p, cy + gy * p, w * p - 0.35, h * p - 0.35);
        for (const s of [-1, 1]) {
          const e = s < 0 ? -4 : 2;           // left eye starts 4 cells left of centre, right eye 2 right
          if (surprised()) { px(e, -2, 2, 1); px(e, 1, 2, 1); px(e - 0.5, -1, 0.5, 2); px(e + 2, -1, 0.5, 2); }
          else if (waving()) { px(e, -0.5, 0.7, 0.7); px(e + 0.65, -1.2, 0.7, 0.7); px(e + 1.3, -0.5, 0.7, 0.7); }
          else if (st.blink > 0.45) px(e, 0, 2, 0.6);
          else if (st.thinking) px(e + 0.4, -2, 1.4, 1.4);
          else px(e, -1.5, 2, 3);
        }
        if (st.talk && st.mouth > 0.05) { const h = 0.6 + st.mouth * 1.6; px(-2, 3.4 - h / 2, 4, h); }
        else if (waving()) { px(-2.5, 3, 1, 0.7); px(-1.5, 3.6, 3, 0.7); px(1.5, 3, 1, 0.7); }
        else if (st.thinking) { for (let i = 0; i < 3; i++) if (Math.floor(T * 4) % 4 > i) px(-2 + i * 1.6, 3.4, 0.8, 0.8); }
        else if (surprised()) px(-0.8, 2.8, 1.6, 1.6);
        else px(-1.5, 3.4, 3, 0.6);
        ctx.restore();
        arm(13, st.hands.n, 1);
        ctx.restore();
      }
    },

    /* 3 · Wire: a line drawing of a robot. One stroke weight, joint markers, a visor with one sliding eye. */
    wire: {
      top: -126, half: 30, eye: [5, -99], squash: 0.3,
      h: { rest: [[18, -50], [-18, -50]], swing: 9, up: [[20, -112], [-20, -112]], wave: [29, -114], talk: [24, -70], sh: [14, -79], reach: 28, clear: [-88, 27] },
      bob: () => -Math.abs(Math.sin(st.ph)) * 2.2 * st.amp,
      draw(bob) {
        const ink = O.ink, pap = O.paper, acc = O.accent;
        const joint = (x, y) => { ctx.fillStyle = acc; ctx.fillRect(x - 1.7, y - 1.7, 3.4, 3.4); };
        const leg = (hipX, ph) => {
          const hy = -42 + bob, f = foot(hipX, ph, 11, 7, 2), k = ik(hipX, hy, f.x, f.y, 18.5, 18.5, -1);
          seg([hipX, hy, k.x, k.y, f.x, f.y], ink, 2);
          seg([f.x - 2, f.y + 1, f.x + 7, f.y + 1], ink, 2);
          joint(hipX, hy); joint(k.x, k.y); joint(f.x, f.y);
        };
        const arm = (sx, h, side) => {
          const sy = -79 + bob, k = ik(sx, sy, h.x, h.y, 15, 15, side);
          seg([sx, sy, k.x, k.y, h.x, h.y], ink, 2);
          dot(h.x, h.y, 2.6, pap, ink, 1.6);
          joint(sx, sy); joint(k.x, k.y);
        };
        leg(-5, st.ph + Math.PI);
        arm(-14, st.hands.f, -1);
        seg([-7, -42 + bob, 7, -42 + bob], ink, 2); seg([0, -42 + bob, 0, -50 + bob], ink, 2);
        leg(5, st.ph);
        // torso: a hexagon with a core light
        ctx.beginPath(); ctx.moveTo(-14, -80 + bob); ctx.lineTo(14, -80 + bob); ctx.lineTo(12, -62 + bob); ctx.lineTo(6, -50 + bob); ctx.lineTo(-6, -50 + bob); ctx.lineTo(-12, -62 + bob); ctx.closePath();
        ctx.lineJoin = 'round'; blob(pap, ink, 2);
        const pulse = st.thinking ? 0.5 + 0.5 * Math.sin(T * 12) : st.talk ? st.mouth : 0;
        dot(1, -67 + bob, 4, pulse > 0.3 ? acc : null, acc, 1.8);
        seg([0, -80 + bob, 0, -88 + bob], ink, 2);
        // antenna
        const ax = 7 + st.ant.x * 0.5, ay = -119 + st.ant.y * 0.3 + bob;
        seg([6, -110 + bob, ax, ay], ink, 1.6); ctx.fillStyle = acc; ctx.fillRect(ax - 1.8, ay - 1.8, 3.6, 3.6);
        if (st.thinking) dot(ax, ay, 5.5 + Math.sin(T * 12) * 1.1, null, acc, 1.2);
        // head: a capsule with a visor
        rr(-14, -110 + bob, 31, 22, 11); blob(pap, ink, 2);
        rr(-9, -103 + bob, 22, 8, 4); blob(pap, ink, 1.6);
        if (st.talk && st.mouth > 0.05) {
          ctx.beginPath(); for (let i = 0; i <= 14; i++) { const x = -6 + i * 1.15, y = -99 + bob + Math.sin(i * 1.4 + T * 26) * st.mouth * 2.2; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
          ctx.strokeStyle = acc; ctx.lineWidth = 1.4; ctx.lineCap = 'round'; ctx.stroke();
        } else {
          const ex = 3 + clamp(st.pupil.x * 2, -7, 6), ey = -99 + bob + clamp(st.pupil.y * 0.4, -1.2, 1.2);
          if (st.blink > 0.45) seg([ex - 2.5, ey, ex + 2.5, ey], acc, 1.6);
          else { dot(ex, ey, surprised() ? 3 : 2.3, acc); if (surprised()) dot(ex, ey, 4.6, null, acc, 1); }
        }
        arm(14, st.hands.n, 1);
      }
    },

    /* 4 · Doodle: drawn like a sketchbook robot. A wide head that floats above the body, two antennae,
       oval lens eyes with an LED inside, a block of teeth, a bucket-shaped body, one chunky block per arm
       on a ribbed joint with a big C-claw, a small hip block, block legs on short stems and wide boots. */
    doodle: {
      top: -124, half: 52, eye: [0, -97], squash: 0.45,
      h: { rest: [[45, -50], [-45, -50]], swing: 4, up: [[44, -108], [-44, -108]], wave: [50, -104], talk: [52, -66], sh: [29, -76], reach: 28, clear: [-999, 0] },
      bob: () => -Math.abs(Math.sin(st.ph)) * 1.5 * st.amp,
      draw(bob) {
        const ink = O.ink, pap = O.paper, acc = O.accent, LW = 2.5, lw = 1.1;
        const hb = bob + clamp(st.ant.y * 0.12, -1.5, 1.5);          // the head floats and lags a little
        // a short ribbed joint (shoulders and hips)
        const ribbed = (x1, y1, x2, y2, w) => {
          seg([x1, y1, x2, y2], ink, w + 2 * 1.6, 'butt'); seg([x1, y1, x2, y2], pap, w, 'butt');
          const L = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / L * (w / 2 + 1.2), ny = (x2 - x1) / L * (w / 2 + 1.2);
          for (const t of [0.33, 0.66]) { const x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t; seg([x - nx, y - ny, x + nx, y + ny], ink, 1.3, 'butt'); }
        };
        // one arm: ribbed shoulder joint, one chunky block, a big outlined C-claw
        const arm = (side, h) => {
          const jx = side * 18, jy = -79 + bob, px = side * 29, py = -76 + bob;
          ribbed(jx, jy, px, py, 4.4);
          const th = Math.atan2(h.y - py, h.x - px), L = 28;
          ctx.save(); ctx.translate(px, py); ctx.rotate(th);
          rr(-2, -6.6, L + 2, 13.2, 6); blob(pap, ink, LW);
          seg([7, -2.5 * side, 10, 0.5 * side, 8, 2.5 * side, 11.5, 4.5 * side], ink, lw);   // a crack in the paint
          // the claw opens towards the body
          const open = 0.85 + (waving() ? Math.sin(T * 13) * 0.3 : 0), dir = side * 1.15;
          ctx.beginPath(); ctx.arc(L + 5.5, 0, 6, dir + open, dir - open + Math.PI * 2);
          ctx.lineCap = 'round'; ctx.strokeStyle = ink; ctx.lineWidth = 6.2; ctx.stroke(); ctx.strokeStyle = pap; ctx.lineWidth = 2.6; ctx.stroke();
          ctx.restore();
        };
        // one leg: a stem from the hips, a block that widens downwards, a wide boot with the toe pointing out
        const leg = (side, ph) => {
          const dx = st.drag ? Math.sin(T * 6 + side) * 2 : Math.sin(ph) * 7 * st.amp, up = st.drag ? -3 : Math.max(0, Math.cos(ph)) * 5 * st.amp;
          const o = (x, y) => [side * x + dx, y - up];
          ribbed(side * 5.5, -40.5 + bob, ...o(13.5, -33), 3.4);
          ctx.beginPath(); ctx.moveTo(...o(8, -9)); ctx.lineTo(...o(8, -31)); ctx.quadraticCurveTo(...o(8, -35), ...o(12, -35));
          ctx.lineTo(...o(18, -35)); ctx.quadraticCurveTo(...o(22, -35), ...o(22.4, -31)); ctx.lineTo(...o(25.5, -9)); ctx.closePath();
          ctx.lineJoin = 'round'; blob(pap, ink, LW);
          seg([...o(12, -24), ...o(15.5, -24), ...o(15.5, -18), ...o(19.5, -18)], ink, lw);
          ctx.beginPath(); ctx.moveTo(...o(8.3, 0)); ctx.lineTo(...o(33.5, 0)); ctx.quadraticCurveTo(...o(34.5, -6.5), ...o(25, -9.5));
          ctx.lineTo(...o(11, -10.5)); ctx.quadraticCurveTo(...o(7.6, -10.5), ...o(7.8, -6)); ctx.closePath();
          blob(pap, ink, LW);
        };
        arm(-1, st.hands.f);
        leg(-1, st.ph + Math.PI); leg(1, st.ph);
        rr(-7.5, -49 + bob, 15, 8.8, 2.6); blob(pap, ink, LW);             // hip block
        dot(4.3, -44.5 + bob, 0.9, ink);
        // body: square shoulders, sides that narrow, a rounded bottom
        ctx.beginPath(); ctx.moveTo(-15, -82 + bob); ctx.lineTo(15, -82 + bob); ctx.quadraticCurveTo(18.5, -82 + bob, 18.3, -78.5 + bob);
        ctx.lineTo(15, -59 + bob); ctx.quadraticCurveTo(13.8, -51.5 + bob, 6, -51.5 + bob); ctx.lineTo(-6, -51.5 + bob);
        ctx.quadraticCurveTo(-13.8, -51.5 + bob, -15, -59 + bob); ctx.lineTo(-18.3, -78.5 + bob); ctx.quadraticCurveTo(-18.5, -82 + bob, -15, -82 + bob); ctx.closePath();
        ctx.lineJoin = 'round'; blob(pap, ink, LW);
        seg([0.5, -82 + bob, 0.5, -65 + bob, 16.2, -65 + bob], ink, lw); dot(6, -65 + bob, 1.4, pap, ink, lw);
        ctx.beginPath(); ctx.ellipse(-11.6, -74.5 + bob, 2, 1.4, 0, 0, Math.PI * 2); ctx.ellipse(-7.6, -74.5 + bob, 2, 1.4, 0, 0, Math.PI * 2); ctx.strokeStyle = ink; ctx.lineWidth = lw; ctx.stroke();
        const lit = st.thinking ? Math.sin(T * 14) > 0 : st.talk ? st.mouth > 0.3 : Math.sin(T * 1.8) > -0.6;
        rr(9.6, -78.5 + bob, 2.8, 7.5, 1.4); blob(lit ? acc : pap, ink, lw + 0.2);
        // antennae, then the head (it floats above the body; no neck)
        const ax = st.ant.x * 0.5, ay = st.ant.y * 0.3;
        for (const [x0, y0, x1, y1] of [[-14.5, -109.5, -22, -117], [15.5, -110, 21, -120]]) {
          seg([x0, y0 + hb, x1 + ax, y1 + ay + hb], ink, 1.5);
          dot(x1 + ax, y1 + ay + hb, 2.3, st.thinking && Math.sin(T * 12 + x0) > 0 ? acc : pap, ink, 1.5);
        }
        ctx.save(); ctx.translate(0, -88 + hb); ctx.rotate(st.talk ? Math.sin(T * 8) * 0.03 : 0); ctx.translate(0, 88 - hb);
        rr(-19, -110 + hb, 38, 23.5, 5.5); blob(pap, ink, LW);
        seg([-1.5, -110 + hb, -1.5, -101 + hb], ink, lw);
        // robot eyes: oval lens rings with an LED inside. The LED slides towards what it looks at,
        // goes dark for a blink, and the rings widen when it is surprised.
        const lx = clamp(st.pupil.x * 0.55, -1.6, 1.6), ly = clamp(st.pupil.y * 0.4, -1, 1), big = surprised() ? 1.25 : 1;
        for (const ex of [-8.3, 7.4]) {
          ctx.beginPath(); ctx.ellipse(ex, -97.5 + hb, 3.9 * big, 3 * big, 0, 0, Math.PI * 2); blob(pap, ink, 2);
          if (st.blink > 0.45) seg([ex - 2.6, -97.5 + hb, ex + 2.6, -97.5 + hb], ink, 1.3, 'butt');
          else dot(ex + lx, -97.5 + hb + ly, (st.thinking ? 1 + 0.4 * Math.sin(T * 10) : 1.25) * big, acc);
        }
        seg([11.3, -97.5 + hb, 17.2, -97.5 + hb], ink, lw); dot(15, -97.5 + hb, 0.9, ink);
        // a block of teeth that opens as it talks
        const gap = st.mouth * 3.4, mx = -8.2, mw = 14.6, top = -90.8 + hb;
        rr(mx, top, mw, 5.6 + gap, 1.2); blob(pap, ink, 1.6);
        if (gap > 0.4) { ctx.fillStyle = ink; ctx.fillRect(mx + 0.8, top + 2.6, mw - 1.6, gap); }
        for (const x of [-4.6, -1, 2.6]) { seg([x, top, x, top + 2.6], ink, 1.1, 'butt'); seg([x, top + 2.6 + gap, x, top + 5.6 + gap], ink, 1.1, 'butt'); }
        ctx.restore();
        arm(1, st.hands.n);
      }
    },

    /* the earlier muppet-style puppet */
    puppet: {
      top: -124, half: 34, eye: [14, -100], squash: 1,
      h: { rest: [[12, -32], [-8, -32]], swing: 13, up: [[12, -96], [-10, -98]], wave: [44, -104], talk: [16, -48], sh: [8, -60], reach: 34, clear: [-66, 42] },
      bob: () => -Math.abs(Math.sin(st.ph)) * 3 * st.amp + Math.sin(T * 2.2) * 0.6,
      draw(bob) {
        const leg = (side, ph) => {
          const hx = side * 4, hy = -27;
          const lift = st.drag ? 0 : Math.max(0, Math.cos(ph)) * 7 * st.amp;
          let fx = Math.sin(ph) * 10 * st.amp + side * 1, fy = -lift - 3;
          if (st.drag) { fx = side * 3 + Math.sin(T * 6 + side) * 3; fy = 2; }
          const k = ik(hx, hy, fx, fy, 14, 14);
          ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(k.x, k.y); ctx.lineTo(fx, fy);
          ctx.strokeStyle = O.bodyDark; ctx.lineWidth = 9; ctx.stroke();
          ctx.strokeStyle = O.body; ctx.lineWidth = 5.5; ctx.stroke();
          ctx.beginPath(); ctx.ellipse(fx + 4, fy + 0.5, 9.5, 4.8, 0, 0, Math.PI * 2); blob(O.shoe, O.bodyDark, 1.6);
        };
        const arm = (sx, sy, h, front) => {
          const raised = h.y < sy - 18;
          const mx = raised ? Math.max(sx, h.x) + 4 : (sx + h.x) / 2, my = raised ? sy - 2 : (sy + h.y) / 2 + (h.y > sy ? 9 : 2);
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(mx, my, h.x, h.y);
          ctx.strokeStyle = O.bodyDark; ctx.lineWidth = 8.5; ctx.stroke();
          ctx.strokeStyle = front ? O.body : O.belly; ctx.lineWidth = 5; ctx.stroke();
          dot(h.x, h.y, 5.6, O.body, O.bodyDark, 1.8);
          dot(h.x + 3.6, h.y - 3.4, 2.4, O.body, O.bodyDark, 1.4);
        };
        const eye = (cx, cy, r) => {
          dot(cx, cy, r, '#fff', O.bodyDark, 1.8);
          const px = cx + clamp(st.pupil.x, -r * 0.45, r * 0.45), py = cy + clamp(st.pupil.y, -r * 0.45, r * 0.45);
          dot(px, py, r * 0.36, '#111');
          dot(px - r * 0.14, py - r * 0.16, r * 0.12, '#fff');
          const lid = Math.max(st.blink, surprised() ? 0 : 0.3);
          if (lid > 0.02) {
            ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r + 0.5, 0, Math.PI * 2); ctx.clip();
            ctx.fillStyle = O.body; ctx.fillRect(cx - r - 1, cy - r - 1, 2 * r + 2, (2 * r + 2) * lid);
            ctx.restore();
            seg([cx - r, cy - r - 1 + (2 * r + 2) * lid, cx + r, cy - r - 1 + (2 * r + 2) * lid], O.bodyDark, 1.6, 'butt');
          }
        };
        const chest = () => {
          rr(-1, -57 + bob, 17, 12, 3); blob(O.panel, O.bodyDark, 1.4);
          if (O.chest === 'glyph' && st.lookEl) glyphCells(1.5, -55 + bob, 2.4, 2.2, 0.75, O.led[0]);
          else O.led.forEach((c, i) => { const on = (Math.sin(T * (2 + i) + i * 2) > -0.2) || st.thinking; dot(3.5 + i * 4.5, -51 + bob, 1.6, on ? c : 'rgba(255,255,255,.15)'); });
        };
        const head = () => {
          const hx = -24, hy = -70 + bob, m = st.mouth;
          const rot = (ang, x, y) => { const c = Math.cos(ang), s = Math.sin(ang); return { x: hx + (x - hx) * c - (y - hy) * s, y: hy + (x - hx) * s + (y - hy) * c }; };
          const up = -m * 0.30, dn = m * 0.20;
          const a = rot(up, 31, -70), b = rot(dn, 27, -70);
          ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(a.x, a.y); ctx.quadraticCurveTo((a.x + b.x) / 2 + 3, (a.y + b.y) / 2, b.x, b.y); ctx.closePath(); blob(O.mouth);
          if (m > 0.15) { const t = rot(dn * 0.6, 12, -68); ctx.beginPath(); ctx.ellipse(t.x, t.y, 9, 3.4 * m + 1, dn, 0, Math.PI * 2); ctx.fillStyle = O.tongue; ctx.fill(); }
          ctx.save(); ctx.translate(hx, hy); ctx.rotate(dn); ctx.translate(-hx, -hy);
          rr(-26, -71, 54, 13, [3, 3, 10, 10]); blob(O.body, O.bodyDark);
          ctx.restore();
          ctx.save(); ctx.translate(hx, hy); ctx.rotate(up); ctx.translate(-hx, -hy);
          rr(-29, -103, 62, 35, [21, 23, 6, 6]); blob(O.body, O.bodyDark);
          ctx.beginPath(); ctx.ellipse(-9, -95, 12, 4, -0.2, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fill();
          if (m < 0.2) { ctx.beginPath(); ctx.moveTo(hx + 3, hy + 0.5); ctx.quadraticCurveTo(12, -66, 32, -72.5); ctx.strokeStyle = O.bodyDark; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.stroke(); }
          ctx.lineCap = 'round'; ctx.strokeStyle = O.bodyDark; ctx.lineWidth = 2.2;
          for (const [x, h, b2] of [[-17, 9, -4], [-13, 12, -1], [-9, 8, 3]]) { ctx.beginPath(); ctx.moveTo(x, -102); ctx.quadraticCurveTo(x + b2, -102 - h * 0.7, x + b2 * 1.6, -102 - h); ctx.stroke(); }
          const ax = 2 + st.ant.x * 0.9, ay = -121 + st.ant.y * 0.5;
          ctx.beginPath(); ctx.moveTo(2, -102); ctx.quadraticCurveTo(1, -112, ax, ay); ctx.strokeStyle = O.bodyDark; ctx.lineWidth = 2; ctx.stroke();
          dot(ax, ay, 3.8, O.nose, O.bodyDark, 1.4);
          if (st.thinking) dot(ax, ay, 6.5 + Math.sin(T * 12) * 1.2, null, O.nose, 1.2);
          dot(32, -85, 5.6, O.nose, O.bodyDark, 1.5);
          eye(3, -104, 10); eye(20, -103, 11);
          ctx.restore();
        };
        leg(-1, st.ph + Math.PI);
        arm(-6, -58 + bob, st.hands.f, false);
        leg(1, st.ph);
        rr(-21, -68 + bob, 43, 44, [17, 17, 19, 19]); blob(O.body, O.bodyDark);
        ctx.beginPath(); ctx.ellipse(4, -38 + bob, 13, 10, 0, 0, Math.PI * 2); ctx.fillStyle = O.belly; ctx.fill();
        chest();
        head();
        arm(8, -58 + bob, st.hands.n, true);
      }
    }
  };

  function draw() {
    const g = ground(), bx = st.x, by = g - st.y;
    // read every size first, then write: one layout per frame at most
    const lr = st.lookEl ? rect(st.lookEl) : null;
    if (st.lookEl && st.lookText !== lastLook) { lastLook = st.lookText; lookTag.firstChild.textContent = `looking at · ${st.lookText.slice(0, 32)}${st.lookText.length > 32 ? '…' : ''}`; }
    const tw = showTags ? tags.offsetWidth : 0, th = showTags ? tags.offsetHeight : 0, lw = lr ? lookTag.offsetWidth : 0;
    const talking = bubble.classList.contains('on'), bw = talking ? bubble.offsetWidth : 0, bh = talking ? bubble.offsetHeight : 0;
    // clear only what the last frame drew, and remember what this one draws
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (drawn) ctx.clearRect(drawn[0], drawn[1], drawn[2] - drawn[0], drawn[3] - drawn[1]); else ctx.clearRect(0, 0, W, Hh);
    const m = (K.half + 40) * S * 1.15;
    let box4 = [bx - m, by + (K.top - 34) * S, bx + m, g + 6 + 4 * S];
    if (lr) box4 = [Math.min(box4[0], lr.left - 3), Math.min(box4[1], lr.top - 3), Math.max(box4[2], lr.right + 3), Math.max(box4[3], lr.bottom + 3)];
    drawn = [Math.max(0, Math.floor(box4[0])), Math.max(0, Math.floor(box4[1])), Math.min(W, Math.ceil(box4[2])), Math.min(Hh, Math.ceil(box4[3]))];
    // shadow
    ctx.beginPath(); ctx.ellipse(bx, g + 1, K.half * 0.8 * S * (1 - Math.min(0.6, st.y / 300)), 4 * S, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fill();

    const q = K.squash, sqx = 1 + st.sq * 0.12 * q, sqy = 1 - st.sq * 0.16 * q;
    const dozing = st.cur && st.cur.act === 'sleep';
    ctx.save(); ctx.translate(bx, by + (dozing ? (1 - Math.cos(T * 1.6)) * 1.2 * S : 0)); ctx.scale(st.fc * S * sqx, S * sqy);
    K.draw(K.bob());
    ctx.restore();
    if (dozing) {                                                   // Zzz drifting up from its head
      ctx.fillStyle = O.ink; ctx.textAlign = 'center';
      const side = bx > W / 2 ? -1 : 1;                             // drift away from the nearer edge, below the labels
      for (let i = 0; i < 3; i++) {
        const ph = (T * 0.4 + i / 3) % 1, size = (13 + ph * 11) * S;
        ctx.globalAlpha = ph < 0.15 ? ph / 0.15 : 1 - (ph - 0.15) / 0.85;
        ctx.font = `700 ${size.toFixed(1)}px ${O.font}`;
        ctx.fillText('z', bx + side * (K.half * 0.75 + ph * 18) * S, by + (K.top + 52 - ph * 44) * S);
      }
      ctx.textAlign = 'start';
      ctx.globalAlpha = 1;
    }

    // annotations: a detection box and its tags
    const L = bx - K.half * S, R = bx + K.half * S, Tp = by + K.top * S, B = by + 2;
    if (O.annotate) {
      ctx.strokeStyle = O.ink; ctx.globalAlpha = 0.28; ctx.lineWidth = 1; ctx.strokeRect(L + 0.5, Tp + 0.5, R - L, B - Tp); ctx.globalAlpha = 1;
      ctx.fillStyle = O.ink; for (const [x, y] of [[L, Tp], [R, Tp], [L, B], [R, B]]) ctx.fillRect(x - 2, y - 2, 4, 4);
    }
    if (showTags) {
      tags.style.transform = `translate(${Math.round(clamp(L, 4, W - tw - 4))}px,${Math.round(Math.max(4, Tp - th - 4))}px)`;
    }
    // what it looks at
    if (lr) {
      const r = lr, c = 10;
      ctx.strokeStyle = O.accent; ctx.lineWidth = 2;
      ctx.beginPath();
      for (const [x, y, sx, sy] of [[r.left, r.top, 1, 1], [r.right, r.top, -1, 1], [r.left, r.bottom, 1, -1], [r.right, r.bottom, -1, -1]]) { ctx.moveTo(x, y + sy * c); ctx.lineTo(x, y); ctx.lineTo(x + sx * c, y); }
      ctx.stroke();
      const ex = bx + st.fc * K.eye[0] * S, ey = by + K.eye[1] * S, tx = clamp(ex, r.left, r.right), ty = clamp(ey, r.top, r.bottom);
      ctx.setLineDash([3, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
      lookTag.style.transform = `translate(${Math.round(clamp(r.left, 4, W - lw - 4))}px,${Math.round(Math.max(4, r.top - 20))}px)`;
      lookTag.classList.add('on');
    }
    // speech bubble above the head
    if (talking) {
      const hxp = bx + st.fc * 6 * S, left = clamp(hxp - 26, 6, W - bw - 6), top = Math.max(6, Tp - bh - (showTags ? th + 14 : 12));
      bubble.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
      bubble.style.setProperty('--tail', `${clamp(hxp - left - 5, 10, bw - 20)}px`);
    }
    // hit area over the body
    hit.style.transform = `translate(${Math.round(bx - (K.half - 4) * S)}px,${Math.round(by + (K.top + 4) * S)}px)`;
    hit.style.width = Math.round((K.half - 4) * 2 * S) + 'px'; hit.style.height = Math.round((-K.top - 2) * S) + 'px';
  }

  let failed = false;
  function frame(now) {
    if (hidden || dead) return;
    // dozing: 15 frames a second; idle with nobody around for half a minute: 30. Otherwise every frame.
    const quiet = !st.drag && !st.talk && st.y <= 0 && st.cur && (st.cur.act === 'sleep' ? 1000 / 15 : st.cur.act === 'idle' && now - st.activeAt > 30000 ? 1000 / 30 : 0);
    if (quiet && now - last < quiet - 2) { raf = requestAnimationFrame(frame); return; }
    let dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!document.hidden && !offscreen) {
      try { while (dt > 1e-4) { const s = Math.min(dt, 1 / 50); update(s); dt -= s; } draw(); } catch (e) {                         // never spam the console: stop, say why once
        if (!failed) { failed = true; console.warn('[BoxNib] the robot stopped after an error:', e); }
        destroy(); return;
      }
    }
    raf = requestAnimationFrame(frame);
  }

  function destroy() {
    if (dead) return; dead = true;
    cancelAnimationFrame(raf); clearTimeout(sayTimer);
    if (ac) ac.abort();
    if (ro) ro.disconnect();
    if (io) io.disconnect();
    if (vio) vio.disconnect();
    clearTimeout(selT);
    if (host) host.remove();
    const i = instances.indexOf(api); if (i >= 0) instances.splice(i, 1);
  }

  const api = {
    skin: O.skin, name: O.name, options: O, el: null, host: null, ready,
    signal: ac ? ac.signal : undefined,
    get mounted() { return mounted && !dead; },
    get hidden() { return hidden; },
    observe() { return mounted && !dead ? observe() : null; },
    setMind(m) { mind = m; if (mindTag) mindTag.textContent = 'mind · ' + (m.name || 'custom'); },
    getMind() { return mind; },
    setMindLabel(t) { if (mindTag) mindTag.textContent = 'mind · ' + t; },
    onMindClick(fn) { if (mindTag) on(mindTag, 'click', e => { e.stopPropagation(); fn(mindTag); }); },
    say(text) { if (mounted && !dead) say(String(text).slice(0, 120)); },
    act(a) { if (!mounted || dead) return; if (st.cur && st.cur.act === 'look') { st.lookEl = null; lookTag.classList.remove('on'); } st.cur = null; observe(); begin(a); },
    hide() { if (mounted && !dead) setHidden(true, true); },      // only the visitor's own × is remembered
    show() { if (mounted && !dead) setHidden(false, true); },
    destroy, _mount: () => { if (canNow() || document.readyState !== 'loading') mount(); else document.addEventListener('DOMContentLoaded', mount, { once: true }); },
    debugAdvance(sec) { if (!mounted || dead) return; for (let i = 0; i < sec * 60; i++) update(1 / 60); draw(); }
  };
  // start now if the page is ready for it, otherwise as soon as it is (see create())
  const canNow = () => document.body && (!O.container || typeof O.container !== 'string' || find(O.container));
  return api;
}

const instances = [];
// listed first, then started: a robot that fails to start takes itself off the list
function create(opts) { const r = make(opts); instances.push(r); r._mount(); return r; }
function start(opts) { return create(Object.assign({}, opts, { container: null })); }
const first = () => instances.find(b => b.mounted) || instances[0];

// the robot engine on its own (the old BWBot global)
const Bot = {
  start, create, RandomMind, makeDice, instances, skins, DEFAULTS,
  observe: () => first() && first().observe(),
  setMind: m => first() && first().setMind(m),
  act: a => first() && first().act(a),
  hide: () => first() && first().hide(), show: () => first() && first().show(),
  debugAdvance: s => first() && first().debugAdvance(s)
};
return { makeDice, RandomMind, skins, DEFAULTS, instances, create, start, Bot };
})();

/* ---- src/nibhd.js ---- */
__m.nibhd = (function () {
'use strict';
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
const { store } = __m.util;
const { LINES } = __m.lines;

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
const NibHD = {
  make, mem, forget, flush,
  _: { randHV, sim, ham, bundle, moment, hvOfText, words, LV, remember, addTaste, recall, N, NEAR }
};
return { NibHD };
})();

/* ---- src/nib.js ---- */
__m.nib = (function () {
'use strict';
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
const { h, store, fill } = __m.util;
const { LINES, ABOUT } = __m.lines;
const { NibHD } = __m.nibhd;
const { instances } = __m.bot;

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
function setBrain(json) { if (json === BRAIN) return; BRAIN = json; L = null; release(); }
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
function makeMind(bot, hooks = {}) {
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

function attach(bot, opts) {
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
function attachAll(opts) { instances.forEach(b => b.ready.then(() => attach(b, opts))); }

// Nib on its own (the old BWNet global)
const Nib = {
  attach, attachAll, makeMind, setBrain, release, cfg, ACTS,
  get mode() { return where(); },
  get brain() { return brainJSON(); },
  _features: features, _cpu: (g, items) => cpu(brain(), g, items),
  _gpu: async (g, items) => { const x = await initGPU(); if (!x) return null; const p = queue.then(() => x.run(g, items)); queue = p.catch(() => {}); return p; }
};
return { setBrain, makeMind, attach, attachAll, Nib };
})();

/* ---- src/boxnib.js ---- */
__m.boxnib = (function () {
'use strict';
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
const BRAIN = {"name":"Nib","version":2,"params":6839,"trained":"2026-11-29","test":{"act_top1_agrees":0.9196,"act_kl":0.015324023552238941,"item_top1_agrees":0.9993465475931169,"walk_kl":0.13913778960704803},"dims":{"g":60,"i":18,"bins":8,"maxItems":15},"layers":{"a1":{"in":60,"out":48,"W":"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","b":"Vya8vRPVK78yIPu9jKE8Puc19j2kqkE/Ga3TPkRp770dWgQ+sb9sPnZslD5Vh9w9kQqjPlg5ND8yOMq9mkJnPU65Ij7OiFK8HOviPGizaj54eg0/AtnrvC6QoLuOHh8+3dLqPWVwtD7/57A9y6G1Pi6QoD5bsV8+KNXePrk29D5Hj589UfdhPjgtuD1JERk+BJDauxeCrD42dom9izK7PpRqnz1+GIE+cVpwPHwnZj4JbYk+BwiWPnOiHT6YL+8+"},"a2":{"in":48,"out":48,"W":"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","b":"u9VzvSnLED5JaIs+RggPvc/3cz5kdas9vsGXPVVNEL2BQyg9W18kPc7fhL1OYpA9clBCPvfkwT4lr069V0NiPrBVAr7Vz5s9MJ7BvbEzBb33WHo9mPq5PaYPXb5xVRk+tWwtPiJUqbw1eyC+5nlQPmWliT0VHck94dGGPUF9iz1DrWm+uk6DPp4pdL3JyFm9priqO2njCD7qBLQ9NpNvPtF5jTxr8ak9d0oHvlDfMj3KVAG+ob4FPi0mtj2Fdzm7"},"a3":{"in":48,"out":22,"W":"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","b":"TdYovTElkj3JH0y+bf9KPUOt6b12iWo97dgIPVR0pL2WJiW6ZhTLvGrZ2r1TluE9tvgUvQwHIj5EqNI9csTavUokkT3dXpI+4dG2vgwHAr6itDe9qZ83PQ=="},"i1":{"in":18,"out":24,"W":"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","b":"y4TPPpzc7zv0/QQ/GLJavtGuoj5cA+s++aDXPlOuID9zSws/+ptQvZ92eD3njKg9RfXmPsOBED5n1We9YhWvPgEYz7z3xxs+Zk6Xvf4ruz7xY8w+FCLwPihhhj5UOrg+"},"i2":{"in":24,"out":1,"W":"QQ4Cv6xzFD8KaFq/zAswPgaeI79gH0U/x4Acv0espb4LKR++gqj7OEkRAT+X/7A+bcUWvwn5CD8EyrY+M6cLP+MZXD/V53q/x/TEvUFI9r5GX6G+gSaCvnEgtD/UKyU/","b":"aHkevQ=="}}};
const { store } = __m.util;
const { LINES, ABOUT } = __m.lines;
const { Bot, RandomMind, makeDice, DEFAULTS, instances, skins } = __m.bot;
const { Nib, setBrain } = __m.nib;
const { NibHD } = __m.nibhd;

const version = '0.1.1';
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

const BoxNib = {
  version, start, create, autostart,
  instances, skins, defaults: DEFAULTS, lines: LINES, about: ABOUT, brain: BRAIN,
  hide() { instances.forEach(b => b.hide()); },
  show() { instances.forEach(b => b.show()); },
  stop() { instances.slice().forEach(b => b.destroy()); Nib.release(); },   // also lets go of the GPU
  // wipe everything kept in this browser: the memory, the visitor's choice of mind, "hidden"
  forget() { NibHD.forget(); store.remove('mind'); store.remove('hidden'); },
  RandomMind, makeDice, Bot, Nib, NibHD
};
return { version, BoxNib, default: BoxNib };
})();

// the browser global, and the robot a <script data-boxnib ...> tag asks for
if (typeof window !== 'undefined') {
  const B = window.BoxNib || (window.BoxNib = __m.boxnib.BoxNib);
  if (typeof document !== 'undefined') B.autostart(document.currentScript);
}
})();
