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
const q = (bot, sel) => bot.host.shadowRoot.querySelector(sel);
const shown = el => !!el && getComputedStyle(el).display !== 'none' && el.offsetParent !== null;

setTimeout(() => G.destroy(), 1000);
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
  r.missingContainer = !missing.mounted && !missing.host;
  r.nothingStored = stored0 !== null && snap() === stored0;
  r.closeHides = (() => { q(C, '.bwb-x').click(); const h = C.hidden && shown(q(C, '.bwb-show')); q(C, '.bwb-show').click(); return h && !C.hidden; })();
  document.body.dataset.results = JSON.stringify(r);
}, 5000);
