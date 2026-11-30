# Box & Nib: full reference

Everything the [README](../README.md) leaves out: every option, the API, CSP details and how the build works.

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
| `storage` | `true` | `false`: nothing is written to localStorage. Nib HD still learns, but forgets when the visitor leaves the page. Page-wide (see below) |
| `storageKey` | `'boxnib'` | Prefix for the localStorage keys (`boxnib:memory`, `boxnib:mind`, `boxnib:hidden`) |
| `brain` | built in | Your own weights from `training/train.py` (the parsed JSON) |

The visitor's own choice in the menu wins over `mind` on their later visits, unless `storage` is `false` or `menu` is `false`.

**Page-wide options.** `storage`, `storageKey`, `brain` and `webgpu: false` apply to every robot on the page,
because the robots share one memory and one network. The last robot created sets them. Set them the same way
on every robot (or only on the first). Wiping (the menu's **Forget me**, `BoxNib.forget()`) always clears
what is stored, even with `storage: false`.

**How long the memory lasts.** Nib HD's memory is dropped after 90 days without a visit. Its word vectors are
salted with a random value made in each browser, so the stored taste can't be checked against a word list.

### Words

| Option | Default | What it does |
| --- | --- | --- |
| `lines` | see [`src/lines.js`](../src/lines.js) | Replace any list of lines, by key (below) |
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

## Content Security Policy

Box & Nib needs no `'unsafe-inline'`, no `'unsafe-eval'` and no `connect-src`:

- **`script-src`** must allow the file: `'self'` if you host it (safest), or the exact CDN file, e.g.
  `https://cdn.jsdelivr.net/gh/erdemozkan/boxnib@v0.1.1/dist/boxnib.min.js`. Don't allow all of
  `https://cdn.jsdelivr.net`: that would let any file on that CDN run on your page. Start the robot with
  `data-` attributes, or from your own script file, so you need no inline script.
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

