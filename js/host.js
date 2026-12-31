// host.js — the TV. Owns the game state, runs the timeline, routes phone messages to round modules,
// broadcasts once per second. Contract: ARCHITECTURE.md. Wave-2 modules plug in by file:
//   js/rounds/<kind>.js   default export: round module      (fallback: STUB_ROUNDS below)
//   js/stage/index.js     export createStage(root, opts)    (fallback: stubStage)
//   js/oracle.js          export createOracle(opts)         (fallback: stubOracle)
//   js/ghost.js           export createGhost(api)           (optional; no ghost without it)
//   content/index.js      default export: content           (fallback: DEMO; ?content=demo forces it)
// A missing module falls back silently; the browser still logs its 404 (ARCHITECTURE § Loading).

import * as S from './state.js';
import { Timeline, createData } from './timeline.js';
import { hostTransport, joinUrl, DEFAULT_BROKERS } from './transport.js';
import qrcode from '../vendor/qrcode.mjs';
import { hostMidnight, clock } from './midnight.js';

const params = new URLSearchParams(location.search);
const $ = (sel, el = document) => el.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const LOG = [];
const log = (...a) => { LOG.push([Date.now(), a.join(' ')]); if (LOG.length > 500) LOG.shift(); };

// ---------- demo content (used when content/index.js is missing, or with ?content=demo) ----------

export const DEMO = {
  meta: { title: 'What a Year', demo: true },
  segments: [
    { id: 'end', kind: 'end', label: 'THE END', title: 'Final results', w: 0.15, mode: 'wheel', fixed: true },
    { id: 'demo-number', kind: 'number', label: 'ROUND 8', title: 'RED', w: 0.3, mode: 'wheel',
      tv: { prompt: 'How many of the people playing are wearing red underwear?' },
      phone: { prompt: 'How many of the people playing are wearing red underwear?', min: 0, max: 'players' },
      answer: 3, awards: [30, 14, 7], reveal: 'Underwear is very stable.' },
    { id: 'beginning', kind: 'beginning', label: 'THE BEGINNING', title: 'Final scoreboard', w: 1, mode: 'wheel', fixed: true, deps: ['demo-number'] },
  ],
  decks: {}, voice: {},
};

// ---------- stubs (replaced by wave-2 modules; kept as fallbacks) ----------

// Closest guesses: competition ranking ("1224"), ties share a rank's award (STORY §2).
export function rankClosest(values, target, awards = [30, 14, 7]) {
  const rows = Object.entries(values).filter(([, v]) => Number.isFinite(v)).map(([pid, v]) => ({ pid, v, d: Math.abs(v - target) }));
  rows.sort((a, b) => a.d - b.d);
  const out = [];
  rows.forEach((r, i) => {
    const rank = rows.findIndex(x => x.d === r.d);
    if (rank < awards.length) out.push({ pid: r.pid, days: awards[rank], reason: `rank ${rank + 1}`, rank: rank + 1, value: r.v });
  });
  return out;
}

const STUB_ROUNDS = {
  // #1 THE END: shows the final results first. One step; next ends it.
  end: {
    start(ctx) { ctx.show('the-end', { label: ctx.seg.label, title: ctx.seg.title, players: ctx.players(), date: '31 December 2026' }); },
    next() { return 'done'; },
  },
  // A closest-number round with a fixed answer: card → question (input open) → reveal → done.
  number: {
    start(ctx) { ctx.store.phase = 'card'; ctx.show('round-card', { label: ctx.seg.label, title: ctx.seg.title }); },
    next(ctx) {
      const st = ctx.store;
      if (st.phase === 'card') {
        const max = ctx.seg.phone?.max === 'players' ? ctx.players().length : ctx.seg.phone?.max;
        st.input = ctx.ask('number', { prompt: ctx.seg.phone?.prompt, min: ctx.seg.phone?.min ?? null, max: max ?? null });
        st.phase = 'ask';
        ctx.show('question', { label: ctx.seg.label, title: ctx.seg.title, prompt: ctx.seg.tv?.prompt, input: st.input, count: 0, total: ctx.players().length });
        return;
      }
      if (st.phase === 'ask') return 'reveal';
      return 'done';
    },
    onItem(ctx) {
      if (ctx.store.phase === 'ask') ctx.update({ count: Object.keys(ctx.answers(ctx.store.input)).length });
    },
    reveal(ctx) {
      const st = ctx.store; ctx.close(st.input); st.phase = 'revealed';
      const vals = valuesOf(ctx.answers(st.input));
      const target = st.override?.count ?? ctx.seg.answer;
      const closest = rankClosest(vals, target, ctx.seg.awards).map(a => ({ ...a, name: ctx.name(a.pid) }));
      ctx.show('spiral', { label: ctx.seg.label, title: ctx.seg.title, prompt: ctx.seg.tv?.prompt, answer: target, answerLabel: String(target),
        guesses: Object.entries(vals).map(([pid, value]) => ({ pid, value })), closest, line: ctx.seg.reveal }, { transition: 'eclipse' });
    },
    score(ctx) {
      const target = ctx.store.override?.count ?? ctx.seg.answer;
      return rankClosest(valuesOf(ctx.answers(ctx.store.input)), target, ctx.seg.awards);
    },
    override(ctx, args) { if (args.kind === 'count') { ctx.store.override = { count: +args.n }; return 'reveal'; } },
  },
  // #15 THE BEGINNING: the scoreboard as dates.
  beginning: {
    start(ctx) {
      const sc = ctx.scores();
      const rows = ctx.players().map(p => ({ pid: p.pid, name: p.name, days: sc[p.pid] ?? 0, date: S.dayToDate(sc[p.pid] ?? 0) })).sort((a, b) => b.days - a.days);
      ctx.show('beginning', { label: ctx.seg.label, title: ctx.seg.title, rows }, { transition: 'surface' });
    },
    next() { return 'done'; },
  },
  // Any kind without a module yet: a round card the conductor can step past.
  generic: {
    start(ctx) { ctx.show('round-card', { label: ctx.seg.label, title: ctx.seg.title, stub: ctx.def.kind }); },
    next() { return 'done'; },
  },
};
const valuesOf = ans => Object.fromEntries(Object.entries(ans).map(([pid, v]) => [pid, typeof v === 'object' && v ? (v.never ? NaN : +v.n) : +v]));

