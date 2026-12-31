// conductor.js — the panel on the user's phone (fragment carries &c=<token>).
// Buttons send commands through the phone's outbox; the host acts only on the right token and
// ignores a step command whose stepKey is stale (ARCHITECTURE § Commands).
//
// v2 (user notes 1, 2; SPECS §5 contract "Broadcast → conductor"): this phone does not join and shows no
// slide and no inputs. The panel shows, top to bottom: the ghost's exorcise alert, the segment, the answer
// progress (answered / total, the names still missing, a clear all-answered state), the step buttons,
// 'close answers', the timer controls (+30 s works after the guide ran out), 'close ghost dialogs (n)',
// the conductor notes (seg.host for this segment; the item's note only after its reveal), the
// scoreboard, and the spoken fallback (award, count, winner).

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// seg.host is an array of lines, an object of arrays by phase, or a string.
function notesHTML(host) {
  if (!host) return '';
  if (typeof host === 'string') return `<p>${esc(host)}</p>`;
  if (Array.isArray(host)) return host.map(l => `<p>${esc(l)}</p>`).join('');
  return Object.entries(host).map(([phase, lines]) => `<h4>${esc(phase)}</h4>${notesHTML(lines)}`).join('');
}

export function mountConductor(el, { send }) {
  el.hidden = false;
  el.innerHTML = `
    <div class="cond">
      <div class="alert" hidden><p class="text"></p><div class="actions"></div></div>
      <p class="label">—</p>
      <div class="progress" data-state="none"><p class="count"></p><p class="missing"></p></div>
      <div class="row">
        <button data-cmd="prev">◀ prev</button>
        <button data-cmd="reveal">reveal</button>
        <button data-cmd="next" class="primary">next ▶</button>
      </div>
      <div class="row">
        <button data-close="answers" class="close-answers">close answers</button>
        <button data-timer="30">+30 s</button>
        <button data-timer="0">no timer</button>
      </div>
      <div class="row">
        <button data-cmd="skip">end round after this item</button>
        <button data-close="dialogs" class="close-dialogs" disabled>close ghost dialogs (0)</button>
      </div>
      <details class="notes" open><summary>notes</summary><div class="item-note" hidden></div><div class="seg-notes"></div></details>
      <details class="scores"><summary>scoreboard</summary><ol class="board"></ol></details>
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
    const extra = +b.dataset.timer;
    send('timer', extra ? { add: extra } : { seconds: 0 });   // the host adds to the deadline, or to now once it has passed
  }); });
  q('.close-answers').onclick = guard(() => send('close'));
  q('.close-dialogs').onclick = guard(() => send('close-dialogs'));
  q('.award').onclick = guard(() => send('award', { pid: q('.who').value, days: +q('.days').value, reason: 'conductor' }));
  q('.count-btn').onclick = guard(() => send('override', { kind: 'count', n: +q('.n').value }));
  q('.winner').onclick = guard(() => send('override', { kind: 'winner', pid: q('.who').value, days: +q('.days').value }));

  let alertId = null, notesKey = null;
  function update(p) {
    pub = p;
    const c = p.cond || {};
    q('.label').textContent = c.label || '';
    // answer progress
    const left = c.until && c.input?.clock !== false ? Math.round((c.until - Date.now()) / 1000) : null;
    const prog = q('.progress');
    if (c.input) {
      const time = left == null ? '' : left > 0 ? ` · ${left} s guide` : ' · guide over, still open';
      q('.count').textContent = c.allIn ? `all ${c.total} answered ✓` : `${c.answered ?? c.count ?? 0} / ${c.total ?? 0} answered${time}`;
      q('.missing').textContent = c.allIn ? '' : (c.missing?.length ? `missing: ${c.missing.join(', ')}` : '');
      prog.dataset.state = c.allIn ? 'all' : 'open';
    } else {
      q('.count').textContent = `${c.total ?? 0} players${c.items != null ? ` · ${c.items} items left` : ''}${c.revealed ? ' · revealed' : ''}${c.board ? ' · scoreboard' : ''}`;
      q('.missing').textContent = '';
      prog.dataset.state = 'none';
    }
    q('.close-answers').disabled = !c.input;
    // ghost dialogs on the TV
    const nd = (c.dialogs || []).length, cd = q('.close-dialogs');
    cd.textContent = `close ghost dialogs (${nd})`; cd.disabled = !nd;
    // notes: the segment's, and the item's after its reveal
    const key = JSON.stringify([c.label, c.notes?.seg ?? null]);
    if (key !== notesKey) { notesKey = key; q('.seg-notes').innerHTML = notesHTML(c.notes?.seg); }
    const inote = q('.item-note');
    inote.hidden = !c.notes?.item;
    if (c.notes?.item && inote.dataset.text !== c.notes.item) { inote.dataset.text = c.notes.item; inote.innerHTML = `<p><b>${esc(c.notes.item)}</b></p>`; }
    // scoreboard
    const board = (c.scores || []).map(s => `<li>${esc(s.name)} · ${esc(s.date)} · ${s.days} d</li>`).join('');
    if (q('.board').dataset.html !== board) { q('.board').innerHTML = board; q('.board').dataset.html = board; }
    // spoken fallback: the player list
    const sel = q('.who'), want = (p.players || []).map(x => x.pid).join();
    if (sel.dataset.pids !== want) {
      const v = sel.value;
      sel.innerHTML = (p.players || []).map(x => `<option value="${esc(x.pid)}">${esc(x.name)}</option>`).join('');
      sel.value = v; sel.dataset.pids = want;
    }
    // the ghost's alert (exorcise)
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
