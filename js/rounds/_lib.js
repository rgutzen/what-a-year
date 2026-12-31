// rounds/_lib.js — helpers the round modules share (item 2c). Not a round module: no content segment
// has kind '_lib', so the host never loads it as one. No DOM.

import { fill, pickNext, collectTruths } from '../scoring.js';

// The chaos effects the rounds understand (STORY §4.5.3; names as in content/ghost.js `args.effect`).
// Haunt ids and a few spellings are accepted as aliases.
const EFFECTS = {
  'room-median': ['H4d', 'room-decides', 'median'],
  'present-first': ['H6b', 'reversed', 'reverse'],
  'minority-decree': ['H9e', 'minority'],
  'ghost-entry': ['H10b'],
  'winner-first': ['H10c'],
  'answer-first': ['H11b'],
  'ghost-prediction': ['H12b'],
  'plus-second': ['H13b', 'extra-second', '61'],
};
const ALIAS = Object.fromEntries(Object.entries(EFFECTS).flatMap(([k, list]) => [[k, k], ...list.map(a => [a, k])]));
// effect: 'room-median' | {effect|id|type|name, by, pid, timeout} → {name, by}
export function effectOf(effect) {
  if (!effect) return { name: null };
  if (typeof effect === 'string') return { name: ALIAS[effect] || effect };
  const raw = effect.effect ?? effect.type ?? effect.name ?? effect.id ?? effect.args?.effect;
  const by = effect.timeout ? null : (effect.by ?? effect.pid ?? null);
  return { name: ALIAS[raw] || raw || null, by: by === 'ghost' ? null : by };
}
// The ghost's name after the reveal (v2 note 11): content.ghost.titles.named.
export const ghostName = ctx => ctx?.content?.ghost?.titles?.named ?? '2026';
export const ok = () => ({ ok: true });
export const no = reason => ({ ok: false, reason });

export const segText = (ctx, path, dflt = '') => path.split('.').reduce((o, k) => o?.[k], ctx.seg) ?? dflt;

