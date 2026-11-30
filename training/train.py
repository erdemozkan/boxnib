"""Train Nib, the tiny brain that drives the robot (Box, by default).

A teacher (hand-written rules for a charming robot) labels tens of thousands of simulated page
situations with what it would do and how likely each choice is. A network of 6,839 numbers
learns to imitate the teacher (distillation: it learns the teacher's probabilities, not one answer).
The result: 6,839 numbers that agree with the teacher's top move 92% of the time on unseen situations.

Two small networks:
  act net:  60 page features -> 48 -> 48 -> 22 outputs
            (31 about the robot, the cursor and its last moves; a coarse map: the page width cut into
            8 columns, and for each one how many unseen things are in it, whether one of them is a
            heading or card, and whether the cursor is there; and 5 about the visitor: how long they
            have been still, whether their cursor rests on the robot, what they clicked and selected)
            (7 moves including dozing off, 8 places to walk to, 5 kinds of remark, look silently or with a remark)
  item net: 18 features of one thing on screen -> 24 -> 1 score (which thing to look at)

The features here and in src/nib.js must match exactly; training/check_parity.mjs checks that.
Writes src/brain.json (weights) and training/brain-test.json (cases for the parity check).
Run: python3 training/train.py   (needs numpy; about a minute, a few hundred MB of memory)
Then: node build.mjs && node training/check_parity.mjs
"""
import base64, datetime, json, math, pathlib
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent
BRAIN = ROOT.parent / 'src' / 'brain.json'
rng = np.random.default_rng(7)

ACTS = ['walk', 'look', 'say', 'wave', 'jump', 'idle', 'sleep']
SAYS = ['greet', 'muse', 'joke', 'invite', 'wake']
LOOKS = ['none', 'react']
NB, MAXI, G_DIM, I_DIM = 8, 15, 60, 18

# ---------------------------------------------------------------- features (mirror of src/nib.js)
def kind_ix(k):
    if k in ('h1', 'h2', 'h3'): return ('h1', 'h2', 'h3').index(k)
    if k in ('card', 'div', 'article', 'section', 'li', 'tr'): return 3
    if k in ('a', 'button'): return 4
    if k in ('figure', 'pre', 'table', 'img', 'svg', 'canvas'): return 5
    return 6

def clip(v, a=-1.0, b=1.0): return max(a, min(b, v))

def cursor_on(c, v):
    return c is not None and v['x'] <= c['x'] <= v['x'] + v['w'] and v['y'] <= c['y'] <= v['y'] + v['h']

def cursor_by(c, v):
    if c is None or cursor_on(c, v): return False
    dx = max(v['x'] - c['x'], 0, c['x'] - (v['x'] + v['w'])); dy = max(v['y'] - c['y'], 0, c['y'] - (v['y'] + v['h']))
    return math.hypot(dx, dy) <= 80

