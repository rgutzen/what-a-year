// scoring.js — the scoring rules of STORY §2 and §3, as pure functions (item 2c).
// No DOM and no host state: the round modules in js/rounds/ call these, and test/scoring.mjs tests them
// in Node. Every function that breaks a tie at random takes an `rng` (default Math.random).
//
// An award is {pid, days, reason}. A round's score() returns a list of them for one run; the host
// stores the list under the run key and replaces it when the run is scored again (ARCHITECTURE § 6).

import { dayToDate, SCORE_YEAR } from './state.js';

export const RANKS = [30, 14, 7];          // closest / second / third (STORY §2)
export const EXACT = 30, NEVER = 30, MAJORITY = 21, EQUAL = 14, PER_VOTE = 7;
export const CHOSEN = 30, BELIEVER = 7, CORRECT = 14, ARTIST = 3;

// ---------- small helpers ----------

export const shuffle = (list, rng = Math.random) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const pickRandom = (list, rng = Math.random) => list[Math.floor(rng() * list.length)];

// "A", "A and B", "A, B and C"
export function listJoin(items) {
  const a = items.filter(x => x != null && x !== '');
  if (a.length <= 1) return a.join('');
  return a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
}

// Fills [Name], [k], [answer] and the like. Unknown placeholders stay as they are.
export function fill(template, map = {}) {
  return String(template ?? '').replace(/\[([^\]\s][^\]]*)\]/g, (m, k) => (map[k] != null ? String(map[k]) : m));
}

