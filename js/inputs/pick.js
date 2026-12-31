// pick.js — a list of large tiles, tap one to select, then confirm. Shared by vote-players and
// vote-entries, where a mis-tap costs someone days, so a vote takes two taps.
// Not an input kind (play.js never loads it by name).

import { frame, h, esc, button } from './ui.js';

// items: [{key, label, sub?}]. onPick(key) runs on confirm.
export function pickList(kind, spec, ctx, items, onPick, { voice = '', confirm = 'vote', empty = 'nothing to choose from yet.' } = {}) {
  const f = frame(kind, spec, ctx, { voice });
  let sel = null;
  const list = h(`<div class="tiles${items.length > 8 ? ' dense' : ''}" role="radiogroup"></div>`);
  for (const it of items) {
    list.append(h(`<button type="button" class="tile" role="radio" aria-checked="false" data-key="${esc(it.key)}">
      <span class="tile-label">${esc(it.label)}</span>${it.sub ? `<span class="tile-sub">${esc(it.sub)}</span>` : ''}</button>`));
  }
  if (!items.length) list.append(h(`<p class="inp-empty">${esc(empty)}</p>`));
  const go = button(confirm, { cls: 'primary', data: { send: '' } });
  go.disabled = true;
  list.addEventListener('click', e => {
    const b = e.target.closest('[data-key]'); if (!b) return;
    sel = b.dataset.key;
    for (const x of list.querySelectorAll('.tile')) { const on = x === b; x.classList.toggle('sel', on); x.setAttribute('aria-checked', String(on)); }
    go.disabled = false;
  });
  go.onclick = () => { if (sel != null) onPick(sel); };
  f.body.append(list);
  f.actions.append(go);
  return f;
}
