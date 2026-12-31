// guess-author — Round 4: who drew ghost n? One ghost per screen, a tap on a name moves on.
// spec: {prompt: 'Who drew ghost [n]?', items: [{n}], voice} (items usually per player, via `per`).
// The list holds every other player's name: a phone never gets its own drawing (STORY §3 #7).
// Value: {guesses: {n: pid}}; a ghost passed with "no idea" has no entry.

import { frame, h, esc, button, voiceOf, playerList, fill } from './ui.js';

export default {
  kind: 'guess-author',
  render(spec, send, ctx) {
    const items = spec.items || [];
    const f = frame('guess-author', spec, ctx, { voice: voiceOf(spec, ['input', 'guess', 'guessing']), prompt: '' });
    const names = playerList(ctx, { self: false });
    const guesses = {};
    let i = 0;
    const steps = h(`<p class="steps" aria-hidden="true">${items.length > 1 ? items.map(() => '<i></i>').join('') : ''}</p>`);
    f.el.insertBefore(steps, f.voice);
    const done = () => send({ guesses: { ...guesses } });
    const show = () => {
      if (i >= items.length) return done();
      const it = items[i];
      f.el.dataset.step = String(i);
      [...steps.children].forEach((d, k) => d.classList.toggle('on', k <= i));
      f.setPrompt(fill(spec.prompt || 'Who drew ghost [n]?', { n: it.n }));
      const big = h(`<p class="ghost-n" aria-hidden="true">${esc(it.n)}</p>`);
      const list = h(`<div class="tiles${names.length > 8 ? ' dense' : ''}" role="group"></div>`);
      for (const p of names) list.append(h(`<button type="button" class="tile${guesses[it.n] === p.pid ? ' sel' : ''}" data-pid="${esc(p.pid)}"><span class="tile-label">${esc(p.name)}</span></button>`));
      list.addEventListener('click', e => {
        const b = e.target.closest('[data-pid]'); if (!b || list.dataset.done) return;
        list.dataset.done = '1';                          // a double tap moves on once
        guesses[it.n] = b.dataset.pid;
        b.classList.add('sel');
        i++; setTimeout(show, 160);                      // a beat of feedback before the next ghost
      });
      f.body.replaceChildren(big, list);
      const pass = button('no idea', { cls: 'link', data: { pass: '' } });
      pass.onclick = () => { delete guesses[it.n]; i++; show(); };
      f.actions.replaceChildren(pass);
      if (i > 0) { const back = button('back', { cls: 'link', data: { back: '' } }); back.onclick = () => { i--; show(); }; f.actions.append(back); }
    };
    if (!items.length) { f.body.append(h('<p class="inp-empty">no ghosts for you to guess.</p>')); return f.el; }
    show();
    return f.el;
  },
};
