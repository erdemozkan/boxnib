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
import { h, store } from './util.js';
import { adopt } from './style.js';
import { LINES } from './lines.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const find = sel => { try { return document.querySelector(sel); } catch (e) { return null; } };

// The simplest mind: dice.
export function makeDice(lines) {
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
export const RandomMind = makeDice(LINES.dice);

export const skins = ['box', 'pixel', 'wire', 'doodle', 'puppet'];
const NAMES = { box: 'BOX-1', pixel: 'PIX-2', wire: 'WIRE-3', doodle: 'DOO-4', puppet: 'PUP-5' };
export const DEFAULTS = {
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

export const instances = [];
// listed first, then started: a robot that fails to start takes itself off the list
export function create(opts) { const r = make(opts); instances.push(r); r._mount(); return r; }
export function start(opts) { return create(Object.assign({}, opts, { container: null })); }
const first = () => instances.find(b => b.mounted) || instances[0];

// the robot engine on its own (the old BWBot global)
export const Bot = {
  start, create, RandomMind, makeDice, instances, skins, DEFAULTS,
  observe: () => first() && first().observe(),
  setMind: m => first() && first().setMind(m),
  act: a => first() && first().act(a),
  hide: () => first() && first().hide(), show: () => first() && first().show(),
  debugAdvance: s => first() && first().debugAdvance(s)
};