def features(o, m):
    W, H, x, t = o['view']['w'], o['view']['h'], o['self']['x'], o['t']
    c, vis = o['cursor'], o['visible'][:MAXI]
    near = bool(c and c['near'])
    just = near and not m['lastNear']
    scrolled = abs(o['view']['scrollY'] - m['lastScrollY']) > 40
    hist = [h['act'] for h in o['history']]
    last = hist[-1] if len(hist) >= 1 else None
    prev = hist[-2] if len(hist) >= 2 else None
    over_any = any(cursor_on(c, v) for v in vis)
    left = sum(1 for v in vis if v['x'] + v['w'] / 2 < x)
    g = [x / W, float(o['self']['facing']), float(o['self']['airborne']), float(c is not None), float(near), float(just),
         clip((c['x'] - x) / W) if c else 0.0, clip((c['y'] - (H - 60)) / H) if c else 0.0, float(over_any),
         min(len(vis), 15) / 15, left / len(vis) if vis else 0.0,
         float(any(v['kind'] in ('h1', 'h2', 'h3') for v in vis)), float(scrolled),
         min(t - m['lastSayT'], 30) / 30, min(t - m['lastLookT'], 30) / 30, float(x / W < 0.12 or x / W > 0.88)]
    g += [float(last == a) for a in ACTS] + [float(prev == a) for a in ACTS] + [min(t, 120) / 120]
    col = lambda px: min(NB - 1, max(0, int(px / W * NB)))
    unseen, strong, cur = [0] * NB, [0.0] * NB, [0.0] * NB
    for v in vis:
        if v['text'] in m['looked']: continue
        j = col(v['x'] + v['w'] / 2); unseen[j] += 1
        if kind_ix(v['kind']) in (0, 1, 2, 3, 5): strong[j] = 1.0
    if c is not None: cur[col(c['x'])] = 1.0
    g += [min(u, 3) / 3 for u in unseen] + strong + cur
    # the visitor: how long they have been still, cursor resting on the robot, a recent click, a selection
    vz, ids = o['visitor'], {v['id'] for v in vis}
    ck = vz['clicked'] if vz['clicked'] is not None and vz['clicked']['ago'] < 8 and vz['clicked']['id'] in ids else None
    sel = vz['selected'] if vz['selected'] is not None and vz['selected'] in ids else None
    g += [min(vz['still'], 60) / 60, float(vz['onRobot']), float(ck is not None), min(ck['ago'], 8) / 8 if ck else 1.0, float(sel is not None)]
    items = []
    for v in vis:
        k = [0.0] * 7; k[kind_ix(v['kind'])] = 1.0
        dx = clip((v['x'] + v['w'] / 2 - x) / W)
        items.append(k + [dx, abs(dx), clip((v['y'] + v['h'] / 2) / H, 0, 1), float(v['text'] in m['looked']),
                          float(cursor_on(c, v)), float(cursor_by(c, v)), min(v['w'] * v['h'] / (W * H) * 4, 1.0),
                          float(c is not None), float(scrolled), float(ck is not None and ck['id'] == v['id']), float(sel == v['id'])])
    return g, items

# ---------------------------------------------------------------- simulated page situations
# made-up titles for the simulated pages (only whether two are the same matters, so any 24 distinct ones will do)
TEXTS = ['A field guide to small robots', 'Ten thousand bits is plenty', 'What I learnt from a crash',
         'Route planning for vans', 'Models you cannot copy', 'Encrypted models in the browser', 'Reading list, November',
         'Pancake recipes', 'Shipping without an app update', 'Agents that rewrite their own rules',
         'Why PDFs are hard', 'A tiny PDF tool', 'Reading scanned pages', 'Projects', 'Thoughts', 'Notes',
         'About', 'Welcome to the workshop', 'Selector guide', 'Figure 1', 'Run it', 'How it works', 'Results', 'Limits']
KIND_POOL = (['h1'] * 2 + ['h2'] * 5 + ['h3'] * 3 + ['card'] * 9 + ['a'] * 5 + ['figure', 'pre', 'table'] * 1 + ['p'])

