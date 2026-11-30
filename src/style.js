/* The robot's styles. They live inside the robot's shadow root, so nothing here can reach the page and
 * the page's own CSS can't reach in. They are attached with a constructed stylesheet
 * (adoptedStyleSheets), which a strict Content-Security-Policy allows without 'unsafe-inline'. Old
 * browsers without it get a <style> element instead (pass the page's CSP nonce as the `nonce` option). */

export const CSS = `
:host{all:initial}
.bwb-layer{all:initial;position:absolute;inset:0;display:block;pointer-events:none;overflow:hidden;font:600 10px/1 var(--bwb-font);letter-spacing:.06em;text-transform:uppercase;-webkit-user-select:none;user-select:none;transition:opacity .25s;-webkit-tap-highlight-color:transparent}
.bwb-layer canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.bwb-tags{position:absolute;left:0;top:0;display:flex;flex-direction:column;gap:3px;align-items:flex-start;will-change:transform}
.bwb-row{display:flex;gap:3px}
.bwb-row[hidden]{display:none}
.bwb-think .bwb-t{background:linear-gradient(90deg,color-mix(in srgb,var(--bwb-accent) 30%,var(--bwb-paper)) var(--p),var(--bwb-paper) var(--p))}
.bwb-think .bwb-t.on{box-shadow:inset 0 0 0 1.5px var(--bwb-accent)}
.bwb-t{background:var(--bwb-ink);color:var(--bwb-paper);padding:3px 6px;border-radius:var(--bwb-r);white-space:nowrap;margin:0}
.bwb-t.k{background:var(--bwb-paper);color:var(--bwb-ink);box-shadow:inset 0 0 0 1px var(--bwb-ink)}
.bwb-t.a{background:var(--bwb-accent)}
.bwb-x{pointer-events:auto;cursor:pointer;border:0;margin:0;font:inherit;background:var(--bwb-paper);color:var(--bwb-ink);box-shadow:inset 0 0 0 1px var(--bwb-ink);border-radius:var(--bwb-r);padding:3px 6px}
.bwb-mind{pointer-events:auto;cursor:pointer;border:0;font:inherit;letter-spacing:inherit;text-transform:inherit}
.bwb-x:focus-visible,.bwb-show:focus-visible,.bwb-hit:focus-visible,.bwb-mind:focus-visible{outline:2px solid var(--bwb-accent);outline-offset:2px}
.bwb-plain .bwb-row:first-child>:not(.bwb-x),.bwb-plain .bwb-row:not(:first-child){display:none}
.bwb-bubble{position:absolute;left:0;top:0;max-width:220px;padding:8px 11px;background:var(--bwb-paper);color:var(--bwb-ink);border:1.5px solid var(--bwb-ink);border-radius:var(--bwb-br);font:500 13px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;letter-spacing:0;text-transform:none;opacity:0;transition:opacity .15s;will-change:transform}
.bwb-bubble.on{opacity:1}
.bwb-bubble::after{content:"";position:absolute;left:var(--tail,24px);bottom:-7px;width:10px;height:10px;background:var(--bwb-paper);border-right:1.5px solid var(--bwb-ink);border-bottom:1.5px solid var(--bwb-ink);transform:rotate(45deg)}
.bwb-look{position:absolute;left:0;top:0;opacity:0;will-change:transform}
.bwb-look.on{opacity:1}
.bwb-hit{position:absolute;left:0;top:0;pointer-events:auto;cursor:grab;background:none;border:0;margin:0;padding:0;touch-action:none}
.bwb-hit:active{cursor:grabbing}
.bwb-layer.bwb-sm{font-size:9px}
.bwb-sm .bwb-t,.bwb-sm .bwb-x{padding:2px 5px}
.bwb-sm .bwb-think{display:none}
.bwb-sm .bwb-bubble{max-width:170px;font-size:12px;padding:6px 9px}
.bwb-layer.bwb-sm.bwb-fade{opacity:.3}
.bwb-show{all:initial;position:absolute;right:calc(12px + env(safe-area-inset-right,0px));bottom:calc(12px + env(safe-area-inset-bottom,0px));pointer-events:auto;cursor:pointer;font:600 10px/1 var(--bwb-font);letter-spacing:.06em;text-transform:uppercase;background:var(--bwb-ink);color:var(--bwb-paper);padding:6px 10px;border-radius:var(--bwb-r)}
.bwb-show[hidden]{display:none}
.bwm-pop{position:absolute;left:0;top:0;width:min(280px,calc(100% - 16px));box-sizing:border-box;pointer-events:auto;background:var(--bwb-paper);color:var(--bwb-ink);border:1.5px solid var(--bwb-ink);border-radius:var(--bwb-br);padding:11px 12px 12px;font:500 13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;letter-spacing:0;text-transform:none;box-shadow:0 8px 24px rgba(0,0,0,.14);z-index:2;-webkit-user-select:text;user-select:text}
.bwm-pop b{font-weight:650}
.bwm-pop p{margin:0 0 10px}
.bwm-pop .r{display:flex;gap:6px;flex-wrap:wrap}
.bwm-pop button{font:600 11px/1 var(--bwb-font);letter-spacing:.06em;text-transform:uppercase;border:0;margin:0;border-radius:var(--bwb-r);padding:8px 11px;cursor:pointer;background:var(--bwb-paper);color:var(--bwb-ink);box-shadow:inset 0 0 0 1px var(--bwb-ink)}
.bwm-pop button.go{background:var(--bwb-ink);color:var(--bwb-paper);box-shadow:none}
.bwm-pop button:focus-visible{outline:2px solid var(--bwb-accent);outline-offset:2px}
@media print{.bwb-layer,.bwb-show{display:none!important}}
`;

let sheet = null;
export function adopt(root, nonce) {
  try {
    if ('adoptedStyleSheets' in root && typeof CSSStyleSheet === 'function' && 'replaceSync' in CSSStyleSheet.prototype) {
      if (!sheet) { sheet = new CSSStyleSheet(); sheet.replaceSync(CSS); }
      root.adoptedStyleSheets = [sheet];
      return;
    }
  } catch (e) { /* fall through to a <style> element */ }
  const s = document.createElement('style');
  if (nonce) s.nonce = nonce;
  s.textContent = CSS;
  root.appendChild(s);
}
