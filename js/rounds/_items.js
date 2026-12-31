// rounds/_items.js — the flow of an item-heavy round (Round 7, Round 3), STORY §1.4. Not a round module.
//
//   card ──next──▶ ask(item) ──next──▶ reveal(item) + the room's vote on the next item ──next──▶ ask(…)
//                                                     └── no items left, the round's timer is up, or a skip ──▶ done
//
// The opener plays first; a forced item (a rewind) plays next whatever the vote said, and even after
// the timer. When the timer is up the current item finishes and the round ends. A replay segment
// (`year~1`, inserted by a rewind after the round) skips the card and plays its one item.
// The vote is an ordinary group-choice input opened at the reveal and read at the next tap, so nothing
// waits on it and the conductor can always move on.
import { show, resumeView, roundCard, runOf, manualOr, override, openNextVote, readNextVote, onVote, phoneCue, roundTimerLeft, forcedNext, isReplay, effectOf, ok, no } from './_lib.js';

export function itemRound(spec) {
  // spec.candidates(ctx, base) may reorder or filter the timeline's candidates (Year: v2 note 4). It must be
  // deterministic: the vote opened at a reveal is read at the next tap against the same list.
  const candidates = ctx => {
    const base = ctx.items.candidates(3);
    if (!spec.candidates || forcedNext(ctx) || base.length <= 1) return base;
    return spec.candidates(ctx, base) || base;
  };
  async function beginNext(ctx) {
    const st = ctx.store;
    const forced = forcedNext(ctx);
    const cands = candidates(ctx);
    if (!cands.length || (!forced && roundTimerLeft(ctx) <= 0)) {
      if (st.voteInput) { ctx.close(st.voteInput); st.voteInput = null; }
      st.phase = 'over'; ctx.save();
      return 'done';
    }
    let pick;
    if (forced) { pick = cands[0]; if (st.voteInput) { ctx.close(st.voteInput); st.voteInput = null; } }
    else pick = readNextVote(ctx, cands, spec.rng).pick;
    const run = ctx.items.begin(pick);
    st.t0 ||= ctx.now();
    const r = runOf(ctx, run);
    r.item = pick; r.openedAt = ctx.now();
    if (st.pending?.length) { r.chaos = st.pending.shift(); }   // a chaos effect waiting for the next item
    st.phase = 'ask';
    await spec.ask(ctx, pick, r);
    ctx.save();
  }

  const mod = {
    async start(ctx) {
      if (isReplay(ctx)) { await beginNext(ctx); return; }
      await roundCard(ctx, { prompt: spec.intro?.(ctx) ?? ctx.seg.tv?.intro });
    },
    async next(ctx) {
      if (ctx.store.phase === 'ask') return 'reveal';
      return beginNext(ctx);
    },
    async onItem(ctx, msg) {
      if (onVote(ctx, msg)) return;   // the next-item vote closes once everyone voted (v2 note 1)
      const r = ctx.store.runs?.[msg.run];
      if (r && msg.input === r.input && ctx.store.phase === 'ask') await spec.onAnswer?.(ctx, r, msg);
    },
    async reveal(ctx) {
      const st = ctx.store, r = runOf(ctx);
      if (!r.item) return;          // nothing playing (the card, or the round is over)
      if (r.input) ctx.close(r.input);
      const res = await spec.result(ctx, r);
      r.awards = res.awards;
      st.phase = 'revealed';
      await spec.reveal(ctx, r, res);
      // The room votes on the next item while this one is revealed.
      const cands = candidates(ctx);
      if (!forcedNext(ctx) && roundTimerLeft(ctx) > 0 && cands.length >= 2) {
        const prompt = typeof spec.votePrompt === 'function' ? spec.votePrompt(ctx) : spec.votePrompt;
        openNextVote(ctx, cands, id => spec.teaser(ctx, id), { prompt });
        ctx.update?.({ onPhone: phoneCue(ctx), votePrompt: prompt });   // the room votes on its phones (v2 note 3)
      }
      ctx.save();
    },
    score(ctx) { return manualOr(ctx, runOf(ctx).awards || []); },
    override(ctx, args) { return override(ctx, args, spec.onCount); },
    canChaos(ctx, effect) {
      const { name } = effectOf(effect);
      if (!spec.chaos?.[name]) return no(`${ctx.def.kind} has no chaos ${name}`);
      return spec.chaos[name].can ? spec.chaos[name].can(ctx) : ok();
    },
    // A chaos effect applies to the current item while it is not revealed, else to the next item.
    chaos(ctx, effect) {
      const { name, by } = effectOf(effect);
      const g = mod.canChaos(ctx, effect); if (!g.ok) return g;
      const st = ctx.store, cur = ctx.items.current();
      if (cur && st.phase === 'ask') { const r = runOf(ctx); r.chaos = name; r.chaosBy = by ?? null; }
      else (st.pending ||= []).push(name);
      ctx.save();
      return ok();
    },
    async resume(ctx) { if (!(await resumeView(ctx))) await mod.start(ctx); },
  };
  return mod;
}
