// stage/index.js — the TV's look (item 2f): the year wheel, the plasma, the weirdness dial w,
// the two modes (wheel | droste), the Droste history, 15 archetypes, eight transitions, the
// System dialog and the lying counter. Contract: ARCHITECTURE.md § 8.
//
//   createStage(root, {joinUrl, qr, content}) → stage
//   stage.show(archetype, data, mode, w, transition) → Promise   (resolves when the transition ends)
//   stage.update(patch)    stage.dialog(spec) → {clicked, close, …}    stage.counter(text)    stage.setW(w)
//
// Beyond the contract (optional; nothing depends on them):
//   stage.prophecy(pid)        the prophesied sigil carries a planet from now on (also: any data.prophecy)
//   stage.players(list)        register sigils [{pid, name, sigil}] (also: any data.players / data.rows)
//   stage.truth(text)          add a truth glyph to the wheel's rim (also: data.decree, data.truths, data.truth)
//   stage.settled() → Promise  every queued show has finished
//   stage.current(), stage.debug(), stage.history()
//
// Transition names: the eight of DESIGN §4.5, plus 'none'. `null` means no animation for the first
// show after boot (a reload), and "pick by the mode rule" afterwards: host.js passes null for every
// ctx.show without a named transition, so null cannot mean "never animate" (see reports/2f.md).

import { ARCHETYPES, ARCHETYPE_NAMES } from './archetypes.js';
import { createWheel, plasma, REDUCED } from './wheel.js';
import { makeTransitions, NAMES as TX_NAMES, DURATIONS } from './transitions.js';
import { createDialogs } from './dialog.js';
import { esc, genSigil, cleanSigil } from './sigil.js';

export { ARCHETYPE_NAMES, TX_NAMES, DURATIONS };

