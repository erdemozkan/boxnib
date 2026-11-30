# Changelog

All notable changes to Box & Nib. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and the project uses [semantic versioning](https://semver.org/).

## [Unreleased]

## [0.1.1] - 2026-11-30

### Fixed
- The robot could freeze mid-walk when the window or its container got narrower (for example, rotating a
  phone). Walk targets now follow the width, and a walk ends after 20 seconds at most.
- A mind that returned a move the body doesn't know (e.g. `{act: 'dance'}`) froze the robot. It now pauses
  for a second and asks again.
- The "landed" line after being dropped never played.
- A robot that failed to start (missing container, error while setting up) stayed in `BoxNib.instances`, and
  `BoxNib.Bot.hide()` and friends could pick it over a working one.
- `data-container=""` and other empty `data-` attributes became `true`; they are now ignored (on/off
  options still read an empty attribute as on).
- Text selected inside `data-boxnib-ignore`, form fields or editable areas no longer reaches the memory.
- "Forget me" now resets every robot's short-term memory, not just the one clicked.
- One click no longer counts twice in the visitor's taste.
- A GPU set up for replaced weights is discarded; a GPU that fails once is dropped (the label then says
  `cpu`); a failed read no longer leaves a buffer mapped; `BoxNib.stop()` releases the GPU.
- Stored memory with an unexpected shape is dropped cleanly instead of half-loaded.
- Text from separate blocks no longer runs together ("ProjectsThings I built" is now "Projects Things I built").

### Changed
- Privacy: Nib HD's word vectors are salted per browser, so the stored taste can't be checked against a word
  list, and a memory not touched for 90 days is dropped. Memories saved by 0.1.0 are discarded once.
- Performance: the canvas redraws only the area the robot used, at 15 fps while it dozes and 30 fps when idle
  with nobody around. Each frame reads layout once. The page is searched with an IntersectionObserver instead
  of measuring every match on every move. Element text and the selection are read in short pieces. The memory
  saves at most every 30 seconds and when the visitor leaves. Word caches are capped.
- The README's CDN snippet carries the release's `integrity` hash; `node build.mjs` keeps it current.
- The CSP advice recommends allowing the exact file, not all of `cdn.jsdelivr.net`.
- `storage`, `storageKey`, `brain` and `webgpu: false` are documented as page-wide.
- The test server only serves files inside the repository, checked after decoding.

## [0.1.0] - 2026-11-30

First public release, packaged from the robot that lives on bristolwrites.com.

### Added
- `dist/boxnib.min.js`: one drop-in file with Box, Nib and Nib HD, and Nib's weights built in (no fetch).
  Also `dist/boxnib.js` (readable), and ES modules `dist/boxnib.esm.js` and `dist/boxnib.esm.min.js`.
- One `BoxNib` namespace: `start`, `create`, `stop`, `hide`, `show`, `forget`, `instances`, and the parts
  (`BoxNib.Bot`, `BoxNib.Nib`, `BoxNib.NibHD`) for advanced use.
- Start from `data-` attributes on the script tag, with no script of your own.
- Options for every colour, the skin, size, `bottom` offset, `zIndex`, `container`, `selectors`, `cards`,
  `mind` (`'nibhd'`, `'nib'`, `'random'` or your own object), `memory`, `storage`, `storageKey`, `menu`,
  `webgpu`, `closable`, `showButton`, `rememberHidden`, `reducedMotion`, `announce`, `nonce`, `text`.
- `lines` and `about` options: what the robot says is now a neutral default set that any site can override.
- `robot.destroy()`, `robot.ready`, and `BoxNib.forget()` (wipes everything the robot kept in the browser).
- Page hints: `data-boxnib-ignore`, `data-boxnib-look`, `data-boxnib-card`.
- `build.mjs` (no npm packages), Node checks (`training/check_parity.mjs`, `training/check_hd.mjs`,
  `test/dist.mjs`) and a headless Chrome test of every example (`test/browser.mjs`).
- The fifth skin, `puppet`, in the lineup example.

### Changed
- The robot now lives in a shadow root on one `<boxnib-robot>` element, with a constructed stylesheet: no
  CSS reaches the page and the page's CSS can't reach the robot. It works under a strict CSP with Trusted Types.
- Default `z-index` is 1000 on the page (5 in a container), down from 2147483000.
- The screen-reader live region is off by default (`announce: true` turns it on).
- The visitor's choice in the mind menu is saved only when they make one, so a site can change its default.
- With reduced motion, a walk or jump becomes a pause but keeps Nib's shown options and what it meant to say.
- localStorage keys are now `boxnib:memory`, `boxnib:mind` and `boxnib:hidden` (were `nibhd-memory` and `bwbot-mind`).

### Removed
- The site-specific lines and remarks about bristolwrites.com entries.
- The `BWBot`, `BWNet`, `BWNibHD` and `BW_BRAIN` globals. See "Coming from the bristolwrites.com scripts" in the README.
