// sigil.js — the sigil morph and its SVG, ported from mockup/engine.js (DESIGN §4.2).
// A helper module for inputs/join.js, not an input kind (play.js never loads it by name).
// The data format is the one the TV reads: {name, ink, shapes}, shapes in unit coordinates
// (-1..1, centre 0,0): {t:'line', p:[[x,y],…]} or {t:'circle', c:[x,y], r}.
// js/stage/** (item 2f) carries its own port of the same functions; keep the two formats equal.

export const TAU = Math.PI * 2;
export const INK = { ochre: '#d9a441', earth: '#b8432f', bone: '#efe4cf', teal: '#2de2c4', magenta: '#ff3fa4' };
export const INKS = Object.values(INK);

export function rng(seed) {
  let s = [...String(seed)].reduce((a, c) => (Math.imul(a ^ c.charCodeAt(0), 16777619)) >>> 0, 2166136261);
  const next = () => ((s = (Math.imul(s ^ (s >>> 15), 2246822507) + 1013904223) >>> 0) / 2 ** 32);
  for (let i = 0; i < 4; i++) next();
  return next;
}

// Spare's method: drop vowels and repeated letters. The rest become glyphs on the ring.
export function nameLetters(name) {
  const out = [];
  for (const ch of (name || '').toUpperCase().normalize('NFD').replace(/[^A-Z]/g, '')) if (!'AEIOU'.includes(ch) && !out.includes(ch)) out.push(ch);
  return out.length ? out : [((name || 'X').toUpperCase().normalize('NFD').replace(/[^A-Z]/g, '') || 'X')[0]];
}

// An invented 26-glyph alphabet from bits of each letter's code; it resembles no real script.
export function letterGlyph(ch) {
  const k = (ch.charCodeAt(0) - 65) * 7 + 3;
  return { len: 1 + (k & 3), dot: !!(k & 4), bar: !!(k & 8), twin: !!(k & 16) };
}

// Ramer–Douglas–Peucker: keep only the points that carry the stroke's shape.
export function simplify(pts, eps) {
  if (pts.length < 3) return pts.slice();
  const a = pts[0], b = pts[pts.length - 1];
  let best = 0, bi = 0;
  for (let i = 1; i < pts.length - 1; i++) { const d = segDist(pts[i], a, b); if (d > best) { best = d; bi = i; } }
  if (best <= eps) return [a, b];
  return simplify(pts.slice(0, bi + 1), eps).slice(0, -1).concat(simplify(pts.slice(bi), eps));
}
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1e-9;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

// m = 0 is the raw stroke, m = 1 fully sigil-like: loops become circles; other strokes lose
// their wobble and their segment angles snap to multiples of 30 degrees.
export function morphStroke(raw, m) {
  if (raw.length < 2) return null;
  let len = 0; for (let i = 1; i < raw.length; i++) len += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]);
  const last = raw[raw.length - 1];
  const closed = Math.hypot(raw[0][0] - last[0], raw[0][1] - last[1]) < 0.18 && len > 0.6;
  if (closed && m > 0.5) {
    const c = [0, 1].map(k => raw.reduce((s, p) => s + p[k], 0) / raw.length);
    const r = raw.reduce((s, p) => s + Math.hypot(p[0] - c[0], p[1] - c[1]), 0) / raw.length;
    return { t: 'circle', c, r };
  }
  const simp = simplify(raw, 0.02 + 0.07 * m);
  if (simp.length < 2) return null;
  const step = Math.PI / 6, out = [simp[0]];
  for (let i = 1; i < simp.length; i++) {
    const [px, py] = out[out.length - 1], dx = simp[i][0] - simp[i - 1][0], dy = simp[i][1] - simp[i - 1][1];
    const a = Math.atan2(dy, dx), l = Math.hypot(dx, dy), sa = Math.round(a / step) * step;
    const fa = a + (sa - a) * m;
    out.push([px + Math.cos(fa) * l, py + Math.sin(fa) * l]);
  }
  return { t: 'line', p: out };
}

// Fit all shapes into the inner disc (radius 0.62), blended by m: the drawing drifts to the centre.
export function fitShapes(shapes, m) {
  const xs = [], ys = [];
  for (const s of shapes) {
    if (s.t === 'circle') { xs.push(s.c[0] - s.r, s.c[0] + s.r); ys.push(s.c[1] - s.r, s.c[1] + s.r); }
    else for (const [x, y] of s.p) { xs.push(x); ys.push(y); }
  }
  if (!xs.length) return shapes;
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const half = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 || 1;
  const k = 1 + (0.62 / half - 1) * m, ox = -cx * m, oy = -cy * m;
  const T = ([x, y]) => [(x + ox) * k, (y + oy) * k];
  return shapes.map(s => s.t === 'circle' ? { t: 'circle', c: T(s.c), r: s.r * k } : { t: 'line', p: s.p.map(T) });
}

