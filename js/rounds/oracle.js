// rounds/oracle.js — #11 Round 1, The Oracle (STORY §3 #11, persona and deck §4.3).
// ask (140 chars, 1:30) → every question becomes an item and its card is prefetched at once (oracle.js
// falls back to the deck) → public reading: the opener-free group choice among three unread questions,
// the host reads the question, the card turns (name first, answer after a pause) until the 4-minute
// timer or a skip → "Look at your phone": every phone shows its own question and card (a `show` input,
// per player) → +14 for every player (equal award, under the run key 'oracle').
// Chaos 'answer-first' (H11b): the next card turns before its question is shown.
// The card number (deck cards have `n`) is kept in store.runs[run].card, so the ghost's H11e can check
// for card 13.
import { equalAwards, shuffle } from '../scoring.js';
import { show, resumeView, roundCard, counter, phoneVoice, playerPids, runOf, manualOr, override, openNextVote, readNextVote, onVote, roundTimerLeft, effectOf, ok, no, revealStep, guideSeconds, phoneCue } from './_lib.js';

const UNKNOWN = { name: 'The Unwritten Card', answer: 'The answer is still being written. Ask again after midnight.', source: 'none' };

async function cardFor(ctx, id) {
  const q = ctx.store.questions?.[id]; if (!q) return UNKNOWN;
  try { return (await (ctx.oracle?.get?.(id) || ctx.oracle?.prefetch?.(id, q.text) || ctx.oracle?.ask?.(q.text, { seed: id }))) || UNKNOWN; }
  catch { return UNKNOWN; }
}
const slimCard = c => ({ name: c.name, answer: c.answer, source: c.source, ...(c.n != null ? { n: c.n } : {}), ...(c.echoes ? { echoes: c.echoes } : {}) });

async function showItem(ctx, r, turned) {
  const q = ctx.store.questions[r.item];
  const card = r.cardData;
  const hideQuestion = r.answerFirst && !turned;
  await show(ctx, 'oracle-card', { question: hideQuestion ? '' : q.text, card: turned || r.answerFirst ? card : { name: '', answer: '' },
    turned: turned || !!r.answerFirst, answerFirst: !!r.answerFirst, echo: turned || r.answerFirst ? card.echoes ?? undefined : undefined },
    { transition: turned ? 'turn' : null });
}

async function beginNext(ctx) {
  const st = ctx.store;
  const forced = (ctx.timeline?.queue?.()?.forced?.length || 0) > 0;
  const cands = ctx.items.candidates(3);
  if (!cands.length || (!forced && roundTimerLeft(ctx) <= 0)) {
    if (st.voteInput) ctx.close(st.voteInput), st.voteInput = null;
    return endReading(ctx);
  }
  const pick = forced ? cands[0] : readNextVote(ctx, cands).pick;
  const run = ctx.items.begin(pick);
  st.t0 ||= ctx.now();
  const r = runOf(ctx, run);
  r.item = pick;
  if (st.answerFirstNext) { r.answerFirst = true; st.answerFirstNext = false; }
  const card = await cardFor(ctx, pick);
  r.cardData = slimCard(card); r.card = card.n ?? null;
  st.phase = 'read';
  await showItem(ctx, r, false);
  ctx.save();
}

async function endReading(ctx) {
  const st = ctx.store;
  if (ctx.items.current()) ctx.items.end();
  st.phase = 'end';
  counter(ctx, 'end');
  await show(ctx, 'oracle-card', { question: '', card: { name: '', answer: '' }, line: ctx.seg.tv?.end ?? 'Look at your phone. The year has answered you, too.' });
  ctx.save();
  return revealStep(ctx, mod);   // the end slide is this round's reveal: it sends the phones their cards and scores +14
}