const SECTIONS = { end: 0, past: 1, present: 2, future: 3, beginning: 4 };
const WHEN = ['a moment ago', 'earlier', 'before that', 'long before that', 'before you arrived', 'spring, probably'];
const REVEALS = new Set(['spiral', 'decree', 'returned', 'seal', 'midnight']);
const clamp01 = v => Math.max(0, Math.min(1, +v || 0));
const hhmm = t => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export async function createStage(root, { joinUrl = '', qr = '', content = {}, storage = globalThis.localStorage, storeKey } = {}) {
  const segs = content.segments || [];
  const segById = id => segs.find(s => s.id === id);
  const segIdOf = data => {
    if (!data) return null;
    if (data.seg || data.segId) return String(data.seg || data.segId).replace(/~\d+$/, '');
    const s = data.label && segs.find(x => x.label === data.label);
    return s ? s.id : null;
  };
  const room = (String(joinUrl).match(/[#&]r=([^&]+)/) || [])[1] || 'default';
  const KEY = storeKey || 'way:stage:' + room;

  // ---------- DOM ----------
  root.classList.add('way-root');
  root.innerHTML = `<svg class="way-defs" width="0" height="0" aria-hidden="true"><filter id="way-wobble"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.03" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="0"/></filter></svg>`
    + `<div class="way-fit"><div class="way-stage mode-wheel">`
    + `<canvas class="plasma" width="96" height="54"></canvas><div class="wheelbox"></div>`
    + `<div class="cam"><div class="history"></div><div class="scrim"></div><div class="now"></div></div>`
    + `<div class="fx"></div><div class="dlg-layer"></div></div></div>`;
  const $ = s => root.querySelector(s);
  const fitEl = $('.way-fit'), stageEl = $('.way-stage'), nowL = $('.now'), histL = $('.history'), cam = $('.cam'), fx = $('.fx');
  const turb = $('feTurbulence'), disp = $('feDisplacementMap');

  function fit() {
    const W = root.clientWidth || innerWidth, H = root.clientHeight || innerHeight, k = Math.min(W / 1280, H / 720) || 1;
    fitEl.style.transform = `translate(${((W - 1280 * k) / 2).toFixed(1)}px, ${((H - 720 * k) / 2).toFixed(1)}px) scale(${k.toFixed(4)})`;
  }
  fit(); addEventListener('resize', fit);
  if (typeof ResizeObserver === 'function') new ResizeObserver(fit).observe(root);

  // ---------- memory: the stage's own, persisted (sigils, truths, prophecy, history) ----------
  let mem = { past: [], segMem: {}, truths: [], prophecy: null, sigils: {}, section: 0 };
  try { const m = JSON.parse(storage?.getItem(KEY) || 'null'); if (m && Array.isArray(m.past)) mem = { ...mem, ...m }; } catch { /* a broken store starts fresh */ }
  try { for (let i = 0; i < (storage?.length || 0); i++) { const k = storage.key(i); if (k && k.startsWith('way:stage:') && k !== KEY) storage.removeItem(k); } } catch { /* ignore */ }
  const strip = e => e && ({ archetype: e.archetype, mode: e.mode, w: e.w, seg: e.seg, t: e.t, data: JSON.parse(JSON.stringify(e.data || {}, (k, v) => k === 'qr' || (k === 'img' && typeof v === 'string' && v.length > 2048) ? undefined : v)) });
  let saveTimer = null;
  const persist = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        const segMem = Object.fromEntries(Object.entries(mem.segMem).map(([k, l]) => [k, l.map(strip)]));
        storage?.setItem(KEY, JSON.stringify({ ...mem, past: mem.past.slice(0, 8).map(strip), segMem }));
      } catch { /* storage full: the history stays in memory */ }
    }, 400);
  };

  // ---------- the weirdness dial ----------
  let cur = null, w = 0, shows = 0, lastTx = null, busy = false;
  const getW = () => w;
  function setW(v) {
    w = clamp01(v); stageEl.style.setProperty('--w', w.toFixed(3));
    stageEl.classList.toggle('w-high', w >= .6); stageEl.classList.toggle('w-low', w < .2);
    if (cur) cur.w = w;
  }
  setW(0);
  const field = plasma($('.plasma'), getW);
  const wheel = createWheel($('.wheelbox'), getW);
  // Headline wobble: SVG turbulence, 9 px at w = 1. Updated at 10 Hz, not per frame (TV laptop).
  setInterval(() => {
    const k = .012 + .006 * Math.sin(performance.now() / 3000);
    turb.setAttribute('baseFrequency', `${k.toFixed(4)} ${(k * 2.5).toFixed(4)}`);
    disp.setAttribute('scale', REDUCED ? '0' : (w * 9).toFixed(1));
  }, 100);

  // ---------- sigils, truths, prophecy ----------
  function register(list) {
    for (const p of list || []) {
      if (!p || !p.pid) continue;
      const old = mem.sigils[p.pid];
      const sigil = p.sigil ? cleanSigil(p.sigil, p.pid, p.name) : old?.sigil;
      mem.sigils[p.pid] = { pid: p.pid, name: p.name ?? old?.name ?? '', sigil: sigil || genSigil(p.pid, p.name) };
    }
  }
  const who = (pid, name) => mem.sigils[pid] || { pid, name: name || '?', sigil: genSigil(pid || 'x', name) };
  function addTruth(t) { const s = String(t || '').trim(); if (s && !mem.truths.includes(s)) mem.truths.push(s); }
  function absorb(data) {
    register(data.players); register(data.rows);
    if (data.prophecy?.pid) mem.prophecy = data.prophecy.pid;
    if (data.decree) addTruth(data.decree);
    if (Array.isArray(data.truths)) data.truths.forEach(addTruth);
    if (data.truth) addTruth(data.truth);
  }

  // ---------- history ----------
  // An entry: {archetype, data, mode, w, seg, t}. mem.past holds recorded outgoing slides, newest
  // first. mem.segMem[seg] keeps a few slides per segment (its first question and its last
  // slides), so a callback much later can still find the slide it answers.
  function record(e) {
    if (!e) return;
    mem.past.unshift(e); if (mem.past.length > 12) mem.past.length = 12;
    if (e.seg) {
      const l = (mem.segMem[e.seg] ||= []);
      if (!l.includes(e)) l.push(e);
      const q = l.find(x => x.archetype === 'question');
      mem.segMem[e.seg] = [...new Set([q, ...l.slice(-3)].filter(Boolean))];
    }
    persist();
  }
  // A ref: a slide {archetype, data}, a segment id, a segment label, or a history index.
  function resolve(ref, prefer = 'last') {
    if (ref == null) return null;
    if (typeof ref === 'number') return mem.past[ref] || null;
    if (typeof ref === 'object') { if (ref.archetype) return ref; if (ref.seg) ref = ref.seg; else return null; }
    const id = segById(ref) ? ref : (segs.find(s => s.label === ref)?.id || ref);
    const l = (mem.segMem[id] || []).filter(e => e.archetype !== 'round-card');
    if (!l.length) return mem.segMem[id]?.at(-1) || null;
    return prefer === 'question' ? (l.find(e => e.archetype === 'question') || l[0]) : l.at(-1);
  }
  // The slide a callback answers: data.nested, else the segment's `from` (red-returned → red-asked).
  function pinOf(e) {
    if (!e) return null;
    const tpl = ARCHETYPES[e.archetype];
    let ref = tpl?.pin?.(e.data || {});
    if (ref == null && (e.archetype === 'returned' || e.archetype === 'echo' || e.data?.from)) ref = e.data?.from || segById(e.seg)?.from;
    return resolve(ref, 'question');
  }

  // ---------- rendering ----------
  const envFor = (live, prevKeys) => ({
    who, live, prophecy: mem.prophecy,
    isNew: key => !prevKeys || !prevKeys.has(key),
    thumb: ref => { const e = resolve(ref); return e ? `<div class="thumb-in">${slideHTML(e, false)}</div>` : ''; },
  });
  function slideHTML(e, live, prevKeys) {
    const tpl = ARCHETYPES[e.archetype] || ARCHETYPES['round-card'];
    let html;
    try { html = tpl(e.data || {}, envFor(live, prevKeys)); }
    catch (err) { console.warn('stage: archetype', e.archetype, err); html = `<div class="center"><h2>${esc(e.data?.title || e.data?.label || '')}</h2></div>`; }
    const counter = e.data?.counter;
    return html + `<div class="meta">${counter ? esc(counter) : ''}</div>`;
  }
  function makeSlide(e, live = true, prevKeys = null) {
    const el = document.createElement('div');
    el.className = 'slide arch-' + e.archetype + (live ? '' : ' still');
    el.dataset.archetype = e.archetype;
    el.innerHTML = slideHTML(e, live, prevKeys);
    return el;
  }
  const wrap = el => { const p = document.createElement('div'); p.className = 'past'; if (el) p.append(el); return p; };
  const frameOf = e => { if (e._el && !e._el.isConnected) return e._el; const p = wrap(makeSlide(e, false)); e._el = p; return p; };
  function applyMode(m) {
    stageEl.classList.toggle('mode-droste', m === 'droste'); stageEl.classList.toggle('mode-wheel', m !== 'droste');
    root.dataset.mode = m;
  }
  const depthFor = e => e.mode === 'droste' ? Math.max(1, Math.round(w * 5)) : 0;
  // Chain the newest frames, each inside the next-newer one. `lead` (an animating .past wrapper)
  // becomes the newest frame, or the pinned one when it carries class "pin".
  function settle(e, lead) {
    applyMode(e.mode);
    histL.innerHTML = '';
    if (e.mode !== 'droste') { lead?.remove(); return; }
    const pin = pinOf(e), layers = [];
    if (pin) layers.push({ e: pin, when: pin.t ? `at ${hhmm(pin.t)}` : 'before the question', pin: true });
    mem.past.filter(x => x !== pin).forEach((x, i) => layers.push({ e: x, when: WHEN[i] || 'long ago' }));
    const depth = Math.min(depthFor(e) + (pin ? 1 : 0), layers.length, 6);
    let parent = histL, usedLead = false;
    layers.slice(0, depth).forEach((L, k) => {
      let p;
      if (lead && !usedLead && (lead.classList.contains('pin') ? L.pin : !L.pin)) { p = lead; usedLead = true; L.e._el = lead; }
      else p = frameOf(L.e);
      p.querySelectorAll(':scope > .past').forEach(c => c.remove());
      p.style.rotate = `${(k % 2 ? -1 : 1) * (5 + 3 * w)}deg`;
      let tag = p.querySelector(':scope > .when');
      if (!tag) { tag = document.createElement('span'); tag.className = 'when'; p.prepend(tag); }
      tag.textContent = L.when;
      parent.append(p); parent = p;
    });
    if (lead && !usedLead) lead.remove();
    root.dataset.depth = depth;
  }
  function pinnedEl(e) {
    const pin = pinOf(e) || mem.past[1] || mem.past[0];
    return pin ? makeSlide(pin, false) : makeSlide({ archetype: 'round-card', data: { title: '…' } }, false);
  }
  const TX = makeTransitions({ now: nowL, history: histL, cam, fx, wheel, applyMode, settle, wrap, pinned: pinnedEl, reduced: REDUCED });

  // The mode rule (DESIGN §4.5) when no transition is named.
  function pick(prev, e) {
    if (!prev) return 'none';
    const seg = segById(e.seg), entering = e.seg !== prev.seg;
    if (entering && seg?.transition && TX[seg.transition]) return seg.transition;
    if (prev.mode === 'droste' && e.mode === 'droste') return 'file';
    if (prev.mode === 'droste') return 'thaw';
    if (e.mode === 'droste') return (e.archetype === 'returned' || e.archetype === 'echo') ? 'dive' : 'freeze';
    if (e.archetype === 'midnight') return 'eclipse';
    if (e.archetype === 'the-end' || (entering && e.archetype === 'round-card' && seg && segById(prev.seg)?.section !== seg.section)) return 'seed';
    if (REVEALS.has(e.archetype) && !REVEALS.has(prev.archetype)) {
      const n = mem.past.filter(x => x.seg === e.seg && x.archetype === e.archetype).length;
      return n === 0 ? 'eclipse' : 'turn';      // the first reveal of a segment is an event; later ones turn
    }
    return 'turn';
  }
  const sameSlide = (a, b) => a && b && a.archetype === b.archetype && a.seg === b.seg && a.mode === b.mode
    && JSON.stringify(a.data) === JSON.stringify(b.data);

  // The phase timer ticks here (data.until on a question). Lit moons from the running order.
  const totals = new Map();
  setInterval(() => {
    for (const t of nowL.querySelectorAll('svg.orbit-timer[data-until]')) {
      const until = +t.dataset.until, rem = Math.max(0, until - Date.now());
      if (!totals.has(until)) totals.set(until, Math.max(rem, (cur?.data?.seconds || 0) * 1000, 1000));
      const u = 1 - rem / totals.get(until);
      t.querySelector('.hand').style.transform = `rotate(${(u * 360).toFixed(1)}deg)`;
      t.querySelector('.trail').style.strokeDashoffset = (1 - u).toFixed(3);
      t.querySelector('text').textContent = rem > 0 ? Math.ceil(rem / 1000) + ' s' : '';
      t.classList.toggle('done', rem <= 0);
    }
  }, 250);
  function wheelFor(e) {
    const seg = segById(e.seg), i = seg ? segs.indexOf(seg) : -1, d = e.data || {};
    let lit = d.lit, section = d.section != null ? SECTIONS[d.section] ?? +d.section : seg ? SECTIONS[seg.section] : undefined;
    if (lit == null) {
      if (e.archetype === 'threshold') lit = 0;
      else if (seg?.section === 'end' || seg?.section === 'beginning' || e.archetype === 'the-end' || e.archetype === 'beginning' || e.archetype === 'midnight') lit = 12;
      else if (i >= 0) lit = Math.round((i + 1) * 12 / Math.max(segs.length, 1));
    }
    if (e.archetype === 'threshold' || e.archetype === 'the-end') section ??= 0;
    if (e.archetype === 'beginning') section = 4;
    if (section != null) mem.section = section;
    wheel.set({ lit, truths: mem.truths, section: mem.section });
  }

  // ---------- show: committed at once, animated one at a time ----------
  // show() resolves as soon as the slide is committed, not when its animation ends: host.js awaits
  // ctx.show inside conductor steps, and a 4 s dive must not swallow the next tap. The animations
  // run in a queue; stage.settled() resolves when the queue is empty. A show queued behind
  // another (more than one waiting) skips its animation. update() and counter() called after a
  // show() apply to that slide even while it waits in the queue.
  let chain = Promise.resolve(), pending = 0, seq = 0, latest = null;
  async function doShow(req) {
    const e = req.entry;
    if (!ARCHETYPES[e.archetype]) console.warn('stage: unknown archetype', e.archetype);
    const prev = cur;
    if (sameSlide(prev, e)) { cur.w = e.w; setW(e.w); req.rendered = true; return; }
    const transition = req.transition;
    let name = transition && TX[transition] ? transition : (transition === null && shows === 0 ? 'none' : pick(prev, e));
    if (transition === 'none' || pending > 1) name = 'none';
    if (REDUCED && name !== 'none') name = 'fade';
    shows++; lastTx = name;
    dlg.onShow(req.seq);
    setW(e.w); wheelFor(e);
    root.dataset.archetype = e.archetype;
    const oldEl = nowL.firstElementChild, newEl = makeSlide(e, true);
    [...nowL.children].slice(1).forEach(c => c.remove());   // an interrupted transition left extras
    cur = e; req.rendered = true; record(prev);
    busy = true;
    try { await TX[name]({ oldEl, newEl, entry: e }); }
    catch (err) { console.warn('stage: transition', name, err); nowL.innerHTML = ''; nowL.append(newEl); settle(e); }
    finally { busy = false; cam.getAnimations().forEach(a => a.cancel()); fx.innerHTML = ''; }
    [...nowL.children].filter(c => c !== newEl).forEach(c => c.remove());
    persist();
  }
  function show(archetype, data = {}, mode = 'wheel', wv = 0, transition = null) {
    data = data && typeof data === 'object' ? data : {};
    const e = { archetype, data: { ...data }, mode: mode === 'droste' ? 'droste' : 'wheel', w: clamp01(wv ?? cur?.w ?? 0), seg: segIdOf(data), t: Date.now() };
    if (e.archetype === 'threshold' && !e.data.qr) e.data.qr = qr;
    absorb(e.data);
    const req = latest = { entry: e, transition, seq: ++seq, rendered: false };
    pending++;
    chain = chain.then(() => doShow(req)).catch(err => console.warn('stage: show', err)).finally(() => { pending--; });
    return Promise.resolve();
  }

  // ---------- update: merge into the live slide; keyed elements move instead of redrawing ----------
  function update(patch = {}) {
    if (!patch || typeof patch !== 'object') return;
    if (latest && !latest.rendered) { latest.entry.data = { ...latest.entry.data, ...patch }; absorb(patch); return; }
    if (!cur) return;
    cur.data = { ...cur.data, ...patch };
    absorb(patch);
    if (patch.decree || patch.truths || patch.truth || patch.lit != null) wheelFor(cur);
    const el = [...nowL.children].at(-1);
    if (!el) return;
    const old = new Map([...el.querySelectorAll('[data-key]')].map(n => [n.dataset.key, n]));
    el.innerHTML = slideHTML(cur, true, new Set(old.keys()));
    el.classList.add('updated');
    const moved = [];
    for (const n of el.querySelectorAll('[data-key]')) {
      const o = old.get(n.dataset.key);
      if (o && o.style.left && (o.style.left !== n.style.left || o.style.top !== n.style.top)) { moved.push([n, n.style.left, n.style.top]); n.style.left = o.style.left; n.style.top = o.style.top; }
    }
    if (moved.length) { el.getBoundingClientRect(); for (const [n, l, t] of moved) { n.style.left = l; n.style.top = t; } }
    persist();
  }

  // ---------- the System dialog and the lying counter ----------
  const dlg = createDialogs($('.dlg-layer'), { getW, reduced: REDUCED, defaultTitle: () => stage.dialogTitle, seq: () => seq });
  function counter(text) {
    if (latest && !latest.rendered) { latest.entry.data = { ...latest.entry.data, counter: text || '' }; return; }
    if (cur) cur.data = { ...cur.data, counter: text || '' };
    const m = [...nowL.querySelectorAll(':scope > .slide > .meta')].at(-1);
    if (!m) return;
    if (m.textContent === (text || '')) return;
    m.textContent = text || '';
    if (!REDUCED) m.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600 });
  }

  const stage = {
    archetypes: ARCHETYPE_NAMES, transitions: TX_NAMES, durations: DURATIONS,
    dialogTitle: 'System',      // the title a dialog gets when its spec has none (3a sets "2026" after the reveal)
    show, update, counter, setW,
    dialog: spec => dlg.dialog(spec),
    dialogs: () => dlg.open(),
    closeDialogs: () => dlg.closeAll(),
    prophecy(pid) { mem.prophecy = pid || null; persist(); if (cur) update({}); },
    players(list) { register(list); persist(); },
    truth(text) { addTruth(text); if (cur) wheelFor(cur); persist(); },
    settled: () => chain,
    current: () => cur && { archetype: cur.archetype, data: cur.data, mode: cur.mode, w: cur.w, seg: cur.seg },
    history: () => mem.past.map(e => ({ archetype: e.archetype, seg: e.seg, mode: e.mode, t: e.t })),
    debug: () => ({ busy, pending, lastTx, shows, w, mode: root.dataset.mode, depth: +root.dataset.depth || 0, truths: [...mem.truths],
      prophecy: mem.prophecy, section: mem.section, plasmaFrames: field.frames(), dialogs: dlg.open().length }),
    reset() { mem = { past: [], segMem: {}, truths: [], prophecy: null, sigils: {}, section: 0 }; try { storage?.removeItem(KEY); } catch { /* ignore */ } },
  };
  return stage;
}
