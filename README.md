# Box & Nib

**Box** is a small tin-toy robot who strolls along the bottom of your web pages. He looks at your headings,
reads along when a visitor selects text, waves when the cursor comes near, jumps when he's clicked, and dozes
off while people read.

**Nib** is his mind: a tiny neural network of **6,839 numbers** that runs in the visitor's browser, on the
graphics card with WebGPU or on the processor. **Nib HD** adds a hypervector memory, so he slowly learns what
each visitor likes. Nothing is downloaded at run time and nothing leaves the browser.

Add him to any site with one script tag. No build step, no server, no tracking.

![All five skins, each in its own lane, each deciding with Nib HD](docs/lineup.png)

<!-- GIF plan: see "Screenshots and GIFs" near the end -->

## Quick start

Download `dist/boxnib.min.js` (108 KB, 55 KB gzipped; about half of that is Nib's weights), or use a CDN,
and add two lines before `</body>`:

```html
<script src="boxnib.min.js"></script>
<script>BoxNib.start({ skin: 'box', accent: '#ff5b1f' })</script>
```

Or with no script of your own (handy under a strict Content-Security-Policy):

```html
<script src="boxnib.min.js" data-boxnib data-skin="pixel" data-accent="#ff5b1f"></script>
```

As an ES module (no global is created):

```html
<script type="module">
  import { BoxNib } from './boxnib.esm.min.js';
  BoxNib.start({ skin: 'wire' });
</script>
```

### From a CDN

jsDelivr serves files straight from the GitHub repository. Pin a release tag:

```html
<script src="https://cdn.jsdelivr.net/gh/OWNER/REPO@v0.1.0/dist/boxnib.min.js"
        integrity="sha384-…" crossorigin="anonymous"></script>
<script>BoxNib.start()</script>
```

`node build.mjs` prints the `integrity` value for the current `dist/boxnib.min.js`. You can also compute it
with `openssl dgst -sha384 -binary dist/boxnib.min.js | openssl base64 -A`. The ES module is at
`…/dist/boxnib.esm.min.js`.

### In one box instead of the whole page

```js
BoxNib.create({ container: '#hero', skin: 'doodle' });
```

He then walks along that element's floor and only looks at what is inside it. If the element is
`position: static`, BoxNib makes it `relative`.

## Examples

`examples/` has a page for each way of using it. Serve the repository folder (`python3 -m http.server`) and
open `examples/`:

| Page | Shows |
| --- | --- |
| `minimal.html` | An unstyled page and two script tags |
| `styled.html` | A dark page with its own colours, lines and remarks, plus hostile global CSS the robot ignores |
| `container.html` | The robot in one box, with buttons that call `say`, `act`, `hide`, `show` and `destroy` |
| `csp.html` | A strict CSP with Trusted Types, no inline script or style; started from `data-` attributes |
| `esm.html` | The ES module build |
| `lineup.html` | All five skins |

![The Pixel skin on a dark page, in the page's colours](docs/styled.png)

## Options

Every option is optional. Pass them to `BoxNib.start({...})` or `BoxNib.create({...})`, or write them as
`data-` attributes on the script tag (`zIndex` becomes `data-z-index`, and so on).

### Look

| Option | Default | What it does |
| --- | --- | --- |
| `skin` | `'box'` | `'box'` (tin robot on legs), `'pixel'` (screen face on one wheel), `'wire'` (line drawing), `'doodle'` (sketchbook robot), `'puppet'` (a soft muppet-style one) |
| `ink` | `'#16151f'` | Outlines and text |
| `paper` | `'#ffffff'` | Fills, tag and bubble backgrounds |
| `accent` | `'#4433ff'` | Eyes, lights, the mind tag, what it looks at |
| `face` | `''` | Pixel skin only: the colour of its screen face (default: `paper`) |
| `body`, `bodyDark`, `belly`, `nose`, `shoe`, `mouth`, `tongue`, `panel`, `led` | purple puppet | Puppet skin only. `led` is an array of three colours |
| `chest` | `'leds'` | `'glyph'` shows a fingerprint of what it looks at on its chest (box and puppet) |
| `radius` | `999` | Corner radius of the tags in px (`999` is pill-shaped, `2` square-ish) |
| `font` | system monospace | Font of the tags |
| `size` | `0` | Height in px. `0` means 112, or 74 on screens under 600 px wide |
| `id`, `name` | `'01'`, per skin | The two labels over its head, e.g. `01` `BOX-1` |
| `annotate` | `true` | The labels, the detection box and the mind tag. `false` leaves only the `×` |

### Place

| Option | Default | What it does |
| --- | --- | --- |
| `container` | `null` | An element or a selector to live in. Without it, the whole window |
| `bottom` | `0` | Lift the robot this many px, e.g. above a cookie bar or a bottom menu |
| `zIndex` | `1000` (5 in a container) | Stacking order of the robot's layer. It lets clicks through except on the robot itself |
| `selectors` | `'h1,h2,h3,a[href],button,figure,img,pre,table,article,.card,[data-boxnib-look]'` | What it can look at |
| `cards` | `'article,.card,[data-boxnib-card]'` | Things it treats as cards (big blocks worth a look) |

Page hints: put `data-boxnib-ignore` on anything it should never look at (and everything inside it), and
`data-boxnib-look` on anything extra it should.

### Mind

| Option | Default | What it does |
| --- | --- | --- |
| `mind` | `'nibhd'` | `'nibhd'` (Nib plus memory), `'nib'` (the network alone), `'random'` (dice), or your own object (see [Your own mind](#your-own-mind)) |
| `memory` | `true` | `false` turns Nib HD off completely: nothing about the visitor is remembered |
| `menu` | `true` | Clicking the mind tag opens a menu where the visitor can switch minds and press **Forget me**. `false` turns the menu off. With `mind: 'random'` and `menu: false`, Nib isn't attached at all |
| `webgpu` | `true` | `false` keeps Nib on the processor. For a network this small the processor is just as quick; the GPU is there because it's fun |
| `storage` | `true` | `false`: nothing is written to localStorage. Nib HD still learns, but forgets when the visitor leaves the page. Applies to the whole page |
| `storageKey` | `'boxnib'` | Prefix for the localStorage keys (`boxnib:memory`, `boxnib:mind`, `boxnib:hidden`) |
| `brain` | built in | Your own weights from `training/train.py` (the parsed JSON) |

The visitor's own choice in the menu wins over `mind` on their later visits, unless `storage` is `false` or `menu` is `false`.

### Words

| Option | Default | What it does |
| --- | --- | --- |
| `lines` | see [`src/lines.js`](src/lines.js) | Replace any list of lines, by key (below) |
| `about` | `[]` | Remarks about particular things on your page, checked first (below) |
| `aboutDefaults` | `true` | `false` drops the built-in remarks about common headings ("How it works", "FAQ", "Pricing"…) |
| `text` | English | Labels: `{ show: 'Show robot', hide: 'Hide the robot', robot: 'Robot. Click to make it jump, drag to pick it up.', mind: 'What decides its moves' }` |

### Behaviour and accessibility

| Option | Default | What it does |
| --- | --- | --- |
| `closable` | `true` | The `×` on its labels hides it |
| `showButton` | `true` | When hidden, a small **Show robot** button in the corner brings it back |
| `rememberHidden` | `true` | Once the visitor hides it, it stays hidden on the next pages (needs `storage`) |
| `reducedMotion` | `'auto'` | If the visitor's system asks for reduced motion: `'auto'` keeps it in one place (no walking or jumping); `'hide'` starts it hidden; `'ignore'` |
| `announce` | `false` | `true` makes what it says a polite live region for screen readers. Off by default, so it doesn't chatter at screen-reader users |
| `nonce` | `''` | Your CSP nonce. Only used by old browsers without constructed stylesheets |

It also hides itself when the page is printed, pauses when the tab is in the background, stops drawing when
its container scrolls out of view, and fades while a phone visitor scrolls.

## What it says

Nib only decides the kind of remark. The words come from lists you can replace:

```js
BoxNib.start({
  lines: {
    greet: ['Welcome to the shop!', 'Hi! {name} here.'],
    joke: ['Why did the robot cross the page? To get to the footer.']
  },
  about: [
    ['pricing', ['Free! Well, nearly.']],                          // text contains "pricing" (any case)
    [/sourdough|bread/i, ['I can almost smell it.']],              // a regular expression
    { match: 'Contact', lines: ['Say hello.'], links: false }      // object form; links: false skips links
  ]
});
```

| Key | When |
| --- | --- |
| `greet`, `muse`, `joke`, `invite`, `wake` | The five kinds of remark Nib chooses between |
| `link`, `figure`, `pre`, `table` | Looking at a link (`{text}` is its text), a picture, code, a table |
| `selected`, `clicked` | Looking at what the visitor just selected or clicked |
| `suggest` | Nib HD pointing at something close to what the visitor has been reading |
| `poke`, `carried`, `landed` | Being clicked, picked up, put down |
| `dice` | What it says with the dice mind |

In any line, `{name}` is the robot's name and `{n}` is the size of its network ("6,839"). An empty list
means it says nothing of that kind. Your `about` entries also apply to links. The built-in ones apply only
to headings and other non-link things, so a menu link called "About" doesn't get a remark meant for an
About section.

## API

```js
const robot = BoxNib.start(options);        // on the whole page
const robot = BoxNib.create(options);       // in options.container, or the whole page

robot.say('Hello!');                        // speech bubble
robot.act({ act: 'walk', x: 200 });         // walk | look {id} | say {text} | wave | jump | idle {ms} | sleep
robot.hide(); robot.show();                 // these don't touch the visitor's saved "hidden" choice
robot.destroy();                            // removes it and every listener it added
robot.ready.then(r => …);                   // once it is on the page (it waits for the DOM if it has to)
robot.observe();                            // what it sees now (see below)
robot.host;                                 // its <boxnib-robot> element

BoxNib.instances;                           // every robot on the page
BoxNib.hide(); BoxNib.show(); BoxNib.stop();// all of them; stop() destroys them
BoxNib.forget();                            // wipe everything kept in this browser
BoxNib.version;                             // '0.1.0'
```

### Your own mind

Anything with a `decide` method can drive the body. It gets an observation and returns (a promise of) an action:

```js
BoxNib.start({
  mind: {
    name: 'mine',
    async decide(o) {
      // o.t, o.self {x, facing, airborne, pokes}, o.view {w, h, scrollY}, o.cursor {x, y, near} | null,
      // o.visible [{id, kind, text, x, y, w, h}], o.history [{act}], o.visitor {still, onRobot, clicked, selected}
      if (o.cursor && o.cursor.near) return { act: 'wave' };
      if (o.visible.length) return { act: 'look', id: o.visible[0].id, text: 'Ooh.' };
      return { act: 'walk', x: Math.random() * o.view.w };
    }
  }
});
```

## How Nib works

Nib is two very small networks, 6,839 numbers in all (27 KB as 32-bit floats):

- **The move network: 60 → 48 → 48 → 22.** The 60 inputs describe the moment: where the robot is and which
  way it faces, where the cursor is and whether it just arrived, its last two moves, how long since it last
  spoke or looked, a coarse map of the page (the width cut into 8 columns, and for each one how many unseen
  things are there, whether one is a heading or card, and whether the cursor is there), and the visitor (how
  long they've been still, whether the cursor rests on the robot, a recent click, a selection). The 22
  outputs are odds for 7 moves (walk, look, say, wave, jump, idle, doze), 8 places to walk to, 5 kinds of
  remark, and whether to look silently or say something.
- **The thing network: 18 → 24 → 1.** It scores each of up to 15 things on screen (kind, position, size,
  seen before, under the cursor, clicked, selected…) to choose what to look at.

It was trained by **distillation**. A hand-written teacher (a page of rules for a charming robot) labelled
**40,000 simulated page situations** with what it would do and how likely each choice was. Nib learnt to
match those probabilities rather than a single answer. On 5,000 situations it had never seen, Nib's top move
agrees with the teacher's **92.0%** of the time, and its first choice of what to look at **99.9%** of the time.
The weights are rounded to 5 decimals so that Python, JavaScript and WebGPU compute the same numbers.

In the browser, one small WGSL compute shader runs every layer on the GPU. When WebGPU isn't there or fails,
the same maths runs on the processor. Robots on one page share the network and take turns. Under each robot's
name you can see what it chose, how sure it was, and its top three options.

## Nib HD: the memory

Nib HD writes every moment as a **hypervector**: 10,240 random-looking bits. A moment is a bundle (a
bit-wise majority vote) of a few bound pairs (XOR): where the cursor is, the last move, how long the visitor
has been still, and so on. Similar moments get similar bits, so "have I been here before?" is just counting
the bits that differ.

- **Moments.** After each move it notes how the visitor reacted. Coming closer, resting the cursor on it,
  clicking it or clicking what it looked at count as good; moving away counts as bad. In a moment like one it
  remembers, Nib leans towards the moves that went down well. It keeps up to **300 moments** while the page is
  open and saves the latest 150.
- **Taste.** The words of what the visitor clicks and selects are bundled into one hypervector. Things on the
  page whose words are close to it get looked at first, and it may point them out ("You might like this one").

Everything is learnt in the browser as the visitor uses the page, with no training run, and kept in
**localStorage** (about 270 KB). In `training/check_hd.mjs`, a pretend visitor who clicks the robot whenever
it talks gets it talking about 45% of the time with Nib HD, against about 20% with plain Nib.

**Forget me**: when Nib HD is on, the mind tag's menu has a **Forget me** button. It wipes the memory from the
page and from localStorage, and the robot says "Forgotten. Nice to meet you." The same menu offers **Plain Nib**
(no memory) and **Back to dice**. `BoxNib.forget()` wipes everything it keeps: memory, the visitor's choice of
mind, and whether they hid it.

## Privacy

- **Nothing leaves the browser.** There are no network requests at all: the weights are inside the script.
  No cookies, no analytics, no fingerprinting.
- **What it keeps, and where.** Only in the visitor's own localStorage, under three keys: `boxnib:memory`
  (Nib HD's moments and taste), `boxnib:mind` (their choice in the menu, if they made one) and `boxnib:hidden`.
- **What the memory holds.** Hypervectors, move numbers and reaction scores. The taste is a bundle of word
  vectors, not the words themselves. Still, someone with access to that browser could test whether a given
  word is likely in it, so treat it as personal data.
- **Turning it off.** `memory: false` (no memory at all) or `storage: false` (nothing written to the device).
  Visitors can press **Forget me**, or clear the site's data.
- If your visitors are in the EU or UK, storing data on their device for a non-essential feature may need
  their consent under ePrivacy rules. One option is `storage: false` until they agree. Check what applies to you.

## Content Security Policy

Box & Nib needs no `'unsafe-inline'`, no `'unsafe-eval'` and no `connect-src`:

- **`script-src`** must allow the file (`'self'` if you host it, or `https://cdn.jsdelivr.net`). Start it
  with `data-` attributes, or from your own script file, so you need no inline script.
- **Styles:** none needed. The robot's CSS is a constructed stylesheet adopted by its own shadow root, which
  `style-src` doesn't block. In old browsers without constructed stylesheets it falls back to a `<style>`
  element. Pass your nonce as `nonce` for that case.
- **Trusted Types:** fine. It never uses `innerHTML`; every element is built with `createElement`.
- **WebGPU** needs nothing in the CSP. **localStorage** isn't governed by CSP. If it is blocked (private
  modes, sandboxed frames, cookies off), the robot carries on without it.

`examples/csp.html` runs under `default-src 'none'; script-src 'self'; style-src 'self'; require-trusted-types-for 'script'` with no violations.

## Robustness

- **No CSS leaks either way.** The robot is one `<boxnib-robot>` element with a shadow root. The page's CSS
  (even `button { … !important }`) can't change it, and its CSS can't touch the page. The only global it adds
  is `window.BoxNib` (none for the ES module).
- **Fails quietly.** No WebGPU: it uses the processor. No localStorage: it remembers for one page view. A
  bad selector: it looks at nothing. A missing container: one console warning and no robot. An error while
  drawing: one warning, and it removes itself instead of logging every frame.
- **Browsers:** current Chrome, Edge, Firefox and Safari (16.4+ for constructed stylesheets; older versions
  use the `<style>` fallback). WebGPU is used where the browser offers it.

## Retraining Nib

You don't need to: `src/brain.json` is the trained network. To change how Nib behaves, edit the teacher in
`training/train.py` (the `teacher()` function, a page of plain rules), then:

```sh
python3 training/train.py          # needs numpy; about a minute and a few hundred MB of memory
node build.mjs                     # puts the new weights in dist/
node training/check_parity.mjs     # JavaScript computes exactly what Python did
node training/check_hd.mjs         # the memory still adapts
```

`train.py` writes `src/brain.json` and `training/brain-test.json`, the cases the parity check uses. If you
change the features, change them in both `train.py` and `src/nib.js`. The parity check tells you if they
drift apart.

## Building and testing

No npm packages are needed, only Node 22 or newer.

```sh
node build.mjs               # src/ -> dist/ (and prints the SRI hash)
node build.mjs --check       # fails if dist/ is out of date
node test/dist.mjs           # the built files, loaded as a script and as a module, agree with train.py
node test/browser.mjs        # every example in headless Chrome: screenshots + console and CSP checks
```

`test/browser.mjs` drives Chrome over the DevTools protocol, with no Puppeteer. It finds Chrome in the usual
places, or uses `CHROME=/path/to/chrome`. It checks that each robot starts, draws, decides with Nib and
leaves nothing on the page. It also checks the CSP page for violations, the menu's **Forget me**, the CPU
fallback with WebGPU and localStorage blocked, reduced motion, and the options in `test/pages/options.html`.
Screenshots go to `test/screenshots/`.

`build.mjs` is a small bundler: each module in `src/` becomes a function in one file, and `src/brain.json`
is inlined. Its minifier only removes comments and spaces. It keeps line breaks, so it can't change what the
code means, and it checks that the minified code has exactly the same tokens as the original.

## Repository layout

```
src/            the library, as ES modules
  boxnib.js     the BoxNib namespace, data- attribute start
  bot.js        Box: the body, five skins, physics, the dice mind
  nib.js        Nib: features, CPU and WebGPU inference, the mind menu
  nibhd.js      Nib HD: the hypervector memory
  lines.js      what it says
  style.js      its CSS (inside its shadow root)
  util.js       createElement helper, safe localStorage
  brain.json    Nib's weights
dist/           built files (committed, so CDNs can serve them)
examples/       demo pages
training/       train.py and the parity checks
test/           the dist check, the headless Chrome test, the options test page
docs/           screenshots for this README
build.mjs       the build
```

## Coming from the bristolwrites.com scripts

The old inline scripts made four globals. They are now parts of one namespace:

| Before | Now |
| --- | --- |
| `BWBot.start(opts); BWNet.attachAll();` | `BoxNib.start(opts)` (attaches Nib HD by itself) |
| `BWBot.create({container, …})` | `BoxNib.create({container, …})` |
| `BWBot`, `BWNet`, `BWNibHD` | `BoxNib.Bot`, `BoxNib.Nib`, `BoxNib.NibHD` |
| `window.BW_BRAIN = {…}` | Built in (or the `brain` option) |
| `BWBot.RandomMind.lines` | `BoxNib.lines.dice` |
| localStorage `bwbot-mind`, `nibhd-memory` | `boxnib:mind`, `boxnib:memory` |

## Screenshots and GIFs

`docs/` has two screenshots from the headless test. Plan for the README's hero GIF (record at 2× and export
about 800 × 300, under 2 MB, for example with Kap or `ffmpeg -vf "fps=20,scale=800:-1"`):

1. **Hero (6–8 s):** `examples/minimal.html` at 1280 × 400. Box walks in, looks at a heading (the accent
   corners and dotted line appear), says something, then the cursor comes near and he waves.
2. **Pick him up (3 s):** drag him up and drop him: "Whoa!", the fall, "Ta-da."
3. **The mind menu (4 s):** click the mind tag, show the Nib HD text, press **Forget me**.
4. **The lineup (still):** `docs/lineup.png`, all five skins.
5. **On a real page (still):** `docs/styled.png`, the Pixel skin in a dark theme.

## Licence

[MIT](LICENSE).