def situation():
    W = float(rng.uniform(360, 1600)); H = float(rng.uniform(600, 1000)); S = (74 if W < 600 else 112) / 120
    x = float(rng.uniform(0.04, 0.96) * W)
    n = 0 if rng.random() < 0.08 else int(rng.integers(1, 14))
    texts = list(rng.choice(TEXTS, size=min(n, len(TEXTS)), replace=False))
    vis = []
    for i in range(n):
        k = str(rng.choice(KIND_POOL))
        w = float(rng.uniform(*{'h1': (300, 800), 'h2': (150, 500), 'h3': (100, 350), 'card': (220, 420), 'a': (40, 140)}.get(k, (200, 600))))
        h = float(rng.uniform(*{'h1': (60, 160), 'h2': (28, 60), 'h3': (20, 40), 'card': (140, 320), 'a': (16, 24)}.get(k, (40, 300))))
        w = min(w, W - 20)
        top_max = max(10.0, H - 10 - 130 * S - h)
        vis.append({'id': i, 'kind': k, 'text': texts[i] if i < len(texts) else f'item {i}', 'x': float(rng.uniform(0, W - w)),
                    'y': float(rng.uniform(0, top_max)), 'w': w, 'h': h})
    c = None
    if rng.random() < 0.65:
        r = rng.random()
        if r < 0.35: c = {'x': x + rng.normal(0, 80), 'y': H - 70 + rng.normal(0, 60)}
        elif r < 0.65 and vis:
            v = vis[int(rng.integers(len(vis)))]; c = {'x': v['x'] + rng.uniform(0.1, 0.9) * v['w'], 'y': v['y'] + rng.uniform(0.1, 0.9) * v['h']}
        else: c = {'x': rng.uniform(0, W), 'y': rng.uniform(0, H)}
        c = {'x': float(clip(c['x'], 0, W)), 'y': float(clip(c['y'], 0, H))}
        c['near'] = math.hypot(c['x'] - x, c['y'] - (H - 10 - 60 * S)) < 170
    on_robot = bool(c and c['near'] and rng.random() < 0.25)
    if on_robot: c['x'] = x + float(rng.normal(0, 12)); c['y'] = H - 10 - 60 * S + float(rng.normal(0, 20))
    r = rng.random()
    still = float(rng.uniform(0, 4)) if c and c['near'] else float(rng.uniform(0, 10) if r < .55 else rng.uniform(10, 30) if r < .8 else rng.uniform(30, 90))
    clicked = {'id': int(rng.integers(len(vis))), 'ago': float(rng.uniform(0, 12))} if vis and rng.random() < 0.15 else None
    selected = int(rng.integers(len(vis))) if vis and rng.random() < 0.08 else None
    if clicked: still = min(still, clicked['ago'])
    if selected is not None: still = min(still, float(rng.uniform(0, 6)))
    t = float(rng.uniform(1, 200))
    hist = []
    if rng.random() > 0.1:
        hist = [{'act': str(a)} for a in rng.choice(ACTS, size=int(rng.integers(1, 5)), p=[.29, .29, .12, .1, .03, .13, .04])]
    if rng.random() < 0.05:                                       # more practice at waking up (rare otherwise)
        hist.append({'act': 'sleep'}); still = float(rng.uniform(0, 3)); on_robot = False
    o = {'t': t, 'self': {'x': x, 'facing': int(rng.choice([-1, 1])), 'airborne': bool(rng.random() < 0.03)},
         'view': {'w': W, 'h': H, 'scrollY': 0.0}, 'cursor': c, 'visible': vis, 'history': hist,
         'visitor': {'still': still, 'onRobot': on_robot, 'clicked': clicked, 'selected': selected}}
    near = bool(c and c['near'])
    m = {'lastNear': near and rng.random() > 0.4, 'lastScrollY': float(rng.choice([0.0, 0.0, 0.0, 0.0, 0.0, 300.0])),
         'lastSayT': t - float(rng.uniform(0, 40)), 'lastLookT': t - float(rng.uniform(0, 40)),
         'looked': [v['text'] for v in vis if rng.random() < 0.25]}
    return o, m

# ---------------------------------------------------------------- the teacher
def norm(d):
    s = sum(d.values()); return {k: v / s for k, v in d.items()}

