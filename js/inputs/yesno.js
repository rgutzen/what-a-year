// yesno — two large buttons; one tap sends. spec: {prompt, yes, no, voice}. Value: {yes: bool}.
// Red (#3) asks this privately: the phone shows nothing of the answer afterwards.

import { frame, h, esc, voiceOf } from './ui.js';

export default {
  kind: 'yesno',
  render(spec, send, ctx) {
    const f = frame('yesno', spec, ctx, { voice: voiceOf(spec, ['input', 'ask']) });
    const row = h(`<div class="yesno">
      <button type="button" class="big yes" data-yes="1">${esc(spec.yes || 'yes')}</button>
      <button type="button" class="big no" data-yes="0">${esc(spec.no || 'no')}</button>
    </div>`);
    row.addEventListener('click', e => { const b = e.target.closest('[data-yes]'); if (b) send({ yes: b.dataset.yes === '1' }); });
    f.body.append(row);
    return f.el;
  },
};
