/* Small helpers shared by the modules: building elements without innerHTML, and localStorage that
 * never throws. */

// h('div', {class: 'a', text: 'hi', 'aria-label': 'x'}, child, child)
// Builds elements with createElement only, so it works under Trusted Types and a strict CSP.
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const k in props || {}) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'hidden') el.hidden = !!v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids) if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return el;
}

// One small key-value store for the whole page. Every call is wrapped, so a browser with storage
// blocked (private mode, sandboxed frames, cookies off) just gets nothing back.
let enabled = true, prefix = 'boxnib:';
export const store = {
  configure(o) {
    if (o.storage !== undefined) enabled = o.storage !== false;
    if (o.storageKey) prefix = String(o.storageKey) + ':';
  },
  get enabled() { return enabled; },
  get(k) { if (!enabled) return null; try { return localStorage.getItem(prefix + k); } catch (e) { return null; } },
  set(k, v) { if (!enabled) return false; try { localStorage.setItem(prefix + k, v); return true; } catch (e) { return false; } },
  remove(k) { try { localStorage.removeItem(prefix + k); } catch (e) { /* blocked: nothing to remove */ } }
};

// Text with {name} and {n} filled in.
export function fill(s, vars) {
  return String(s).replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
}