def teacher(o, m):
    g, items = features(o, m)
    W, x = o['view']['w'], o['self']['x']
    c, vis = o['cursor'], o['visible'][:MAXI]
    near, just, over, scrolled = g[4] > 0, g[5] > 0, g[8] > 0, g[12] > 0
    since_say, since_look, edge = g[13] * 30, g[14] * 30, g[15] > 0
    hist = [h['act'] for h in o['history']]; last = hist[-1] if hist else None; prev = hist[-2] if len(hist) > 1 else None
    still, on_robot, clicked, selected = g[55] * 60, g[56] > 0, g[57] > 0, g[59] > 0
    woke = last == 'sleep' and still < 3
    w = dict(walk=.30, look=.30, say=.12, wave=.04, jump=.02, idle=.22, sleep=0.0)
    if o['self']['airborne']: w = dict(walk=.02, look=.02, say=.02, wave=.02, jump=.0, idle=.92, sleep=0.0)
    elif on_robot: w = dict(walk=.02, look=.03, say=.25, wave=.40, jump=.25, idle=.05, sleep=0.0)      # perks up when hovered
    elif woke: w = dict(walk=.04, look=.10, say=.55, wave=.25, jump=.04, idle=.02, sleep=0.0)          # just woken up
    elif just: w = dict(walk=.03, look=.10, say=.27, wave=.52, jump=.05, idle=.03, sleep=0.0)
    else:
        if near: w['look'] *= 1.3; w['say'] *= 1.6; w['wave'] *= 2.5; w['walk'] *= .5; w['jump'] *= 2
        else: w['wave'] *= .25
        if over: w['look'] *= 4
        if scrolled and vis: w['look'] *= 2.5
        if since_say > 20: w['say'] *= 2
        if since_say < 4: w['say'] *= .3
        if since_look < 3: w['look'] *= .5
        if edge: w['walk'] *= 1.8
        if last == 'walk': w['walk'] *= .35; w['look'] *= 1.4
        if last == 'look': w['look'] *= .6; w['say'] *= 1.2
        if last == 'wave': w['wave'] *= .3
        if last == 'jump': w['jump'] *= .1
        if last == 'idle': w['idle'] *= .5
        if last and last == prev and last != 'sleep': w[last] *= .3
        if clicked: w['look'] *= 5                                    # look at what they clicked
        if selected: w['look'] *= 5                                   # and at what they selected
        if not near and not clicked and not selected:                 # a still visitor is reading: doze off
            if still > 25: w['sleep'] = 2.0 + 2.0 * min(1.0, (still - 25) / 20)
            elif still > 12: w['sleep'] = 0.25; w['idle'] *= 1.5
    if not vis: w['look'] = 0.0; w['walk'] *= 1.5; w['say'] *= 1.5
    act = norm(w)
    # which thing to look at
    sc = []
    for v, f in zip(vis, items):
        s = 1.0 + 2.0 * (v['kind'] in ('h1', 'h2')) + 0.8 * (v['kind'] == 'h3') + 1.0 * (f[3] > 0) + 0.6 * (f[5] > 0) \
            - 0.3 * (f[4] > 0) - 2.5 * f[10] + 3.5 * f[11] + 1.5 * f[12] - 1.0 * f[8] + 4.0 * f[16] + 4.0 * f[17]
        sc.append(s / 0.7)
    item = list(np.exp(np.array(sc) - max(sc)) / np.exp(np.array(sc) - max(sc)).sum()) if vis else []
    # where to walk (8 places across the width)
    cen = [(j + .5) / NB for j in range(NB)]; xs = x / W
    bins = lambda p: min(NB - 1, max(0, int(p * NB)))
    interest = np.zeros(NB)
    for v, p in zip(vis, item): interest[bins((v['x'] + v['w'] / 2) / W)] += p
    far = np.array([1.0 if abs(cc - xs) > .15 else .05 for cc in cen])
    toward = np.zeros(NB)
    if c is not None: toward[bins(c['x'] / W)] = 1.0
    else: toward[bins(.5)] = 1.0
    centre = np.array([1.0 - abs(cc - .5) for cc in cen])
    if edge: centre = centre ** 3
    mix = .45 * (interest / interest.sum() if interest.sum() else far / far.sum()) + .30 * far / far.sum() + .15 * toward + .10 * centre / centre.sum()
    mix[bins(xs)] *= .2
    walk = list(mix / mix.sum())
    # what kind of remark
    if woke: say = dict(greet=.1, muse=.0, joke=.05, invite=.0, wake=.85)
    elif on_robot: say = dict(greet=.3, muse=.0, joke=.5, invite=.2, wake=.0)
    elif just: say = dict(greet=.85, muse=.0, joke=.05, invite=.10, wake=.0)
    elif near: say = dict(greet=.1, muse=.2, joke=.3, invite=.4, wake=.0)
    else: say = dict(greet=.0, muse=.55, joke=.40, invite=.05, wake=.0)
    say = norm({k: v + .01 for k, v in say.items()})
    look = dict(none=.05, react=.95) if clicked or selected else dict(none=.1, react=.9) if over else dict(none=.35, react=.65)
    return g, items, [act[a] for a in ACTS], walk, [say[s] for s in SAYS], [look[s] for s in LOOKS], item