function stubStage(root) {
  root.innerHTML = '<div class="stub-stage"><div class="slide"></div><div class="counter"></div><div class="dialogs"></div></div>';
  const slide = $('.slide', root), counterEl = $('.counter', root), dialogs = $('.dialogs', root);
  let cur = { archetype: null, data: {} };
  const draw = () => {
    const d = cur.data || {};
    root.dataset.archetype = cur.archetype; root.dataset.mode = cur.mode; root.style.setProperty('--w', cur.w ?? 0);
    const lines = [];
    if (d.label) lines.push(`<p class="label">${esc(d.label)}</p>`);
    if (d.title) lines.push(`<h1>${esc(d.title)}</h1>`);
    if (d.prompt) lines.push(`<p class="prompt">${esc(d.prompt)}</p>`);
    if (d.qr) lines.push(`<div class="qr">${d.qr}</div><p class="url">${esc(d.url)}</p>`);
    if (d.count != null) lines.push(`<p class="count">${d.count} / ${d.total ?? '?'}</p>`);
    if (d.answerLabel) lines.push(`<p class="answer">${esc(d.answerLabel)}</p>`);
    if (d.closest) lines.push('<ol>' + d.closest.map(c => `<li>${esc(c.name)} · ${esc(c.value)} · +${c.days} days</li>`).join('') + '</ol>');
    if (d.rows) lines.push('<ol>' + d.rows.map(r => `<li>${esc(r.name)} · ${esc(r.date)}</li>`).join('') + '</ol>');
    if (d.players) lines.push('<p class="players">' + d.players.map(p => esc(p.name)).join(' · ') + '</p>');
    if (d.line) lines.push(`<p class="line">${esc(d.line)}</p>`);
    slide.innerHTML = `<p class="arch">${esc(cur.archetype)} · ${esc(cur.mode)} · w ${(+cur.w || 0).toFixed(2)}</p>` + lines.join('');
  };
  return {
    stub: true,
    async show(archetype, data = {}, mode = 'wheel', w = 0, transition = null) { cur = { archetype, data, mode, w, transition }; draw(); },
    update(patch) { cur.data = { ...cur.data, ...patch }; draw(); },
    dialog({ title = 'System', text = '', buttons = ['OK'] } = {}) {
      const el = document.createElement('div'); el.className = 'sysdialog';
      el.innerHTML = `<b>${esc(title)}</b><p>${esc(text)}</p>` + buttons.map((b, i) => `<button data-i="${i}">${esc(b)}</button>`).join('');
      dialogs.append(el);
      let res; const clicked = new Promise(r => { res = r; });
      el.onclick = e => { if (e.target.dataset.i != null) { res(+e.target.dataset.i); el.remove(); } };
      return { clicked, close: () => { el.remove(); res(null); } };
    },
    counter(text) { counterEl.textContent = text || ''; },
    setW(w) { cur.w = w; draw(); },
    current: () => cur,
  };
}

function stubOracle({ content }) {
  const cards = content.decks?.oracle?.cards || [{ name: 'The Unwritten Card', answer: 'The answer is still being written. Ask again after midnight.' }];
  const seedOf = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const cache = new Map();
  return {
    stub: true,
    hasKey: () => false,
    async ask(question, { seed = question } = {}) { const c = cards[seedOf(seed) % cards.length]; return { ...c, source: 'deck', ms: 0 }; },
    prefetch(id, question) { if (!cache.has(id)) cache.set(id, this.ask(question, { seed: id })); return cache.get(id); },
    get(id) { return cache.get(id) || null; },
    async complete() { throw new Error('no LLM in stub oracle'); },
    mountSettings(el) { el.innerHTML = '<p>Oracle: stub (js/oracle.js not built yet). Answers come from the deck.</p>'; },
  };
}

async function tryImport(path) {
  try { return await import(path); } catch (e) { log('module fallback', path, e.message); return null; }
}

// ---------- boot ----------

const store = new S.Store(localStorage, params.get('store') || S.STORAGE_KEY);
let state, content, tl, stage, oracle, ghost = null, transport, mid = null;
let stepBusy = false, stableKey = '0.0';   // the broadcast shows the key of the last finished step (3b: stepKey race, reports/2c.md)
const rounds = {};                 // kind → module
const waiters = new Map();         // inputId → {resolve, need}
// Step commands (next/prev/reveal/skip/override) run one after another; a round may await a vote
// inside them. Messages and the other commands (alert = exorcise, award, timer) never wait in this
// queue, so votes keep arriving and the conductor can always veto.
let busy = Promise.resolve();
const serial = fn => (busy = busy.then(fn).catch(e => { console.error(e); log('error', e.message); }));
const STEP_CMDS = ['next', 'prev', 'reveal', 'skip', 'override', 'new-game'];
// close (answers), close-dialogs and timer bypass the queue: they never wait for a step.

