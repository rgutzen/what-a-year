// rounds/consensus.js — #9 Round 3, Consensus Reality (STORY §3 #9, decks.consensus = STORY §4.2).
// +21 for each player in the majority. Free text is a vote for what it says: answers that match after
// normalizing form one group (scoring.normalizeFree); a group of two or more appears as an extra option
// and can win; single free texts scroll past as "Minority reports". Ties: all tied answers are true.
// On top of the deterministic grouping, an optional LLM merge of synonyms runs through the oracle
// (scoring.llmMergeConsensus); with no key, a timeout or an error, the deterministic grouping stands.
// Chaos 'minority-decree' (H9e): the next question's decree is the least-voted answer with a vote.
// A rewound question (H9f) decrees again: "Previously, by decision of this room: [old]. Now: [new]."
import { groupConsensus, decideConsensus, llmMergeConsensus, fill } from '../scoring.js';
import { itemRound } from './_items.js';
import { show, counter, phoneVoice, addTruth, storesOf, allTruths, guideSeconds, phoneCue, ok, no } from './_lib.js';

const MERGE_MS = 5000;
const deck = ctx => ctx.content?.decks?.consensus || [];
const qOf = (ctx, id) => deck(ctx).find(d => d.id === id) || { id, question: id, options: [] };
const optionsOf = q => (q.freeOnly ? [] : q.options || []);

const liveTally = (ctx, r) => {
  const q = qOf(ctx, r.item);
  const dec = decideConsensus(groupConsensus(optionsOf(q), ctx.answers(r.input)));
  return { options: dec.options.map(o => o.label), tally: Object.fromEntries(dec.options.map(o => [o.label, o.pids])) };
};

// The decree this question had before, in this round or an earlier play of it (a rewind).
function oldDecree(ctx, id) {
  let best = null;
  for (const st of storesOf(ctx, ctx.def?.of || ctx.id)) {
    const t = st.truths?.[`consensus:${id}`];
    if (t && (!best || t.t > best.t)) best = t;
  }
  return best;
}

export default itemRound({
  teaser: (ctx, id) => qOf(ctx, id).teaser || id,
  votePrompt: ctx => ctx.seg.phone?.next?.prompt ?? phoneVoice(ctx, 'next') ?? 'Which question next?',
  async ask(ctx, id, r) {
    const q = qOf(ctx, id), p = ctx.seg.phone?.answer || {};
    const secs = guideSeconds(p.seconds ?? ctx.seg.itemSeconds);
    r.input = ctx.ask('choice', { prompt: q.question, options: optionsOf(q), free: { prompt: p.free?.prompt ?? 'Or say what is true: …', max: p.free?.max ?? 40, voice: phoneVoice(ctx, 'free') },
      voice: phoneVoice(ctx, 'vote') }, { seconds: secs });
    counter(ctx);
    await show(ctx, 'question', { prompt: q.question, teaser: q.teaser, item: id, options: optionsOf(q), tally: {}, input: r.input, onPhone: phoneCue(ctx),
      count: 0, total: ctx.players().length, until: ctx.now() + secs * 1000 });
  },
  onAnswer(ctx, r, msg) {
    ctx.update({ count: Object.keys(ctx.answers(msg.input)).length, total: ctx.players().length, ...liveTally(ctx, r) });
  },
  async result(ctx, r) {
    const q = qOf(ctx, r.item);
    const grouping = groupConsensus(optionsOf(q), ctx.answers(r.input));
    const merged = await llmMergeConsensus(ctx.oracle, q.question, grouping, { timeoutMs: MERGE_MS });
    r.merge = { source: merged.source, why: merged.why ?? null };
    const mode = r.chaos === 'minority-decree' ? 'minority' : 'majority';
    return decideConsensus(merged, { mode, days: ctx.seg.scoring?.majority ?? 21 });
  },
  async reveal(ctx, r, res) {
    const q = qOf(ctx, r.item);
    const answer = res.decree;
    const old = oldDecree(ctx, q.id);
    let decree;
    if (!answer) decree = '';
    else if (old && old.run !== r.run) decree = fill('Previously, by decision of this room: [old]. Now: [new].', { old: old.text, new: answer });
    else if (res.mode === 'minority') decree = fill(ctx.seg.tv?.minorityDecree ?? 'By decision of this room\'s minority, it is now true that: [answer].', { answer });
    else decree = fill(ctx.seg.tv?.decree ?? 'By decision of this room, it is now true that: [answer].', { answer });
    if (answer) addTruth(ctx, `consensus:${q.id}`, answer, { question: q.question, decree, minority: res.mode === 'minority' });
    counter(ctx);
    await show(ctx, 'decree', {
      question: q.question, teaser: q.teaser, item: q.id,
      options: res.options.map(o => ({ label: o.label, pids: o.pids, extra: o.extra, won: o.won })),
      decree, truths: allTruths(ctx).map(t => t.text),
      minority: res.minority.map(m => m.text), minorityLabel: ctx.seg.tv?.minority ?? 'Minority reports',
      line: q.reveal ? fill(q.reveal, { answer }) : '', merge: r.merge?.source,
    }, { transition: 'eclipse' });
  },
  chaos: {
    'minority-decree': {
      can(ctx) {
        // "the round is not ending after this item": there must be a next question to apply it to
        if (ctx.store.phase === 'ask') return ok();
        return ctx.items.candidates(3).length && !ctx.items.ended() ? ok() : no('no next question');
      },
    },
  },
});
