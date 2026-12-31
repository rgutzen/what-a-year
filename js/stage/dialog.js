// stage/dialog.js — the System dialog on the TV: a fake operating-system window, deliberately in
// the real system font (DESIGN §4.1). It is the ghost of 2026 (SPECS §G); its title bar carries
// the ghost's phase (STORY §4.5.1):
//
//   state 'system'  title "System"                      phases unnamed (#1–6); flickers in H5a
//   state 'ghost'   title "2026"                        revealed (#7) and bargaining (#8–13)
//   state 'hung'    title "2026 (not responding)"       letting go (00:00): a fogged, frozen window
//
// The state follows from the title unless spec.state names it. Item 3a (js/ghost.js) drives it.
//
// stage.dialog(spec) → handle
//   spec:   {title, text, buttons, tilt, footer, seconds, state, place, autoClose, closeOnShow, phone}
//           place: omitted (the stage chooses, v2) | 'center' | {top, left|right}; seed: any value; seconds: a thin countdown bar;
//           autoClose: ms until it closes itself; closeOnShow: close when the next slide shows.
//   handle: {el, clicked: Promise<index|null>, close(), update(patch), flicker(title, ms), line(text),
//            countdown(seconds), closed: bool, where: {slot, x, y}, tilt, relayout()}
//
// Placement (v2): title "System" stacks in the top-right corner. Any other title (the ghost) takes
// a seeded free slot (corners, edges, off-centre) that covers neither the slide's main text
// (opts.avoid() → rects) nor another open dialog; when a new slide puts its text under a dialog,
// relayout() moves the dialog.

import { esc } from './sigil.js';

