// rounds/midnight.js — #14 Round 0, Midnight (STORY §3 #14 and §5): the message in two modes.
// A kept message never leaves its phone (the input sends {share: false} without text). A shared one
// arrives as {text, share: true} and is stored with the writer's sigil and without the name, in
// store.shared, for js/midnight.js (3b) to deliver to every phone and open at 00:00. The room's truths
// (every decree and room-decided year) are collected into store.truths for the 00:00 slide.
// +14 for every player when the round ends (equal award).
import { equalAwards } from '../scoring.js';
import { show, resumeView, roundCard, counter, phoneVoice, playerPids, manualOr, override, sigilOf, allTruths, revealStep, guideSeconds, phoneCue } from './_lib.js';

export function sharedOf(ctx) {
  const st = ctx.store;
  return Object.entries(st.input ? ctx.answers(st.input) : {})
    .filter(([, v]) => v?.share === true && String(v.text ?? '').trim())
    .map(([pid, v]) => ({ text: String(v.text).trim(), sigil: sigilOf(ctx, pid) }));
}

const mod = {
  async start(ctx) { await roundCard(ctx, { prompt: ctx.seg.tv?.prompt }); },
  async next(ctx) {
    const st = ctx.store;
    if (st.phase === 'card') {
      const p = ctx.seg.phone?.message || {}, secs = guideSeconds(p.seconds ?? 90);
      st.input = ctx.ask('midnight', { prompt: p.prompt, keep: p.keep, share: p.share, voice: phoneVoice(ctx, 'writing') }, { seconds: secs });
      st.phase = 'write';
      counter(ctx);
      await show(ctx, 'question', { prompt: p.prompt || ctx.seg.tv?.prompt, input: st.input, onPhone: phoneCue(ctx), count: 0, total: ctx.players().length, until: ctx.now() + secs * 1000 });
      return;
    }
    if (st.phase === 'write') return revealStep(ctx, mod);
    return 'done';
  },
  onItem(ctx, msg) {
    if (msg.input === ctx.store.input) ctx.update({ count: Object.keys(ctx.answers(msg.input)).length, total: ctx.players().length });
  },
  async reveal(ctx) {
    const st = ctx.store;
    if (st.phase !== 'write' && st.phase !== 'sealed') return false;
    if (st.input) ctx.close(st.input);
    st.shared = sharedOf(ctx);
    st.truths = allTruths(ctx).map(t => t.text);
    st.kept = Object.values(ctx.answers(st.input || '') || {}).filter(v => v?.share === false).length;
    st.phase = 'sealed';
    ctx.say?.(ctx.content?.voice?.midnight?.phone?.after ?? 'sealed. it will find you at 00:00.');
    // Low w: the hush. The messages stay sealed until 00:00, so the slide shows only how many there are.
    await show(ctx, 'midnight', { year: '2027', truths: [], messages: [], sealed: true, count: st.shared.length + st.kept, shared: st.shared.length, kept: st.kept }, { transition: 'freeze' });
    ctx.save();
  },
  score(ctx) { return manualOr(ctx, equalAwards(playerPids(ctx), ctx.seg.scoring?.everyone ?? 14)); },
  override(ctx, args) { return override(ctx, args); },
  async resume(ctx) { if (!(await resumeView(ctx))) await mod.start(ctx); },
};
export default mod;
