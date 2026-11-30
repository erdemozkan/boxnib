// Checks that src/nib.js computes exactly what train.py computed: the same features from the same page
// situation, and the same network outputs from the same weights.
// Run: node training/check_parity.mjs   (after python3 training/train.py)
import { readFileSync } from 'node:fs';
import { Nib, setBrain } from '../src/nib.js';

const json = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
setBrain(json('../src/brain.json'));
const cases = json('./brain-test.json');
let worstF = 0, worstO = 0, worstS = 0, n = 0;
for (const c of cases) {
  const { g, items } = Nib._features(c.obs, c.mem);
  g.forEach((v, i) => { worstF = Math.max(worstF, Math.abs(v - c.g[i])); });
  if (items.length !== c.items.length) throw new Error('item count differs in case ' + n);
  items.forEach((f, j) => f.forEach((v, i) => { worstF = Math.max(worstF, Math.abs(v - c.items[j][i])); }));
  const r = Nib._cpu(g, items);
  r.out.forEach((v, i) => { worstO = Math.max(worstO, Math.abs(v - c.out[i])); });
  Array.from(r.scores).forEach((v, i) => { worstS = Math.max(worstS, Math.abs(v - c.scores[i])); });
  n++;
}
console.log(`${n} cases. Largest difference: features ${worstF.toExponential(1)}, outputs ${worstO.toExponential(1)}, item scores ${worstS.toExponential(1)}`);
if (worstF > 1e-6 || worstO > 1e-4 || worstS > 1e-4) { console.log('MISMATCH'); process.exit(1); }
console.log('Python and JavaScript agree.');