const tx = s => esc(s).replace(/\n/g, '<br>');
export const stateOf = (title, state) => state || (/not responding/i.test(title || '') ? 'hung' : /^\s*system\s*$/i.test(title || '') ? 'system' : 'ghost');
// The icon left of the text (6a, Windows 95 look): 'error' (red disc, white X), 'warn' (yellow triangle)
// or 'info' (blue i). Keywords first, then a hash of the text, so the same dialog always gets the same icon.
export function iconOf(title = '', text = '') {
  const t = `${title} ${text}`;
  if (/not found|error|fail|cannot|can't|denied|illegal|corrupt|crash|lost|stopped|not responding|exorcis/i.test(t)) return 'error';
  if (/warning|sure|undo|delete|restart|again|overwrite|really|\?/i.test(t)) return 'warn';
  if (/updated|noted|saved|done|complete|introduce|hello|remember/i.test(t)) return 'info';
  const k = [...String(text)].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  return ['info', 'warn', 'error'][k % 3];
}
const LAND = 'cubic-bezier(0.05, 0.7, 0.1, 1)', EXIT = 'cubic-bezier(0.3, 0, 1, 1)';

export function createDialogs(layer, { getW = () => 0, defaultTitle = () => 'System', reduced = false, seq = () => 0, avoid = () => [] } = {}) {
  const open = new Set();
  let n = 0;
  const W = 1280, H = 720, TOP = 64, BOTTOM = 42, M = 14;   // the label row above, the progress bar below
  const hit = (a, b) => a.x < b.x + b.w + M && b.x < a.x + a.w + M && a.y < b.y + b.h + M && b.y < a.y + a.h + M;
  const area = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + M) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + M);
  const boxOf = h => h._box;
  const others = self => [...open].filter(h => h !== self && !h.closed && h._box).map(boxOf);
  const hashOf = str => [...String(str)].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const rand = seed => () => ((seed = (Math.imul(seed ^ (seed >>> 15), 2246822507) + 1013904223) >>> 0) / 2 ** 32);

  // Where the ghost may appear (v2, user note): corners, edges, off-centre. Each slot is a top-left
  // corner for a dialog of width w and height hh, in the 1280×720 stage.
  function slots(w, hh, r) {
    const L = 40, R = W - w - 40, B = H - hh - BOTTOM, mid = (H - hh) / 2, j = k => (r() - .5) * k;
    return [
      ['top-left', L + j(30), TOP + 6 + j(16)], ['top-right', R + j(30), TOP + 6 + j(16)],
      ['bottom-left', L + j(30), B + j(10)], ['bottom-right', R + j(30), B + j(10)],
      ['left-edge', 18 + j(16), mid + j(140)], ['right-edge', W - w - 18 + j(16), mid + j(140)],
      ['top-edge', (W - w) / 2 + j(420), TOP + j(10)], ['bottom-edge', (W - w) / 2 + j(420), B],
      ['off-centre', 120 + r() * (W - w - 240), TOP + 30 + r() * Math.max(0, B - TOP - 60)],
      ['off-centre', 120 + r() * (W - w - 240), TOP + 30 + r() * Math.max(0, B - TOP - 60)],
    ].map(([slot, x, y]) => ({ slot, x: Math.round(Math.max(8, Math.min(W - w - 8, x))), y: Math.round(Math.max(TOP - 20, Math.min(H - hh - 30, y))), w, h: hh }));
  }

  // The stage chooses the place (SPECS §5 contract). "System" keeps the top-right corner and stacks
  // down, then leftwards. The ghost (any other title) goes to a seeded free slot that covers neither
  // the slide's main text nor another open dialog. 'center' and {top, left|right} stay explicit.
  function place(el, spec, h) {
    const p = spec.place;
    el.style.left = el.style.top = el.style.right = el.style.translate = '';
    if (p === 'center') { el.style.left = '50%'; el.style.top = '50%'; el.style.translate = '-50% -50%'; h.auto = false; h.where = { slot: 'center' }; return; }
    if (p && typeof p === 'object') {
      if (p.top != null) el.style.top = p.top + 'px';
      if (p.left != null) el.style.left = p.left + 'px'; else el.style.right = (p.right ?? 60) + 'px';
      h.auto = false; h.where = { slot: 'fixed' };
      return;
    }
    // A tilted window needs the room of its rotated bounding box (it turns about its centre).
    const w0 = el.offsetWidth || 470, h0 = el.offsetHeight || 180, t = Math.abs(h.tilt || 0) * Math.PI / 180;
    const w = Math.ceil(w0 * Math.cos(t) + h0 * Math.sin(t)), hh = Math.ceil(w0 * Math.sin(t) + h0 * Math.cos(t)), ox = (w - w0) / 2, oy = (hh - h0) / 2;
    const taken = others(h);
    let box;
    if (h.state() === 'system') {
      for (let col = 0; col < 3 && !box; col++) {
        const x = W - 60 - w - col * (w + 30);
        let y = 70;
        for (let k = 0; k < 8 && !box; k++) {
          const b = { x, y, w, h: hh }, clash = taken.find(t => hit(b, t));
          if (!clash) box = { ...b, slot: col ? 'system-stack' : 'top-right' };
          else y = clash.y + clash.h + 16;
          if (y + hh > H - BOTTOM) break;
        }
      }
      box ||= { x: W - 60 - w, y: 70, w, h: hh, slot: 'top-right' };
    } else {
      const r = rand(h.seed), cands = slots(w, hh, r), grid = [];
      for (let i = cands.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [cands[i], cands[k]] = [cands[k], cands[i]]; }
      // then any free spot on a 24 px grid, in seeded order: a crowded slide still finds room if there is any
      for (let y = TOP - 16; y + hh <= H - BOTTOM + 8; y += 24) for (let x = 12; x + w <= W - 12; x += 24) grid.push({ slot: 'free', x, y, w, h: hh });
      for (let i = grid.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [grid[i], grid[k]] = [grid[k], grid[i]]; }
      cands.push(...grid);
      const keep = (avoid() || []).filter(Boolean), cost = b => keep.reduce((a, t) => a + area(b, t) * (t.soft ? 1 : 8), 0) + taken.reduce((a, t) => a + area(b, t) * 3, 0)
        + taken.reduce((a, t) => a + (Math.abs(b.y - t.y) < 44 && hit(b, t) ? 4000 : 0), 0);   // if windows must overlap, keep each title bar visible
      box = cands.find(b => cost(b) === 0) || cands.reduce((a, b) => cost(b) < cost(a) ? b : a);
    }
    el.style.left = Math.round(box.x + ox) + 'px'; el.style.top = Math.round(box.y + oy) + 'px';
    h._box = box; h.auto = true; h.where = { slot: box.slot, x: box.x, y: box.y };
  }

  function dialog(spec = {}) {
    const id = ++n;
    let cur = { title: spec.title ?? defaultTitle(), text: spec.text ?? '', buttons: spec.buttons ?? ['OK'], footer: spec.footer ?? '', state: spec.state };
    const el = document.createElement('div');
    el.className = 'sysdlg'; el.dataset.id = id; el.setAttribute('role', 'dialog');
    const seed = (spec.seed != null ? hashOf(spec.seed) : hashOf(`${id}|${cur.title}|${cur.text}`)) || 1;
    const r0 = rand(seed ^ 0x9e3779b9);
    // System: the old gentle tilt. The ghost: tilt grows with w (1.5–2.3° at w = 0, 7–7.8° at w = 1); sign and jitter seeded.
    const sys = stateOf(cur.title, cur.state) === 'system';
    const tilt = spec.tilt ?? (sys ? (id % 2 ? 1 : -1) * (1.5 + 2 * getW()) : (r0() < .5 ? -1 : 1) * (1.5 + 5.5 * getW() + .8 * r0()));
    el.style.setProperty('--tilt', tilt.toFixed(2) + 'deg');
    let resolve; const clicked = new Promise(r => { resolve = r; });
    const h = {
      id, el, clicked, closed: false, seed, tilt, auto: false, where: null,
      state: () => stateOf(cur.title, cur.state),
      // Find a new place if the slide changed under this dialog and its main text now sits beneath it.
      relayout(force = false) {
        if (h.closed || !h.auto || h.state() === 'system' || !h._box) return false;
        const keep = (avoid() || []).filter(t => t && !t.soft);
        if (!force && !keep.some(t => hit(h._box, t))) return false;
        const from = h._box; h.seed = (h.seed * 31 + 7) >>> 0; place(el, spec, h);
        if (!reduced && (from.x !== h._box.x || from.y !== h._box.y)) el.animate([{ translate: `${from.x - h._box.x}px ${from.y - h._box.y}px` }, { translate: '0 0' }], { duration: 900, easing: LAND });
        return true;
      },
      get spec() { return { ...cur }; },
      close(value = null) {
        if (h.closed) return; h.closed = true; open.delete(h); resolve(value);
        clearTimeout(h._auto);
        if (reduced || !el.isConnected) return el.remove();
        el.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: .96 }], { duration: 350, easing: EXIT, fill: 'forwards' }).finished.then(() => el.remove(), () => el.remove());
      },
      // Change title, text, buttons, footer or state. A new title cross-fades in the bar (200 ms).
      update(patch = {}) {
        const titleChanged = patch.title != null && patch.title !== cur.title;
        cur = { ...cur, ...patch };
        if (titleChanged && patch.state === undefined) cur.state = undefined;   // the new title decides the state
        draw(titleChanged); grow();
      },
      // The title bar shows `title` for `ms`, then returns (H5a: "System" flickers to "2026").
      flicker(title = '2026', ms = 200) {
        const bar = el.querySelector('.bar span'), was = el.dataset.state, text = bar.textContent;
        bar.textContent = title; el.dataset.state = stateOf(title); el.classList.add('flicker');
        setTimeout(() => { if (!h.closed) { bar.textContent = text; el.dataset.state = was; el.classList.remove('flicker'); } }, ms);
      },
      // One more line under the text ("Noted. I'm staying anyway.").
      line(text) {
        const p = document.createElement('div'); p.className = 'extra'; p.innerHTML = tx(text);
        el.querySelector('.lines').append(p); grow();
        if (!reduced) p.animate([{ opacity: 0, translate: '0 -4px' }, { opacity: 1, translate: '0 0' }], { duration: 400, easing: LAND });
      },
      // A thin bar that empties over `seconds` (the 30 s of an offer). Linear: it is a clock.
      countdown(seconds) {
        let bar = el.querySelector('.countdown');
        if (!bar) { bar = document.createElement('div'); bar.className = 'countdown'; bar.innerHTML = '<i></i>'; el.append(bar); }
        const i = bar.firstChild; i.getAnimations().forEach(a => a.cancel());
        i.animate([{ scale: '1 1' }, { scale: '0 1' }], { duration: seconds * 1000, easing: 'linear', fill: 'forwards' });
      },
    };
    function grow() { if (h._box) h._box.h = el.offsetHeight || h._box.h; }
    function draw(titleChanged) {
      el.dataset.state = stateOf(cur.title, cur.state);
      const prevLines = el.querySelectorAll('.lines .extra');
      el.dataset.icon = cur.icon || spec.icon || iconOf(cur.title, cur.text);
      el.innerHTML = `<div class="bar"><span>${esc(cur.title)}</span><i aria-hidden="true"></i></div>`
        + `<div class="lines"><i class="ico" aria-hidden="true"></i>${cur.text ? `<div class="txt">${tx(cur.text)}</div>` : ''}</div>`
        + `<div class="row">${(cur.buttons || []).map((b, i) => `<button type="button" data-i="${i}" tabindex="-1">${esc(b)}</button>`).join('')}</div>`
        + (cur.footer ? `<div class="foot">${tx(cur.footer)}</div>` : '');
      prevLines.forEach(p => el.querySelector('.lines').append(p));
      if (titleChanged && !reduced) el.querySelector('.bar span').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
    }
    el.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) h.close(+b.dataset.i); });
    draw(false);
    el.style.visibility = 'hidden'; layer.append(el);   // measured in the layer, then placed
    place(el, spec, h); el.style.visibility = '';
    // Appearing (6a): a short pop, then a tiny shake, like an error that wants attention. No flash.
    if (!reduced) { const R = `rotate(${tilt}deg)`; el.animate([
      { opacity: 0, transform: `${R} scale(.88)` }, { opacity: 1, transform: `${R} scale(1.03)`, offset: .3 }, { transform: `${R} scale(1)`, offset: .42 },
      { transform: `${R} translateX(-5px)`, offset: .56 }, { transform: `${R} translateX(5px)`, offset: .7 }, { transform: `${R} translateX(-3px)`, offset: .84 }, { transform: R }],
      { duration: 620, easing: 'ease-out' }); }
    if (spec.seconds) h.countdown(spec.seconds);
    if (spec.autoClose) h._auto = setTimeout(() => h.close(null), spec.autoClose);
    h.closeOnShow = !!spec.closeOnShow; h.seq = seq();
    open.add(h);
    return h;
  }

  return {
    dialog,
    open: () => [...open],
    relayout: () => [...open].filter(h => h.relayout()).length,
    closeAll() { [...open].forEach(h => h.close(null)); },
    // A slide shows: close the closeOnShow dialogs opened before that show() was called.
    onShow(showSeq = Infinity) { [...open].filter(h => h.closeOnShow && h.seq < showSeq).forEach(h => h.close(null)); },
  };
}
