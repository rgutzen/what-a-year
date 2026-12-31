// stage/archetypes.js — the 15 slide templates of DESIGN §4.6 plus the v2 scoreboard,, filled from ARCHITECTURE §8 data.
// Each template is render(data, env) → HTML for a 1280×720 slide. Templates are pure: the same
// data renders the same slide, live or as a frame in the Droste history.
//
// env (built by stage/index.js):
//   env.who(pid, fallbackName)  → {pid, name, sigil}   the stage's sigil registry
//   env.isNew(key)              → true when this keyed element was not on the slide a moment ago
//   env.live                    → false inside the history (no draw-on, no staggered arrivals)
//   env.prophecy                → the prophesied pid (it carries a small orbiting planet)
//   env.thumb(ref)              → HTML of a small, still copy of an earlier slide, or ''
// Optional per template: pin(data, env) → a history ref shown as the first Droste frame.

import { TAU, INK, INKS, esc, sigilSVG, genSigil, cardArt, rng } from './sigil.js';

const CX = 640, CY = 360;
const tx = s => esc(s).replace(/\n/g, '<br>');
const num = v => typeof v === 'number' && Number.isFinite(v);
// position on the year wheel for a day of the year (0..365), at radius R px from the centre
export const dayXY = (d, R, squash = .74) => { const a = d / 365 * TAU - Math.PI / 2; return [CX + Math.cos(a) * R, CY + Math.sin(a) * R * squash]; };
const fitSize = (s, sizes = [50, 46, 40, 34, 30]) => { const n = String(s || '').length; return n > 240 ? sizes[4] : n > 170 ? sizes[3] : n > 110 ? sizes[2] : n > 60 ? sizes[1] : sizes[0]; };
const label = (d, extra) => { const parts = [...new Set([d.label, d.title, extra].filter(Boolean).map(String))]; return parts.length ? `<div class="label">${esc(parts.join(' · '))}</div>` : ''; };
const mirror = s => s ? `<span class="mirror" aria-hidden="true">${esc([...String(s)].reverse().join(''))}</span>` : '';
const inkOf = (env, pid) => env.who(pid).sigil.ink || INK.ochre;
const days = n => `+${n} ${Math.abs(n) === 1 ? 'day' : 'days'}`;

// One sigil on stage, keyed by pid so live updates can move it instead of redrawing it.
// opts: size, name (show the name under it), cls, ring, key (default pid), delay (ms, arrival)
export function sg(env, pid, x, y, opts = {}) {
  const p = env.who(pid, opts.fallbackName), key = opts.key || ('sg-' + pid);
  const fresh = env.live && env.isNew(key) && opts.arrive !== false;
  const size = opts.size || 64;
  const planet = env.prophecy && pid === env.prophecy ? '<i class="prophecy-planet" aria-hidden="true"><b></b></i>' : '';
  const delay = fresh && opts.delay ? `animation-delay:${opts.delay}ms;` : '';
  return `<div class="sg ${opts.cls || ''}${fresh ? ' arrive' : ''}" data-key="${esc(key)}" data-pid="${esc(pid)}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;width:${size}px;height:${size}px;${delay}">`
    + sigilSVG(p.sigil, { width: opts.width || 8, ring: opts.ring, drawOn: fresh && opts.drawOn !== false })
    + planet + (opts.caption ?? (opts.name ? `<small>${esc(p.name)}</small>` : '')) + `</div>`;
}

// The round number inside a planetary ring.
function roundGlyph(n) {
  const len = String(n).length, fs = len > 2 ? 60 : len > 1 ? 74 : 88;
  return `<svg viewBox="0 0 200 200"><g fill="none" stroke-linecap="round"><circle cx="100" cy="100" r="92" stroke="${INK.ochre}" stroke-width="3" stroke-dasharray="4 10"/>`
    + `<circle cx="100" cy="100" r="70" stroke="${INK.earth}" stroke-width="9" stroke-opacity=".5" stroke-dasharray="36 12"/>`
    + `<g class="spin30"><circle cx="100" cy="8" r="6" fill="${INK.teal}" stroke="none"/></g>`
    + `<text x="100" y="${100 + fs * .32}" text-anchor="middle" font-family="Palatino, P052, serif" font-weight="700" font-size="${fs}" fill="${INK.bone}" stroke="none">${esc(n)}</text></g></svg>`;
}
const roundNumber = lbl => { const m = String(lbl || '').match(/ROUND\s+([−-]?\d+)/i); return m ? m[1].replace('-', '−') : null; };

// The phase timer: one planet completing one orbit (data.until, ms epoch). The stage ticks it.
function orbitTimer(d) {
  if (!num(d.until)) return '';
  return `<svg class="orbit-timer" data-until="${d.until}" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="none" stroke="${INK.bone}" stroke-opacity=".25" stroke-width="3"/>`
    + `<circle class="trail" cx="50" cy="50" r="40" fill="none" stroke="${INK.ochre}" stroke-opacity=".5" stroke-width="3" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1" transform="rotate(-90 50 50)"/>`
    + `<g class="hand"><circle cx="50" cy="10" r="7" fill="${INK.ochre}"/></g><text x="50" y="57" text-anchor="middle" fill="${INK.bone}" font-size="20" font-family="serif"></text></svg>`;
}

