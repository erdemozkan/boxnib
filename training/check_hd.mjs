// Checks Nib HD's hypervector memory, then lets it meet two pretend visitors and measures whether it adapts.
// Run: node training/check_hd.mjs
import { readFileSync } from 'node:fs';
import { Nib, setBrain } from '../src/nib.js';
import { NibHD } from '../src/nibhd.js';

const json = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
setBrain(json('../src/brain.json'));
const HD = NibHD, H = HD._, NET = Nib;
const mean = a => a.reduce((x, y) => x + y, 0) / a.length, sd = a => Math.sqrt(mean(a.map(x => (x - mean(a)) ** 2)));

console.log('1. Random hypervectors are almost exactly unrelated');
const rs = []; for (let i = 0; i < 300; i++) rs.push(H.sim(H.randHV(1000 + i), H.randHV(5000 + i)));
console.log(`   similarity of 300 random pairs: mean ${mean(rs).toFixed(4)}, spread ${sd(rs).toFixed(4)} (theory 0 and ${(1 / Math.sqrt(H.N)).toFixed(4)})`);

console.log('2. Levels: neighbours alike, ends unrelated');
console.log('   level 0 vs 1..7: ' + H.LV.slice(1).map(v => H.sim(H.LV[0], v).toFixed(2)).join(' '));

console.log('3. Moments: the same moment, a nudged one, a different one');
const cases = json('./brain-test.json');
const g0 = cases[0].g.slice(), g1 = g0.slice(); g1[55] = Math.min(1, g1[55] + 0.03);      // the visitor still 2 s longer
const g2 = g0.slice(); g2[4] = 1 - g2[4]; g2[5] = 0;                                          // cursor near flips
const g3 = g0.slice(); for (const i of [16, 17, 18, 19, 20, 21, 22]) g3[i] = 0; g3[18] = 1;     // a different last move
const m0 = H.moment(g0);
console.log(`   same ${H.sim(m0, H.moment(g0)).toFixed(2)}, still +2s ${H.sim(m0, H.moment(g1)).toFixed(2)}, cursor near flipped ${H.sim(m0, H.moment(g2)).toFixed(2)}, other last move ${H.sim(m0, H.moment(g3)).toFixed(2)}`);
const pair = []; for (let i = 0; i < cases.length; i++) for (let j = i + 1; j < cases.length; j++) pair.push(H.sim(H.moment(cases[i].g), H.moment(cases[j].g)));
pair.sort((a, b) => a - b);
console.log(`   ${pair.length} pairs of different test moments: median ${pair[pair.length >> 1].toFixed(2)}, 90th percentile ${pair[Math.floor(pair.length * 0.9)].toFixed(2)}, share above the "alike" line (${H.NEAR}): ${(pair.filter(s => s >= H.NEAR).length / pair.length * 100).toFixed(0)}%`);

console.log('4. Text: shared words make texts alike');
const T = s => H.hvOfText(s);
const A = '10,240 bits is enough for almost anything', B = 'How much fits in one row of bits', C = 'Pancake recipes', D = 'Random rows are almost perfectly unrelated';
console.log(`   "${A}" vs "${B}": ${H.sim(T(A), T(B)).toFixed(2)}; vs "${D}": ${H.sim(T(A), T(D)).toFixed(2)}; vs "${C}": ${H.sim(T(A), T(C)).toFixed(2)}`);

async function visit(useMemory, likes, rounds = 60) {
  HD.forget(); NET.cfg.beat = [0, 0];
  const bot = { name: 'BOX-1', skin: 'box' };
  const mind = useMemory ? HD.make(bot, NET.makeMind) : NET.makeMind(bot);
  const vis = [{ id: 0, kind: 'h1', text: 'Welcome to the workshop', x: 50, y: 300, w: 560, h: 140 },
    { id: 1, kind: 'card', text: '10,240 bits is enough for almost anything', x: 700, y: 200, w: 300, h: 220 },
    { id: 2, kind: 'card', text: 'Pancake recipes', x: 360, y: 200, w: 300, h: 220 }];
  let pokes = 0, t = 5, hist = [], count = [[], []];
  for (let k = 0; k < rounds; k++) {
    const o = { t, self: { x: 640, facing: 1, airborne: false, pokes }, view: { w: 1280, h: 800, scrollY: 0 },
      cursor: { x: 700, y: 700, near: true }, visible: vis, history: hist.slice(-5).map(act => ({ act })),
      visitor: { still: 1.5, onRobot: false, clicked: null, selected: null } };
    const a = await mind.decide(o);
    if (a.act === likes) pokes++;                     // this visitor clicks the robot whenever it does this move
    hist.push(a.act); t += 3;
    count[k < rounds / 2 ? 0 : 1].push(a.act === likes ? 1 : 0);
  }
  return count.map(c => mean(c));
}

(async () => {
  console.log('5. Two pretend visitors, cursor near the robot, 60 moves each (averaged over 20 visits)');
  for (const likes of ['jump', 'say']) {
    const r = { nib: [[], []], hd: [[], []] };
    for (let s = 0; s < 20; s++) {
      const a = await visit(false, likes), b = await visit(true, likes);
      r.nib[0].push(a[0]); r.nib[1].push(a[1]); r.hd[0].push(b[0]); r.hd[1].push(b[1]);
    }
    const f = x => (mean(x) * 100).toFixed(0) + '%';
    console.log(`   a visitor who clicks the robot whenever it does "${likes}":`);
    console.log(`     Nib     first 30 moves ${f(r.nib[0])}, last 30 ${f(r.nib[1])}`);
    console.log(`     Nib HD  first 30 moves ${f(r.hd[0])}, last 30 ${f(r.hd[1])}`);
  }
  console.log('6. Taste: after selecting text about bits, which card does it rank first?');
  HD.forget(); H.addTaste('Random rows are almost perfectly unrelated: two rows of 10,240 bits agree on about half', 2); H.addTaste('How much fits in one row of bits', 2);
  for (const s of ['10,240 bits is enough for almost anything', 'Pancake recipes', 'Weekend hiking routes', 'How to compress a PDF'])
    console.log(`   ${s.padEnd(44)} closeness to taste ${H.sim(T(s), HD.mem.tasteHV).toFixed(2)}`);
  HD.forget();
  process.exit(0);
})();
