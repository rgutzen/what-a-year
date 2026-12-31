// rounds/red.js — #3 Round 8, Red asked (phase 'ask') and #8 Round 8 returned (phase 'reveal'),
// STORY §3 #3 and #8: the delayed reveal. #3 opens the yes/no and the count together (the phone shows
// them one after the other) and reveals nothing. #8 reads #3's store through ctx.peek(seg.from).
// Individual yes/no answers are never shown. Closest to the count of "yes": +30 / +14 / +7.
import { rankClosest, awardsOf, fill } from '../scoring.js';
import { show, resumeView, roundCard, counter, phoneVoice, runOf, override, manualOr, clockTokens, revealStep } from './_lib.js';

const phaseOf = ctx => ctx.seg.phase || (ctx.seg.from ? 'reveal' : 'ask');
const countOf = v => { const n = Number(v && typeof v === 'object' ? v.n : v); return Number.isFinite(n) ? n : null; };

// The truth and the guesses, from the asked segment's store.
export function redResult(ctx) {
  const asked = ctx.peek(ctx.seg.from || 'red-asked');
  const wearing = asked.wearing ? ctx.answers(asked.wearing) : {};
  const guesses = asked.count ? ctx.answers(asked.count) : {};
  const r = runOf(ctx);
  const k = r.count ?? Object.values(wearing).filter(v => v?.yes === true || v === true).length;
  const n = r.count != null ? Math.max(r.count, ctx.players().length) : (Object.keys(wearing).length || ctx.players().length);
  const vals = Object.fromEntries(Object.entries(guesses).map(([p, v]) => [p, countOf(v)]).filter(([, v]) => v != null));
  const rows = rankClosest(vals, k, ctx.seg.scoring?.ranks, { reason: 'closest red count' });
  return { k, n, vals, rows, awards: awardsOf(rows) };
}

const ask = {
  async start(ctx) { await roundCard(ctx, { prompt: ctx.seg.tv?.prompt }); },
  async next(ctx) {
    const st = ctx.store, p = ctx.seg.phone || {};
    if (st.phase === 'card') {
      const n = ctx.players().length;
      st.wearing = ctx.ask('yesno', { prompt: p.wearing?.prompt, yes: p.wearing?.yes ?? 'Yes', no: p.wearing?.no ?? 'No', voice: phoneVoice(ctx, 'input') });
      st.count = ctx.ask('number', { prompt: p.count?.prompt, min: p.count?.min ?? 0, max: p.count?.max === 'players' || p.count?.max == null ? n : p.count.max, era: false, never: false, voice: phoneVoice(ctx, 'input') });
      st.phase = 'ask';
      counter(ctx);
      await show(ctx, 'question', { prompt: ctx.seg.tv?.prompt, input: st.count, count: 0, total: n });
      return;
    }
    if (st.phase === 'ask') {
      // No reveal now: "The answer exists. You will see it later." The inputs close when the segment ends.
      st.phase = 'after';
      await show(ctx, 'question', { prompt: ctx.seg.tv?.after ?? 'The answer exists. You will see it later.', input: st.count,
        count: Object.keys(ctx.answers(st.count)).length, total: ctx.players().length });
      return;
    }
    return 'done';
  },
  onItem(ctx, msg) {
    if (msg.input === ctx.store.count) ctx.update({ count: Object.keys(ctx.answers(msg.input)).length, total: ctx.players().length });
  },
  // The conductor's "reveal" here only moves on to the "later" slide; nothing is scored at #3.
  async reveal(ctx) { if (ctx.store.phase === 'ask') await ask.next(ctx); },
  score() { return []; },
  end(ctx) { ctx.store.closedAt = ctx.now(); },
};

const reveal = {
  async start(ctx) {
    ctx.store.phase = 'intro';
    counter(ctx, null, clockTokens(ctx));
    const asked = ctx.peek(ctx.seg.from || 'red-asked');
    await show(ctx, 'returned', { prompt: ctx.seg.tv?.intro, nested: asked.view ?? null, answerLabel: '', guesses: [], closest: [] }, { transition: ctx.seg.transition ?? 'dive' });
  },
  next(ctx) { return ctx.store.phase === 'intro' ? revealStep(ctx, reveal) : 'done'; },
  async reveal(ctx) {
    const res = redResult(ctx), asked = ctx.peek(ctx.seg.from || 'red-asked');
    ctx.store.phase = 'revealed';
    await show(ctx, 'returned', {
      prompt: ctx.seg.tv?.intro, nested: asked.view ?? null,
      answer: res.k, answerLabel: fill(ctx.seg.tv?.answer ?? '[k] of [n] of you are wearing red underwear.', { k: res.k, n: res.n }),
      guesses: Object.entries(res.vals).map(([pid, value]) => ({ pid, value })),
      closest: res.rows.filter(r => r.days > 0).map(r => ({ pid: r.pid, name: ctx.name(r.pid), value: r.value, days: r.days, rank: r.rank })),
    }, { transition: 'eclipse' });
  },
  score(ctx) { return manualOr(ctx, redResult(ctx).awards); },
  // count: the hands-up count from the spoken fallback replaces the "yes" count.
  override(ctx, args) { return override(ctx, args, (r, n) => { r.count = n; }); },
};

const pick = ctx => (phaseOf(ctx) === 'reveal' ? reveal : ask);
export default {
  start: ctx => pick(ctx).start(ctx),
  next: ctx => pick(ctx).next(ctx),
  onItem: (ctx, msg) => pick(ctx).onItem?.(ctx, msg),
  reveal: ctx => pick(ctx).reveal(ctx),
  score: ctx => pick(ctx).score(ctx),
  end: ctx => pick(ctx).end?.(ctx),
  override: (ctx, args) => (pick(ctx).override ? pick(ctx).override(ctx, args) : override(ctx, args)),
  async resume(ctx) { if (!(await resumeView(ctx))) await pick(ctx).start(ctx); },
};