// A year in words, historians' numbering (−46 = 46 BCE; no year 0).
export function fmtValue(v, kind = 'year') {
  if (!num(v)) return String(v ?? '');
  if (kind !== 'year') return String(Math.round(v * 100) / 100);
  const a = Math.abs(v);
  const big = a >= 1e6 ? `${+(a / 1e6).toFixed(a >= 1e7 ? 0 : 1)} million` : a >= 1e4 ? Math.round(a).toLocaleString('en-US') : String(Math.round(a));
  return v < 0 ? `${big} BCE` : big;
}

// ---------- the spiral time axis ----------
// Guesses sit on an Archimedean spiral of three turns. A wide spread (deep time) uses a
// symmetric log of the distance from 2027, so 66 million BCE and 1582 both fit.
function spiralGeometry(values) {
  let lo = Math.min(...values), hi = Math.max(...values);
  if (!(hi - lo > 0)) { lo -= 5; hi += 5; }
  const log = hi - lo > 4000;
  const u = y => log ? Math.sign(y - 2027) * Math.log10(1 + Math.abs(y - 2027)) : y;
  let ulo = u(lo), uhi = u(hi); const pad = (uhi - ulo) * .06; ulo -= pad; uhi += pad;
  const Pu = uu => { const t = (uu - ulo) / (uhi - ulo), th = 1.2 + t * 3 * TAU, r = 30 + th * 21; return [CX + Math.cos(th) * r, 380 + Math.sin(th) * r * .62]; };
  return { P: y => Pu(u(y)), Pu, lo, hi, log, ulo, uhi, u };
}
function spiralTicks(g, kind) {
  let c;
  if (g.log) c = [2026, 1000, 0, -1e4, -1e5, -1e6, -1e7, -1e8, 3000, 1e4, 1e5];
  else { const span = g.hi - g.lo, p = 10 ** Math.floor(Math.log10(span / 3)), step = [1, 2, 5, 10].map(k => k * p).find(s => span / s <= 4) || p * 10; c = []; for (let y = Math.ceil(g.lo / step) * step; y <= g.hi; y += step) c.push(y); }
  return c.filter(y => y >= g.lo && y <= g.hi && !(kind === 'year' && y === 0 && !g.log)).slice(0, 5);
}
function spiral(d, env) {
  const kind = d.format || ((d.guesses || []).some(x => num(x.value) && (x.value > 1000 || x.value < 0)) || (num(d.answer) && (d.answer > 1000 || d.answer < 0)) ? 'year' : 'number');
  const gs = (d.guesses || []).filter(x => num(x.value)), never = (d.guesses || []).length - gs.length;
  const vals = gs.map(x => x.value).concat(num(d.answer) ? [d.answer] : []);
  let svg = '';
  if (vals.length) {
    const g = spiralGeometry(vals);
    let path = ''; for (let k = 0; k <= 300; k++) { const [x, yy] = g.Pu(g.ulo + (g.uhi - g.ulo) * k / 300); path += (path ? 'L' : 'M') + x.toFixed(1) + ',' + yy.toFixed(1); }
    const ticks = spiralTicks(g, kind).map(y => { const [x, yy] = g.P(y); return `<text x="${x.toFixed(1)}" y="${(yy - 14).toFixed(1)}" fill="${INK.bone}" opacity=".6" font-size="16" text-anchor="middle">${esc(fmtValue(y, kind))}</text>`; }).join('');
    const dots = gs.map((x, i) => { const [cx, cy] = g.P(x.value); return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="9" fill="${inkOf(env, x.pid)}"${env.live ? ` class="arr" style="animation-delay:${i * 60}ms"` : ''}/>`; }).join('');
    let ans = '', ansBox = null;
    if (num(d.answer)) {
      const [ax, ay] = g.P(d.answer), right = ax < 1000, lab = (d.approx ? '≈ ' : '') + (d.answerLabel ?? fmtValue(d.answer, kind));
      const aw = String(lab).length * 19 + 8;
      ansBox = { x: Math.min(ax - 26, right ? ax : ax - 30 - aw), y: ay - 28, w: 26 + 30 + aw + (right ? 0 : 26), h: 56 };
      ans = `<g class="${env.live ? 'ans' : ''}" style="animation-delay:${gs.length * 60 + 500}ms"><circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="22" fill="none" stroke="${INK.teal}" stroke-width="3"/>`
        + `<text x="${(ax + (right ? 30 : -30)).toFixed(1)}" y="${(ay + 10).toFixed(1)}" text-anchor="${right ? 'start' : 'end'}" fill="${INK.teal}" font-size="34" font-family="Palatino, P052, serif" font-weight="700" stroke="#120b1f" stroke-width="6" paint-order="stroke" stroke-linejoin="round">${esc(lab)}</text></g>`;
    }
    const labels = guessLabels(g, gs, kind, { ansBox, closest: (d.closest || []).slice(0, 5), never, line: d.line, ticks: spiralTicks(g, kind) });
    svg = `<svg class="spiral" viewBox="0 0 1280 720"><path d="${path}" fill="none" stroke="${INK.ochre}" stroke-width="2" stroke-dasharray="3 7" opacity=".7"/>${ticks}${labels}${dots}${ans}</svg>`;
  }
  const closest = (d.closest || []).slice(0, 5).map((c, i) => `<div${i === 0 ? ' class="first"' : ''}><b>${esc(c.name ?? env.who(c.pid).name)}</b> ${esc(fmtValue(c.value, kind))} · ${days(c.days ?? 0)}</div>`).join('');
  return label(d, 'reveal') + svg
    + (closest || never ? `<div class="closest">${closest}${never ? `<div class="dim never">never ×${never}</div>` : ''}</div>` : '')
    + (d.line ? `<div class="center bottom"><div class="kicker">${tx(d.line)}</div></div>` : '');
}

// ---------- the year ring: the scoreboard's circle (also The End and The Beginning) ----------
// One ellipse for the scored year (2026 since 6a): 1 January at the top, clockwise. Twelve month names outside it, a
// long tick at each month's first day and short ticks on the 8th, 15th and 22nd. A score in days
// is a place on this ring, so the ring itself is the scale (user note, 2026-12-31).
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTH_START = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365];
const RING = { R: 440, squash: .58, cy: 360 };
const ringXY = (d, R = RING.R) => { const a = d / 365 * TAU - Math.PI / 2; return [CX + Math.cos(a) * R, RING.cy + Math.sin(a) * R * RING.squash]; };
const clampDay = v => num(v) ? Math.max(0, Math.min(364, v)) : 0;
const shortDate = s => String(s || '').replace(/\s+2026$/, '');   // scores count through 2026 (6a); other years stay in full

function yearRing({ start = true } = {}) {
  const { R, squash, cy } = RING, f = v => v.toFixed(1);
  let s = `<svg class="year-ring" viewBox="0 0 1280 720" aria-hidden="true">`
    + `<ellipse cx="${CX}" cy="${cy}" rx="${R}" ry="${f(R * squash)}" fill="none" stroke="${INK.ochre}" stroke-opacity=".55" stroke-width="2"/>`;
  for (let m = 0; m < 12; m++) {
    for (const [d, len, w, op] of [[MONTH_START[m], 16, 2.4, .9], [MONTH_START[m] + 7, 6, 1.4, .5], [MONTH_START[m] + 14, 9, 1.6, .6], [MONTH_START[m] + 21, 6, 1.4, .5]]) {
      const [x1, y1] = ringXY(d, R - len), [x2, y2] = ringXY(d, R + len);
      s += `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${INK.ochre}" stroke-opacity="${op}" stroke-width="${w}" stroke-linecap="round"/>`;
    }
    const mid = (MONTH_START[m] + MONTH_START[m + 1]) / 2, [x, y] = ringXY(mid, R + 50), a = mid / 365 * TAU - Math.PI / 2;
    const anchor = Math.abs(Math.cos(a)) < .3 ? 'middle' : Math.cos(a) > 0 ? 'start' : 'end';
    s += `<text class="month" x="${f(x)}" y="${f(y + 6)}" text-anchor="${anchor}">${MONTHS[m]}</text>`;
  }
  if (start) {   // the start: 1 January, and the direction the year runs
    const [x0, y0] = ringXY(0, R), [x1, y1] = ringXY(6, R);
    s += `<circle cx="${f(x0)}" cy="${f(y0)}" r="5" fill="${INK.bone}"/>`
      + `<path d="M${f(x1 - 9)},${f(y1 - 7)} L${f(x1 + 3)},${f(y1)} L${f(x1 - 9)},${f(y1 + 7)}" fill="none" stroke="${INK.bone}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return s + `</svg>`;
}

// Places sigils on the ring at their days. Players whose places would touch form a group: the group
// is a small grid just inside the ring at its place (centred on its mean day; on 1 January or
// 31 December at that day), in order of days, so the place on the circle stays the score. Groups
// whose grids would touch merge. Returns pid → [x, y, day, row].
function ringLayout(entries, { dx = 80, dy = 74, cols = 7, side = 3 } = {}) {
  const sorted = [...entries].map(e => ({ pid: e.pid, d: clampDay(e.days) })).sort((a, b) => a.d - b.d || String(a.pid).localeCompare(String(b.pid)));
  const meanOf = items => { const lo = items[0].d, hi = items.at(-1).d; return lo < 25 && hi < 60 ? lo : hi > 340 && lo > 300 ? hi : (lo + hi) / 2; };
  function grid(items) {
    const n = items.length, d = meanOf(items), [ax, ay] = ringXY(d), a = d / 365 * TAU - Math.PI / 2;
    const flat = Math.abs(Math.sin(a)) > .55, pos = [];
    if (n === 1) return { pos: [[ax, ay, 0]], box: { x: ax - 40, y: ay - 26, w: 80, h: 64 } };
    if (flat) {   // top or bottom: rows across the screen, stacked inward
      const c = Math.min(n, cols), down = Math.sin(a) < 0 ? 1 : -1;
      items.forEach((e, i) => { const r = Math.floor(i / c), k = i % c, inRow = Math.min(c, n - r * c); pos.push([ax + (k - (inRow - 1) / 2) * dx, ay + down * r * dy, r]); });
    } else {      // the sides: columns inward, the year running along the side
      const c = Math.min(n, side), rows = Math.ceil(n / c), inw = Math.cos(a) > 0 ? -1 : 1, along = Math.cos(a) > 0 ? 1 : -1;
      items.forEach((e, i) => { const r = Math.floor(i / c), k = i % c; pos.push([ax + inw * k * (dx + 12), ay + along * (r - (rows - 1) / 2) * dy, r]); });
    }
    const xs = pos.map(p => p[0]), ys = pos.map(p => p[1]);
    return { pos, box: { x: Math.min(...xs) - 40, y: Math.min(...ys) - 26, w: Math.max(...xs) - Math.min(...xs) + 80, h: Math.max(...ys) - Math.min(...ys) + 64 } };
  }
  const touch = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  let groups = sorted.map(e => ({ items: [e] }));
  groups.forEach(g => { g.lay = grid(g.items); });
  for (let pass = 0; pass < 60; pass++) {
    let merged = false;
    for (let k = 0; k < groups.length && !merged; k++) for (let m = k + 1; m < groups.length && !merged; m++) {
      if (!touch(groups[k].lay.box, groups[m].lay.box)) continue;
      const items = [...groups[k].items, ...groups[m].items].sort((a, b) => a.d - b.d || String(a.pid).localeCompare(String(b.pid)));
      groups[k] = { items, lay: grid(items) }; groups.splice(m, 1); merged = true;
    }
    if (!merged) break;
  }
  const out = new Map();
  for (const g of groups) g.items.forEach((e, i) => { const [x, y, r] = g.lay.pos[i]; out.set(e.pid, [Math.max(40, Math.min(1240, x)), Math.max(70, Math.min(660, y)), e.d, r]); });
  return out;
}

// Every given answer, faint, beside its dot (6a): one label per distinct value ("1582 ×3", "46 BCE").
// A label never covers the answer, the closest list, the slide's line, the label row or another label;
// it tries eight places around its dot and is left out when none is free. It avoids dots and ticks if it can.
function guessLabels(g, gs, kind, { ansBox, closest = [], never = 0, line = '', ticks = [] }) {
  const hard = [], soft = [], f = v => v.toFixed(1);
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  if (ansBox) hard.push(ansBox);
  hard.push({ x: 0, y: 0, w: 1280, h: 58 });                                  // the label row
  const rows = closest.length + (never ? 1 : 0);
  if (rows) hard.push({ x: 1220 - 340, y: 104, w: 352, h: rows * 38 + 8 });   // .closest (right 60, top 110)
  if (line) { const n = Math.max(1, Math.ceil(String(line).length * 12.5 / 980)); hard.push({ x: 140, y: 720 - 60 - n * 33 - 6, w: 1000, h: n * 33 + 12 }); }
  hard.push({ x: 300, y: 684, w: 680, h: 36 });                               // the progress bar
  for (const y of ticks) { const [x, yy] = g.P(y), w = fmtValue(y, kind).length * 9 + 6; soft.push({ x: x - w / 2, y: yy - 30, w, h: 20 }); }
  for (const x of gs) { const [cx, cy] = g.P(x.value); soft.push({ x: cx - 10, y: cy - 10, w: 20, h: 20 }); }
  const groups = new Map();
  for (const x of gs) groups.set(x.value, (groups.get(x.value) || 0) + 1);
  const placed = [];
  let out = '';
  for (const [v, n] of [...groups].sort((a, b) => b[1] - a[1] || a[0] - b[0])) {
    const text = fmtValue(v, kind) + (n > 1 ? ` ×${n}` : ''), w = text.length * 9.2 + 4, h = 20, [cx, cy] = g.P(v);
    const near = [[14, -h / 2], [-14 - w, -h / 2], [-w / 2, -14 - h], [-w / 2, 14], [12, -12 - h], [-12 - w, -12 - h], [12, 12], [-12 - w, 12]];
    const far = [[-w / 2, -36 - h], [-w / 2, 36], [40, -h / 2], [-40 - w, -h / 2]];   // a dot under the answer: a little further out
    const spots = [...near, ...far]
      .map(([dx, dy]) => ({ x: cx + dx, y: cy + dy, w, h })).filter(b => b.x > 8 && b.x + b.w < 1272 && b.y > 8 && b.y + b.h < 712);
    const ok = b => !hard.some(t => hit(b, t)) && !placed.some(t => hit(b, t));
    const box = spots.find(b => ok(b) && !soft.some(t => hit(b, t) && !(t.w === 20 && Math.abs(t.x + 10 - cx) < 1 && Math.abs(t.y + 10 - cy) < 1))) || spots.find(ok);
    if (!box) continue;
    placed.push(box);
    out += `<text class="guess-label" data-value="${esc(v)}" x="${f(box.x + 2)}" y="${f(box.y + h - 4)}">${esc(text)}</text>`;
  }
  return out ? `<g class="guess-labels" aria-hidden="true">${out}</g>` : '';
}

// ---------- the templates ----------

export const ARCHETYPES = {
  // 1 · Threshold: title, join URL and QR; sigils draw themselves onto an orbit as phones join.
  threshold(d, env) {
    const ps = d.players || [], n = Math.max(ps.length, 9);
    const url = String(d.url || '').replace(/^https?:\/\//, '').replace(/#.*$/, '').replace(/index\.html$/, '').replace(/\/$/, '');
    return `<div class="center"><div><div class="kicker">${esc(d.prompt || 'draw yourself in')}${url ? ' · ' + esc(url) : ''}</div><h1 class="sheen">${tx(d.title || 'WHAT A YEAR')}</h1>`
      + (d.qr && d.qrWifi
        ? `<div class="qrs"><figure class="qr-wifi"><div class="qr small">${d.qrWifi}</div><figcaption><b>1 · wifi</b>${d.wifiName ? `<br>${esc(d.wifiName)}` : ''}${d.wifiPass ? `<br><span class="pw">${esc(d.wifiPass)}</span>` : ''}</figcaption></figure>`
          + `<figure class="qr-join"><div class="qr">${d.qr}</div><figcaption><b>2 · join</b></figcaption></figure></div>`
        : (d.qr ? `<div class="qr">${d.qr}</div>` : '')) + `</div></div>`
      + ps.map((p, i) => { const a = i / n * TAU - Math.PI / 2; return sg(env, p.pid, CX + Math.cos(a) * 500, CY + Math.sin(a) * 290, { name: true, size: 60 }); }).join('');
  },

  // 2 · The End: the scoreboard first; every sigil clustered on 31 Dec 2026 (6a).
  'the-end'(d, env) {
    const ps = d.players || [], pos = ringLayout(ps.map(p => ({ pid: p.pid, days: 364 })), { dx: 52, dy: 48, cols: 9 });
    return yearRing() + `<div class="center"><div><div class="kicker">${esc(d.title || 'FINAL RESULTS')}</div><h2>Everyone finishes on<br>${esc(d.date || '31 December 2026')}.</h2>`
      + `<div class="kicker" style="margin-top:16px">${tx(d.line || 'tonight only decides the order')}</div></div></div>`
      + ps.map((p, i) => { const [x, y] = pos.get(p.pid); return sg(env, p.pid, x, y, { size: 44, ring: false, delay: i * 40 }); }).join('');
  },

  // 3 · Round card: the round number in a planetary ring; the counter lists rounds still to come.
  'round-card'(d) {
    const n = roundNumber(d.label);
    return `<div class="center"><div>${n ? `<div class="round-num">${roundGlyph(n)}</div>` : `<div class="round-num">${cardArt(d.title || d.label || 'x')}</div>`}`
      + `<div class="kicker">${esc(d.label || '')}${d.kicker ? ' · ' + esc(d.kicker) : ''}</div><h2>${tx(d.title || '')}</h2>`
      + (d.prompt || d.line ? `<div class="kicker" style="margin-top:14px">${tx(d.prompt || d.line)}</div>` : '') + `</div></div>`;
  },

  // 4 · Question + live tally: sigils arrive as answers land; the timer is one planet's orbit.
  question(d, env) {
    const opts = d.options || [], tally = d.tally || {}, answered = d.answered || [];
    let body = `<h2 style="font-size:${fitSize(d.prompt, [48, 44, 40, 34, 30])}px">${tx(d.prompt || '')}</h2>${mirror(d.prompt)}`
      + (d.points ? `<div class="kicker points">${tx(d.points)}</div>` : '');
    if (opts.length) {
      const max = Math.max(0, ...opts.map((o, i) => (tally[i] ?? tally[o] ?? []).length));
      body += `<div class="options">` + opts.map((o, i) => {
        const pids = tally[i] ?? tally[o] ?? [];
        return `<div class="opt${d.winner === i || (d.showWinner && pids.length === max && max) ? ' win' : ''}"><span>${esc(o)}</span><div class="stack">`
          + pids.map(pid => `<i class="${env.live && env.isNew('t-' + pid) ? 'arrive' : ''}" data-key="t-${esc(pid)}">${sigilSVG(env.who(pid).sigil, { width: 10, ring: false })}</i>`).join('') + `</div></div>`;
      }).join('') + `</div>`;
    }
    const row = answered.slice(0, 24), step = Math.min(76, 1000 / Math.max(1, row.length)), x0 = CX - (row.length - 1) * step / 2;
    const count = num(d.count) ? `<div class="count tnum">${d.count}${num(d.total) ? ` of ${d.total}` : ''}</div>` : '';
    return label(d, d.category) + `<div class="center${opts.length ? ' top' : ''}"><div>${body}</div></div>` + orbitTimer(d) + count
      + (opts.length ? '' : row.map((pid, i) => sg(env, pid, x0 + i * step, 588, { size: 50, ring: false })).join(''));
  },

  // 5 · Spiral time axis: guesses on a spiral of years, the answer circled, the closest with days.
  spiral,

  // 6 · Crossed pair: two half-sentences from two players, joined by a dashed magenta seam.
  'crossed-pair'(d, env) {
    const t = d.then || {}, n = d.now || {};
    return label(d) + `<div class="center"><div><div class="pair${d.same ? ' same' : ''}"><div><em>${esc(d.thenPrompt || 'on the 1st of January 2026, it was true that I')}</em>${tx(t.text)}</div>`
      + `<div><em>${esc(d.nowPrompt || 'now it is true that I')}</em>${tx(n.text)}</div></div>`
      + (d.sentence ? `<div class="kicker sentence">${tx(d.sentence)}</div>` : '') + `</div></div>`
      + (t.pid ? sg(env, t.pid, 330, 600, { size: 70, ring: false, name: !!d.same || !!d.names }) : '') + (n.pid ? sg(env, n.pid, 950, 600, { size: 70, ring: false, name: !!d.same || !!d.names }) : '');
  },

  // 7 · Gallery: drawings on a ring of numbered discs; focus enlarges one; names after the reveal.
  gallery(d, env) {
    const es = d.entries || [], n = Math.max(es.length, 1), size = Math.max(90, Math.min(150, 2 * Math.PI * 330 / n * .8));
    const focus = es.find(e => e.n === d.focus);
    const disc = (e, x, y, s, cls = '') => `<div class="ghost ${cls}" data-key="g-${esc(e.n)}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;width:${s}px;height:${s}px"><b>${esc(e.n)}</b>`
      + (/^data:image\//.test(e.img || '') ? `<img src="${esc(e.img)}" alt="ghost ${esc(e.n)}">` : `<i class="blank"></i>`)
      + (e.name || (e.pid && d.revealed) ? `<small>${esc(e.name || env.who(e.pid).name)}</small>` : '') + `</div>`;
    const ring = es.map((e, i) => { const a = i / n * TAU - Math.PI / 2; return disc(e, CX + Math.cos(a) * 470, 388 + Math.sin(a) * 240, size, e === focus ? 'dimmed' : ''); }).join('');
    const guesses = d.guesses ? `<div class="guess-marks">` + Object.entries(d.guesses).map(([pid, c]) => `<span>${esc(env.who(pid).name)} ${'●'.repeat(Math.min(+c || 0, 12))}</span>`).join('') + `</div>` : '';
    return label(d, d.kicker) + `<div class="gallery">${ring}</div>`
      + (focus ? disc(focus, CX, CY + 10, 380, 'focus') : `<div class="center"><div class="kicker" style="font-size:30px">${tx(d.line || 'every year leaves a ghost.\ntonight they leave.')}</div></div>`) + guesses;
  },

  // 8 · Returned: the answer large, with the question's own slide nested inside it (droste).
  returned(d, env) {
    const closest = (d.closest || []).slice(0, 3).map((c, i) => `<div${i === 0 ? ' class="first"' : ''}><b>${esc(c.name ?? env.who(c.pid).name)}</b> ${esc(c.value)} · ${days(c.days ?? 0)}</div>`).join('');
    return label(d) + `<div class="center"><div><div class="kicker">${tx(d.intro || 'a question from the beginning has found its answer')}</div>`
      + `<h1 class="tnum answer${env.live ? ' late' : ''}" style="font-size:${String(d.answerLabel || '').length > 14 ? 84 : 120}px">${tx(d.answerLabel ?? '')}</h1>`
      + (d.line ? `<div class="kicker" style="margin-top:8px">${tx(d.line)}</div>` : '') + `</div></div>` + (closest ? `<div class="closest">${closest}</div>` : '');
  },

  // 9 · Decree: sigils stack on options, then "By decision of this room…"; a truth joins the wheel.
  decree(d, env) {
    const os = d.options || [], max = Math.max(0, ...os.map(o => (o.pids || []).length));
    return label(d) + `<div class="center top"><div><div class="kicker">${tx(d.question || '')}</div><div class="options">`
      + os.map(o => `<div class="opt${(o.pids || []).length === max && max ? ' win' : ''}"><span>${esc(o.label)}</span><div class="stack">`
        + (o.pids || []).map(pid => `<i class="${env.live && env.isNew('t-' + pid) ? 'arrive' : ''}" data-key="t-${esc(pid)}">${sigilSVG(env.who(pid).sigil, { width: 10, ring: false })}</i>`).join('') + `</div></div>`).join('')
      + `</div>` + (d.decree ? `<h2 class="sheen decree${env.live ? ' late' : ''}">${tx(/^(by decision|previously)/i.test(d.decree) ? d.decree : 'By decision of this room, it is now true that:\n' + d.decree)}</h2>` : '') + `</div></div>`;
  },

  // 10 · Museum labels: entries as accession labels from 2126.
  museum(d) {
    const es = d.entries || [], n = es.length, wide = n <= 3 ? 300 : n <= 6 ? 270 : n <= 10 ? 220 : 180;
    const max = Math.max(0, ...es.map(e => +e.votes || 0));
    return label(d, d.kicker || '2126') + `<div class="center"><div><div class="kicker">${tx(d.line || 'exhibit: how they lived, 2026')}</div><div class="labels">`
      + es.map((e, i) => `<div class="labelcard${max && +e.votes === max ? ' win' : ''}" style="width:${wide}px;transform:rotate(${(((i * 7) % 5) - 2) * 1.3}deg);font-size:${n > 10 ? 13 : n > 6 ? 15 : 17}px">`
        + `<small>Acc. no. ${esc(e.acc || `2126.${String(i + 1).padStart(4, '0')}`)} · donated by descendants</small><b>${tx(e.text)}</b>`
        + (e.votes ? `<em>${'●'.repeat(Math.min(+e.votes, 20))}</em>` : '') + (e.name ? `<small class="by">${esc(e.name)}</small>` : '') + `</div>`).join('') + `</div></div></div>`;
  },

  // 11 · Oracle card: a card turns over; invented card art, the name, then the answer. With
  // echo, the card's back first shows a thumbnail of that round's slide, taken from the history.
  'oracle-card'(d, env) {
    const c = d.card || {}, thumb = d.echo ? env.thumb(d.echo) : '';
    const words = String(c.answer || '').split(/\s+/).filter(Boolean).length, long = words > 32 ? (words > 70 ? ' long xl' : ' long') : '';
    return label(d) + `<div class="center"><div>${d.question ? `<div class="kicker">“${tx(d.question)}”</div>` : ''}`
      + `<div class="cards"><div class="card${long}${thumb ? ' echoed' : ''}${env.live ? '' : ' turned'}"><div class="in"><div class="back">${thumb ? `<div class="thumb">${thumb}</div><span>it has happened before</span>` : ''}</div>`
      + `<div class="face"><div class="art">${cardArt(c.name || 'The Unwritten Card')}</div><h3>${esc(c.name || '')}</h3><p>${tx(c.answer || '')}</p></div></div></div></div>`
      + mirror(d.question) + `</div></div>`;
  },

  // 12 · Seal: sigils turn into red-earth wax seals at 31 Dec 2027.
  seal(d, env) {
    const ps = d.players || [], n = num(d.count) ? d.count : ps.length;
    return label(d) + `<div class="center"><div><h2>${tx(d.text || `${n} ${n === 1 ? 'prediction' : 'predictions'} sealed\nuntil 31 December 2027.`)}</h2>`
      + `<div class="kicker" style="margin-top:14px">${tx(d.line || 'scored next year. by you, older.')}</div></div></div>`
      + ps.map((p, i) => { const [x, y] = dayXY(350 + (i % 8) * 1.4, 250 + Math.floor(i / 8) * 36 + (i % 2) * 14); return sg(env, p.pid, x, y, { cls: 'seal', size: 50, ring: false, key: 'seal-' + p.pid, delay: i * 60 }); }).join('');
  },

  // 13 · Echo: the same axis twice; the earlier row ghosted, the present row bright.
  echo(d, env) {
    const rows = d.rows || [], ys = rows.length > 1 ? rows.map((_, i) => 200 + i * (240 / (rows.length - 1))) : [330];
    const X = ms => Math.max(0, Math.min(100, (ms / 1000 - 30) / 70 * 100));
    const axis = rows.map((r, k) => {
      const ghost = k < rows.length - 1;
      return `<div class="axis${ghost ? ' ghosted' : ''}" style="top:${ys[k]}px">`
        + (r.values || []).filter(v => num(v.ms)).map((v, i) => `<i style="left:${X(v.ms).toFixed(2)}%;background:${inkOf(env, v.pid)}${env.live && !ghost ? `;animation-delay:${i * 50}ms` : ''}"${env.live && !ghost ? ' class="arr"' : ''}></i>`).join('')
        + `<i class="sixty" style="left:${X(60000)}%"></i>` + (num(r.median) ? `<i class="median" style="left:${X(r.median).toFixed(2)}%"></i>` : '')
        + `<span style="left:-7%">${esc(r.label ?? '')}</span><span style="left:${X(60000)}%">60 s</span></div>`;
    }).join('');
    const m = rows.map(r => num(r.median) ? Math.round(r.median / 1000) : null);
    const line = d.line || (rows.length > 1 && m[0] != null && m.at(-1) != null ? `At ${rows[0].label} a minute lasted ${m[0]} seconds. Now it lasts ${m.at(-1)}.` : '');
    return label(d) + axis + `<div class="center echo-text"><div><h2>${tx(line)}</h2><div class="kicker">${tx(d.sub || 'same minute. different you.')}</div>`
      + (d.steadiest ? `<div class="kicker steadiest">steadiest: ${esc(d.steadiest.name ?? env.who(d.steadiest.pid).name)}</div>` : '') + `</div></div>`;
  },

  // 14 · Midnight hush: "2027" and the room's truths, at low w; shared messages with their sigils.
  midnight(d) {
    const ms = (d.messages || []).slice(0, 24), n = ms.length;
    const notes = ms.map((m, i) => {
      const a = (i + .5) / Math.max(n, 1) * TAU - Math.PI / 2, x = CX + Math.cos(a) * 490, y = CY + Math.sin(a) * 285;
      const sig = m.sigil && m.sigil.shapes ? m.sigil : genSigil('msg' + i, '');
      return `<div class="note" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;animation-delay:${2000 + i * 900}ms"><i>${sigilSVG(sig, { width: 9, ring: false })}</i><span>${tx(m.text)}</span></div>`;
    }).join('');
    return `<div class="center"><div><div class="kicker">${esc(d.kicker || 'by decision of this room')}</div><div class="big2027 sheen">${esc(d.year || '2027')}</div>`
      + (d.truths?.length ? `<div class="kicker truths">${d.truths.map(esc).join(' · ')}</div>` : '') + `</div></div>` + notes;
  },

  // 15 · The Beginning: sigils at their dates on the wheel, in four steps, then the loop.
  beginning(d, env) {
    const rows = d.rows || [], step = d.step ?? 0, Y = d.winner || rows[0] || {}, X = d.prophecy || {};
    const yName = Y.name ?? (Y.pid ? env.who(Y.pid).name : ''), xName = X.name ?? (X.pid ? env.who(X.pid).name : '');
    const yDate = (rows.find(r => r.pid === Y.pid) || rows[0] || {}).date || '';
    const texts = [
      `<h1 class="sheen">${tx(d.title || 'THE BEGINNING')}</h1>`,
      `<h2>The prophecy chose ${esc(xName || '…')}.<br>The year chose ${esc(yName || '…')}.</h2>` + (X.pid && X.pid === Y.pid ? `<div class="kicker" style="margin-top:14px">${esc(d.fulfilled || 'The prophecy fulfilled itself.')}</div>` : ''),
      `<h2>${esc(yName)} has lived until<br>${esc(yDate)}.</h2><div class="kicker" style="margin-top:14px">${tx(d.line || 'nobody gets to the end of a year before it happens')}</div>`,
      `<div class="sysdlg static" data-state="ghost" data-icon="warn"><div class="bar"><span>${esc(d.dialogTitle || 'ghost of 2026')}</span><i></i></div><div class="lines"><i class="ico"></i><div class="txt">Restart the year?</div></div><div class="row"><span>Yes</span></div></div>`,
      `<h2>${tx(d.welcome || 'Welcome to our moment of shared reality.')}</h2>`,
    ];
    const body = d.text ? `<h2>${tx(d.text)}</h2>` : texts[Math.max(0, Math.min(4, step))];
    return label(d) + yearRing() + `<div class="center beginning-text"><div>${body}</div></div>`
      + ringSigils(rows, env, { delay: 80 });
  },

  // 16 · Scoreboard (v2): the year ring with its months; each sigil at its day with name and date.
  // The players who moved this round glow teal, carry "+n" and a trail back to where they were.
  scoreboard(d, env) {
    const ps = d.players || [], moved = d.moved || {}, any = Object.keys(moved).some(k => +moved[k] > 0);
    const center = `<div class="center board-text"><div><h2>${tx(d.heading || 'The year so far')}</h2>`
      + `<div class="kicker score-rule">${tx(d.rule || 'your place on the circle is your score')}</div>`
      + `<div class="score-sub">${tx(d.sub || 'one day further round for every day you win')}</div>`
      + (any ? `<div class="score-legend"><i></i>moved this round <b>+days won</b></div>` : '') + `</div></div>`;
    return label(d) + yearRing() + center + ringSigils(ps, env, { moved, trails: true, delay: 50 })
      + `<div class="ring-start">${esc(d.start || 'everyone starts on 1 January')}</div>`;
  },
};