function save() { state.timeline = tl?.data ?? state.timeline; store.save(state); transport?.kick(); }

async function loadContent() {
  if (params.get('content') === 'demo') return DEMO;
  const m = await tryImport('../content/index.js');
  return m?.default?.segments ? m.default : DEMO;
}
async function loadRound(kind) {
  if (rounds[kind]) return rounds[kind];
  const m = await tryImport(`./rounds/${kind}.js`);
  return (rounds[kind] = m?.default || STUB_ROUNDS[kind] || STUB_ROUNDS.generic);
}

function baseUrl() { return location.href.split('#')[0].split('?')[0]; }
const brokersOf = () => state.brokers || DEFAULT_BROKERS;
export const playerUrl = () => joinUrl(baseUrl(), { room: state.room, key: state.key, brokers: brokersOf() });
export const conductorUrl = () => joinUrl(baseUrl(), { room: state.room, key: state.key, token: state.token, brokers: brokersOf() });
function qrSvg(text) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  return q.createSvgTag({ cellSize: 4, margin: 2 }).replace(/width="\d+px" height="\d+px"/, 'width="100%" height="100%"');
}

async function boot() {
  const brokers = params.get('brokers') ? params.get('brokers').split(',') : null;
  state = params.has('new') ? null : store.load();
  if (state && brokers && brokers.join() !== (state.brokers || DEFAULT_BROKERS).join()) state = null; // a different relay means a new room
  if (!state) { state = S.newGame({ brokers }); log('new game', state.room); } else log('restored game', state.room);
  if (params.has('new')) history.replaceState(null, '', location.pathname + location.search.replace(/[?&]new(=[^&]*)?/, '').replace(/^&/, '?'));

  content = await loadContent();
  try {
    tl = new Timeline(state.timeline || createData(content.segments, { forks: content.forks || [] }), { onChange: () => { state.timeline = tl.data; } });
  } catch (e) { console.error('timeline', e); tl = new Timeline(createData(DEMO.segments)); content = DEMO; }
  state.timeline = tl.data;

  const stageMod = await tryImport('./stage/index.js');
  stage = stageMod?.createStage ? await stageMod.createStage($('#stage'), { joinUrl: playerUrl(), qr: qrSvg(playerUrl()), content }) : stubStage($('#stage'));
  const oracleMod = await tryImport('./oracle.js');
  oracle = oracleMod?.createOracle ? oracleMod.createOracle({ content, storage: localStorage }) : stubOracle({ content });
  await Promise.all([...new Set(content.segments.map(s => s.kind))].map(loadRound));

  transport = await hostTransport({ room: state.room, key: state.key, brokers: brokersOf(), getBroadcast: broadcast, onMessage, log });

  mid = hostMidnight({ state, content, stage });
  const ghostMod = await tryImport('./ghost.js');
  if (ghostMod?.createGhost) ghost = await ghostMod.createGhost(hostApi);

  if (tl.started && !tl.over && !state.view.enterScores) state.view.enterScores = S.scores(state);
  tl.on('op', () => progress());
  await render();
  progress();
  save();
  setInterval(timers, 500);
  setInterval(() => mid?.tick().catch?.(e => console.warn('midnight', e)), 1000);
  mountSettings();
  addEventListener('keydown', e => {
    if (e.target.closest?.('input,textarea,select')) return;
    const k = { ArrowRight: 'next', ' ': 'next', PageDown: 'next', ArrowLeft: 'prev', PageUp: 'prev', r: 'reveal', d: 'close-dialogs' }[e.key];
    if (k) { e.preventDefault(); command(k, {}, true); }
  });
}