// The clock time (HH:MM, local) at which a segment last started, from the timeline history.
export function clockOf(ctx, segId) {
  const h = ctx.timeline?.data?.history || [];
  const e = [...h].reverse().find(x => x.ev === 'enter' && x.seg === segId);
  if (!e) return null;
  const d = new Date(e.at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
// A segment that has not started yet: now plus the planned minutes of the segments before it.
export function clockAhead(ctx, segId) {
  const order = ctx.timeline?.data?.order || [], cur = ctx.timeline?.data?.cursor ?? -1;
  const j = order.indexOf(segId); if (j < 0 || j <= cur) return null;
  const mins = order.slice(Math.max(cur, 0), j).reduce((s, id) => s + (ctx.content?.segments?.find(x => x.id === (ctx.timeline.contentId?.(id) ?? id))?.minutes || 1), 0);
  const d = new Date((ctx.now?.() ?? Date.now()) + mins * 60000);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
// [t3], [t5], [t8]: content.meta.tokens maps each token to a segment id. A time still ahead is estimated.
export function clockTokens(ctx) {
  const map = ctx.content?.meta?.tokens || { t3: 'red-asked', t5: 'minute', t8: 'red-returned' };
  return Object.fromEntries(Object.entries(map).map(([t, seg]) => [t, clockOf(ctx, seg) ?? clockAhead(ctx, seg) ?? '—']));
}

// The lying counter (STORY §4.4), from content.voice[seg]. A string, or an object with keys per slide.
export function counter(ctx, key = null, map = {}) {
  const v = ctx.content?.voice?.[ctx.def?.of || ctx.id]?.counter ?? ctx.content?.voice?.[ctx.seg?.id]?.counter;
  let text = typeof v === 'string' ? v : v && (key ? v[key] : Object.values(v)[0]);
  if (text) ctx.counter?.(fill(text, { ...clockTokens(ctx), ...map }));
}
// The phone's voice line for an input (STORY §4.4 phone column) → spec.voice.
export function phoneVoice(ctx, key) {
  const p = ctx.content?.voice?.[ctx.seg?.id]?.phone;
  return typeof p === 'string' ? p : p?.[key] ?? undefined;
}

// Labels of the segments still to come (the round card's counter list).
export function upcoming(ctx) {
  const order = ctx.timeline?.upcoming?.() || [];
  return order.map(id => ctx.content?.segments?.find(s => s.id === (ctx.timeline.contentId?.(id) ?? id))?.label).filter(Boolean);
}

// A slide shown through the stage and kept in this segment's store, so resume() can show it again
// after a host reload or a retreat (ARCHITECTURE § 12).
export async function show(ctx, archetype, data, opts = {}) {
  const d = { label: ctx.seg.label, title: ctx.seg.title, ...data };
  ctx.store.view = { archetype, data: opts.keep === false ? null : d, opts: { mode: opts.mode, w: opts.w } };
  // No save() here: ctx.show saves. An extra save broadcasts a half-finished step (see reports/2c.md).
  const o = {}; for (const k of ['mode', 'w', 'transition']) if (opts[k] !== undefined) o[k] = opts[k];
  await ctx.show(archetype, d, o);
}
export async function resumeView(ctx, rebuild) {
  const v = ctx.store.view;
  if (!v) return false;
  const data = v.data ?? (rebuild ? rebuild(ctx) : {});
  await ctx.show(archetype(v), data, { ...v.opts, transition: null });
  return true;
}
const archetype = v => v.archetype;

export async function roundCard(ctx, extra = {}) {
  ctx.store.phase = 'card';
  counter(ctx, 'card');
  await show(ctx, 'round-card', { upcoming: upcoming(ctx), ...extra }, { transition: ctx.seg.transition ?? undefined });
}

export const playerPids = ctx => ctx.players().map(p => p.pid);
export const sigilOf = (ctx, pid) => ctx.players().find(p => p.pid === pid)?.sigil ?? null;
export const playerRow = (ctx, pid) => ({ pid, name: ctx.name(pid), sigil: sigilOf(ctx, pid) });

// Per-run bookkeeping inside the store: inputs, chaos, manual winners, the computed result.
export function runOf(ctx, run = ctx.run) {
  const runs = (ctx.store.runs ||= {});
  return (runs[run] ||= { run });
}

// The spoken fallback on a results slide (ARCHITECTURE § 5, `override`):
//   {kind: 'winner', pid, days}: adds a manual winner to this run; once there is one, the run's
//     awards are exactly the manual list (the conductor taps 30 for the first, 14, 7 for the next).
//   {kind: 'count', n}: the round's own meaning (`onCount`), e.g. the true red count or the year.
// Returns 'reveal' so the host re-reveals and re-scores the run, replacing its awards.
export function override(ctx, args, onCount) {
  const r = runOf(ctx);
  if (args?.kind === 'winner' && args.pid) {
    (r.manual ||= []).push({ pid: args.pid, days: Number.isFinite(+args.days) && args.days !== '' ? +args.days : 30, reason: 'winner (spoken fallback)' });
    ctx.save?.();
    return 'reveal';
  }
  if (args?.kind === 'count' && Number.isFinite(+args.n) && onCount) { onCount(r, +args.n); ctx.save?.(); return 'reveal'; }
  if (args?.kind === 'clear') { delete r.manual; delete r.count; ctx.save?.(); return 'reveal'; }
  return undefined;
}
export const manualOr = (ctx, awards, run = ctx.run) => {
  const m = ctx.store.runs?.[run]?.manual;
  return m?.length ? m.map(a => ({ ...a })) : awards;
};

// v2 (user note 1): every round-owned input is soft. Its seconds are a guide shown on the TV and the
// phone (default and minimum 60 s; longer ones keep their length); the input stays open after it until
// the conductor closes it ('close answers', or next, which closes and reveals).
export const GUIDE_SECONDS = 60;
export const guideSeconds = s => Math.max(GUIDE_SECONDS, Number.isFinite(+s) && s != null ? +s : GUIDE_SECONDS);
// v2 (user note 3): the TV's cue to answer on the phone (data.onPhone). Its words come from content when
// it has them (seg.tv.onPhone, content.voice.onPhone, content.meta.onPhone); `true` lets the stage choose.
export const phoneCue = ctx => ctx.seg?.tv?.onPhone ?? ctx.content?.voice?.onPhone ?? ctx.content?.meta?.onPhone ?? true;
// The prompt of a phone spec, for the TV (the TV shows a question with exactly its phone prompt).
export const promptOf = (spec, dflt = '') => spec?.prompt || spec?.fields?.[0]?.prompt || dflt;

// The group choice of the next item, read when the conductor taps next (not awaited: the room votes
// during the reveal, STORY §1.4). It resolves early when everyone has voted (onVote closes it).
export function openNextVote(ctx, ids, titleOf, { prompt = 'What plays next?' } = {}) {
  if (ids.length < 2) { ctx.store.voteInput = null; return null; }
  const iid = ctx.ask('group-choice', { prompt, options: ids.map(id => ({ id, title: titleOf(id) })) }, { owner: 'round' });
  ctx.store.voteInput = iid;
  ctx.store.voteIds = ids;
  ctx.save?.();
  return iid;
}
// An answer to the next-item vote: once every player has voted, the vote closes (the pick is still read
// at the next tap, from the closed input's answers). Returns true when msg was a vote.
export function onVote(ctx, msg) {
  const iid = ctx.store.voteInput;
  if (!iid || msg.input !== iid) return false;
  const n = Object.keys(ctx.answers(iid)).length;
  if (n >= ctx.players().length) { ctx.close(iid); ctx.update?.({ onPhone: null, votes: n }); }
  else ctx.update?.({ votes: n });
  return true;
}
export function readNextVote(ctx, ids, rng = Math.random) {
  const iid = ctx.store.voteInput;
  const got = iid ? ctx.answers(iid) : {};
  if (iid) ctx.close(iid);
  ctx.store.voteInput = null;
  // the vote's own options when they are still all playable (a candidate list computed now could differ)
  const voted = (ctx.store.voteIds || []).filter(id => ids.includes(id));
  const list = iid && voted.length ? voted : ids;
  ctx.store.voteIds = null;
  return { pick: pickNext(got, list, rng), votes: Object.keys(got).length };
}

// Stores of a segment and of its replays (`year`, `year~1`, …).
export function storesOf(ctx, base) {
  const defs = ctx.timeline?.data?.defs || {};
  const ids = [base, ...Object.values(defs).filter(d => d.of === base).map(d => d.id)];
  return ids.map(id => ctx.peek(id)).filter(Boolean);
}

export function addTruth(ctx, key, text, extra = {}) {
  (ctx.store.truths ||= {})[key] = { key, text, seg: ctx.id, run: ctx.run, t: ctx.now?.() ?? Date.now(), ...extra };
  ctx.save?.();
}
export { collectTruths };

export const roundTimerLeft = ctx => {
  const secs = ctx.seg.timer; if (!secs || !ctx.store.t0) return Infinity;
  return secs * 1000 - (ctx.now() - ctx.store.t0);
};
export const forcedNext = ctx => (ctx.timeline?.queue?.()?.forced?.length || 0) > 0;
export const isReplay = ctx => !!ctx.def?.of;

// The room's truths so far, across every segment's store (STORY §5).
export function allTruths(ctx) {
  const ids = Object.keys(ctx.timeline?.data?.defs || {});
  return collectTruths(Object.fromEntries(ids.map(id => [id, ctx.peek(id)])));
}

// Asking the host for the reveal from next(). The host reveals a run once and marks it revealed even
// when the round's reveal() was not ready (an early tap on "reveal"); reveal() then returns false, which
// 3b's host should honour by not marking the run. If the host did not act on the first 'reveal' (the
// phase is unchanged at the next tap), the round reveals by itself so the evening never gets stuck.
export async function revealStep(ctx, mod) {
  const st = ctx.store;
  if (st.revealAsked === st.phase) { st.revealAsked = null; await mod.reveal(ctx); ctx.save(); return undefined; }
  st.revealAsked = st.phase; ctx.save();
  return 'reveal';
}
