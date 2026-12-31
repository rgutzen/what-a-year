// group-choice — the room's vote between three next items (STORY §1.4), and the ghost's fork.
// spec: {prompt, options: [{id, title}], voice}. One tap sends. Value: {option: id}.

import { frame, h, esc, voiceOf } from './ui.js';

export default {
  kind: 'group-choice',
  render(spec, send, ctx) {
    const f = frame('group-choice', spec, ctx, { voice: voiceOf(spec, ['input', 'vote']) });
    const list = h('<div class="cards" role="group"></div>');
    (spec.options || []).forEach((o, i) => list.append(h(`<button type="button" class="card" data-option="${esc(o.id)}"><span class="card-n">${i + 1}</span><span class="card-t">${esc(o.title ?? o.id)}</span></button>`)));
    list.addEventListener('click', e => {
      const b = e.target.closest('[data-option]'); if (!b) return;
      const o = (spec.options || []).find(x => String(x.id) === b.dataset.option);
      send({ option: o ? o.id : b.dataset.option });
    });
    f.body.append(list);
    return f.el;
  },
};
