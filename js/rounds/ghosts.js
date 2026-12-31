// rounds/ghosts.js — #7 Round 4, The Ghost of 2026: the players' drawings (STORY §3 #7).
// draw (2:30) → each phone guesses the authors of three drawings, never its own (1:30) → the reveal:
// the four most disputed ghosts (guesses spread over the most names), each in three steps (the drawing
// large, the guesses as bars per name, the artist's name), then the full gallery with names.
// +14 per correct attribution; the artist +3 per person who recognized them.
// Each reveal step after the first emits a timeline 'reveal' mark. Drawings never travel back to the
// phones, and the gallery's images are not copied into the round's store (they stay in the answers).
import { assignGhosts, guessesByDrawing, disputed, scoreGhosts, shuffle, fill } from '../scoring.js';
import { show, resumeView, roundCard, counter, phoneVoice, manualOr, override, revealStep, guideSeconds, phoneCue } from './_lib.js';

const STEPS = ['drawing', 'bars', 'artist'];

function imagesOf(ctx) {
  const st = ctx.store;
  return st.draw ? ctx.answers(st.draw) : {};
}
function entries(ctx, { names = false, upTo = null } = {}) {
  const imgs = imagesOf(ctx);
  return (ctx.store.drawings || []).map(d => {
    const e = { n: d.n, img: imgs[d.pid]?.img ?? null };
    if (names || (upTo && upTo.includes(d.n))) { e.pid = d.pid; e.name = ctx.name(d.pid); }
    return e;
  });
}
function guessCounts(ctx, n) {
  const by = guessesByDrawing(ctx.store.guess ? ctx.answers(ctx.store.guess) : {})[n] || {};
  return Object.fromEntries(Object.entries(by).map(([pid, l]) => [pid, l.length]));
}

// The slide for the current reveal step (also rebuilds it after a reload).
function stepData(ctx) {
  const st = ctx.store;
  if (st.phase === 'draw') return { prompt: ctx.seg.phone?.draw?.prompt || ctx.seg.tv?.draw, input: st.draw, onPhone: phoneCue(ctx), count: Object.keys(imagesOf(ctx)).length, total: ctx.players().length, until: st.drawUntil };
  if (st.phase === 'guess') return { prompt: ctx.seg.tv?.guess ?? 'Who drew which ghost?', entries: entries(ctx), onPhone: phoneCue(ctx), count: Object.keys(ctx.answers(st.guess || '') || {}).length, total: Object.keys(st.assign || {}).length, until: st.guessUntil };
  if (st.phase === 'reveal') {
    const si = st.si ?? 0, n = st.focus[Math.floor(si / STEPS.length)], step = STEPS[si % STEPS.length];
    const shown = st.focus.slice(0, Math.floor(si / STEPS.length) + (step === 'artist' ? 1 : 0));
    const d = { prompt: ctx.seg.tv?.guess ?? 'Who drew which ghost?', entries: entries(ctx, { upTo: shown }), focus: n, step };
    if (step !== 'drawing') d.guesses = guessCounts(ctx, n);
    if (step === 'artist') {
      const pid = st.drawings.find(x => x.n === n)?.pid;
      d.artist = { pid, name: ctx.name(pid) };
      d.line = fill(ctx.seg.tv?.artist ?? ctx.seg.host?.artist?.[0] ?? '[Name], who is this ghost?', { Name: ctx.name(pid) });
    }
    return d;
  }
  if (st.phase === 'gallery') return { prompt: ctx.seg.tv?.guess ?? 'Who drew which ghost?', entries: entries(ctx, { names: true }), names: true };
  return {};
}
const showStep = (ctx, transition = null) => show(ctx, 'gallery', stepData(ctx), { keep: false, transition });
const showQuestion = ctx => show(ctx, 'question', stepData(ctx), { keep: false });

