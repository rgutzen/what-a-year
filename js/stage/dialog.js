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
//           place: 'corner' (default) | 'center' | {top, left|right}; seconds: a thin countdown bar;
//           autoClose: ms until it closes itself; closeOnShow: close when the next slide shows.
//   handle: {el, clicked: Promise<index|null>, close(), update(patch), flicker(title, ms), line(text),
//            countdown(seconds), closed: bool}

import { esc } from './sigil.js';

const tx = s => esc(s).replace(/\n/g, '<br>');
export const stateOf = (title, state) => state || (/not responding/i.test(title || '') ? 'hung' : /^\s*system\s*$/i.test(title || '') ? 'system' : 'ghost');
const LAND = 'cubic-bezier(0.05, 0.7, 0.1, 1)', EXIT = 'cubic-bezier(0.3, 0, 1, 1)';

export function createDialogs(layer, { getW = () => 0, defaultTitle = () => 'System', reduced = false, seq = () => 0 } = {}) {
  const open = new Set();
  let n = 0;

  function place(el, spec) {
    const p = spec.place || 'corner', k = [...open].filter(h => !h.closed).length;
    if (p === 'center') { el.style.left = '50%'; el.style.top = '50%'; el.style.translate = '-50% -50%'; return; }
    if (typeof p === 'object') {
      if (p.top != null) el.style.top = p.top + 'px';
      if (p.left != null) el.style.left = p.left + 'px'; else el.style.right = (p.right ?? 60) + 'px';
      return;
    }
    el.style.top = (70 + k * 34) + 'px'; el.style.right = (60 + k * 46) + 'px';   // later dialogs step down-left
  }

  function dialog(spec = {}) {
    const id = ++n;
    let cur = { title: spec.title ?? defaultTitle(), text: spec.text ?? '', buttons: spec.buttons ?? ['OK'], footer: spec.footer ?? '', state: spec.state };
    const el = document.createElement('div');
    el.className = 'sysdlg'; el.dataset.id = id; el.setAttribute('role', 'dialog');
    const tilt = spec.tilt ?? ((id % 2 ? 1 : -1) * (1.5 + 2 * getW()));
    el.style.setProperty('--tilt', tilt + 'deg');
    place(el, spec);
    let resolve; const clicked = new Promise(r => { resolve = r; });
    const h = {
      id, el, clicked, closed: false,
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
        draw(titleChanged);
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
        el.querySelector('.lines').append(p);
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
    function draw(titleChanged) {
      el.dataset.state = stateOf(cur.title, cur.state);
      const prevLines = el.querySelectorAll('.lines .extra');
      el.innerHTML = `<div class="bar"><span>${esc(cur.title)}</span><i aria-hidden="true"></i></div>`
        + `<div class="lines">${cur.text ? `<div class="txt">${tx(cur.text)}</div>` : ''}</div>`
        + `<div class="row">${(cur.buttons || []).map((b, i) => `<button type="button" data-i="${i}" tabindex="-1">${esc(b)}</button>`).join('')}</div>`
        + (cur.footer ? `<div class="foot">${tx(cur.footer)}</div>` : '');
      prevLines.forEach(p => el.querySelector('.lines').append(p));
      if (titleChanged && !reduced) el.querySelector('.bar span').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
    }
    el.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) h.close(+b.dataset.i); });
    draw(false);
    layer.append(el);
    if (!reduced) el.animate([{ opacity: 0, transform: `rotate(${tilt}deg) translateY(-12px) scale(.96)` }, { opacity: 1, transform: `rotate(${tilt}deg)` }], { duration: 600, easing: LAND });
    if (spec.seconds) h.countdown(spec.seconds);
    if (spec.autoClose) h._auto = setTimeout(() => h.close(null), spec.autoClose);
    h.closeOnShow = !!spec.closeOnShow; h.seq = seq();
    open.add(h);
    return h;
  }

  return {
    dialog,
    open: () => [...open],
    closeAll() { [...open].forEach(h => h.close(null)); },
    // A slide shows: close the closeOnShow dialogs opened before that show() was called.
    onShow(showSeq = Infinity) { [...open].filter(h => h.closeOnShow && h.seq < showSeq).forEach(h => h.close(null)); },
  };
}