export function median(nums) {
  const a = nums.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

// Sums a list of awards per player: {pid: days}.
export function totals(awards) {
  const out = {};
  for (const a of awards || []) out[a.pid] = (out[a.pid] || 0) + a.days;
  return out;
}

// Merges award lists, dropping awards to nobody (the ghost's entries).
export const merge = (...lists) => lists.flat().filter(a => a && a.pid && Number.isFinite(a.days));

// Every player gets the same award: Then/Now, the Oracle, Midnight (+14, STORY §2).
export function equalAwards(pids, days = EQUAL, reason = 'two weeks pass, for everyone') {
  return pids.map(pid => ({ pid, days, reason }));
}

// ---------- closest guesses ----------

// Competition ranking ("1224"): a player's rank is 1 + the number of players strictly closer.
// Players tied on a rank all receive that rank's award (STORY §2), and the ranks they fill are
// skipped, so a two-way tie for first gives 30, 30, then 7 for the next. `dist` defaults to |v − t|.
// values: {pid: number}; non-finite values are ignored. Returns every ranked row; `days` is 0 beyond
// the awarded ranks, and `awards()` filters those out.
export function rankClosest(values, target, awards = RANKS, { dist = (a, b) => Math.abs(a - b), reason = 'closest' } = {}) {
  if (!Number.isFinite(target)) return [];
  const rows = Object.entries(values).filter(([, v]) => Number.isFinite(v)).map(([pid, v]) => ({ pid, value: v, d: dist(v, target) }));
  rows.sort((a, b) => a.d - b.d);
  for (const r of rows) {
    r.rank = 1 + rows.filter(x => x.d < r.d).length;
    r.days = r.rank <= awards.length ? awards[r.rank - 1] : 0;
    r.reason = `${reason}: rank ${r.rank}`;
  }
  return rows;
}
export const awardsOf = rows => rows.filter(r => r.days > 0).map(({ pid, days, reason }) => ({ pid, days, reason }));

// ---------- Round 7: years ----------

// Historians' numbering (46 BCE = −46, no year 0) → a continuous axis, and back.
export const astro = y => (y < 0 ? y + 1 : y);
export const fromAstro = a => (a <= 0 ? a - 1 : a);
export const yearDistance = (a, b) => Math.abs(astro(a) - astro(b));

// The room's median as a year: computed on the continuous axis, rounded to a whole year.
export function medianYear(years) {
  const m = median(years.filter(Number.isFinite).map(astro));
  return m == null ? null : fromAstro(Math.round(m));
}

export function yearLabel(y, { approx = false } = {}) {
  if (y === 'never') return 'Never';
  if (!Number.isFinite(y)) return '?';
  const a = Math.abs(y), n = a >= 10000 ? a.toLocaleString('en-US') : String(a);   // 1582, 66,038,942
  return (approx ? '≈' : '') + (y < 0 ? `${n} BCE` : n);
}

// A value from the number input: {n} | {never: true} | a bare number.
export function yearValue(v) {
  if (v == null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (v.never) return 'never';
  const n = Number(v.n);
  return Number.isFinite(n) && v.n !== '' && v.n !== null ? n : null;
}

// Scores one Round 7 item (STORY §3 #4).
//   item: a decks.year entry {id, cat, answer: number | 'median', approx}
//   answers: {pid: {n} | {never: true}}
//   opts.mode: 'record' (default) | 'room-median' (the ghost's H4d: a P/S item decided by the room)
//   opts.target: a manual answer from the conductor (override {kind: 'count', n})
// → {answer: year|'never'|null, answerLabel, decided: bool (the room decided), never: bool,
//    record: the deck's answer (for "The record said [year]"), rows, awards}
export function scoreYear(item, answers, { ranks = RANKS, exact = EXACT, never = NEVER, mode = 'record', target = null } = {}) {
  const vals = Object.entries(answers || {}).map(([pid, v]) => [pid, yearValue(v)]).filter(([, v]) => v != null);
  const nums = Object.fromEntries(vals.filter(([, v]) => v !== 'never'));
  const nevers = vals.filter(([, v]) => v === 'never').map(([pid]) => pid);
  const unknowable = item.answer === 'median' || item.cat === 'unknowable';
  const decided = unknowable || mode === 'room-median';
  const record = unknowable ? null : item.answer;
  const out = { item: item.id, decided, never: false, record, rows: [], awards: [] };

  // "If more than half answer Never, the answer is Never, and every Never scores +30."
  if (unknowable && target == null && vals.length && nevers.length > vals.length / 2) {
    return { ...out, answer: 'never', answerLabel: 'Never', never: true,
      awards: nevers.map(pid => ({ pid, days: never, reason: 'never' })) };
  }
  const answer = Number.isFinite(target) ? target : decided ? medianYear(Object.values(nums)) : item.answer;
  if (answer == null) return { ...out, answer: null, answerLabel: '?' };
  const rows = rankClosest(nums, answer, ranks, { dist: yearDistance });
  const awards = awardsOf(rows);
  // Exact year: +30 extra, not for ≈ items. A guess equal to the room's median counts as exact too
  // (STORY §2 excludes only ≈ items; decision recorded in reports/2c.md).
  if (!item.approx || decided) for (const r of rows) if (r.value === answer) { awards.push({ pid: r.pid, days: exact, reason: 'exact year' }); r.exact = true; }
  return { ...out, answer, answerLabel: yearLabel(answer, { approx: !!item.approx && !decided }), rows, awards };
}

// ---------- Round 3: Consensus Reality ----------

// Normalizes free text for grouping (STORY §3 #9): case, spaces, punctuation, a leading "a", "an" or
// "the", and "gray" = "grey". Diacritics are folded ("café" = "cafe").
export function normalizeFree(s) {
  let t = String(s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  t = t.replace(/[^\p{L}\p{N}\s]+/gu, ' ').replace(/\s+/g, ' ').trim();
  t = t.replace(/^(a|an|the) /, '');
  t = t.split(' ').map(w => (w === 'gray' ? 'grey' : w)).join(' ');
  return t;
}

// A value from the choice input: {option: index|null, free: string|null}. A non-empty free text is a
// vote for what it says and wins over a tapped option (decision in reports/2c.md).
export function choiceOf(v, options) {
  if (!v || typeof v !== 'object') return null;
  const free = String(v.free ?? '').trim();
  if (free && normalizeFree(free)) return { free };
  if (Number.isInteger(v.option) && v.option >= 0 && v.option < options.length) return { option: v.option };
  return null;
}

// Deterministic grouping. → {groups: [{key, label, pids, option: index|null, free: bool, texts}]}
// Options come first, in their order; free groups follow, largest first. A free text that normalizes
// to an option's label joins that option.
export function groupConsensus(options, answers) {
  const groups = options.map((label, i) => ({ key: 'o' + i, label, pids: [], option: i, free: false, texts: [] }));
  const byNorm = new Map(options.map((l, i) => [normalizeFree(l), groups[i]]));
  const freeGroups = new Map();
  for (const [pid, raw] of Object.entries(answers || {})) {
    const c = choiceOf(raw, options); if (!c) continue;
    if (c.option != null) { groups[c.option].pids.push(pid); continue; }
    const k = normalizeFree(c.free);
    let g = byNorm.get(k);
    if (!g) { g = freeGroups.get(k); if (!g) { g = { key: 'f:' + k, label: null, pids: [], option: null, free: true, texts: [] }; freeGroups.set(k, g); } }
    g.pids.push(pid); g.texts.push(c.free);
  }
  const free = [...freeGroups.values()];
  for (const g of free) g.label = mostCommon(g.texts);
  free.sort((a, b) => b.pids.length - a.pids.length);
  return { groups: [...groups, ...free] };
}
function mostCommon(texts) {
  const f = new Map(); for (const t of texts) f.set(t, (f.get(t) || 0) + 1);
  return [...f.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

// Applies a synonym merge on top of the deterministic groups. merged: [[key, key, ...], ...] (each a set
// of group keys that mean the same thing). A set that contains two options is ignored: options are
// distinct by design. A set with one option merges its free groups into that option; otherwise the
// largest free group absorbs the rest, under `label` if given.
export function applyMerge(grouping, merged, labels = []) {
  const groups = grouping.groups.map(g => ({ ...g, pids: [...g.pids], texts: [...g.texts] }));
  const byKey = new Map(groups.map(g => [g.key, g]));
  const gone = new Set();
  merged.forEach((keys, i) => {
    const gs = [...new Set(keys)].map(k => byKey.get(k)).filter(g => g && !gone.has(g.key));
    if (gs.length < 2) return;
    const opts = gs.filter(g => !g.free);
    if (opts.length > 1) return;
    const into = opts[0] || [...gs].sort((a, b) => b.pids.length - a.pids.length)[0];
    for (const g of gs) if (g !== into) { into.pids.push(...g.pids); into.texts.push(...g.texts); gone.add(g.key); }
    if (into.free && labels[i]) into.label = labels[i];
  });
  const kept = groups.filter(g => !gone.has(g.key));
  return { groups: [...kept.filter(g => !g.free), ...kept.filter(g => g.free).sort((a, b) => b.pids.length - a.pids.length)] };
}

// The decree (STORY §3 #9). mode 'majority' (default) or 'minority' (the ghost's H9e: the least-voted
// answer with at least one vote). Options with a vote and free groups of two or more can win; a single
// free text is a minority report, except when nothing else got a vote (then the singles tie and all
// are true). Ties: all tied answers are true. Each winner's voter gets `days`.
// → {winners: [group], decree: 'A and B', options: [{label, pids, extra}], minority: [{pid, text}], awards}
export function decideConsensus(grouping, { mode = 'majority', days = MAJORITY } = {}) {
  const g = grouping.groups;
  const shown = g.filter(x => !x.free || x.pids.length >= 2);
  const singles = g.filter(x => x.free && x.pids.length === 1);
  let cands;
  if (mode === 'minority') cands = g.filter(x => x.pids.length >= 1);
  else { cands = shown.filter(x => x.pids.length >= 1); if (!cands.length) cands = singles; }
  let winners = [];
  if (cands.length) {
    const pick = mode === 'minority' ? Math.min(...cands.map(x => x.pids.length)) : Math.max(...cands.map(x => x.pids.length));
    winners = cands.filter(x => x.pids.length === pick);
  }
  const awards = winners.flatMap(w => w.pids.map(pid => ({ pid, days, reason: mode === 'minority' ? 'in the minority, by decree' : 'in the majority' })));
  return {
    mode, winners, decree: listJoin(winners.map(w => w.label)),
    options: shown.map(x => ({ label: x.label, pids: x.pids, extra: x.free, won: winners.includes(x) })),
    minority: singles.filter(x => !winners.includes(x)).map(x => ({ pid: x.pids[0], text: x.label })),
    awards,
  };
}

// The optional LLM synonym merge (SPECS 2c), on top of the deterministic grouping and through the
// oracle (js/oracle.js, item 2d). It never throws and never waits longer than timeoutMs: on no key, a
// timeout, an error or a nonsensical reply it returns the deterministic grouping with source 'rule'.
// Uses oracle.mergeSynonyms(items, {question}) when present (2d's interface), else oracle.complete().
export async function llmMergeConsensus(oracle, question, grouping, { timeoutMs = 5000 } = {}) {
  const rule = { ...grouping, source: 'rule' };
  const free = grouping.groups.filter(g => g.free && g.pids.length);
  if (!oracle || !free.length || !(oracle.hasKey?.() ?? false)) return { ...rule, why: !free.length ? 'no free text' : 'no key' };
  const items = grouping.groups.filter(g => g.pids.length || !g.free).map(g => ({ id: g.key, text: g.label }));
  if (items.length < 2) return { ...rule, why: 'nothing to merge' };
  let timer;
  const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('merge timeout')), timeoutMs); });
  try {
    let groups;
    if (typeof oracle.mergeSynonyms === 'function') {
      const r = await Promise.race([oracle.mergeSynonyms(items, { question }), timeout]);
      if (r?.source !== 'llm') return { ...rule, why: r?.why || 'oracle used its rule' };
      groups = r.groups.map(x => ({ keys: x.ids, label: x.label }));
    } else if (typeof oracle.complete === 'function') {
      const list = items.map((it, i) => `${i}: ${it.text}`).join('\n');
      const text = await Promise.race([oracle.complete([
        { role: 'system', content: 'You group short answers that mean the same thing (synonyms, spelling variants, singular/plural). Reply with JSON only: {"groups": [{"label": "<shortest clear wording>", "members": [<indices>]}]}. Every index appears in exactly one group. Do not merge answers that merely relate to one another.' },
        { role: 'user', content: `Question: ${question}\nAnswers:\n${list}` }], { json: true }), timeout]);
      const parsed = JSON.parse(String(text).replace(/^```(?:json)?|```$/g, '').trim());
      groups = parsed.groups.map(x => ({ keys: x.members.map(i => items[i]?.id), label: x.label }));
    } else return { ...rule, why: 'oracle has no merge' };
    const valid = new Set(items.map(i => i.id));
    const sets = groups.map(x => (x.keys || []).filter(k => valid.has(k)));
    const out = applyMerge(grouping, sets, groups.map(x => (typeof x.label === 'string' ? x.label.trim() : '')));
    const changed = out.groups.length !== grouping.groups.length;
    return { ...out, source: changed ? 'llm' : 'rule', why: changed ? null : 'no synonyms found' };
  } catch (e) {
    return { ...rule, why: e.message };
  } finally { clearTimeout(timer); }
}

// ---------- Round 9: the Prophecy ----------

// votes: {voter: {pid}} → {tally: {pid: [voters]}, chosen: [pid], awards}
// Most votes +30 (each, if tied); each voter for a most-voted player +7.
export function scoreProphecy(votes, { chosen: cDays = CHOSEN, believer = BELIEVER } = {}) {
  const tally = {};
  for (const [voter, v] of Object.entries(votes || {})) { const p = v?.pid; if (p) (tally[p] ||= []).push(voter); }
  const max = Math.max(0, ...Object.values(tally).map(l => l.length));
  const chosen = max ? Object.keys(tally).filter(p => tally[p].length === max) : [];
  const awards = [
    ...chosen.map(pid => ({ pid, days: cDays, reason: 'chosen by the prophecy' })),
    ...chosen.flatMap(c => tally[c].map(pid => ({ pid, days: believer, reason: 'believed in the prophecy' }))),
  ];
  return { tally, chosen, awards };
}

// ---------- Round 6: the minute ----------

export const msOf = v => { const n = Number(v && typeof v === 'object' ? v.ms : v); return Number.isFinite(n) && n > 0 ? n : null; };

// answers: {pid: {ms}} → {values: {pid: ms}, rows, awards, median, shortest, longest}
export function scoreMinute(answers, { target = 60000, ranks = RANKS } = {}) {
  const values = {};
  for (const [pid, v] of Object.entries(answers || {})) { const ms = msOf(v); if (ms != null) values[pid] = ms; }
  const rows = rankClosest(values, target, ranks, { reason: `closest to ${target / 1000} s` });
  const sorted = Object.entries(values).sort((a, b) => a[1] - b[1]);
  return { values, rows, awards: awardsOf(rows), target, median: median(Object.values(values)),
    shortest: sorted[0]?.[0] ?? null, longest: sorted.length > 1 ? sorted[sorted.length - 1][0] : null };
}

// The steadiest player (smallest change between the two runs); named, without points (STORY §3 #13).
export function steadiest(run1, run2) {
  let best = null;
  for (const [pid, b] of Object.entries(run2 || {})) {
    const a = run1?.[pid]; if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    const d = Math.abs(b - a);
    if (!best || d < best.d) best = { pid, d };
  }
  return best;
}
export const seconds = ms => (ms == null ? '?' : (Math.round(ms / 100) / 10).toFixed(1));

// ---------- Round 5: Then / Now ----------

// entries: [{pid, then, now, private}]. Entries marked "Only for me" and entries with an empty field
// are never shown. → [{then: {text, pid}, now: {text, pid}, same}], up to `pairs` crossed pairs (each
// joins one player's "then" with another player's "now"), then one same-author pair, last.
export function crossPairs(entries, { pairs = 5, rng = Math.random } = {}) {
  const ok = shuffle(entries.filter(e => !e.private && String(e.then ?? '').trim() && String(e.now ?? '').trim()), rng);
  if (!ok.length) return [];
  const same = ok[0], rest = ok.slice(1);
  const out = [];
  const half = (e, k) => ({ text: String(e[k]).trim(), pid: e.pid });
  if (rest.length === 1) out.push({ then: half(rest[0], 'then'), now: half(same, 'now'), same: false });
  else if (rest.length >= 2) {
    // A cyclic shift over the shuffled list is a derangement: nobody meets their own "now".
    const use = rest.slice(0, Math.max(2, Math.min(pairs, rest.length)));
    for (let i = 0; i < use.length && out.length < pairs; i++) out.push({ then: half(use[i], 'then'), now: half(use[(i + 1) % use.length], 'now'), same: false });
  }
  out.push({ then: half(same, 'then'), now: half(same, 'now'), same: true });
  return out;
}
export function pairSentence(pair, { template = 'On the 1st of January 2026, it was true that I [then]. Now it is true that I [now].', presentFirst = false } = {}) {
  const strip = s => String(s).trim().replace(/[.!…\s]+$/, '');
  const map = { then: strip(pair.then.text), now: strip(pair.now.text) };
  if (presentFirst) return fill('Now it is true that I [now]. On the 1st of January 2026, it was true that I [then].', map);
  return fill(template, map);
}

// ---------- Round 4: the players' ghosts ----------

// Assigns drawings to guessers (STORY "For the other session" 9): drawer i of the shuffled ring gets
// the drawings i+1, i+2, i+3 (never their own), in a shuffled order; a player who did not draw gets the
// `k` least-assigned drawings. drawings: [{n, pid}] → {pid: [n, ...]}
export function assignGhosts(drawings, guessers, { k = 3, rng = Math.random } = {}) {
  const ring = [...drawings].sort((a, b) => a.n - b.n);
  const D = ring.length, load = Object.fromEntries(ring.map(d => [d.n, 0]));
  const out = {};
  const drawerIdx = new Map(ring.map((d, i) => [d.pid, i]));
  for (const pid of guessers) {
    if (!drawerIdx.has(pid)) continue;
    const i = drawerIdx.get(pid), got = [];
    for (let s = 1; s < D && got.length < k; s++) { const d = ring[(i + s) % D]; if (d.pid !== pid) got.push(d.n); }
    got.forEach(n => load[n]++);
    out[pid] = shuffle(got, rng);
  }
  for (const pid of guessers) {
    if (drawerIdx.has(pid)) continue;
    const order = shuffle(ring.map(d => d.n), rng).sort((a, b) => load[a] - load[b]);
    const got = order.slice(0, Math.min(k, D));
    got.forEach(n => load[n]++);
    out[pid] = shuffle(got, rng);
  }
  return out;
}

// guesses: {guesser: {guesses: {n: pid}}} → {n: {guessedPid: [guessers]}}
export function guessesByDrawing(guesses) {
  const out = {};
  for (const [g, v] of Object.entries(guesses || {})) {
    for (const [n, p] of Object.entries(v?.guesses || {})) if (p) ((out[n] ||= {})[p] ||= []).push(g);
  }
  return out;
}

// The most disputed drawings: guesses spread over the most distinct names; then the most guesses.
export function disputed(drawings, byDrawing, { count = 4, rng = Math.random } = {}) {
  const rows = shuffle(drawings, rng).map(d => {
    const t = byDrawing[d.n] || {};
    return { n: d.n, names: Object.keys(t).length, total: Object.values(t).reduce((s, l) => s + l.length, 0) };
  });
  rows.sort((a, b) => b.names - a.names || b.total - a.total);
  return rows.slice(0, count).map(r => r.n);
}

// +14 per correct attribution; the artist +3 per person who recognized them.
export function scoreGhosts(drawings, guesses, { correct = CORRECT, artist = ARTIST } = {}) {
  const author = Object.fromEntries(drawings.map(d => [String(d.n), d.pid]));
  const awards = [];
  for (const [g, v] of Object.entries(guesses || {})) {
    for (const [n, p] of Object.entries(v?.guesses || {})) {
      const a = author[String(n)];
      if (a && p === a && g !== a) {
        awards.push({ pid: g, days: correct, reason: `recognized ghost ${n}` });
        awards.push({ pid: a, days: artist, reason: `recognized as the artist of ghost ${n}` });
      }
    }
  }
  return awards;
}

// ---------- Round 2: the Descendants ----------

// entries: [{id, pid|null, text}], votes: {voter: {entry}} → {counts: {id: n}, ranked: [entry+votes], awards}
// +7 per vote received. A vote for one's own entry does not count. An entry with pid null (the ghost's)
// gives days to nobody.
export function scoreDescendants(entries, votes, { perVote = PER_VOTE, rng = Math.random } = {}) {
  const byId = new Map(entries.map(e => [e.id, e]));
  const counts = Object.fromEntries(entries.map(e => [e.id, 0]));
  for (const [voter, v] of Object.entries(votes || {})) {
    const e = byId.get(v?.entry); if (!e || e.pid === voter) continue;
    counts[e.id]++;
  }
  const ranked = shuffle(entries, rng).map(e => ({ ...e, votes: counts[e.id] })).sort((a, b) => b.votes - a.votes);
  const awards = entries.filter(e => e.pid && counts[e.id]).map(e => ({ pid: e.pid, days: perVote * counts[e.id], reason: `${counts[e.id]} vote(s) from 2126` }));
  return { counts, ranked, awards };
}

// ---------- group choice of the next item (STORY §1.4) ----------

// answers: {pid: {option: id}} → the id with most votes among `ids`; a tie or silence breaks at random.
export function pickNext(answers, ids, rng = Math.random) {
  if (!ids.length) return null;
  const t = Object.fromEntries(ids.map(i => [i, 0]));
  for (const v of Object.values(answers || {})) if (v?.option in t) t[v.option]++;
  const max = Math.max(...Object.values(t));
  return pickRandom(ids.filter(i => t[i] === max), rng);
}

// ---------- Round −1: the time capsule ----------

// The rule for 31 December 2027 (STORY §3 #12): round(60 (1 − 2 (c − o)²)), from +60 to −60.
// c is the confidence as a fraction (a value above 1 is read as a percentage); o is 1 (came true) or 0.
export function brierDays(c, o) {
  let f = Number(c); if (!Number.isFinite(f)) f = 0.5;
  if (f > 1) f /= 100;
  f = Math.min(1, Math.max(0, f));
  const r = Math.round(60 * (1 - 2 * (f - (o ? 1 : 0)) ** 2));
  return r === 0 ? 0 : r;   // no −0
}

export function confidenceOf(v) {
  const n = Number(String(v ?? '').replace('%', '').replace(',', '.').trim());
  return Number.isFinite(n) && String(v ?? '').trim() !== '' ? Math.min(100, Math.max(0, Math.round(n))) : null;
}

// predictions: [{pid|null, name, sigil, text, confidence (0–100)}] → the exported time capsule.
export function timeCapsule({ room = null, sealedAt = Date.now(), predictions = [], scores = null, winner = null } = {}) {
  return {
    what: 'What a Year · Round −1 · Sealed · the time capsule',
    room, sealedAt: new Date(sealedAt).toISOString(), openOn: '2027-12-31', openedBy: winner,
    rule: 'On 2027-12-31 the group votes whether each prediction came true (o = 1 or 0). With confidence c as a fraction, the player gets round(60 × (1 − 2 (c − o)²)) days, from +60 to −60, as the starting date of next year\'s quiz.',
    examples: { '90 % and true': brierDays(90, 1), '90 % and false': brierDays(90, 0), '50 %': brierDays(50, 1) },
    predictions: predictions.map(p => ({ ...p, ifTrue: brierDays(p.confidence ?? 50, 1), ifFalse: brierDays(p.confidence ?? 50, 0) })),
    scoresTonight: scores,
  };
}

// ---------- the room's truths (STORY §5) ----------

// Every Consensus decree and every room-decided year, from the round stores (state.rounds), oldest first.
// A rewound question's new decree replaces the old one (H9f). → [{key, text, seg, run, t}]
export function collectTruths(rounds) {
  const by = new Map();
  for (const st of Object.values(rounds || {})) for (const t of Object.values(st?.truths || {})) {
    const old = by.get(t.key);
    if (!old || t.t >= old.t) by.set(t.key, t);
  }
  return [...by.values()].sort((a, b) => a.t - b.t);
}

// ---------- dates ----------

export const date = days => dayToDate(days);
// "14 October" (no year) for "[date] 2026"; the full date when it is not in the score year.
export function dateInScoreYear(days) {
  const s = dayToDate(days), Y = String(SCORE_YEAR);
  return s.endsWith(' ' + Y) ? { short: s.slice(0, -5), year: SCORE_YEAR, full: s } : { short: s, year: +s.slice(-4), full: s };
}
export const dateIn2027 = dateInScoreYear;   // old name, kept for callers
