// rounds/descendants.js — #10 Round 2, The Descendants (STORY §3 #10).
// write (80 chars, 1:30) → vote on the others' entries (own entry left out, via `per`) → the top three,
// third to first, each entry before its author. +7 per vote received.
// Chaos 'ghost-entry' (H10b, before the vote opens): the ghost's entry joins the vote; it reveals as
// "2026" and its votes give days to nobody. Chaos 'winner-first' (H10c): the top three first to third.
// Each reveal step after the first emits a timeline 'reveal' mark.
import { scoreDescendants } from '../scoring.js';
import { ghostName, show, resumeView, roundCard, counter, phoneVoice, manualOr, override, effectOf, ok, no, revealStep, guideSeconds, phoneCue } from './_lib.js';

export const GHOST_ENTRY = 'They ended a perfectly good year every December, on purpose, and celebrated.';

function entriesOf(ctx) {
  const st = ctx.store;
  const list = Object.entries(st.write ? ctx.answers(st.write) : {})
    .map(([pid, v]) => ({ pid, text: String(v?.text ?? '').trim() })).filter(e => e.text)
    .map((e, i) => ({ id: 'e' + (i + 1), ...e }));
  if (st.ghostEntry) list.push({ id: 'ghost', pid: null, text: ctx.seg.ghostEntry ?? GHOST_ENTRY });
  return list;
}
const result = ctx => scoreDescendants(ctx.store.entries || [], ctx.store.vote ? ctx.answers(ctx.store.vote) : {}, ctx.seg.scoring || {});
const author = (ctx, e) => (e.pid ? ctx.name(e.pid) : ghostName(ctx));

function stepData(ctx) {
  const st = ctx.store, top = st.top || [];
  const order = st.winnerFirst ? top.map((_, i) => i) : top.map((_, i) => top.length - 1 - i);
  const shownUpTo = Math.floor((st.si ?? 0) / 2), withAuthor = (st.si ?? 0) % 2 === 1;
  const entries = order.slice(0, shownUpTo + 1).map((ti, k) => {
    const e = top[ti], named = k < shownUpTo || withAuthor;
    return { acc: `2126.${String(41 + ti).padStart(4, '0')}`, text: e.text, votes: e.votes, rank: ti + 1, ...(named ? { name: author(ctx, e), pid: e.pid } : {}) };
  });
  const last = (st.si ?? 0) >= top.length * 2 - 1;
  return { prompt: ctx.seg.tv?.intro, entries, line: last ? (ctx.seg.tv?.reveal ?? ctx.seg.host?.reveal?.[0] ?? '') : '' };
}

const mod = {
  async start(ctx) { await roundCard(ctx, { prompt: ctx.seg.tv?.intro }); },
  async next(ctx) {
    const st = ctx.store, ph = ctx.seg.phone || {};
    if (st.phase === 'card') {
      const secs = guideSeconds(ph.write?.seconds ?? 90);
      st.write = ctx.ask('text', { prompt: ph.write?.prompt, max: ph.write?.max ?? 80, voice: phoneVoice(ctx, 'write') }, { seconds: secs });
      st.phase = 'write';
      counter(ctx);
      await show(ctx, 'question', { prompt: ph.write?.prompt || ctx.seg.tv?.intro, input: st.write, onPhone: phoneCue(ctx), count: 0, total: ctx.players().length, until: ctx.now() + secs * 1000 });
      return;
    }
    if (st.phase === 'write') {
      ctx.close(st.write);
      st.entries = entriesOf(ctx);
      if (st.entries.length < 2) { st.phase = 'vote'; return revealStep(ctx, mod); }
      const all = st.entries.map(e => ({ id: e.id, text: e.text }));
      const per = Object.fromEntries(ctx.players().map(p => [p.pid, { entries: all.filter(e => st.entries.find(x => x.id === e.id).pid !== p.pid) }]));
      st.vote = ctx.ask('vote-entries', { prompt: ph.vote?.prompt ?? 'Which one is the most absurd?', entries: all, voice: phoneVoice(ctx, 'vote') }, { per, seconds: guideSeconds(ph.vote?.seconds) });
      st.phase = 'vote';
      await show(ctx, 'museum', { prompt: ph.vote?.prompt, onPhone: phoneCue(ctx), entries: st.entries.map((e, i) => ({ acc: `2126.${String(41 + i).padStart(4, '0')}`, text: e.text })), input: st.vote, count: 0, total: ctx.players().length });
      ctx.save();
      return;
    }
    if (st.phase === 'vote') return revealStep(ctx, mod);
    if (st.phase === 'reveal') {
      st.si = (st.si ?? 0) + 1;
      if (st.si >= (st.top?.length || 0) * 2) return 'done';
      await show(ctx, 'museum', stepData(ctx));
      ctx.timeline?.mark?.('reveal', { run: ctx.run, item: null, step: st.si + 1 });
      ctx.save();
      return;
    }
    return 'done';
  },
  onItem(ctx, msg) {
    const st = ctx.store;
    if (msg.input === st.write || msg.input === st.vote) ctx.update({ count: Object.keys(ctx.answers(msg.input)).length, total: ctx.players().length });
  },
  async reveal(ctx) {
    const st = ctx.store;
    if (st.phase === 'reveal') { await show(ctx, 'museum', stepData(ctx)); return; }
    if (st.phase !== 'vote') return false;
    if (st.vote) ctx.close(st.vote);
    const res = result(ctx);
    st.top = res.ranked.slice(0, ctx.seg.reveal?.top ?? 3).map(e => ({ id: e.id, pid: e.pid, text: e.text, votes: e.votes }));
    st.si = 0; st.phase = 'reveal';
    if (!st.top.length) { await show(ctx, 'museum', { prompt: ctx.seg.tv?.intro, entries: [] }); ctx.save(); return; }
    await show(ctx, 'museum', stepData(ctx), { transition: 'eclipse' });
    ctx.save();
  },
  score(ctx) { return manualOr(ctx, result(ctx).awards); },
  override(ctx, args) { return override(ctx, args); },
  canChaos(ctx, effect) {
    const { name } = effectOf(effect), st = ctx.store;
    if (name === 'ghost-entry') return ['card', 'write', undefined].includes(st.phase) ? ok() : no('the vote has opened');
    if (name === 'winner-first') {
      if (st.phase === 'reveal' && (st.si ?? 0) > 0) return no('the reveal has started');
      const n = st.entries?.length ?? entriesOf(ctx).length;
      return n >= 3 ? ok() : no('fewer than three entries');
    }
    return no('descendants has no chaos ' + name);
  },
  chaos(ctx, effect) {
    const g = mod.canChaos(ctx, effect); if (!g.ok) return g;
    if (effectOf(effect).name === 'ghost-entry') ctx.store.ghostEntry = true; else ctx.store.winnerFirst = true;
    ctx.save();
    return ok();
  },
  async resume(ctx) { if (!(await resumeView(ctx))) await mod.start(ctx); },
};
export default mod;
