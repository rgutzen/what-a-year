// ui.js — shared helpers for the phone input components (ARCHITECTURE §7, DESIGN §4.9 and §5).
// Not an input kind: play.js never loads it by name; the components import it.
//
// Every component is built from one frame:
//   .inp            the component root (data-component is set by play.js)
//     .inp-bar      a thin line that shrinks to the input's deadline (hidden without one)
//     .inp-voice    the phone's voice: lowercase italic serif, from spec.voice (content)
//     .inp-prompt   the question, from spec.prompt (content)
//     .inp-body     the one thing to do
//     .inp-actions  the one button that sends (bottom, thumb reach)
//
// spec.voice may be a string (the line for the main screen) or an object of keyed lines, as in
// content.voice.<seg>.phone (schema.md): `{input, bce, never}` for the year round, for example.
// voiceOf(spec, keys) returns the first key that is present; a string voice answers the main keys.

export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

// The first present key of spec.voice. `main` marks the keys a plain-string voice stands for.
export function voiceOf(spec, keys, { main = true } = {}) {
  const v = spec?.voice;
  if (v == null) return '';
  if (typeof v === 'string') return main ? v : '';
  if (Array.isArray(v)) return main ? (v[0] || '') : '';
  for (const k of [].concat(keys)) if (typeof v[k] === 'string' && v[k]) return v[k];
  if (main) for (const k of ['input', 'main', 'line', 'text']) if (typeof v[k] === 'string' && v[k]) return v[k];
  return '';
}

// Fills [x]-style tokens: fill('lasted [x] s', {x: 58.2}).
export const fill = (s, vars) => String(s || '').replace(/\[(\w+)\]/g, (m, k) => (vars[k] ?? m));

// The live record of this input in the latest broadcast (its deadline can change: conductor "timer").
function liveInput(id) { try { return window.WAY?.pub?.()?.inputs?.find(i => i.id === id) || null; } catch { return null; } }

// Host clock minus phone clock, estimated from the broadcasts (each carries the host's send time).
let skew = 0, lastT = 0;
function hostNow() {
  try {
    const p = window.WAY?.pub?.();
    if (p?.t && p.t !== lastT) { lastT = p.t; const s = p.t - Date.now(); skew = skew ? Math.max(s, skew * 0.8 + s * 0.2) : s; }
  } catch {}
  return Date.now() + skew;
}

// The weirdness dial reaches the phone only as a CSS variable (DESIGN §4.3); the phone's
// strangeness stays verbal (§4.9), the variable only warms the voice colour.
function setW() {
  try { const w = window.WAY?.pub?.()?.seg?.w; if (w != null) document.documentElement.style.setProperty('--w', String(w)); } catch {}
}

// Builds the frame. Returns {el, body, actions, voice, prompt, cleanup(fn)}; el.destroy() runs the cleanups.
export function frame(kind, spec, ctx, { voice = '', prompt = spec?.prompt ?? '', bar = true, cls = '' } = {}) {
  setW();
  const el = h(`<section class="inp inp-${esc(kind)} ${cls}">
    <div class="inp-bar" hidden><i></i></div>
    <p class="inp-voice"${voice ? '' : ' hidden'}>${esc(voice)}</p>
    <h2 class="inp-prompt"${prompt ? '' : ' hidden'}>${esc(prompt)}</h2>
    <div class="inp-body"></div>
    <div class="inp-actions"></div>
  </section>`);
  const cleanups = [];
  el.destroy = () => { for (const f of cleanups.splice(0)) { try { f(); } catch {} } };
  const out = {
    el, body: $('.inp-body', el), actions: $('.inp-actions', el),
    voice: $('.inp-voice', el), prompt: $('.inp-prompt', el),
    cleanup: f => cleanups.push(f),
    setVoice(text) { out.voice.textContent = text || ''; out.voice.hidden = !text; },
    setPrompt(text) { out.prompt.textContent = text || ''; out.prompt.hidden = !text; },
  };
  if (bar && ctx?.input?.id) deadlineBar($('.inp-bar', el), ctx.input, out.cleanup);
  return out;
}

// A thin line under the header that shrinks to the deadline. No numbers: the TV owns the clock.
function deadlineBar(bar, input, cleanup) {
  const t0 = hostNow();
  let total = null;
  const tick = () => {
    const until = liveInput(input.id)?.until ?? input.until;
    if (!until) { bar.hidden = true; return; }
    const now = hostNow();
    if (total == null || until - t0 > total) total = Math.max(1, until - t0);
    const left = Math.max(0, until - now);
    bar.hidden = false;
    bar.firstElementChild.style.transform = `scaleX(${(left / total).toFixed(4)})`;
    bar.classList.toggle('low', left < 10000);
  };
  tick();
  const iv = setInterval(tick, 500);
  cleanup(() => clearInterval(iv));
}

export function button(label, { cls = '', type = 'button', data = {} } = {}) {
  const b = h(`<button type="${type}" class="${cls}">${esc(label)}</button>`);
  for (const [k, v] of Object.entries(data)) b.dataset[k] = v;
  return b;
}

// Replaces the component's content with one line for a moment, then runs fn (which sends).
// The phone's after-lines ("received. …") need this, because play.js replaces the component
// with the waiting screen right after send().
export function afterLine(f, text, fn, ms = 1800) {
  if (!text) return fn();
  f.el.classList.add('is-after');
  f.body.replaceChildren(h(`<p class="inp-after">${esc(text)}</p>`));
  f.actions.replaceChildren();
  f.setPrompt(''); f.setVoice('');
  const t = setTimeout(fn, ms);
  f.cleanup(() => clearTimeout(t));
}

// A text field with a quiet character counter. Returns {wrap, field}.
export function textField({ multiline = false, max = 80, placeholder = '', name = 't', hint = '', label = '' } = {}) {
  const tag = multiline ? 'textarea' : 'input';
  const wrap = h(`<label class="field">
    ${label ? `<span class="field-label">${esc(label)}</span>` : ''}
    <${tag} name="${esc(name)}" maxlength="${max}" ${multiline ? 'rows="4"' : 'type="text" enterkeyhint="send"'} autocomplete="off" autocapitalize="sentences" spellcheck="true" placeholder="${esc(placeholder)}">${multiline ? `</${tag}>` : ''}
    <span class="field-foot"><span class="field-hint">${esc(hint)}</span><span class="field-count">0 / ${max}</span></span>
  </label>`);
  const field = $(tag, wrap), count = $('.field-count', wrap);
  const upd = () => { count.textContent = `${field.value.length} / ${max}`; wrap.classList.toggle('near', field.value.length > max * 0.85); };
  field.addEventListener('input', upd);
  return { wrap, field, upd };
}

// Disables a button until fn() is true; re-checks on every input event inside root.
export function gate(btn, root, fn) {
  const upd = () => { btn.disabled = !fn(); };
  root.addEventListener('input', upd); root.addEventListener('change', upd);
  upd();
  return upd;
}

// Keeps the screen awake while a timed tap runs (iOS Safari 16.4+, Android Chrome). Best effort.
export async function wakeLock() {
  try { return await navigator.wakeLock?.request('screen'); } catch { return null; }
}

// The players a phone can pick, sorted by name; `self` decides whether the phone's own player is in.
export function playerList(ctx, { self = true } = {}) {
  const list = (ctx.players || []).filter(p => self || p.pid !== ctx.pid);
  return list.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), undefined, { sensitivity: 'base' }));
}
