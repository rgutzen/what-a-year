// stage/wheel.js — the year wheel (twelve moons, planetary orbits, truth glyphs) and the plasma
// field, ported from mockup/engine.js. The orbits and the plasma are driven from JS, not CSS, so
// `freeze` and `thaw` can slow the wheel to a stop and restart it without a jump.

import { TAU, INK, letterGlyph } from './sigil.js';

const f = x => +(+x).toFixed(2);
const ORBITS = [[200, 47, INK.bone, .35], [270, 83, INK.magenta, .3], [330, 131, INK.teal, .3], [400, 211, INK.earth, .45]];
export const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// The glyph for the i-th truth of the evening: derived from the truth's text when known.
function truthGlyph(i, text) {
  const ch = text ? (text.toUpperCase().replace(/[^A-Z]/g, '')[0] || 'A') : String.fromCharCode(65 + (i * 5) % 26);
  return letterGlyph(ch);
}

export function wheelSVG({ lit = 0, truths = [] } = {}) {
  const C = 500;
  let s = `<svg class="wheel" viewBox="0 0 1000 1000" aria-hidden="true"><g class="wheel-turn">`;
  for (const [r, , col, op] of ORBITS) {
    s += `<g class="orbit"><circle cx="${C}" cy="${C}" r="${r}" fill="none" stroke="${col}" stroke-opacity="${op}" stroke-width="1.2" stroke-dasharray="${r % 3 ? '2 10' : '30 8 4 8'}"/>`
      + `<circle cx="${C + r}" cy="${C}" r="${f(6 + r / 80)}" fill="${col}" opacity=".85"/></g>`;
  }
  s += `<g class="moons">`;
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * TAU - Math.PI / 2, x = C + Math.cos(a) * 455, y = C + Math.sin(a) * 455, on = i < lit;
    s += `<g opacity="${on ? 1 : .45}"><circle cx="${f(x)}" cy="${f(y)}" r="16" fill="${on ? INK.ochre : 'none'}" stroke="${INK.ochre}" stroke-width="2"/>`
      + (on ? `<circle cx="${f(x + 16 - (i % 6) * 6)}" cy="${f(y)}" r="14" fill="#120b1f"/>` : '') + `</g>`;
  }
  s += `</g>`;
  // Truth glyphs: one per decree of the room, between the moons; past twelve, on an outer rim.
  truths.forEach((t, i) => {
    const R = i < 12 ? 455 : 492, a = ((i % 12) + .5) / 12 * TAU - Math.PI / 2, x = C + Math.cos(a) * R, y = C + Math.sin(a) * R;
    const g = truthGlyph(i, t);
    s += `<g class="truth" stroke="${INK.teal}" stroke-width="3" stroke-linecap="round" fill="none"><line x1="${f(x)}" y1="${f(y - 14)}" x2="${f(x)}" y2="${f(y + 14 - g.len * 3)}"/>`
      + (g.bar ? `<line x1="${f(x - 9)}" y1="${f(y)}" x2="${f(x + 9)}" y2="${f(y)}"/>` : '') + (g.dot ? `<circle cx="${f(x)}" cy="${f(y + 20)}" r="3" fill="${INK.teal}"/>` : '')
      + (g.twin ? `<line x1="${f(x + 6)}" y1="${f(y - 10)}" x2="${f(x + 6)}" y2="${f(y - 2)}"/>` : '') + `</g>`;
  });
  return s + `</g><circle class="breath" cx="${C}" cy="${C}" r="150" fill="none" stroke="${INK.bone}" stroke-width=".8"/></svg>`;
}