# ---------------------------------------------------------------- data
def dataset(n):
    G = np.zeros((n, G_DIM), np.float32); I = np.zeros((n, MAXI, I_DIM), np.float32); M = np.zeros((n, MAXI), np.float32)
    TA = np.zeros((n, len(ACTS)), np.float32); TW = np.zeros((n, NB), np.float32); TS = np.zeros((n, len(SAYS)), np.float32)
    TL = np.zeros((n, 2), np.float32); TI = np.zeros((n, MAXI), np.float32); cases = []
    for k in range(n):
        o, m = situation()
        g, items, a, w, s, l, it = teacher(o, m)
        G[k] = g; TA[k] = a; TW[k] = w; TS[k] = s; TL[k] = l
        for j, f in enumerate(items): I[k, j] = f; M[k, j] = 1; TI[k, j] = it[j]
        if k < 40: cases.append({'obs': o, 'mem': m})
    return G, I, M, TA, TW, TS, TL, TI, cases

# ---------------------------------------------------------------- the networks (numpy, hand-written backprop)
def init(i, o): return {'W': (rng.normal(0, math.sqrt(2 / i), (i, o))).astype(np.float32), 'b': np.zeros(o, np.float32)}
net = {'a1': init(G_DIM, 48), 'a2': init(48, 48), 'a3': init(48, 22), 'i1': init(I_DIM, 24), 'i2': init(24, 1)}
SL = {'act': slice(0, 7), 'walk': slice(7, 15), 'say': slice(15, 20), 'look': slice(20, 22)}

def softmax(z, mask=None):
    if mask is not None: z = np.where(mask > 0, z, -1e9)
    z = z - z.max(-1, keepdims=True); e = np.exp(z)
    if mask is not None: e = e * mask
    return e / np.maximum(e.sum(-1, keepdims=True), 1e-12)

def forward(G, I):
    h1 = np.maximum(G @ net['a1']['W'] + net['a1']['b'], 0); h2 = np.maximum(h1 @ net['a2']['W'] + net['a2']['b'], 0)
    out = h2 @ net['a3']['W'] + net['a3']['b']
    q1 = np.maximum(I @ net['i1']['W'] + net['i1']['b'], 0); sc = (q1 @ net['i2']['W'] + net['i2']['b'])[..., 0]
    return h1, h2, out, q1, sc

LW = {'act': 1.0, 'walk': .5, 'say': .5, 'look': .5}
def step(batch, opt, lr):
    G, I, M, TA, TW, TS, TL, TI = batch; B = len(G)
    h1, h2, out, q1, sc = forward(G, I)
    dout = np.zeros_like(out); loss = 0.0
    for name, T in (('act', TA), ('walk', TW), ('say', TS), ('look', TL)):
        p = softmax(out[:, SL[name]]); loss += LW[name] * -(T * np.log(p + 1e-9)).sum(1).mean()
        dout[:, SL[name]] = LW[name] * (p - T) / B
    has = M.sum(1) > 0
    pi = softmax(sc, M); loss += -(TI * np.log(pi + 1e-9)).sum(1)[has].mean()
    dsc = (pi - TI) * M * has[:, None] / max(has.sum(), 1)
    grads = {}
    grads['a3'] = {'W': h2.T @ dout, 'b': dout.sum(0)}; dh2 = dout @ net['a3']['W'].T * (h2 > 0)
    grads['a2'] = {'W': h1.T @ dh2, 'b': dh2.sum(0)}; dh1 = dh2 @ net['a2']['W'].T * (h1 > 0)
    grads['a1'] = {'W': G.T @ dh1, 'b': dh1.sum(0)}
    dq = dsc[..., None]
    grads['i2'] = {'W': (q1.reshape(-1, 24).T @ dq.reshape(-1, 1)), 'b': dq.sum((0, 1))}
    dq1 = (dq @ net['i2']['W'].T) * (q1 > 0)
    grads['i1'] = {'W': I.reshape(-1, I_DIM).T @ dq1.reshape(-1, 24), 'b': dq1.sum((0, 1))}
    opt['t'] += 1; b1, b2 = .9, .999
    for k in net:
        for p in ('W', 'b'):
            g = grads[k][p]; mo = opt[k + p + 'm'] = b1 * opt.get(k + p + 'm', 0) + (1 - b1) * g
            ve = opt[k + p + 'v'] = b2 * opt.get(k + p + 'v', 0) + (1 - b2) * g * g
            net[k][p] -= (lr * (mo / (1 - b1 ** opt['t'])) / (np.sqrt(ve / (1 - b2 ** opt['t'])) + 1e-8)).astype(np.float32)
    return loss