// Re-render after boot or reload: the lobby, or the current round from its stored data.
async function render() {
  if (!tl.started) return showLobby();
  if (tl.over) return stage.show('beginning', state.view.slide?.data || {}, 'wheel', 0.15, null);
  if (state.view.board === tl.id && state.view.slide) { const v = state.view.slide; return stage.show(v.archetype, v.data, v.mode, v.w, null); }
  const round = await loadRound(tl.def.kind), ctx = makeCtx();
  if (round.resume) await round.resume(ctx);
  else if (state.view.slide) { const v = state.view.slide; await stage.show(v.archetype, v.data, v.mode, v.w, null); }
  else await round.start?.(ctx);
}
// The wifi for the opening slide: entered in ⚙, kept in this browser only (never in the repo, never sent to phones).
const WIFI_KEY = 'way:wifi';
const getWifi = () => { try { const w = JSON.parse(localStorage.getItem(WIFI_KEY) || 'null'); return w?.ssid ? w : null; } catch { return null; } };
// The standard wifi QR payload (WIFI:T:…;S:…;P:…;;); \ ; , : " are escaped with a backslash.
export function wifiPayload({ ssid, pass = '', type = 'WPA', hidden = false }) {
  const e = v => String(v).replace(/([\\;,:"])/g, '\\$1');
  return `WIFI:T:${pass ? type : 'nopass'};S:${e(ssid)};${pass ? `P:${e(pass)};` : ''}${hidden ? 'H:true;' : ''};`;
}
function showLobby() {
  const wifi = getWifi();
  const data = { title: content.meta?.title || 'WHAT A YEAR', prompt: 'Join on your phone.', url: playerUrl(), qr: qrSvg(playerUrl()), players: publicPlayers(),
    ...(wifi ? { qrWifi: qrSvg(wifiPayload(wifi)), wifiName: wifi.ssid, wifiPass: wifi.showPass === false ? '' : wifi.pass } : {}) };
  state.view.slide = { archetype: 'threshold', data: { ...data, qr: null, qrWifi: null, wifiPass: null }, mode: 'wheel', w: 0.05 };
  return stage.show('threshold', data, 'wheel', 0.05, null);
}
const publicPlayers = () => S.players(state).map(p => ({ pid: p.pid, name: p.name, sigil: p.sigil }));

// ---------- the round context (ARCHITECTURE § Round modules) ----------

function contentSeg(id) {
  const cid = tl.contentId(id);
  return content.segments.find(s => s.id === cid) || { id: cid, kind: tl.data.defs[id]?.kind };
}
function currentRun() {
  const q = tl.queue();
  return q?.current ? tl.runKey(q.current) : tl.contentId();
}
function makeCtx() {
  const id = tl.id, def = tl.def, seg = contentSeg(id);
  const store_ = (state.rounds[id] ||= {});
  const ctx = {
    id, def, seg, content, store: store_,
    get run() { return currentRun(); },
    peek: segId => state.rounds[segId] || {},
    players: publicPlayers,
    name: pid => state.players[pid]?.name ?? '?',
    scores: () => S.scores(state),
    now: () => Date.now(),
    save,
    log: (...a) => log(id, ...a),
    timeline: tl,
    oracle,
    stage,
    async show(archetype, data = {}, opts = {}) {
      const mode = opts.mode ?? seg.mode ?? 'wheel', w = opts.w ?? seg.w ?? 0.3;
      state.view.slide = { archetype, data, mode, w }; save();
      await stage.show(archetype, data, mode, w, opts.transition ?? null);
    },
    update(patch) { if (state.view.slide) state.view.slide.data = { ...state.view.slide.data, ...patch }; stage.update(patch); },
    dialog: spec => stage.dialog(spec),
    counter: text => stage.counter?.(text),
    say(line) { state.view.say = line || ''; save(); },
    // Opens an input on the phones. opts: {to: [pid], per: {pid: specPatch}, seconds, until, overlay, owner}
    // v2 (user note 1): an input owned by the round is soft: its deadline is a guide, and it stays open
    // until the round or the conductor closes it ('close answers', or next). opts.strict keeps the old
    // behaviour; opts.clock === false opens it without any deadline (the minute rounds, note 6).
    ask(kind, spec = {}, opts = {}) {
      const iid = `${id}:${(state.view.nInput = (state.view.nInput || 0) + 1)}:${kind}`;
      const owner = opts.owner || 'round';
      const until = opts.clock === false ? null : (opts.until ?? (opts.seconds ? Date.now() + opts.seconds * 1000 : null));
      S.openInput(state, { id: iid, kind, spec, run: opts.run ?? currentRun(), seg: id, owner, to: opts.to || null, until, overlay: !!opts.overlay });
      state.inputs[iid].per = opts.per || null;
      if (owner === 'round' && !opts.strict) state.inputs[iid].soft = true;
      if (opts.clock === false) state.inputs[iid].noClock = true;
      state.view.inputs = [...(state.view.inputs || []), iid];
      save();
      return iid;
    },
    close(iid) {
      const ids = iid ? [iid] : (state.view.inputs || []).filter(x => state.inputs[x]?.seg === id);
      for (const x of ids) { S.closeInput(state, x); checkWaiter(x, true); }
      state.view.inputs = (state.view.inputs || []).filter(x => !ids.includes(x));
      // the TV's phone cue goes when no answerable input is left open (v2 note 3)
      if (state.view.slide?.data?.onPhone && !openAnswerable().length) ctx.update({ onPhone: null });
      save();
    },
    answers: iid => S.answersOf(state, iid),
    inputs: run => run ? S.inputsOfRun(state, run) : Object.values(state.inputs).filter(i => i.seg === id),
    wait: (iid, o) => waitFor(iid, o),
    vote: (options, o) => vote(options, o),
    items: {
      candidates: n => tl.itemCandidates(n),
      begin: item => tl.beginItem(item),
      end: () => tl.endItem(),
      remaining: () => tl.remaining(),
      ended: () => !!tl.queue()?.ended,
      current: () => tl.queue()?.current ?? null,
      add: list => tl.addItems(id, list),
    },
  };
  return ctx;
}

// Resolves with {pid: value} when `need` answers arrived (default: all addressed players) or at the
// input's deadline / opts.seconds. A host reload drops pending waits (ARCHITECTURE § Reload).
function waitFor(iid, { need = null, seconds = null } = {}) {
  return new Promise(resolve => {
    const inp = state.inputs[iid];
    const n = need ?? (inp?.to ? inp.to.length : Object.keys(state.players).length);
    const w = { resolve, need: n, deadline: seconds ? Date.now() + seconds * 1000 : inp?.until ?? null };
    waiters.set(iid, w);
    checkWaiter(iid);
  });
}
function checkWaiter(iid, force = false) {
  const w = waiters.get(iid); if (!w) return;
  const got = S.answersOf(state, iid);
  if (force || Object.keys(got).length >= w.need || (w.deadline && Date.now() >= w.deadline)) { waiters.delete(iid); w.resolve(got); }
}

// The room's three-option group choice (STORY §1.4). Resolves with the winning option id;
// ties and silence break at random among the leaders.
async function vote(options, { seconds = 60, prompt = 'What plays next?', kind = 'group-choice' } = {}) {
  const ctx = makeCtx();
  const iid = ctx.ask(kind, { prompt, options }, { seconds, owner: 'vote' });
  const got = await waitFor(iid, { seconds });
  ctx.close(iid);
  const tally = Object.fromEntries(options.map(o => [o.id, 0]));
  for (const v of Object.values(got)) if (v?.option in tally) tally[v.option]++;
  const max = Math.max(...Object.values(tally));
  const leaders = options.filter(o => tally[o.id] === max);
  return { winner: leaders[Math.floor(Math.random() * leaders.length)].id, tally };
}

// ---------- ghost API (ARCHITECTURE § Ghost hooks) ----------

const hostApi = {
  get timeline() { return tl; }, get stage() { return stage; }, get content() { return content; },
  players: publicPlayers,
  state: () => state,
  ctx: () => makeCtx(),
  round: () => (tl.def ? rounds[tl.def.kind] : null),
  // A dialog on one phone, shown over whatever it shows. Resolves {button} or null after `seconds`.
  async offer(pid, spec, { seconds = 30 } = {}) {
    const ctx = makeCtx();
    const iid = ctx.ask('dialog', spec, { to: [pid], overlay: true, seconds, owner: 'ghost' });
    const got = await waitFor(iid, { need: 1, seconds });
    ctx.close(iid);
    return got[pid] ?? null;
  },
  // Conductor alert with action buttons (default: exorcise). Resolves with the action or null.
  notify(alert, { seconds = 30 } = {}) {
    const aid = `a${Date.now().toString(36)}`;
    state.view.alert = { id: aid, text: alert.text || '', actions: alert.actions || ['exorcise'] }; save();
    return new Promise(resolve => {
      const done = action => { if (state.view.alert?.id === aid) { state.view.alert = null; save(); } alertWaiters.delete(aid); resolve(action); };
      alertWaiters.set(aid, done);
      setTimeout(() => done(null), seconds * 1000);
    });
  },
  cancelAlert() { const a = state.view.alert; if (a) alertWaiters.get(a.id)?.(null); },
  vote: (options, o) => vote(options, o),
  // A random player not chosen before (all chosen: start over). Marks them chosen.
  // Never the conductor's phone (STORY §4.5.2; review-3 #3): its overlay would hide the exorcise button.
  pickPlayer() {
    const all = S.players(state).map(p => p.pid).filter(p => p !== state.conductorPid); if (!all.length) return null;
    const chosen = (state.ghostChosen ||= []);
    let pool = all.filter(p => !chosen.includes(p)); if (!pool.length) { state.ghostChosen = []; pool = all; }
    const pid = pool[Math.floor(Math.random() * pool.length)]; state.ghostChosen.push(pid); save(); return pid;
  },
  now: () => clock(),
  ghostScale: +(params.get('speed') || 1),
  save, log,
};
const alertWaiters = new Map();

// ---------- messages ----------

async function onMessage(m) {
  const fresh = S.receive(state, m);
  if (!fresh) { transport.kick(); return; }
  if (m.type === 'join') {
    S.join(state, m.pid, { name: m.name, sigil: m.sigil });
    log('join', m.pid, m.name);
    tl.signal('join', { pid: m.pid, name: state.players[m.pid].name, count: Object.keys(state.players).length });
    if (['threshold', 'the-end'].includes(state.view.slide?.archetype)) stage.update({ players: publicPlayers() });
    const r = tl.started && !tl.over ? rounds[tl.def.kind] : null;
    if (r?.onJoin) await r.onJoin(makeCtx(), state.players[m.pid]);
  } else if (m.type === 'answer') {
    const inp = state.inputs[m.input];
    if (!S.answer(state, m.pid, m.input, m.value)) { log('answer refused', m.pid, m.input); save(); return; }
    checkWaiter(m.input);
    tl.signal('submit', { pid: m.pid, input: m.input, kind: inp.kind, run: inp.run, count: Object.keys(state.answers[m.input]).length, total: inp.to ? inp.to.length : Object.keys(state.players).length });
    if (inp.owner === 'round' && inp.seg === tl.id) {
      const r = rounds[tl.def.kind];
      if (r?.onItem) await r.onItem(makeCtx(), { pid: m.pid, input: m.input, value: m.value, kind: inp.kind, run: inp.run });
    }
  } else if (m.type === 'cmd') {
    if (m.token !== state.token) { log('cmd refused: bad token from', m.pid); save(); return; }
    if (m.pid && state.conductorPid !== m.pid) { state.conductorPid = m.pid; save(); }   // the ghost never picks this phone
    await command(m.cmd, m.args || {}, false, m.at);
  }
  save();
}

const stepKey = () => `${tl.data.cursor}.${state.view.step}`;

// Conductor and keyboard commands. `at` is the stepKey the conductor saw: a stale step command
// (a resend that arrives after the host moved on) is ignored instead of skipping a slide.
function command(cmd, args = {}, local = false, at = null) {
  if (STEP_CMDS.includes(cmd)) return serial(() => runCommand(cmd, args, local, at));
  return runCommand(cmd, args, local, at);
}
async function runCommand(cmd, args = {}, local = false, at = null) {
  if (['next', 'prev', 'reveal'].includes(cmd) && at && at !== stepKey()) { log('stale', cmd, at, stepKey()); return; }
  const isStep = STEP_CMDS.includes(cmd);
  if (isStep) { stableKey = stepKey(); stepBusy = true; }
  try { await runCommand2(cmd, args, local); } finally { if (isStep) { stepBusy = false; stableKey = stepKey(); } }
}
async function runCommand2(cmd, args = {}, local = false) {
  log('cmd', cmd, JSON.stringify(args));
  if (cmd === 'next') await next();
  else if (cmd === 'prev') await prev();
  else if (cmd === 'reveal') await reveal();
  else if (cmd === 'award') { S.addManual(state, { pid: args.pid, days: +args.days, reason: args.reason || 'conductor', run: tl.started ? currentRun() : null }); }
  else if (cmd === 'override') {
    const r = tl.def && rounds[tl.def.kind];
    const res = r?.override ? await r.override(makeCtx(), args) : null;
    if (res === 'reveal') await reveal(true);
    else if (!r?.override && args.kind === 'winner' && args.pid) S.addManual(state, { pid: args.pid, days: +(args.days ?? 30), reason: 'winner (manual)', run: currentRun() });
  }
  else if (cmd === 'timer') setTimer(args);
  else if (cmd === 'close') closeAnswers();
  else if (cmd === 'close-dialogs') { const n = ghost?.closeDialogs?.() ?? 0; log('closed ghost dialogs', n); }
  else if (cmd === 'skip') { if (tl.can('skip').ok) await tl.apply('skip', {}, 'conductor'); }
  else if (cmd === 'alert') { alertWaiters.get(args.id)?.(args.action); }
  else if (cmd === 'new-game' && local) { store.clear(); location.search = '?new'; return; }
  if (STEP_CMDS.includes(cmd)) { state.view.step++; tl.signal('step', { cmd, stepKey: stepKey() }); }
  save();
}

async function next() {
  if (!tl.started || tl.over) return enterNext();
  if (state.view.board === tl.id) return enterNext();          // the scoreboard step is done
  const r = rounds[tl.def.kind], ctx = makeCtx();
  let res = r.next ? await r.next(ctx) : (!state.view.revealed?.[ctx.run] && r.reveal ? 'reveal' : 'done');
  if (res === 'reveal') { await reveal(); return; }
  if (res === 'done') { if (await scoreboardStep()) return; await enterNext(); }
}

// v2 (user note 10 / SPECS §5): after a segment that awarded days, the scoreboard is one extra step
// before the next segment. Not before THE BEGINNING, which is the final scoreboard itself.
async function scoreboardStep() {
  const before = state.view.enterScores || {}, now = S.scores(state);
  const moved = Object.fromEntries(Object.entries(now).map(([pid, d]) => [pid, d - (before[pid] ?? 0)]).filter(([, d]) => d > 0));
  if (!Object.keys(moved).length) return false;
  const nextId = tl.upcoming()[0];
  if (!nextId || tl.contentId(nextId) === 'beginning' || tl.def.kind === 'beginning') return false;
  const r = rounds[tl.def.kind];
  if (r.end) await r.end(makeCtx());
  makeCtx().close();
  state.view.board = tl.id;
  const seg = contentSeg(tl.id);
  const players = publicPlayers().map(p => ({ ...p, days: now[p.pid] ?? 0, date: S.dayToDate(now[p.pid] ?? 0) })).sort((a, b) => b.days - a.days);
  const data = { seg: tl.id, label: seg.label || '', title: seg.title || '', players, moved, rows: players };
  // a stage without the scoreboard archetype (5c not merged) gets the final-scoreboard look instead
  const arch = stage.archetypes && !stage.archetypes.includes('scoreboard') ? 'beginning' : 'scoreboard';
  const mode = seg.mode ?? 'wheel', w = seg.w ?? 0.3;
  state.view.slide = { archetype: arch, data, mode, w }; save();
  await stage.show(arch, data, mode, w, null);
  return true;
}

// The open inputs a player can answer (not the ghost's dialogs), in the order they opened.
// 'show' is display only (the oracle's card on its own phone): nobody answers it.
const openAnswerable = () => (state.view.inputs || []).map(iid => state.inputs[iid]).filter(i => i && !i.closed && !i.overlay && i.owner !== 'ghost' && i.kind !== 'show');

// The conductor's 'close answers': every open input of this segment that a round owns closes now.
function closeAnswers() {
  if (!tl.started || tl.over) return;
  const ids = openAnswerable().filter(i => i.seg === tl.id && i.owner === 'round').map(i => i.id);
  if (!ids.length) return;
  const c = makeCtx(); for (const x of ids) c.close(x);
  log('answers closed', ids.join());
}

// +30 s (args.add) works also after the guide has run out; args.seconds sets it (0 = no deadline).
// The minute rounds' inputs never get a clock (v2 note 6); the ghost's offers keep their strict 30 s.
function setTimer(args = {}) {
  const now = Date.now();
  let until = null;
  for (const i of openAnswerable()) {
    if (i.noClock || i.owner === 'ghost') continue;
    if (args.add != null) i.until = Math.max(now, i.until || now) + (+args.add) * 1000;
    else i.until = args.seconds ? now + args.seconds * 1000 : null;
    until ??= i.until;
  }
  if (state.view.slide?.data && 'until' in state.view.slide.data) makeCtx().update({ until });
}

// The running order for the progress bar on every slide (SPECS §5 contract, stage.progress).
function progressData() {
  const d = tl.data, out = [];
  const base = (content.segments || []).map(s => s.id);
  d.order.forEach((id, i) => {
    const cs = contentSeg(id), replay = !!d.defs[id]?.of;
    const state_ = i < d.cursor ? 'done' : i === d.cursor ? 'current' : replay ? 'replay' : 'next';
    out.push({ id, label: cs.label || '', title: cs.title || '', state: state_ });
  });
  for (const id of d.dropped || []) {
    const cs = contentSeg(id), k = base.indexOf(id);
    let at = out.findIndex(e => !e.id.includes('~') && base.indexOf(e.id) > k);
    if (at < 0) at = out.length;
    out.splice(at, 0, { id, label: cs.label || '', title: cs.title || '', state: 'dropped' });
  }
  const at = d.cursor >= 0 && d.cursor < d.order.length ? out.findIndex(e => e.id === d.order[d.cursor]) : -1;
  return { segments: out, at };
}
function progress() { try { stage?.progress?.(progressData()); } catch (e) { log('progress failed', e.message); } }

async function reveal(again = false) {
  if (!tl.started || tl.over) return;
  if (state.view.board === tl.id) return;
  const r = rounds[tl.def.kind]; if (!r.reveal) return;
  const ctx = makeCtx(), run = ctx.run, item = tl.queue()?.current ?? null;
  if (state.view.revealed?.[run] && !again) return;
  // Reveal first, then mark: a reveal that returns false (too early) neither marks nor fires the reveal
  // hooks nor scores (reports/2c.md; review-3 #4). The ghost waits REVEAL_DELAY after the mark anyway.
  if ((await r.reveal(ctx)) === false) { log('reveal refused (too early)', run); return; }
  if (!again) tl.mark('reveal', { run, item });   // an override's re-reveal is not a new reveal
  if (r.score) S.setAwards(state, run, (await r.score(ctx)) || []);
  (state.view.revealed ||= {})[run] = true;
}
async function enterNext() {
  if (tl.started && !tl.over && state.view.board !== tl.id) { const r = rounds[tl.def.kind]; if (r.end) await r.end(makeCtx()); makeCtx().close(); }
  state.view.inputs = []; state.view.say = ''; state.view.slide = null; state.view.board = null;
  const id = await tl.advance();   // awaits the 'exit' hooks: a ghost fork happens here
  progress();
  if (!id) { await stage.show('beginning', {}, 'wheel', 0.15, null); return; }
  state.view.enterScores = S.scores(state);
  await (await loadRound(tl.def.kind)).start?.(makeCtx());
}
async function prev() {
  if (!tl.started) return;
  if (state.view.board === tl.id) {                     // back from the scoreboard step to the round's last slide
    state.view.board = null;
    const r0 = rounds[tl.def.kind], c0 = makeCtx();
    if (r0.resume) await r0.resume(c0); else await r0.start?.(c0);
    return;
  }
  const r = rounds[tl.def.kind];
  if (r.prev && (await r.prev(makeCtx())) !== 'back') return;
  if (tl.data.cursor === 0) { tl.data.cursor = -1; state.view.board = null; await showLobby(); progress(); return; }
  makeCtx().close(); state.view.inputs = [];
  await tl.retreat();
  state.view.board = null; state.view.enterScores = S.scores(state);
  progress();
  const r2 = await loadRound(tl.def.kind), ctx = makeCtx();
  if (r2.resume) await r2.resume(ctx); else await r2.start?.(ctx);
}

// Deadlines: close inputs whose time ran out, tell the round, release waiters.
// Also the 'timer' hook: once per whole second of every open input that has a deadline.
let lastTick = 0;
async function timers() {
  const now = Date.now();
  if (tl?.started && now - lastTick >= 1000) {
    lastTick = now;
    for (const iid of state.view.inputs || []) {
      const i = state.inputs[iid];
      if (i?.until && !i.closed) tl.signal('timer', { input: iid, kind: i.kind, elapsed: Math.floor((now - i.openedAt) / 1000), remaining: Math.max(0, Math.ceil((i.until - now) / 1000)) });
    }
  }
  for (const iid of [...(state.view.inputs || [])]) {
    const i = state.inputs[iid];
    if (i?.until && now >= i.until && !i.closed && !i.soft) {   // a soft input stays open past its guide
      S.closeInput(state, iid); state.view.inputs = state.view.inputs.filter(x => x !== iid);
      checkWaiter(iid, true);
      const r = i.owner === 'round' && i.seg === tl.id ? rounds[tl.def.kind] : null;
      if (r?.onTimeout) await r.onTimeout(makeCtx(), iid);
      save();
    }
  }
  for (const iid of waiters.keys()) checkWaiter(iid);
}

// ---------- the broadcast (ARCHITECTURE § Broadcast) ----------

function broadcast() {
  const seg = tl?.started && !tl.over ? contentSeg(tl.id) : null;
  const inputs = (state.view.inputs || []).map(iid => state.inputs[iid]).filter(i => i && !i.closed).map(i => {
    const o = { id: i.id, kind: i.kind, spec: i.spec, until: i.until, done: Object.keys(state.answers[i.id] || {}) };
    if (i.to) o.to = i.to;
    if (i.per) o.per = i.per;
    if (i.overlay) o.overlay = true;
    return o;
  });
  const first = inputs.find(i => !i.overlay && !i.to);
  return {
    v: 1, t: Date.now(), room: state.room,
    phase: !tl?.started ? 'lobby' : tl.over ? 'over' : 'live',
    seg: seg ? { id: tl.id, kind: tl.def.kind, label: seg.label || '', title: seg.title || '', w: seg.w ?? 0 } : null,
    stepKey: tl ? (stepBusy ? stableKey : stepKey()) : '0.0',
    inputs,
    say: state.view.say || '',
    players: S.players(state).map(p => ({ pid: p.pid, name: p.name })),
    scores: S.scores(state),
    acks: S.acks(state),
    cond: condInfo(seg, first),
    ...(mid ? mid.patch() : {}),
  };
}

// The conductor's panel (SPECS §5 contract, user notes 1, 2): answer progress, notes, scores, dialogs.
// The item note travels only after its reveal: nothing in the broadcast may give an answer away before.
function condInfo(seg, first) {
  const live = !!(tl?.started && !tl.over);
  const all = S.players(state);
  const prim = live ? openAnswerable().find(i => i.seg === tl.id) : null;
  const addressed = prim ? (prim.to || all.map(p => p.pid)) : [];
  const got = prim ? state.answers[prim.id] || {} : {};
  const missing = addressed.filter(pid => !(pid in got)).map(pid => state.players[pid]?.name ?? '?');
  const revealed = !!(live && state.view.revealed?.[currentRun()]);
  let item = null;
  if (live && revealed) {
    const cur = tl.queue()?.current;
    const deck = content.decks?.[tl.def.kind];
    if (cur && Array.isArray(deck)) item = deck.find(d => d.id === cur)?.note ?? null;
  }
  const sc = S.scores(state);
  return {
    label: seg ? `${seg.label} · ${seg.title}` : 'lobby',
    count: prim ? addressed.length - missing.length : 0, total: prim ? addressed.length : all.length,
    answered: prim ? addressed.length - missing.length : 0, missing, allIn: !!prim && addressed.length > 0 && !missing.length,
    input: prim ? { id: prim.id, kind: prim.kind, soft: !!prim.soft, clock: !prim.noClock } : null,
    until: prim?.until ?? first?.until ?? null,
    items: tl?.queue() ? tl.remaining().length : null,
    alert: state.view.alert || null,
    revealed,
    board: !!(live && state.view.board === tl.id),
    notes: { seg: seg?.host ?? null, item },
    scores: all.map(p => ({ name: p.name, days: sc[p.pid] ?? 0, date: S.dayToDate(sc[p.pid] ?? 0) })).sort((a, b) => b.days - a.days),
    dialogs: (() => { try { return ghost?.openDialogs?.() || []; } catch { return []; } })(),
  };
}

// ---------- settings panel ----------

function mountSettings() {
  const el = $('#settings'); if (!el) return;
  const body = $('.body', el);
  const draw = () => {
    body.innerHTML = `
      <p>Room <code>${esc(state.room)}</code> · ${transport.encrypted ? 'encrypted' : '<b>not encrypted</b>'} · ${Object.keys(state.players).length} players</p>
      <ul class="brokers">${transport.status().map(b => `<li>${b.connected ? '✓' : '✗'} ${esc(b.url)}</li>`).join('')}</ul>
      <p>Conductor: scan with your own phone. Keep it secret.</p>
      <div class="qr small">${qrSvg(conductorUrl())}</div>
      <p><a href="${esc(conductorUrl())}" target="_blank">conductor link</a> · <a href="${esc(playerUrl())}" target="_blank">player link</a></p>
      <div class="oracle-settings"></div>
      <fieldset class="wifi"><legend>Wifi QR on the opening slide (stored on this computer only)</legend>
        <label>network name <input class="w-ssid" autocomplete="off" style="width:14em"></label><br>
        <label>password <input class="w-pass" type="password" autocomplete="off" style="width:14em"></label><br>
        <label><input class="w-show" type="checkbox" checked> show the password as text under the QR</label><br>
        <button class="w-save">save wifi</button> <button class="w-clear">remove</button> <span class="w-state"></span>
      </fieldset>
      <p><button class="newgame">New game (clears everything)</button> <button class="export">Export state</button></p>`;
    oracle.mountSettings?.($('.oracle-settings', body));
    const w = getWifi();
    $('.w-ssid', body).value = w?.ssid || ''; $('.w-show', body).checked = w ? w.showPass !== false : true;
    $('.w-state', body).textContent = w ? `saved: ${w.ssid}` : 'none';
    const relobby = () => { if (!tl.started) showLobby(); };
    $('.w-save', body).onclick = () => {
      const ssid = $('.w-ssid', body).value.trim(), pass = $('.w-pass', body).value || w?.pass || '';
      if (!ssid) return;
      localStorage.setItem(WIFI_KEY, JSON.stringify({ ssid, pass, type: 'WPA', showPass: $('.w-show', body).checked }));
      $('.w-pass', body).value = ''; draw(); relobby();
    };
    $('.w-clear', body).onclick = () => { localStorage.removeItem(WIFI_KEY); draw(); relobby(); };
    $('.newgame', body).onclick = () => { if (confirm('Start a new game? All answers on this laptop are lost.')) command('new-game', {}, true); };
    $('.export', body).onclick = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' }));
      a.download = `what-a-year-${state.room}.json`; a.click();
    };
  };
  $('.toggle', el).onclick = () => { el.classList.toggle('open'); if (el.classList.contains('open')) draw(); };
}

// ---------- test API ----------

window.WAY = {
  ready: boot().then(() => true, e => { console.error('boot failed', e); throw e; }),
  state: () => state, broadcast: () => broadcast(), log: LOG,
  playerUrl: () => playerUrl(), conductorUrl: () => conductorUrl(),
  get timeline() { return tl; }, get stage() { return stage; }, get transport() { return transport; },
  cmd: (name, args) => command(name, args, true),
  progress: () => progressData(),   // what stage.progress last got (v2 note 9)
  get ghost() { return ghost; },
  api: hostApi,
};
