// choice — 2–6 pill buttons, one tap sends; plus an optional free-text line (Consensus Reality).
// spec: {prompt, options: [string], free?: {prompt, max}, voice}
// voice: a string, or {input, free} (STORY §4.4 row 9). With no options, the free text is the input.
// Value: {option: index | null, free: string | null}.

import { frame, h, $, esc, button, voiceOf, textField } from './ui.js';

export default {
  kind: 'choice',
  render(spec, send, ctx) {
    const options = spec.options || [];
    const f = frame('choice', spec, ctx, { voice: voiceOf(spec, ['input', 'vote']) });
    if (options.length) {
      const list = h('<div class="pills" role="group"></div>');
      options.forEach((o, i) => list.append(button(o, { cls: 'pill', data: { option: String(i) } })));
      list.addEventListener('click', e => { const b = e.target.closest('[data-option]'); if (b) send({ option: +b.dataset.option, free: null }); });
      f.body.append(list);
    }
    if (spec.free || !options.length) {
      const free = spec.free || {};
      const freeVoice = voiceOf(spec, ['free'], { main: false });
      const box = h(`<div class="free${options.length ? '' : ' only'}">${freeVoice && options.length ? `<p class="inp-voice small">${esc(freeVoice)}</p>` : ''}</div>`);
      const { wrap, field } = textField({ max: free.max || 40, label: free.prompt || '', name: 'free' });
      const row = h('<div class="free-row"></div>');
      const go = button('send', { cls: options.length ? 'secondary' : 'primary', data: { sendFree: '' } });
      const ok = () => field.value.trim().length > 0;
      const upd = () => { go.disabled = !ok(); };
      field.addEventListener('input', upd); upd();
      const submit = () => { if (ok()) send({ option: null, free: field.value.trim() }); };
      go.onclick = submit;
      field.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
      row.append(wrap);
      box.append(row);
      f.body.append(box);
      if (options.length) box.append(go); else f.actions.append(go);
      if (!options.length && freeVoice) f.setVoice(freeVoice);
    }
    return f.el;
  },
};
