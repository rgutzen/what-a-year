// conductor.js — the panel on the user's phone (fragment carries &c=<token>).
// Buttons send commands through the phone's outbox; the host acts only on the right token and
// ignores a step command whose stepKey is stale (ARCHITECTURE § Commands).
// Spoken fallback: "award" (any player, any days) and "count" (a manual count for the round)
// are reachable on every slide.

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function mountConductor(el, { send }) {
  el.hidden = false;
  el.innerHTML = `
    <div class="cond">
      <p class="label">—</p>
      <p class="count"></p>
      <div class="alert" hidden><p class="text"></p><div class="actions"></div></div>
      <div class="row">
        <button data-cmd="prev">◀ prev</button>
        <button data-cmd="reveal">reveal</button>
        <button data-cmd="next" class="primary">next ▶</button>
      </div>
      <div class="row">
        <button data-cmd="skip">end round after this item</button>
        <button data-timer="30">+30 s</button>
        <button data-timer="0">stop timer</button>
      </div>
      <details class="fallback"><summary>spoken fallback</summary>
        <div class="row"><select class="who"></select><input class="days" type="number" value="30" inputmode="numeric"><button class="award">award days</button></div>
        <div class="row"><input class="n" type="number" inputmode="numeric" placeholder="count"><button class="count-btn">set count</button><button class="winner">winner = selected</button></div>
      </details>
    </div>`;
  const q = s => el.querySelector(s);
  let last = 0, pub = null;
  // Debounce: two taps within 600 ms are one tap.
  const guard = fn => () => { const t = Date.now(); if (t - last < 600) return; last = t; fn(); };
  el.querySelectorAll('[data-cmd]').forEach(b => { b.onclick = guard(() => send(b.dataset.cmd)); });
  el.querySelectorAll('[data-timer]').forEach(b => { b.onclick = guard(() => {
    const extra = +b.dataset.timer; const left = pub?.cond?.until ? Math.max(0, (pub.cond.until - Date.now()) / 1000) : 0;
    send('timer', { seconds: extra ? Math.round(left + extra) : 0 });
  }); });
  q('.award').onclick = guard(() => send('award', { pid: q('.who').value, days: +q('.days').value, reason: 'conductor' }));
  q('.count-btn').onclick = guard(() => send('override', { kind: 'count', n: +q('.n').value }));
  q('.winner').onclick = guard(() => send('override', { kind: 'winner', pid: q('.who').value, days: +q('.days').value }));

  let alertId = null;
  function update(p) {
    pub = p;
    const c = p.cond || {};
    q('.label').textContent = c.label || '';
    const left = c.until ? Math.max(0, Math.round((c.until - Date.now()) / 1000)) : null;
    q('.count').textContent = `${c.count ?? 0} / ${c.total ?? 0} answered${left != null ? ` · ${left} s left` : ''}${c.items != null ? ` · ${c.items} items left` : ''}${c.revealed ? ' · revealed' : ''}`;
    const sel = q('.who'), want = (p.players || []).map(x => x.pid).join();
    if (sel.dataset.pids !== want) {
      const v = sel.value;
      sel.innerHTML = (p.players || []).map(x => `<option value="${esc(x.pid)}">${esc(x.name)}</option>`).join('');
      sel.value = v; sel.dataset.pids = want;
    }
    const a = c.alert, box = q('.alert');
    box.hidden = !a;
    if (a && a.id !== alertId) {
      alertId = a.id;
      q('.alert .text').textContent = a.text;
      const acts = q('.alert .actions'); acts.innerHTML = '';
      for (const action of a.actions || ['exorcise']) {
        const b = document.createElement('button'); b.textContent = action; b.className = 'exorcise';
        b.onclick = () => send('alert', { id: a.id, action });
        acts.append(b);
      }
    }
    if (!a) alertId = null;
  }
  return { update };
}
