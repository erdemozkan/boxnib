// Builds dist/ from src/ with nothing but Node (no npm packages).
//
//   node build.mjs           write dist/
//   node build.mjs --check   exit 1 if dist/ is out of date (for CI)
//
// It is a very small bundler: each src module becomes a function in one file, its imports become
// lookups of the modules before it, and src/brain.json is inlined. The minifier only removes comments
// and spaces; it keeps line breaks, so it can't change what the code means.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = join(ROOT, 'src'), DIST = join(ROOT, 'dist');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const BANNER = `/*! Box & Nib v${pkg.version} | ${pkg.license} licence | ${pkg.homepage || ''} */\n`;

/* ---------- bundling ---------- */
const IMPORT = /^import\s+(?:(\w+)|\{([^}]*)\})\s+from\s+'(\.\/[\w./-]+)'(?:\s+with\s*\{[^}]*\})?;?[ \t]*$/gm;
const modules = new Map();          // path -> {name, code, exports}
function load(rel) {
  const file = join(SRC, rel);
  if (modules.has(file)) return modules.get(file);
  const name = rel.replace(/\.(js|json)$/, '').replace(/[^\w]/g, '_');
  if (rel.endsWith('.json')) {
    const mod = { name, json: JSON.stringify(JSON.parse(readFileSync(file, 'utf8'))) };
    modules.set(file, mod); return mod;
  }
  let code = readFileSync(file, 'utf8');
  const deps = [];
  code = code.replace(IMPORT, (m, def, names, from) => {
    const dep = load(join(dirname(rel), from));
    deps.push(dep);
    if (def) return dep.json ? `const ${def} = ${dep.json};` : `const ${def} = __m.${dep.name}.default;`;
    return `const { ${names.split(',').map(s => s.trim()).filter(Boolean).map(s => s.replace(/\s+as\s+/, ': ')).join(', ')} } = __m.${dep.name};`;
  });
  if (/^\s*import\s/m.test(code)) throw new Error(`${rel}: an import the bundler can't read`);
  const exports = [];
  code = code.replace(/^export\s+(const|let|function|async function|class)\s+([\w$]+)/gm, (m, kw, id) => { exports.push(id); return `${kw} ${id}`; });
  code = code.replace(/^export\s+default\s+([\w$]+);?[ \t]*$/gm, (m, id) => { exports.push(`default: ${id}`); return ''; });
  if (/^export\s/m.test(code)) throw new Error(`${rel}: an export the bundler can't read`);
  const mod = { name, code, exports };
  modules.set(file, mod);
  mod.order = [...deps];
  return mod;
}
function order(entry) {
  const seen = new Set(), list = [];
  const visit = m => { if (seen.has(m) || m.json) return; seen.add(m); for (const d of m.order) visit(d); list.push(m); };
  visit(entry);
  return list;
}
function bundle(entry, format) {
  const parts = order(entry).map(m =>
    `/* ---- src/${m.name}.js ---- */\n__m.${m.name} = (function () {\n'use strict';\n${m.code.trim()}\nreturn { ${m.exports.join(', ')} };\n})();\n`);
  const body = `const __m = {};\n${parts.join('\n')}`;
  if (format === 'esm') {
    return `${body}\nconst { BoxNib, version } = __m.${entry.name};\nconst { Bot } = __m.bot, { Nib } = __m.nib, { NibHD } = __m.nibhd;\nexport { BoxNib, Bot, Nib, NibHD, version };\nexport default BoxNib;\n`;
  }
  return `(function () {\n${body}\n// the browser global, and the robot a <script data-boxnib ...> tag asks for\nif (typeof window !== 'undefined') {\n  const B = window.BoxNib || (window.BoxNib = __m.${entry.name}.BoxNib);\n  if (typeof document !== 'undefined') B.autostart(document.currentScript);\n}\n})();\n`;
}

