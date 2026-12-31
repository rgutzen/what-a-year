// number — a big number with − / + and the numeric keypad; optional BCE/CE switch and "Never".
// spec: {prompt, min, max ('players' = the number of joined players), era, never, voice}
// voice: a string, or {input, bce, never} (content.voice.year.phone, STORY §4.4 row 4).
// Value: {n} in historians' numbering (46 BCE = −46; there is no year 0), or {never: true}.

import { frame, h, $, esc, button, voiceOf } from './ui.js';

export default {
  kind: 'number',
  render(spec, send, ctx) {
    const f = frame('number', spec, ctx, { voice: voiceOf(spec, ['input', 'count']) });
    const era = !!spec.era;
    const max = spec.max === 'players' ? (ctx.players?.length || null) : (Number.isFinite(+spec.max) && spec.max !== null && spec.max !== '' ? +spec.max : null);
    const min = spec.min != null && spec.min !== '' && Number.isFinite(+spec.min) ? +spec.min : (era ? 1 : null);
    let bce = false;

    const field = h(`<div class="num">
      <button type="button" class="num-step" data-step="-1" aria-label="minus one">−</button>
      <input class="num-value" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" enterkeyhint="send"
        aria-label="${esc(spec.prompt || 'number')}" placeholder="${era ? 'year' : '0'}" data-number>
      <button type="button" class="num-step" data-step="1" aria-label="plus one">+</button>
    </div>`);
    const input = $('input', field);
    const note = h('<p class="num-note" aria-live="polite"></p>');
    f.body.append(field);

    if (era) {
      const bceLine = voiceOf(spec, ['bce'], { main: false });
      const sw = h(`<div class="era" role="radiogroup" aria-label="era">
        <button type="button" class="era-opt sel" role="radio" aria-checked="true" data-era="ce">CE</button>
        <button type="button" class="era-opt" role="radio" aria-checked="false" data-era="bce">BCE${bceLine ? `<small>${esc(bceLine)}</small>` : ''}</button>
      </div>`);
      sw.addEventListener('click', e => {
        const b = e.target.closest('[data-era]'); if (!b) return;
        bce = b.dataset.era === 'bce';
        for (const x of sw.children) { const on = x === b; x.classList.toggle('sel', on); x.setAttribute('aria-checked', String(on)); }
        upd();
      });
      f.body.append(sw);
    }
    f.body.append(note);

    const parse = () => {
      const s = input.value.replace(/[^\d-]/g, '');
      if (!/^-?\d+$/.test(s)) return null;
      return parseInt(s, 10);
    };
    const value = () => {
      const n = parse(); if (n == null) return null;
      return era ? (bce ? -Math.abs(n) : n) : n;
    };
    const problem = () => {
      const n = parse();
      if (n == null) return '';
      if (era && n === 0) return 'there was no year 0.';
      const v = value();
      if (min != null && !era && v < min) return `at least ${min}`;
      if (max != null && v > max) return `at most ${max}`;
      return '';
    };
    const sendBtn = button('send', { cls: 'primary', data: { send: '' } });
    const upd = () => {
      const p = problem();
      note.textContent = p;
      sendBtn.disabled = parse() == null || !!p;
    };
    input.addEventListener('input', () => {
      const clean = input.value.replace(era || (min != null && min >= 0) ? /[^\d]/g : /[^\d-]/g, '').slice(0, 10);
      if (clean !== input.value) input.value = clean;
      upd();
    });
    field.addEventListener('click', e => {
      const b = e.target.closest('[data-step]'); if (!b) return;
      let n = parse();
      if (n == null) n = era ? 2026 : (min ?? 0);
      else n += +b.dataset.step;
      if (era && n === 0) n += +b.dataset.step;                 // no year 0
      if (era && n < 1) n = 1;
      if (!era && min != null) n = Math.max(min, n);
      if (max != null) n = Math.min(max, n);
      input.value = String(n);
      upd();
    });
    const go = () => { upd(); if (!sendBtn.disabled) send({ n: value() }); };
    sendBtn.onclick = go;
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    f.actions.append(sendBtn);

    if (spec.never) {
      const never = button(voiceOf(spec, ['never'], { main: false }) || 'never', { cls: 'never', data: { never: '' } });
      never.onclick = () => send({ never: true });
      f.actions.append(never);
    }
    upd();
    return f.el;
  },
};
