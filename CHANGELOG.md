# Changelog

All notable changes to Box & Nib. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and the project uses [semantic versioning](https://semver.org/).

## [Unreleased]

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