/* ---------- minifying: comments and spaces out, line breaks kept ---------- */
const PUNCT = ['>>>=', '...', '===', '!==', '**=', '<<=', '>>=', '>>>', '&&=', '||=', '??=', '=>', '==', '!=', '<=', '>=', '&&', '||', '??', '?.',
  '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '**', '<<', '>>'];
const REGEX_AFTER_WORD = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);
const isId = c => /[\w$\u0080-￿]/.test(c);
function tokenize(src) {
  const toks = []; let i = 0, nl = false;
  const push = (t, type) => { toks.push({ t, type, nl }); nl = false; };
  const regexOk = () => {
    const p = toks[toks.length - 1];
    if (!p) return true;
    if (p.type === 'word') return REGEX_AFTER_WORD.has(p.t);
    if (p.type === 'punct') return !(p.t === ')' || p.t === ']');
    return false;                                                    // after a number, string, regex or template
  };
  // the end of a template literal, stepping over ${ ... } with strings and templates inside
  const skipTemplate = j => {
    j++;
    while (j < src.length) {
      const c = src[j];
      if (c === '\\') { j += 2; continue; }
      if (c === '`') return j + 1;
      if (c === '$' && src[j + 1] === '{') {
        j += 2; let depth = 1;
        while (j < src.length && depth) {
          const d = src[j];
          if (d === '\'' || d === '"') { j = skipString(j); continue; }
          if (d === '`') { j = skipTemplate(j); continue; }
          if (d === '{') depth++; else if (d === '}') depth--;
          j++;
        }
        continue;
      }
      j++;
    }
    throw new Error('unterminated template');
  };
  const skipString = j => {
    const q = src[j]; j++;
    while (j < src.length && src[j] !== q) { if (src[j] === '\\') j++; if (src[j] === '\n') throw new Error('newline in string'); j++; }
    return j + 1;
  };
  while (i < src.length) {
    const c = src[i], d = src[i + 1];
    if (c === '\n' || c === '\r' || c === ' ' || c === ' ') { nl = true; i++; continue; }
    if (c === ' ' || c === '\t' || c === '\f' || c === '\v' || c === '﻿' || c === ' ') { i++; continue; }
    if (c === '/' && d === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') {
      const j = src.indexOf('*/', i + 2); if (j < 0) throw new Error('unterminated comment');
      const body = src.slice(i, j + 2);
      if (body.startsWith('/*!')) push(body, 'keep');
      else if (body.includes('\n')) nl = true;
      i = j + 2; continue;
    }
    if (c === '\'' || c === '"') { const j = skipString(i); push(src.slice(i, j), 'str'); i = j; continue; }
    if (c === '`') { const j = skipTemplate(i); push(src.slice(i, j), 'tmpl'); i = j; continue; }
    if (c === '/' && regexOk()) {
      let j = i + 1, cls = false;
      while (j < src.length) {
        const e = src[j];
        if (e === '\\') { j += 2; continue; }
        if (e === '\n') throw new Error('newline in regex at ' + i);
        if (cls) { if (e === ']') cls = false; } else if (e === '[') cls = true; else if (e === '/') break;
        j++;
      }
      j++; while (j < src.length && /[a-z]/i.test(src[j])) j++;
      push(src.slice(i, j), 'regex'); i = j; continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(d))) {
      const m = /^(0[xob][\da-f_]+n?|(\d[\d_]*)?\.?[\d_]*(e[+-]?\d+)?n?)/i.exec(src.slice(i));
      push(m[0], 'num'); i += m[0].length; continue;
    }
    if (isId(c)) { let j = i; while (j < src.length && isId(src[j])) j++; push(src.slice(i, j), 'word'); i = j; continue; }
    const p = PUNCT.find(p => src.startsWith(p, i)) || c;
    push(p, 'punct'); i += p.length;
  }
  return toks;
}
// keep a line break unless the line before ends in ; , { ( [ or the next token can't start a statement
const JOIN_AFTER = new Set([';', ',', '{', '(', '[']), JOIN_BEFORE = new Set([')', ']', '}', ',', ';', '.', ':', '?', '?.']);
function minify(src) {
  const toks = tokenize(src); let out = '';
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k], p = toks[k - 1];
    if (p) {
      if (p.type === 'keep') out += '\n';
      else if (t.nl && !(p.type === 'punct' && JOIN_AFTER.has(p.t)) && !(t.type === 'punct' && JOIN_BEFORE.has(t.t))) out += '\n';
      else {
        const a = out[out.length - 1], b = t.t[0];
        if ((isId(a) && isId(b)) || ((a === '+' || a === '-') && a === b) || (a === '/' && t.type === 'regex')) out += ' ';
      }
    }
    out += t.t;
  }
  // the same tokens must come back out
  const again = tokenize(out);
  if (again.length !== toks.length || again.some((x, k) => x.t !== toks[k].t)) throw new Error('minifier self-check failed');
  return out + '\n';
}

/* ---------- write ---------- */
const entry = load('boxnib.js');
const files = {
  'boxnib.js': BANNER + bundle(entry, 'iife'),
  'boxnib.esm.js': BANNER + bundle(entry, 'esm')
};
files['boxnib.min.js'] = minify(files['boxnib.js']);
files['boxnib.esm.min.js'] = minify(files['boxnib.esm.js']);

// the CDN snippets in the docs carry this version's tag and integrity hash
const sri = 'sha384-' + createHash('sha384').update(files['boxnib.min.js']).digest('base64');
const docs = {};
for (const doc of ['README.md', 'docs/OPTIONS.md']) {
  const before = readFileSync(join(ROOT, doc), 'utf8');
  const after = before.replace(/(cdn\.jsdelivr\.net\/(?:gh\/[\w.-]+\/[\w.-]+|npm\/boxnib)@)v?\d+\.\d+\.\d+/g, (m, a) => a + (a.includes('/gh/') ? 'v' : '') + pkg.version)
    .replace(/(boxnib\.min\.js"\s*\n?\s*integrity=")sha384-[^"]*"/g, `$1${sri}"`);
  if (after !== before) docs[doc] = after;
}

const check = process.argv.includes('--check');
if (!existsSync(DIST)) mkdirSync(DIST);
let stale = false;
for (const [name, text] of Object.entries(files)) {
  const path = join(DIST, name);
  if (check) { if (!existsSync(path) || readFileSync(path, 'utf8') !== text) { console.log(`out of date: dist/${name}`); stale = true; } continue; }
  writeFileSync(path, text);
  const kb = n => (n / 1024).toFixed(1) + ' KB';
  console.log(`${relative(ROOT, path).padEnd(22)} ${kb(Buffer.byteLength(text)).padStart(9)}  gzip ${kb(gzipSync(text).length).padStart(8)}`);
}
for (const [doc, text] of Object.entries(docs)) {
  if (check) { console.log(`out of date: ${doc} (CDN version or integrity)`); stale = true; }
  else { writeFileSync(join(ROOT, doc), text); console.log(`updated the CDN snippet in ${doc}`); }
}
if (check) { if (stale) { console.log('Run: node build.mjs'); process.exit(1); } console.log('dist/ and the CDN snippets are up to date.'); }
else console.log(`\nSubresource Integrity for dist/boxnib.min.js:\n  integrity="${sri}"`);