const mod = {
  async start(ctx) { await roundCard(ctx, { prompt: ctx.seg.tv?.draw }); },
  async next(ctx) {
    const st = ctx.store, ph = ctx.seg.phone || {};
    if (st.phase === 'card') {
      const secs = guideSeconds(ph.draw?.seconds ?? 150);
      st.draw = ctx.ask('draw', { prompt: ph.draw?.prompt ?? ctx.seg.tv?.draw, voice: phoneVoice(ctx, 'draw') }, { seconds: secs });
      st.drawUntil = ctx.now() + secs * 1000; st.phase = 'draw';
      counter(ctx);
      await showQuestion(ctx);
      return;
    }
    if (st.phase === 'draw') {
      ctx.close(st.draw);
      const drawers = shuffle(Object.entries(imagesOf(ctx)).filter(([, v]) => v?.img).map(([pid]) => pid));
      st.drawings = drawers.map((pid, i) => ({ n: i + 1, pid }));
      if (st.drawings.length < 2) { st.phase = 'gallery'; await showStep(ctx, 'eclipse'); return; }   // nothing to guess
      st.assign = assignGhosts(st.drawings, ctx.players().map(p => p.pid), { k: ph.guess?.count ?? 3 });
      const secs = guideSeconds(ph.guess?.seconds ?? 90);
      const per = Object.fromEntries(Object.entries(st.assign).map(([pid, ns]) => [pid, { items: ns.map(n => ({ n })) }]));
      st.guess = ctx.ask('guess-author', { prompt: ph.guess?.prompt ?? 'Who drew ghost [n]?', items: [], voice: phoneVoice(ctx, 'guess') },
        { to: Object.keys(per), per, seconds: secs });
      st.guessUntil = ctx.now() + secs * 1000; st.phase = 'guess';
      await showStep(ctx, 'seed');
      ctx.save();
      return;
    }
    if (st.phase === 'guess') return revealStep(ctx, mod);
    if (st.phase === 'reveal') {
      st.si = (st.si ?? 0) + 1;
      if (st.si >= st.focus.length * STEPS.length) { st.phase = 'gallery'; await showStep(ctx); ctx.save(); return; }
      await showStep(ctx);
      ctx.timeline?.mark?.('reveal', { run: ctx.run, item: null, ghost: st.focus[Math.floor(st.si / STEPS.length)], step: STEPS[st.si % STEPS.length] });
      ctx.save();
      return;
    }
    return 'done';
  },
  onItem(ctx, msg) {
    const st = ctx.store;
    if (msg.input === st.draw || msg.input === st.guess) ctx.update({ count: Object.keys(ctx.answers(msg.input)).length });
  },
  async reveal(ctx) {
    const st = ctx.store;
    if (st.phase === 'card' || st.phase === 'draw') return false;      // too early: nothing to reveal yet
    if (st.phase === 'guess') {
      ctx.close(st.guess);
      const by = guessesByDrawing(ctx.answers(st.guess));
      st.focus = disputed(st.drawings, by, { count: ctx.seg.reveal?.count ?? 4 });
      st.si = 0; st.phase = st.focus.length ? 'reveal' : 'gallery';
      await showStep(ctx, 'eclipse');
      ctx.save();
      return;
    }
    await showStep(ctx);   // a re-reveal after an override: show the current step again
  },
  score(ctx) {
    const st = ctx.store;
    return manualOr(ctx, st.drawings && st.guess ? scoreGhosts(st.drawings, ctx.answers(st.guess), ctx.seg.scoring) : []);
  },
  override(ctx, args) { return override(ctx, args); },
  async resume(ctx) {
    const st = ctx.store;
    if (['draw', 'guess', 'reveal', 'gallery'].includes(st.phase)) { await show(ctx, st.phase === 'draw' ? 'question' : 'gallery', stepData(ctx), { keep: false, transition: null }); return; }
    if (!(await resumeView(ctx))) await mod.start(ctx);
  },
};
export default mod;
