// rounds/thennow.js — #6 Round 5, Then / Now (STORY §3 #6): crossed pairs.
// The TV joins one player's "then" with another player's "now", anonymously; ~5 crossed pairs, then
// one pair by the same author: "This one belongs together." Entries marked "Only for me" are never
// shown. +14 for every player (equal award). Each pair after the first emits a timeline 'reveal' mark,
// so a haunt point can say "after the 2nd crossed pair" (n = 2).
// Chaos 'present-first' (H6b): the next crossed pair reads "Now it is true that I … On the 1st of
// January 2026, it was true that I …".
import { crossPairs, pairSentence, equalAwards } from '../scoring.js';
import { show, resumeView, roundCard, counter, phoneVoice, playerPids, manualOr, override, effectOf, ok, no, revealStep, guideSeconds, phoneCue } from './_lib.js';

const entriesOf = ctx => Object.entries(ctx.store.input ? ctx.answers(ctx.store.input) : {}).map(([pid, v]) => ({
  pid, then: v?.fields?.then ?? '', now: v?.fields?.now ?? '', private: !!v?.private }));

async function showPair(ctx, i) {
  const st = ctx.store, pair = st.pairs[i];
  if (!pair) return;
  if (!pair.same && st.presentFirst && st.presentFirstAt == null) st.presentFirstAt = i;
  const presentFirst = st.presentFirstAt === i;
  const sentence = pairSentence(pair, { template: ctx.seg.tv?.pair, presentFirst });
  await show(ctx, 'crossed-pair', { then: pair.then, now: pair.now, same: pair.same, sentence, presentFirst,
    line: pair.same ? (ctx.seg.tv?.last ?? 'This one belongs together.') : '', index: i + 1, total: st.pairs.length },
    { transition: i === 0 ? 'eclipse' : null });
}

const mod = {
  async start(ctx) { await roundCard(ctx, { prompt: ctx.seg.tv?.prompt }); },
  async next(ctx) {
    const st = ctx.store;
    if (st.phase === 'card') {
      const p = ctx.seg.phone?.write || {};
      const secs = guideSeconds(p.seconds ?? 120);
      const fields = (p.fields || []).map((f, i) => ({ ...f, voice: phoneVoice(ctx, i ? 'second' : 'first') }));
      st.input = ctx.ask('longtext', { prompt: p.prompt, fields, private: p.private ?? { label: 'Only for me' } }, { seconds: secs });
      st.phase = 'write';
      counter(ctx);
      await show(ctx, 'question', { prompt: p.prompt || ctx.seg.tv?.prompt, input: st.input, onPhone: phoneCue(ctx), count: 0, total: ctx.players().length, until: ctx.now() + secs * 1000 });
      return;
    }
    if (st.phase === 'write') return revealStep(ctx, mod);
    if (st.phase === 'pairs') {
      st.i = (st.i ?? 0) + 1;
      if (st.i >= st.pairs.length) return 'done';
      await showPair(ctx, st.i);
      ctx.timeline?.mark?.('reveal', { run: ctx.run, item: null, pair: st.i + 1 });
      ctx.save();
      return;
    }
    return 'done';
  },
  onItem(ctx, msg) {
    if (msg.input === ctx.store.input) ctx.update({ count: Object.keys(ctx.answers(msg.input)).length, total: ctx.players().length });
  },
  async reveal(ctx) {
    const st = ctx.store;
    if (st.phase === 'pairs') { await showPair(ctx, st.i ?? 0); return; }   // a re-reveal (override)
    if (st.phase !== 'write') return false;
    if (st.input) ctx.close(st.input);
    st.pairs = crossPairs(entriesOf(ctx), { pairs: ctx.seg.reveal?.pairs ?? 5 });
    st.i = 0; st.phase = 'pairs';
    if (!st.pairs.length) { await show(ctx, 'round-card', { prompt: 'Every sentence stayed private.', upcoming: [] }); st.pairs = []; ctx.save(); return; }
    await showPair(ctx, 0);
    ctx.save();
  },
  score(ctx) { return manualOr(ctx, equalAwards(playerPids(ctx), ctx.seg.scoring?.everyone ?? 14)); },
  override(ctx, args) { return override(ctx, args); },
  canChaos(ctx, effect) {
    if (effectOf(effect).name !== 'present-first') return no('thennow has no chaos ' + effectOf(effect).name);
    const st = ctx.store;
    if (st.phase !== 'pairs') return ok();      // before the pairs exist; the first crossed pair after it reads present first
    const left = st.pairs.slice((st.i ?? 0) + 1).filter(p => !p.same).length;
    return left ? ok() : no('no crossed pair left before the same-author pair');
  },
  chaos(ctx, effect) {
    const g = mod.canChaos(ctx, effect); if (!g.ok) return g;
    ctx.store.presentFirst = true; ctx.store.presentFirstAt = null; ctx.save();
    return ok();
  },
  async resume(ctx) { if (!(await resumeView(ctx))) await mod.start(ctx); },
};
export default mod;
