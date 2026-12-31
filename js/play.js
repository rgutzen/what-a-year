// play.js — the phone. Renders whatever the host's broadcast asks for; holds no round logic.
// Input components plug in by file: js/inputs/<kind>.js, default export {kind, render(spec, send, ctx)}
// (ARCHITECTURE § Input components). A missing component falls back to the stubs below.

import { parseFragment, phoneTransport } from './transport.js';
import { phoneMidnight } from './midnight.js';
import { dayToDate } from './state.js';

export const INPUT_KINDS = ['join', 'number', 'yesno', 'text', 'longtext', 'choice', 'draw', 'vote-players', 'vote-entries',
  'group-choice', 'guess-author', 'timed-tap', 'ask', 'midnight'];

const $ = (sel, el = document) => el.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

// ---------- built-in and stub components ----------

// Built in (play.js owns them): a System dialog (the ghost on one phone) and a display-only card.
// The dialog's look (6a, a Windows 95 window): its state from the title, as on the TV (stage/dialog.js
// stateOf), and its icon by the same keywords (stage/dialog.js iconOf), so TV and phone agree.
const dlgState = sp => sp.state || (/not responding/i.test(sp.title || '') ? 'hung' : /^\s*system\s*$/i.test(sp.title || 'System') ? 'system' : 'ghost');
function dlgIcon({ title = '', text = '' }) {
  const t = `${title} ${text}`;
  if (/not found|error|fail|cannot|can't|denied|illegal|corrupt|crash|lost|stopped|not responding|exorcis/i.test(t)) return 'error';
  if (/warning|sure|undo|delete|restart|again|overwrite|really|\?/i.test(t)) return 'warn';
  if (/updated|noted|saved|done|complete|introduce|hello|remember/i.test(t)) return 'info';
  const k = [...String(text)].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  return ['info', 'warn', 'error'][k % 3];
}
const BUILTIN = {
  // spec: {title, text, buttons, voice?, seconds?}. The voice line ("it is asking you.") sits above the window;
  // an offer with a deadline gets a thin bar that empties until the input's `until` (STORY §4.5.2).
  dialog: { render(spec, send, ctx = {}) {
    const btns = spec.buttons || ['OK'];
    const until = ctx.input?.until ?? null, left = until ? Math.max(0, until - Date.now()) : 0;
    const el = h(`<div class="ghost-dlg">${spec.voice ? `<p class="dlg-voice">${esc(spec.voice)}</p>` : ''}`
      + `<div class="dialog" data-state="${dlgState(spec)}" data-icon="${esc(spec.icon || dlgIcon(spec))}"><b>${esc(spec.title || 'System')}</b>${spec.text ? `<p>${esc(spec.text)}</p>` : ''}${btns.length ? '<div class="buttons"></div>' : ''}</div>`
      + `${spec.seconds && left && btns.length ? '<div class="dlg-bar"><i></i></div>' : ''}</div>`);
    btns.forEach((b, i) => { const x = h(`<button>${esc(b)}</button>`); x.onclick = () => send({ button: i }); $('.buttons', el).append(x); });
    const bar = $('.dlg-bar i', el);
    if (bar) {
      const total = spec.seconds * 1000;
      bar.style.transform = `scaleX(${Math.min(1, left / total)})`;
      setTimeout(() => { bar.style.transition = `transform ${left}ms linear`; bar.style.transform = 'scaleX(0)'; }, 50);
    }
    return el;
  } },
  show: { render(spec) { return h(`<div class="show"><h2>${esc(spec.title)}</h2><p>${esc(spec.text)}</p></div>`); } },
};

function form(prompt, inner, onSubmit, label = 'Send') {
  const el = h(`<form class="stub-input"><p class="prompt">${esc(prompt)}</p>${inner}<button type="submit">${esc(label)}</button></form>`);
  el.onsubmit = e => { e.preventDefault(); onSubmit(el); };
  return el;
}
function buttons(prompt, opts, onPick) {
  const el = h(`<div class="stub-input"><p class="prompt">${esc(prompt)}</p><div class="buttons"></div></div>`);
  opts.forEach(([label, value]) => { const b = h(`<button>${esc(label)}</button>`); b.onclick = () => onPick(value); $('.buttons', el).append(b); });
  return el;
}

// Minimal working versions, so the evening runs if a wave-2 component is late (2b replaces them).
const STUB = {
  join: { render(spec, send) {
    return form(spec.prompt || 'Your name, as the people in this room know you.', '<input name="name" maxlength="40" autocomplete="off" required>',
      f => send({ name: f.name.value.trim(), sigil: null }), 'Join');
  } },
  number: { render(spec, send) {
    const era = spec.era ? '<label><input type="checkbox" name="bce"> BCE</label>' : '';
    const el = form(spec.prompt, `<input name="n" type="number" inputmode="numeric" ${spec.min != null ? `min="${spec.min}"` : ''} ${spec.max != null ? `max="${spec.max}"` : ''} required>${era}`,
      f => send({ n: (f.bce?.checked ? -1 : 1) * Math.abs(+f.n.value) }));
    if (spec.never) { const b = h('<button type="button" class="never">Never</button>'); b.onclick = () => send({ never: true }); el.append(b); }
    return el;
  } },
  yesno: { render: (spec, send) => buttons(spec.prompt, [[spec.yes || 'Yes', { yes: true }], [spec.no || 'No', { yes: false }]], send) },
  text: { render: (spec, send) => form(spec.prompt, `<input name="t" maxlength="${spec.max || 80}" required>`, f => send({ text: f.t.value })) },
  ask: { render: (spec, send) => form(spec.prompt, `<textarea name="t" maxlength="${spec.max || 140}" required></textarea>`, f => send({ text: f.t.value })) },
  longtext: { render(spec, send) {
    const fields = spec.fields || [{ key: 'text', prompt: spec.prompt, max: 400 }];
    const inner = fields.map(x => x.type === 'number'
      ? `<label>${esc(x.prompt)}<input name="${x.key}" type="number" min="${x.min ?? 0}" max="${x.max ?? 100}" required></label>`
      : `<label>${esc(x.prompt)}<textarea name="${x.key}" maxlength="${x.max || 400}"></textarea></label>`).join('')
      + (spec.private ? `<label><input type="checkbox" name="private"> ${esc(spec.private.label || 'Only for me')}</label>` : '');
    return form(spec.prompt && spec.fields ? spec.prompt : '', inner, f => {
      const v = { fields: Object.fromEntries(fields.map(x => [x.key, x.type === 'number' ? +f[x.key].value : f[x.key].value])) };
      if (spec.private) v.private = f.private.checked;
      send(v);
    });
  } },
  choice: { render(spec, send) {
    const el = buttons(spec.prompt, (spec.options || []).map((o, i) => [o, { option: i, free: null }]), send);
    if (spec.free) el.append(form(spec.free.prompt || 'Or say what is true:', `<input name="t" maxlength="${spec.free.max || 40}" required>`, f => send({ option: null, free: f.t.value })));
    return el;
  } },
  'group-choice': { render: (spec, send) => buttons(spec.prompt, (spec.options || []).map(o => [o.title, { option: o.id }]), send) },
  'vote-players': { render: (spec, send, ctx) => buttons(spec.prompt, ctx.players.filter(p => spec.self !== false || p.pid !== ctx.pid).map(p => [p.name, { pid: p.pid }]), send) },
  'vote-entries': { render: (spec, send) => buttons(spec.prompt, (spec.entries || []).map(e => [e.text ?? `#${e.id}`, { entry: e.id }]), send) },
  'guess-author': { render(spec, send, ctx) {
    const opts = ctx.players.map(p => `<option value="${p.pid}">${esc(p.name)}</option>`).join('');
    const inner = (spec.items || []).map(it => `<label>${esc(spec.prompt?.replace('[n]', it.n) || `Who drew ghost ${it.n}?`)}<select name="g${it.n}">${opts}</select></label>`).join('');
    return form('', inner, f => send({ guesses: Object.fromEntries((spec.items || []).map(it => [it.n, f['g' + it.n].value])) }));
  } },
  'timed-tap': { render(spec, send) {
    const el = h(`<div class="stub-input tap"><p class="prompt">${esc(spec.prompt || '')}</p><button class="big">${esc(spec.start || 'START')}</button></div>`);
    let t0 = null; const b = $('button', el);
    b.onclick = () => { if (t0 == null) { t0 = performance.now(); b.textContent = spec.stop || 'STOP'; } else send({ ms: Math.round(performance.now() - t0) }); };
    return el;
  } },
  midnight: { render(spec, send, ctx) {
    const el = form(spec.prompt || 'A message for midnight.', '<textarea name="t" maxlength="400" required></textarea><button type="button" class="keep">Keep it for me</button>',
      f => send({ text: f.t.value, share: true }), 'Share it with everyone at midnight');
    $('.keep', el).onclick = () => { const t = $('textarea', el).value; if (!t) return; ctx.local.set('midnight', { text: t, t: Date.now() }); send({ share: false }); };
    return el;
  } },
  draw: { render: (spec, send) => form(spec.prompt || 'Draw', '<p>(drawing pad not built yet: describe it)</p><input name="t" required>', f => send({ img: null, text: f.t.value })) },
  generic: { render: (spec, send) => form(spec.prompt || '', '<textarea name="t"></textarea>', f => send({ text: f.t.value })) },
};

const components = {};
async function loadComponents() {
  await Promise.allSettled(INPUT_KINDS.map(async k => {
    try { const m = await import(`./inputs/${k}.js`); if (m.default?.render) components[k] = m.default; } catch {}
  }));
}
const componentFor = kind => components[kind] || BUILTIN[kind] || STUB[kind] || STUB.generic;

// ---------- boot ----------

const frag = parseFragment(location.hash);
let pub = null, transport = null, conductor = null, mid = null;
let pid, done, localStore;
const mounted = { main: null, overlay: null };   // {id, kind, el, send}

function local(ns) {
  const k = `way:${ns}:${frag.room}:${pid}`;
  return {
    get: key => { try { return JSON.parse(localStorage.getItem(k) || '{}')[key]; } catch { return undefined; } },
    set: (key, v) => { let o = {}; try { o = JSON.parse(localStorage.getItem(k) || '{}'); } catch {} o[key] = v; localStorage.setItem(k, JSON.stringify(o)); },
  };
}

async function boot() {
  const app = $('#app');
  if (!frag.room || !frag.key) { app.innerHTML = '<main class="nojoin"><p>scan the code on the screen to join.</p></main>'; return; }
  pid = localStorage.getItem(`way:pid:${frag.room}`);
  if (!pid) { pid = 'p' + [...crypto.getRandomValues(new Uint8Array(5))].map(x => x.toString(16).padStart(2, '0')).join(''); localStorage.setItem(`way:pid:${frag.room}`, pid); }
  localStore = local('local');
  done = new Set(local('done').get('ids') || []);
  await loadComponents();
  transport = await phoneTransport({ room: frag.room, key: frag.key, pid, brokers: frag.brokers || undefined, onState });
  if (frag.token) {
    const m = await import('./conductor.js');
    conductor = m.mountConductor($('#conductor'), { send: (cmd, args = {}) => transport.send({ type: 'cmd', token: frag.token, cmd, args, at: pub?.stepKey ?? null }) });
    document.body.classList.add('is-conductor');
  }
  let mroot = $('#midnight'); if (!mroot) { mroot = document.createElement('div'); mroot.id = 'midnight'; mroot.hidden = true; document.body.append(mroot); }
  mid = phoneMidnight({ room: frag.room, pid, root: mroot });
  draw();
  setInterval(drawStatus, 1000);
  setInterval(() => mid.tick(), 1000);
}

function onState(s) {
  if (pub && s.t < pub.t) return;        // two brokers can deliver out of order
  pub = s;
  mid?.update(s);
  conductor?.update(s);
  draw();
}

const joined = () => !!pub?.players?.some(p => p.pid === pid);
const visible = inp => !inp.to || inp.to.includes(pid);
const specFor = inp => (inp.per?.[pid] ? { ...inp.spec, ...inp.per[pid] } : inp.spec);

function draw() {
  const main = $('#main'), overlay = $('#overlay');
  // v2 (user note 2): the conductor's phone does not join and shows no slide and no inputs: only its panel.
  if (conductor) { main.hidden = true; overlay.hidden = true; $('#seg').textContent = ''; drawStatus(); return; }
  $('#seg').textContent = pub?.seg ? `${pub.seg.label} · ${pub.seg.title}` : '';
  drawStatus();
  // overlay (the ghost on this phone)
  const ov = pub?.inputs?.find(i => i.overlay && visible(i) && !i.done.includes(pid) && !done.has(i.id));
  mount('overlay', overlay, ov || null);
  overlay.hidden = !ov;
  // main input
  let inp = null;
  if (!joined() && !done.has('join')) inp = { id: 'join', kind: 'join', spec: {} };
  else if (pub) inp = pub.inputs.find(i => !i.overlay && visible(i) && !i.done.includes(pid) && !done.has(i.id)) || null;
  mount('main', main, inp);
}

function mount(slot, host, inp) {
  const cur = mounted[slot];
  if (cur && inp && cur.id === inp.id) return;            // same input: keep the component (and what was typed)
  if (cur) { cur.el.destroy?.(); cur.el.remove(); mounted[slot] = null; }
  host.dataset.inputKind = inp ? inp.kind : '';
  host.dataset.inputId = inp ? inp.id : '';
  if (!inp) { if (slot === 'main') host.replaceChildren(waiting()); else host.replaceChildren(); return; }
  let sent = false;
  const send = value => {
    if (sent) return; sent = true;
    if (inp.id === 'join') transport.send({ type: 'join', name: value.name, sigil: value.sigil ?? null });
    else transport.send({ type: 'answer', input: inp.id, value });
    done.add(inp.id); local('done').set('ids', [...done].slice(-200));
    mounted[slot] = null; draw();
  };
  const ctx = { pid, players: pub?.players || [], name: pub?.players?.find(p => p.pid === pid)?.name ?? null, input: { id: inp.id, kind: inp.kind, until: inp.until ?? null }, local: localStore, say: pub?.say || '' };
  let el;
  try { el = componentFor(inp.kind).render(specFor(inp), send, ctx); }
  catch (e) { console.error('component', inp.kind, e); el = STUB.generic.render(specFor(inp), send, ctx); }
  el.dataset.component = inp.kind;
  host.replaceChildren(el);
  mounted[slot] = { id: inp.id, kind: inp.kind, el, send };
}

function waiting() {
  const pending = transport?.pending() || 0;
  const line = !pub ? 'connecting…' : pending ? 'sending…' : (pub.say || (joined() ? 'look up.' : 'joining…'));
  return h(`<div class="waiting"><p>${esc(line)}</p></div>`);
}

function drawStatus() {
  const st = transport?.stats();
  if (conductor) { $('#status').textContent = st?.connected ? '●' : '○'; return; }
  const day = pub?.scores?.[pid];
  $('#status').textContent = `${st?.connected ? '●' : '○'} ${day != null ? `you are on ${dayToDate(day)}` : ''}`;
  if (!mounted.main && pub) $('#main').replaceChildren(waiting());
}

window.WAY = {
  ready: boot().then(() => true),
  get pid() { return pid; },
  pub: () => pub,
  joined,
  // Test hooks: the same send a component gets, for the input currently on screen.
  join: (name, sigil = null) => mounted.main?.id === 'join' ? (mounted.main.send({ name, sigil }), true) : false,
  send: value => mounted.main && mounted.main.id !== 'join' ? (mounted.main.send(value), true) : false,
  tapOverlay: value => mounted.overlay ? (mounted.overlay.send(value), true) : false,
  current: () => mounted.main ? { id: mounted.main.id, kind: mounted.main.kind } : null,
  stats: () => transport?.stats(),
  midnightOpen: () => !!mid?.open,
  midnightHung: () => !!mid?.hung,   // the ghost's [Let it go] dialog is showing (H00a)
  cmd: (cmd, args) => conductor ? transport.send({ type: 'cmd', token: frag.token, cmd, args: args || {}, at: pub?.stepKey ?? null }) : null,
  forge: (cmd, args) => transport.send({ type: 'cmd', token: 'forged', cmd, args: args || {} }),
};