// The wheel in its box. getW() reads the current weirdness level.
export function createWheel(box, getW) {
  const phase = [0, 0, 0, 0];
  let key = '', moonRot = 0, rate = 1, section = 0, last = performance.now(), run = true;
  const state = { lit: 0, truths: [] };
  function build() {
    const k = state.lit + '/' + state.truths.join('|');
    if (k === key) return;
    key = k; box.innerHTML = wheelSVG(state);
    const m = box.querySelector('.moons'); m.style.transition = 'none'; m.style.transform = `rotate(${moonRot}deg)`;
    const t = box.querySelector('.wheel-turn'); t.style.transition = 'none'; t.style.transform = `rotate(${section * 90}deg)`;
    box.getBoundingClientRect(); m.style.transition = ''; t.style.transition = '';
  }
  (function spin(t) {
    if (!run) return;
    const dt = Math.min(0.1, (t - last) / 1000); last = t;
    if (!REDUCED) box.querySelectorAll('.orbit').forEach((g, k) => {
      phase[k] += dt * 360 / ORBITS[k][1] * (1 + 3 * getW()) * rate * (k % 2 ? -1 : 1);
      g.style.transform = `rotate(${f(phase[k])}deg)`;
    });
    requestAnimationFrame(spin);
  })(last);
  return {
    set({ lit, truths, section: sec } = {}) {
      if (lit != null) state.lit = Math.max(0, Math.min(12, Math.round(lit)));
      if (truths) state.truths = truths.slice(0, 24);
      build();
      if (sec != null && sec !== section) {   // a quarter turn per section (DESIGN §4.7); The Beginning completes it
        section = sec; const t = box.querySelector('.wheel-turn'); if (t) t.style.transform = `rotate(${section * 90}deg)`;
      }
    },
    turnMoons(deg = 24) { moonRot += deg; const m = box.querySelector('.moons'); if (m) m.style.transform = `rotate(${moonRot}deg)`; },
    get rate() { return rate; },
    set rate(v) { rate = v; },
    // Smoothstep ramp of the orbit rate: freeze (→ 0) and thaw (→ 1).
    ramp(from, to, ms) {
      const t0 = performance.now();
      return new Promise(res => (function step(t) {
        const u = Math.min(1, (t - t0) / ms); rate = from + (to - from) * u * u * (3 - 2 * u);
        u < 1 ? requestAnimationFrame(step) : res();
      })(t0));
    },
    state: () => ({ ...state, moonRot, section, rate }),
    destroy() { run = false; },
  };
}

// One low-resolution sine field (96×54). w widens the palette from night tones to the neon
// accents and speeds the drift (0.05 + 0.25 w phase/s: colour changes over seconds, never frames).
// Below w = 0.2 nothing visible moves fast; with reduced motion it draws one frame.
export function plasma(canvas, getW) {
  const g = canvas.getContext('2d'), W = canvas.width, H = canvas.height, img = g.createImageData(W, H);
  const CALM = [[18, 11, 31], [42, 23, 64], [60, 24, 40], [18, 11, 31]];
  const WILD = [[18, 11, 31], [184, 67, 47], [217, 164, 65], [255, 63, 164], [45, 226, 196], [42, 23, 64], [18, 11, 31]];
  const lerp = (a, b, t) => a + (b - a) * t;
  const col = (pal, t) => { t = ((t % 1) + 1) % 1 * (pal.length - 1); const i = Math.floor(t), u = t - i; return [0, 1, 2].map(k => lerp(pal[i][k], pal[i + 1][k], u)); };
  let run = true, phase = 0, last = performance.now(), frames = 0;
  (function frame(now) {
    if (!run) return;
    const w = getW(); phase += Math.min(0.1, (now - last) / 1000) * (0.05 + 0.25 * w); last = now;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = Math.sin(x / 9 + phase) + Math.sin(y / 7 - phase * 1.3) + Math.sin((x + y) / 13 + phase * .7) + Math.sin(Math.hypot(x - W / 2, y - H / 2) / 6 - phase * 2);
      const t = v / 8 + phase / 6, a = col(CALM, t), b = col(WILD, t), k = (y * W + x) * 4;
      img.data[k] = lerp(a[0], b[0], w); img.data[k + 1] = lerp(a[1], b[1], w); img.data[k + 2] = lerp(a[2], b[2], w); img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0); frames++;
    if (!REDUCED) requestAnimationFrame(frame);
  })(last);
  return { stop: () => { run = false; }, frames: () => frames };
}
