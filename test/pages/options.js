// Exercises the documented options; writes what it found to <body data-results>.
// earlier test pages on this origin may have saved things; with storage off nothing may change
const snap = () => { try { return JSON.stringify(Object.entries(localStorage).sort()); } catch (e) { return null; } };
const stored0 = snap();
const common = { storage: false, radius: 3 };
const A = BoxNib.create({ ...common, container: '#a', mind: 'random', menu: false });
const B = BoxNib.create({ ...common, container: '#b', memory: false });
const C = BoxNib.create({ ...common, container: '#c', annotate: false });
const D = BoxNib.create({ ...common, container: '#d', annotate: false, closable: false });
const E = BoxNib.create({ ...common, container: '#e', skin: 'pixel', mind: { name: 'mine', async decide() { return { act: 'say', text: 'custom mind here' }; } } });
const G = BoxNib.create({ ...common, container: '#g', skin: 'wire' });
const missing = BoxNib.create({ ...common, container: '#nowhere' });     // logs one warning, does nothing else
// F: a mind that asks for a move the body doesn't know, then for normal ones
let fCalls = 0;
const F = BoxNib.create({ ...common, container: '#f', mind: { name: 'odd', async decide() { fCalls++; return fCalls === 1 ? { act: 'dance' } : { act: 'idle', ms: 300 }; } } });
// H: walking to the far right when its box gets narrower
let hCalls = 0;
const H = BoxNib.create({ ...common, container: '#h', mind: { name: 'walker', async decide(o) { hCalls++; return hCalls === 1 ? { act: 'walk', x: o.view.w } : { act: 'idle', ms: 300 }; } } });
setTimeout(() => { document.getElementById('h').style.width = '120px'; }, 700);
// K: picked up and dropped
const K = BoxNib.create({ ...common, container: '#k', mind: 'random', menu: false, lines: { carried: ['CARRIED'], landed: ['LANDED-OK'], dice: ['dice'] } });
K.ready.then(() => setTimeout(() => {
  const hit = q(K, '.bwb-hit'), r = hit.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  const ev = (type, t, dx, dy) => t.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, pointerId: 7, clientX: x + dx, clientY: y + dy }));
  ev('pointerdown', hit, 0, 0); ev('pointermove', window, 20, -60); ev('pointermove', window, 30, -90); ev('pointerup', window, 30, -90);
}, 1500));
let landed = false;
const q = (bot, sel) => bot.host.shadowRoot.querySelector(sel);
const shown = el => !!el && getComputedStyle(el).display !== 'none' && el.offsetParent !== null;

setTimeout(() => G.destroy(), 1000);
const watchK = setInterval(() => { if (K.host && q(K, '.bwb-bubble').textContent === 'LANDED-OK') { landed = true; clearInterval(watchK); } }, 50);
setTimeout(() => {
  const r = {};
  r.diceLabel = q(A, '.bwb-mind').textContent === 'mind · random';
  r.diceNoNib = !A._nib;
  q(B, '.bwb-mind').click();
  const pop = q(B, '.bwm-pop'), buttons = pop ? [...pop.querySelectorAll('button')].map(b => b.textContent) : [];
  r.noMemoryMenu = !!pop && buttons.includes('Back to dice') && !buttons.some(b => /memory|HD/.test(b));
  r.noMemoryLabel = /^mind · Nib · (gpu|cpu)$/.test(q(B, '.bwb-mind').textContent);
  if (pop) pop.querySelector('button.go, button:last-child').click();
  r.plainKeepsClose = shown(q(C, '.bwb-x')) && !shown(q(C, '.bwb-state')) && !shown(q(C, '.bwb-mind'));
  r.noTagsAtAll = !q(D, '.bwb-x') && !shown(q(D, '.bwb-tags'));
  r.customMind = q(E, '.bwb-mind').textContent === 'mind · mine' && q(E, '.bwb-bubble').textContent === 'custom mind here';
  r.destroyed = !document.querySelector('#g boxnib-robot') && !BoxNib.instances.includes(G) && !G.mounted;
  r.missingContainer = !missing.mounted && !missing.host && !BoxNib.instances.includes(missing);
  r.unknownMoveRecovers = fCalls >= 3;
  r.walkEndsWhenOutOfReach = hCalls >= 2;
  r.landedLine = landed;
  r.nothingStored = stored0 !== null && snap() === stored0;
  r.closeHides = (() => { q(C, '.bwb-x').click(); const h = C.hidden && shown(q(C, '.bwb-show')); q(C, '.bwb-show').click(); return h && !C.hidden; })();
  document.body.dataset.results = JSON.stringify(r);
}, 5000);