def evaluate(data):
    G, I, M, TA, TW, TS, TL, TI = data[:8]
    _, _, out, _, sc = forward(G, I)
    pa = softmax(out[:, SL['act']]); pi = softmax(sc, M); has = M.sum(1) > 0
    kl = (TA * (np.log(TA + 1e-9) - np.log(pa + 1e-9))).sum(1).mean()
    return {'act_top1_agrees': float((pa.argmax(1) == TA.argmax(1)).mean()),
            'act_kl': float(kl),
            'item_top1_agrees': float((pi.argmax(1) == TI.argmax(1))[has].mean()),
            'walk_kl': float((TW * (np.log(TW + 1e-9) - np.log(softmax(out[:, SL['walk']]) + 1e-9))).sum(1).mean())}

if __name__ == '__main__':
    import time
    t0 = time.time()
    train = dataset(40000); test = dataset(5000)
    print(f'data: 40,000 training + 5,000 test situations in {time.time() - t0:.1f}s')
    opt = {'t': 0}; n = len(train[0]); bs = 256
    for ep in range(30):
        lr = 3e-3 if ep < 20 else 1e-3
        idx = rng.permutation(n); tot = 0
        for s in range(0, n, bs):
            b = idx[s:s + bs]; tot += step(tuple(a[b] for a in train[:8]), opt, lr) * len(b)
        if ep % 5 == 4 or ep == 29: print(f'epoch {ep + 1:2d}  loss {tot / n:.4f}  test {evaluate(test)}')
    # round the weights to 5 decimals, so Python, JavaScript and WebGPU all use the same numbers
    for k in net:
        for p in ('W', 'b'): net[k][p] = np.round(net[k][p], 5).astype(np.float32)
    final = evaluate(test)
    params = sum(net[k][p].size for k in net for p in ('W', 'b'))
    print(f'params {params}  final {final}  time {time.time() - t0:.1f}s')
    brain = {'name': 'Nib', 'version': 2, 'params': params, 'trained': datetime.date.today().isoformat(), 'test': final,
             'dims': {'g': G_DIM, 'i': I_DIM, 'bins': NB, 'maxItems': MAXI},
             'layers': {k: {'in': int(net[k]['W'].shape[0]), 'out': int(net[k]['W'].shape[1]),
                            'W': base64.b64encode(net[k]['W'].astype('<f4').tobytes()).decode(),
                            'b': base64.b64encode(net[k]['b'].astype('<f4').tobytes()).decode()} for k in net}}
    BRAIN.write_text(json.dumps(brain, separators=(',', ':')))
    cases = []
    for c in test[8][:25]:
        g, items = features(c['obs'], c['mem'])
        _, _, out, _, sc = forward(np.array([g], np.float32), np.array([items or [[0] * I_DIM]], np.float32))
        cases.append({**c, 'g': g, 'items': items, 'out': [float(v) for v in out[0]], 'scores': [float(v) for v in sc[0][:len(items)]]})
    (ROOT / 'brain-test.json').write_text(json.dumps(cases))
    print('wrote src/brain.json', round(BRAIN.stat().st_size / 1024, 1), 'KB, and training/brain-test.json. Next: node build.mjs')
