// draw — a square canvas with the five pigments, undo and clear (Round 4, DESIGN §5).
// spec: {prompt, voice}. Value: {img: 'data:image/webp;base64,…'}: 384 px, q ≈ 0.6, ≤ 150 KB.
// iOS Safari cannot encode WebP from a canvas (toDataURL falls back to PNG), so the phone sends
// JPEG there; the TV shows either. The background is painted night, so JPEG needs no alpha.

import { frame, h, $$, button, voiceOf } from './ui.js';
import { INKS } from './sigil.js';

const OUT = 384, SCALE = 2, SIZE = OUT * SCALE, NIGHT = '#120b1f', MAX_B64 = 150 * 1024 * 4 / 3;
const WIDTHS = [6, 14];                                   // thin and thick, in export pixels

export function encode(canvas) {
  const small = document.createElement('canvas');
  small.width = small.height = OUT;
  const g = small.getContext('2d');
  g.fillStyle = NIGHT; g.fillRect(0, 0, OUT, OUT);
  g.imageSmoothingQuality = 'high';
  g.drawImage(canvas, 0, 0, OUT, OUT);
  let img = small.toDataURL('image/webp', 0.6);
  if (!img.startsWith('data:image/webp')) img = small.toDataURL('image/jpeg', 0.7);
  for (let q = 0.5; img.length > MAX_B64 && q > 0.15; q -= 0.15) img = small.toDataURL('image/jpeg', q);
  return img;
}

export default {
  kind: 'draw',
  render(spec, send, ctx) {
    const f = frame('draw', spec, ctx, { voice: voiceOf(spec, ['input', 'draw', 'drawing']) });
    const canvas = h(`<canvas class="canvas" width="${SIZE}" height="${SIZE}" data-draw-canvas aria-label="drawing canvas"></canvas>`);
    const g = canvas.getContext('2d');
    let strokes = [], cur = null, ink = INKS[2], width = WIDTHS[0];

    const paintStroke = s => {
      g.strokeStyle = s.ink; g.fillStyle = s.ink; g.lineWidth = s.w * SCALE; g.lineCap = 'round'; g.lineJoin = 'round';
      const p = s.p;
      if (p.length === 1) { g.beginPath(); g.arc(p[0][0], p[0][1], s.w * SCALE / 2, 0, Math.PI * 2); g.fill(); return; }
      g.beginPath(); g.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < p.length - 1; i++) { const mx = (p[i][0] + p[i + 1][0]) / 2, my = (p[i][1] + p[i + 1][1]) / 2; g.quadraticCurveTo(p[i][0], p[i][1], mx, my); }
      g.lineTo(p[p.length - 1][0], p[p.length - 1][1]);
      g.stroke();
    };
    const redraw = () => { g.fillStyle = NIGHT; g.fillRect(0, 0, SIZE, SIZE); strokes.forEach(paintStroke); };
    redraw();

    const pt = e => { const b = canvas.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * SIZE, (e.clientY - b.top) / b.height * SIZE]; };
    canvas.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (cur) return;
      try { canvas.setPointerCapture(e.pointerId); } catch {}
      cur = { ink, w: width, p: [pt(e)], id: e.pointerId };
      strokes.push(cur); paintStroke(cur); upd();
    });
    canvas.addEventListener('pointermove', e => {
      if (!cur || e.pointerId !== cur.id) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      const p = cur.p, before = p.length;
      for (const x of (evs.length ? evs : [e])) p.push(pt(x));
      // paint only the new tail while the finger moves (cheap on old phones); the lift repaints smooth
      g.strokeStyle = cur.ink; g.lineWidth = cur.w * SCALE; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(p[before - 1][0], p[before - 1][1]);
      for (let i = before; i < p.length; i++) g.lineTo(p[i][0], p[i][1]);
      g.stroke();
    });
    const end = e => { if (cur && e.pointerId === cur.id) { cur = null; redraw(); } };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
    canvas.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

    const inks = h('<div class="inks" role="radiogroup" aria-label="pigment"></div>');
    INKS.forEach(c => {
      const b = h(`<button type="button" class="ink${c === ink ? ' sel' : ''}" role="radio" aria-checked="${c === ink}" aria-label="pigment" style="--ink:${c}"></button>`);
      b.onclick = () => { ink = c; $$('.ink', inks).forEach(x => { x.classList.toggle('sel', x === b); x.setAttribute('aria-checked', String(x === b)); }); };
      inks.append(b);
    });
    const thick = button('', { cls: 'ink width', data: { width: '' } });
    thick.setAttribute('aria-label', 'line width');
    thick.onclick = () => { width = width === WIDTHS[0] ? WIDTHS[1] : WIDTHS[0]; thick.classList.toggle('thick', width === WIDTHS[1]); };
    inks.append(thick);

    const tools = h('<div class="pad-tools"></div>');
    const undo = button('undo', { cls: 'quiet', data: { drawUndo: '' } }), clear = button('clear', { cls: 'quiet', data: { drawClear: '' } });
    undo.onclick = () => { strokes.pop(); redraw(); upd(); };
    clear.onclick = () => { strokes = []; redraw(); upd(); };
    tools.append(undo, clear);

    const go = button('send', { cls: 'primary', data: { send: '' } });
    const upd = () => { undo.disabled = clear.disabled = go.disabled = !strokes.length; };
    go.onclick = () => {
      if (!strokes.length) return;
      go.disabled = true;
      send({ img: encode(canvas) });
    };
    f.body.append(h('<div class="canvas-wrap"></div>'));
    f.body.firstChild.append(canvas);
    f.body.append(inks, tools);
    f.actions.append(go);
    upd();
    return f.el;
  },
};