const mod = {
  async start(ctx) { await roundCard(ctx, { prompt: ctx.seg.tv?.intro }); },
  async next(ctx) {
    const st = ctx.store;
    if (st.phase === 'card') {
      const p = ctx.seg.phone?.ask || {}, secs = guideSeconds(p.seconds ?? 90);
      st.ask = ctx.ask('ask', { prompt: p.prompt, max: p.max ?? 140, note: p.note, voice: phoneVoice(ctx, 'ask') }, { seconds: secs });
      st.questions = {}; st.phase = 'ask';
      counter(ctx);
      await show(ctx, 'question', { prompt: p.prompt || ctx.seg.tv?.intro, input: st.ask, onPhone: phoneCue(ctx), count: 0, total: ctx.players().length, until: ctx.now() + secs * 1000 });
      ctx.save();
      return;
    }
    if (st.phase === 'ask') {
      ctx.close(st.ask);
      if (!Object.keys(st.questions).length) return endReading(ctx);
      return beginNext(ctx);
    }
    if (st.phase === 'read') {
      const r = runOf(ctx);
      st.phase = 'turned';
      await showItem(ctx, r, true);
      ctx.timeline?.mark?.('reveal', { run: r.run, item: r.item, card: r.card });   // n counts the public readings (H11b, H11c); card for H11e
      const cands = ctx.items.candidates(3);
      ctx.items.end();
      if (roundTimerLeft(ctx) > 0 && cands.length >= 2) {
        const prompt = ctx.seg.phone?.next?.prompt ?? phoneVoice(ctx, 'next') ?? 'Which question next?';
        openNextVote(ctx, cands, id => st.questions[id]?.text?.slice(0, 60) ?? id, { prompt });
        ctx.update?.({ onPhone: phoneCue(ctx), votePrompt: prompt });
      }
      ctx.save();
      return;
    }
    if (st.phase === 'turned') return beginNext(ctx);
    if (st.phase === 'end') return revealStep(ctx, mod);
    return 'done';
  },
  onItem(ctx, msg) {
    const st = ctx.store;
    if (onVote(ctx, msg)) return;   // the next-question vote closes once everyone voted (v2 note 1)
    if (msg.input !== st.ask) return;
    const text = String(msg.value?.text ?? '').trim(); if (!text) return;
    const id = 'q' + (Object.keys(st.questions).length + 1);
    st.questions[id] = { pid: msg.pid, text };
    ctx.items.add([{ id, cat: null }]);
    ctx.oracle?.prefetch?.(id, text)?.catch?.(() => {});   // the card is ready by its reveal (DESIGN §3)
    ctx.update({ count: Object.keys(ctx.answers(st.ask)).length, total: ctx.players().length });
    ctx.save();
  },
  async reveal(ctx) {
    const st = ctx.store;
    if (st.phase === 'read') { await mod.next(ctx); return; }           // "reveal" turns the card
    if (st.phase !== 'end' && st.phase !== 'done') return false;
    if (st.phase === 'end') {
      const per = {};
      for (const [id, q] of Object.entries(st.questions || {})) {
        const c = await cardFor(ctx, id);
        per[q.pid] = { title: q.text, text: `${c.name} — ${c.answer}`, card: slimCard(c), voice: phoneVoice(ctx, 'card') };
      }
      if (Object.keys(per).length) st.cards = ctx.ask('show', { title: '', text: '' }, { to: Object.keys(per), per, owner: 'round' });
      st.phase = 'done';
      ctx.save();
    }
  },
  score(ctx) { return ctx.run === (ctx.def?.of || ctx.id) || ctx.store.phase === 'done' ? manualOr(ctx, equalAwards(playerPids(ctx), ctx.seg.scoring?.everyone ?? 14)) : []; },
  override(ctx, args) { return override(ctx, args); },
  canChaos(ctx, effect) {
    if (effectOf(effect).name !== 'answer-first') return no('oracle has no chaos ' + effectOf(effect).name);
    return ctx.items.candidates(3).length ? ok() : no('no unread question left');
  },
  chaos(ctx, effect) {
    const g = mod.canChaos(ctx, effect); if (!g.ok) return g;
    ctx.store.answerFirstNext = true; ctx.save(); return ok();
  },
  async resume(ctx) { if (!(await resumeView(ctx))) await mod.start(ctx); },
};
export default mod;
export { shuffle };
