// Loads the built files the way a browser would, as a plain <script> and as an ES module, and checks
// that the network inside still gives train.py's answers on its test cases. Catches a broken build or
// a minifier mistake without a browser.
// Run: node test/dist.mjs   (after node build.mjs)
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const cases = JSON.parse(read('../training/brain-test.json'));
function parity(B, label) {
  let worst = 0;
  for (const c of cases) {
    const { g, items } = B.Nib._features(c.obs, c.mem), r = B.Nib._cpu(g, items);
    r.out.forEach((v, i) => { worst = Math.max(worst, Math.abs(v - c.out[i])); });
    Array.from(r.scores).forEach((v, i) => { worst = Math.max(worst, Math.abs(v - c.scores[i])); });
  }
  const ok = worst < 1e-4 && B.version && B.brain.params === 6839 && B.skins.length === 5;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label.padEnd(34)} version ${B.version}, ${B.brain.params} weights, largest difference ${worst.toExponential(1)}`);
  return ok;
}
let ok = true;
for (const f of ['boxnib.js', 'boxnib.min.js']) {
  const sandbox = { document: { currentScript: null }, navigator: {}, console, setTimeout, clearTimeout, atob, btoa };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read('../dist/' + f), sandbox, { filename: f });
  const extra = Object.keys(sandbox).filter(k => !['document', 'navigator', 'console', 'setTimeout', 'clearTimeout', 'atob', 'btoa', 'window'].includes(k));
  if (extra.join() !== 'BoxNib') { console.log(`FAIL ${f}: globals added: ${extra.join(', ')}`); ok = false; }
  ok = parity(sandbox.BoxNib, `dist/${f} (script)`) && ok;
}
for (const f of ['boxnib.esm.js', 'boxnib.esm.min.js']) {
  const m = await import(new URL('../dist/' + f, import.meta.url));
  if (m.default !== m.BoxNib) { console.log(`FAIL ${f}: default export`); ok = false; }
  ok = parity(m.BoxNib, `dist/${f} (module)`) && ok;
}
if (!ok) process.exit(1);
console.log('The built files agree with train.py.');
