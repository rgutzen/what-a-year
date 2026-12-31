// rounds/year.js — #4 Round 7, What Year Was This? (STORY §3 #4, decks.year = STORY §4.1).
// Closest +30 / +14 / +7; exact year +30 extra (not for ≈ items). Unknowable items: the room's median
// is the answer, and if more than half answer Never, the answer is Never and every Never scores +30.
// Room-decided answers join the room's truths (STORY §5).
// Chaos 'room-median' (H4d): a P or S item (not the opener) is scored by the room's median, as a U item.
import { scoreYear, yearLabel, fill } from '../scoring.js';
import { itemRound } from './_items.js';
import { show, counter, phoneVoice, addTruth, runOf, allTruths, guideSeconds, phoneCue, ok, no } from './_lib.js';

const REPLAY_LINES = { P1: 'Same ten days. Still missing.' };   // STORY §4.5.3 H13c
const deck = ctx => ctx.content?.decks?.year || [];
const itemOf = (ctx, id) => deck(ctx).find(d => d.id === id) || { id, cat: null, prompt: id, answer: null };
const unknowable = it => it.answer === 'median' || it.cat === 'unknowable';
// v2 (user note 4): the category is never shown (no label, nothing in the slide data); `cat` stays for
// the logic. Every item offers Never. The opener plays first, then two past items, then a random mix.
const PAST_FIRST = 2;
const hash = s => [...String(s)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 2166136261);
// Deterministic per position in the round (the vote opened at a reveal is read against the same list).
function candidates(ctx, base) {
  const q = ctx.timeline?.queue?.(), played = q?.played || [];
  const left = ctx.items.remaining();
  if (!left.length) return base;
  const nonOpener = played.filter(p => p.item !== ctx.seg.opener).length;
  const seed = hash(played.map(p => p.item).join(',') || 'start');
  const shuffled = left.map(i => i).sort((a, b) => hash(seed + a.id) - hash(seed + b.id));
  if (nonOpener < PAST_FIRST) {
    const past = shuffled.filter(i => i.cat === 'past');
    if (past.length) return past.slice(0, 3).map(i => i.id);
  }
  return shuffled.slice(0, 3).map(i => i.id);
}

function scoreOpts(ctx, r) {
  const s = ctx.seg.scoring || {};
  return { ranks: s.ranks, exact: s.exact, never: s.never, mode: r.chaos === 'room-median' ? 'room-median' : 'record', target: r.count ?? null };
}

export default itemRound({
  teaser: (ctx, id) => itemOf(ctx, id).teaser || id,
  votePrompt: ctx => ctx.seg.phone?.next?.prompt ?? phoneVoice(ctx, 'next') ?? 'Which year next?',
  candidates,
  async ask(ctx, id, r) {
    const it = itemOf(ctx, id), p = ctx.seg.phone?.guess || {};
    const secs = guideSeconds(p.seconds ?? ctx.seg.itemSeconds);
    // the phone shows the item's own question, the same words as the TV (v2 note 3)
    const prompt = it.prompt || p.prompt;
    r.input = ctx.ask('number', { prompt, era: p.era ?? true, never: true, min: null, max: null,
      voice: phoneVoice(ctx, 'input'), bce: phoneVoice(ctx, 'bce'), neverLabel: p.never ?? phoneVoice(ctx, 'never') }, { seconds: secs });
    counter(ctx, 'question');
    await show(ctx, 'question', { prompt, teaser: it.teaser, item: id, input: r.input, onPhone: phoneCue(ctx),
      count: 0, total: ctx.players().length, until: ctx.now() + secs * 1000 });
  },
  onAnswer(ctx, r, msg) { ctx.update({ count: Object.keys(ctx.answers(msg.input)).length, total: ctx.players().length }); },
  result(ctx, r) { return scoreYear(itemOf(ctx, r.item), ctx.answers(r.input), scoreOpts(ctx, r)); },
  async reveal(ctx, r, res) {
    const it = itemOf(ctx, r.item);
    const replay = r.run.includes('#');
    const closest = res.rows.filter(x => x.days > 0).map(x => ({ pid: x.pid, name: ctx.name(x.pid), value: x.value, label: yearLabel(x.value), days: x.days + (x.exact ? (ctx.seg.scoring?.exact ?? 30) : 0), rank: x.rank, exact: !!x.exact }));
    const guesses = Object.entries(ctx.answers(r.input)).map(([pid, v]) => ({ pid, value: v?.never ? 'never' : Number(v?.n) }));
    let line = (replay && (it.replayLine || REPLAY_LINES[it.id])) || it.reveal || '';
    counter(ctx, 'reveal', { year: res.answerLabel });
    if (!res.decided) {
      await show(ctx, 'spiral', { prompt: it.prompt, teaser: it.teaser, item: it.id, answer: res.answer, answerLabel: res.answerLabel,
        guesses, closest, line, approx: !!it.approx }, { transition: 'eclipse' });
      return;
    }
    // Decided by the room: "Official, by decision of this room: [median]." (+ "The record said [year]." for H4d)
    let decree = fill(ctx.seg.tv?.official ?? 'Official, by decision of this room: [median].', { median: res.answerLabel });
    if (res.record != null) decree += ' ' + fill(ctx.seg.tv?.record ?? 'The record said [year].', { year: yearLabel(res.record, { approx: !!it.approx }) });
    if (unknowable(it)) line = fill(line, { median: res.answerLabel });
    else line = decree;
    addTruth(ctx, `year:${it.id}`, `${it.teaser || it.prompt}: ${res.answerLabel}`, { prompt: it.prompt, answer: res.answer, decree });
    await show(ctx, 'decree', { question: it.prompt, teaser: it.teaser, item: it.id,
      options: res.never ? [{ label: 'Never', pids: Object.keys(ctx.answers(r.input)).filter(p => ctx.answers(r.input)[p]?.never) }] : [],
      decree, truths: allTruths(ctx).map(t => t.text), answer: res.answer, answerLabel: res.answerLabel, guesses, closest, line }, { transition: 'eclipse' });
  },
  // count n: the year the host reads out (spoken fallback, or a correction of the room's median).
  onCount(r, n) { r.count = n; },
  chaos: {
    'room-median': {
      can(ctx) {
        const cur = ctx.items.current();
        if (ctx.store.phase !== 'ask' || !cur) return ok();   // it will apply to the next item; checked there
        const it = itemOf(ctx, cur);
        if (unknowable(it)) return no('already an unknowable item');
        if (it.id === ctx.seg.opener) return no('not the opener');
        return ok();
      },
    },
  },
});