// A sigil for a player who skips drawing: generated from a seed with the same vocabulary.
export function genSigil(seed, name) {
  const r = rng(seed), shapes = [], pick = new Set();
  while (pick.size < 2 + Math.floor(r() * 2)) { const i = Math.floor(r() * 7); pick.add(i > 4 ? (i === 5 ? 3 : 0) : i); }
  for (const i of pick) {
    if (i === 0) { const n = 3 + Math.floor(r() * 4), o = r() * TAU; for (let j = 0; j < n; j++) { const a = o + j / n * TAU; shapes.push({ t: 'circle', c: [Math.cos(a) * .4, Math.sin(a) * .4], r: .06 }); } }
    if (i === 1) { const p = []; for (let t = 0; t < 12; t += .35) p.push([Math.cos(t) * t * .05, Math.sin(t) * t * .05]); shapes.push({ t: 'line', p }); }
    if (i === 2) for (let j = 0; j < 2; j++) { const y = -.2 + j * .3; shapes.push({ t: 'line', p: [[-.35, y + .15], [0, y - .1], [.35, y + .15]] }); }
    if (i === 3) { const n = 3 + Math.floor(r() * 4); for (let j = 0; j < n; j++) { const a = j / n * TAU; shapes.push({ t: 'line', p: [[Math.cos(a) * .15, Math.sin(a) * .15], [Math.cos(a) * .5, Math.sin(a) * .5]] }); } }
    if (i === 4) shapes.push({ t: 'circle', c: [0, 0], r: .12 + r() * .15 });
  }
  return { name: name || '', ink: INKS[Math.floor(r() * INKS.length)], shapes };
}

// Rounds coordinates and caps the shape count, so a sigil stays one small message (~0.5–2 KB).
export function compact(sig, maxShapes = 24) {
  const q = x => Math.round(x * 1000) / 1000;
  const shapes = sig.shapes.slice(-maxShapes).map(s => s.t === 'circle'
    ? { t: 'circle', c: s.c.map(q), r: q(s.r) }
    : { t: 'line', p: s.p.map(pt => pt.map(q)) });
  return { name: sig.name, ink: sig.ink, shapes };
}

const f = x => +x.toFixed(2);
export const escapeHTML = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// SVG markup for one sigil in a 200x200 box. opts.ring: the name-glyph ring (default on).
// opts.drawOn: the strokes trace themselves in.
export function sigilSVG(sig, opts = {}) {
  const S = 100, ink = sig.ink || INK.ochre, w = opts.width || 7, P = ([x, y]) => `${f(S + x * S * .78)},${f(S + y * S * .78)}`;
  const anim = opts.drawOn ? ' pathLength="1" class="drawon"' : '';
  let g = '';
  for (const s of sig.shapes || []) {
    if (s.t === 'circle') g += `<circle cx="${f(S + s.c[0] * S * .78)}" cy="${f(S + s.c[1] * S * .78)}" r="${f(Math.max(2, s.r * S * .78))}" fill="none"${anim}/>`;
    else {
      g += `<polyline points="${s.p.map(P).join(' ')}" fill="none"${anim}/>`;
      for (const e of [s.p[0], s.p[s.p.length - 1]]) { const [x, y] = P(e).split(','); g += `<circle cx="${x}" cy="${y}" r="${w * .9}" fill="${ink}" stroke="none"/>`; }
    }
  }
  let ring = '';
  if (opts.ring !== false) {
    ring = `<circle cx="100" cy="100" r="90" fill="none" stroke-width="${w * .7}"/>`;
    const L = nameLetters(sig.name), n = Math.max(L.length, 3);
    L.forEach((ch, i) => {
      const gl = letterGlyph(ch), a = i / n * TAU - Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
      const r0 = 90, r1 = 90 - gl.len * 5;
      ring += `<line x1="${f(100 + c * r0)}" y1="${f(100 + s * r0)}" x2="${f(100 + c * r1)}" y2="${f(100 + s * r1)}" stroke-width="${w * .6}"/>`;
      if (gl.twin) { const b = a + .09; ring += `<line x1="${f(100 + Math.cos(b) * r0)}" y1="${f(100 + Math.sin(b) * r0)}" x2="${f(100 + Math.cos(b) * (r0 - 8))}" y2="${f(100 + Math.sin(b) * (r0 - 8))}" stroke-width="${w * .5}"/>`; }
      if (gl.dot) ring += `<circle cx="${f(100 + c * (r1 - 6))}" cy="${f(100 + s * (r1 - 6))}" r="${w * .55}" fill="${ink}" stroke="none"/>`;
      if (gl.bar) ring += `<line x1="${f(100 + c * (r0 - 4) - s * 5)}" y1="${f(100 + s * (r0 - 4) + c * 5)}" x2="${f(100 + c * (r0 - 4) + s * 5)}" y2="${f(100 + s * (r0 - 4) - c * 5)}" stroke-width="${w * .5}"/>`;
    });
    ring = `<g class="sigil-ring">${ring}</g>`;
  }
  return `<svg class="sigil" viewBox="0 0 200 200" aria-label="sigil of ${escapeHTML(sig.name)}"><g stroke="${ink}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${ring}${g}</g></svg>`;
}