// Sigils on the year ring with name and date; `moved` highlights and trails who moved this round.
function ringSigils(rows, env, { moved = {}, trails = false, delay = 0 } = {}) {
  const pos = ringLayout(rows.map(r => ({ pid: r.pid, days: r.days })));
  // a date is written once for the sigils that share it in one row; the others show only the name
  const seen = new Set();
  const order = [...rows].sort((a, b) => { const A = pos.get(a.pid), B = pos.get(b.pid); return A[3] - B[3] || A[2] - B[2]; });
  const showDate = new Set(order.filter(r => { const k = pos.get(r.pid)[3] + '|' + shortDate(r.date); if (seen.has(k)) return false; seen.add(k); return true; }).map(r => r.pid));
  let trail = '', tags = '';
  const out = rows.map((r, i) => {
    const [x, y] = pos.get(r.pid), m = +moved[r.pid] || 0;
    if (trails && m > 0) {
      const from = clampDay((num(r.days) ? r.days : 0) - m), to = clampDay(r.days);
      let path = ''; for (let k = 0; k <= 32; k++) { const [px, py] = ringXY(from + (to - from) * k / 32); path += (k ? 'L' : 'M') + px.toFixed(1) + ',' + py.toFixed(1); }
      trail += `<path d="${path}" pathLength="1" class="${env.live ? 'trail-in' : ''}"/>`;
    }
    const nm = r.name ?? env.who(r.pid).name, dt = showDate.has(r.pid) ? shortDate(r.date) : '';
    return sg(env, r.pid, x, y, { size: 44, ring: false, fallbackName: r.name, delay: i * delay, cls: m > 0 ? 'moved' : (trails && Object.keys(moved).length ? 'still-here' : ''),
      caption: `<small><b>${esc(nm)}</b>${dt || m > 0 ? `<em>${esc(dt)}${m > 0 ? `<i class="plus">+${esc(m)}</i>` : ''}</em>` : ''}</small>` });
  }).join('');
  return (trail ? `<svg class="ring-trails" viewBox="0 0 1280 720" aria-hidden="true">${trail}</svg>` : '') + out + tags;
}

// The returned slide pins the question's own slide; the echo pins the earlier run.
ARCHETYPES.returned.pin = d => d.nested ?? null;
ARCHETYPES.echo.pin = d => d.nested ?? null;

export const ARCHETYPE_NAMES = Object.keys(ARCHETYPES);
export const _test = { spiralGeometry, roundNumber, rng };
