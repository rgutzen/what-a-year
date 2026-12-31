// test/scoring.mjs — item 2c, unit level, Node only. Run: node test/scoring.mjs
// Part 1 checks the pure rules in js/scoring.js against STORY §2 and §3.
// Part 2 plays every round module in js/rounds/ against a small in-memory host that copies host.js's
// ctx, next/reveal/score and segment logic (real state.js and timeline.js, no browser, no broker), with
// fake phones answering through the same path as host.js onMessage.
import * as S from '../js/state.js';
import { Timeline, createData } from '../js/timeline.js';
import * as K from '../js/scoring.js';

let fails = 0, passes = 0;
const ok = (c, m, detail) => { if (c) passes++; else fails++; console.log(`${c ? '✓' : '✗'} ${m}${!c && detail !== undefined ? '  → ' + JSON.stringify(detail) : ''}`); };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const seeded = (s = 1) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const days = (awards, pid) => awards.filter(a => a.pid === pid).reduce((s, a) => s + a.days, 0);

// localStorage shim (the time capsule is saved there)
const mem = {}; globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };

console.log('— part 1: rules —');

// closest guesses, ties (STORY §2: tied players all get the rank's award; competition ranking)
{
  const r = K.rankClosest({ a: 10, b: 12, c: 8, d: 13, e: 20 }, 10);
  ok(eq(r.map(x => [x.pid, x.rank, x.days]), [['a', 1, 30], ['b', 2, 14], ['c', 2, 14], ['d', 4, 0], ['e', 5, 0]]), 'closest: 30 / 14 / 14, then nothing (rank 4 is skipped by the tie)', r);
  const t = K.awardsOf(K.rankClosest({ a: 5, b: 5, c: 7 }, 5));
  ok(days(t, 'a') === 30 && days(t, 'b') === 30 && days(t, 'c') === 7, 'two-way tie for first: 30, 30, then 7');
  ok(K.rankClosest({ a: NaN, b: 3 }, 3).length === 1, 'non-numeric guesses are ignored');
}

// years
{
  ok(K.yearDistance(-46, 1) === 46 && K.yearDistance(-1, 1) === 1 && K.yearDistance(1582, 1580) === 2, 'year distance: no year 0 (1 BCE → 1 CE is one year)');
  ok(K.medianYear([-1, 1]) === -1 || K.medianYear([-1, 1]) === 1, 'median across the era boundary stays a real year');
  ok(K.yearLabel(-46) === '46 BCE' && K.yearLabel(-66038942, { approx: true }) === '≈66,038,942 BCE' && K.yearLabel(1582) === '1582', 'year labels: BCE, ≈, no separator below 10,000');
  const P1 = { id: 'P1', cat: 'past', answer: 1582, approx: false };
  const r = K.scoreYear(P1, { a: { n: 1582 }, b: { n: 1600 }, c: { n: 1500 }, d: { never: true } });
  ok(days(r.awards, 'a') === 60 && days(r.awards, 'b') === 14 && days(r.awards, 'c') === 7 && days(r.awards, 'd') === 0, 'exact year: +30 closest and +30 extra', r.awards);
  const P20 = { id: 'P20', cat: 'past', answer: -66038942, approx: true };
  const r2 = K.scoreYear(P20, { a: { n: -66038942 }, b: { n: -1000 } });
  ok(days(r2.awards, 'a') === 30 && r2.answerLabel.startsWith('≈'), '≈ item: closest wins, no exact bonus');
  const P2 = { id: 'P2', cat: 'past', answer: -46 };
  ok(days(K.scoreYear(P2, { a: { n: -46 }, b: { n: 46 } }).awards, 'a') === 60, '46 BCE entered as −46 is exact');
  const U = { id: 'U2', cat: 'unknowable', answer: 'median' };
  const u = K.scoreYear(U, { a: { n: 2080 }, b: { n: 2100 }, c: { n: 2120 }, d: { never: true } });
  ok(u.decided && u.answer === 2100 && days(u.awards, 'b') === 60 && days(u.awards, 'a') === 14 && days(u.awards, 'c') === 14 && days(u.awards, 'd') === 0, 'unknowable: the room\'s median is the answer; Never scores nothing when not a majority', u.awards);
  const n = K.scoreYear(U, { a: { never: true }, b: { never: true }, c: { n: 2100 } });
  ok(n.never && n.answerLabel === 'Never' && days(n.awards, 'a') === 30 && days(n.awards, 'b') === 30 && days(n.awards, 'c') === 0, 'more than half Never: the answer is Never, every Never +30');
  const half = K.scoreYear(U, { a: { never: true }, b: { n: 2100 } });
  ok(!half.never && half.answer === 2100, 'exactly half Never is not more than half');
  const rm = K.scoreYear({ id: 'P8', cat: 'past', answer: 1884 }, { a: { n: 1900 }, b: { n: 1950 }, c: { n: 2000 } }, { mode: 'room-median' });
  ok(rm.decided && rm.answer === 1950 && rm.record === 1884 && days(rm.awards, 'b') === 60, 'chaos room-median (H4d): a P item scored by the room\'s median, record kept');
  ok(K.scoreYear(P1, { a: { n: 1600 } }, { target: 1600 }).answer === 1600, 'conductor override: a manual year');
}

// Consensus Reality
{
  ok(K.normalizeFree('  The Grey!! ') === 'grey' && K.normalizeFree('gray') === 'grey' && K.normalizeFree('A  blob.') === 'blob' && K.normalizeFree('Café') === 'cafe', 'normalize: case, spaces, punctuation, leading a/the, gray = grey');
  const opts = ['a line', 'a circle', 'a spiral'];
  const g = K.groupConsensus(opts, { p1: { option: 0 }, p2: { option: 1 }, p3: { option: null, free: 'Grey' }, p4: { option: 2, free: 'the gray' }, p5: { free: 'Circle' }, p6: { free: 'blue' } });
  const byLabel = Object.fromEntries(g.groups.map(x => [x.label, x.pids]));
  ok(eq(byLabel['a circle'], ['p2', 'p5']), 'free text equal to an option (after normalizing) joins that option', byLabel);
  ok(eq(byLabel['Grey'], ['p3', 'p4']), 'free text wins over a tapped option; grey = the gray', byLabel);
  const d = K.decideConsensus(g);
  ok(d.decree === 'a circle and Grey' && d.winners.length === 2 && days(d.awards, 'p2') === 21 && days(d.awards, 'p4') === 21 && days(d.awards, 'p1') === 0, 'tie: all tied answers are true, +21 each', d.decree);
  ok(d.options.some(o => o.label === 'Grey' && o.extra) && eq(d.minority.map(m => m.text), ['blue']), 'a free group of two is an extra option; singles are minority reports');
  const solo = K.decideConsensus(K.groupConsensus([], { a: { free: 'blue' }, b: { free: 'grey' } }));
  ok(solo.winners.length === 2, 'free-only question with only singles: they tie and all are true');
  const free = K.decideConsensus(K.groupConsensus(opts, { a: { free: 'Blue' }, b: { free: 'blue.' }, c: { option: 0 } }));
  ok(free.decree === 'Blue' && days(free.awards, 'a') === 21 && days(free.awards, 'c') === 0, 'a free-text group can win the decree');
  const min = K.decideConsensus(K.groupConsensus(opts, { a: { option: 0 }, b: { option: 0 }, c: { option: 1 }, d: { free: 'x' } }), { mode: 'minority' });
  ok(min.winners.length === 2 && days(min.awards, 'c') === 21 && days(min.awards, 'd') === 21 && days(min.awards, 'a') === 0, 'chaos minority-decree (H9e): least-voted with a vote wins, ties all true, majority\'s days');
  const m = K.applyMerge(K.groupConsensus(opts, { a: { free: 'loop' }, b: { free: 'ring' }, c: { option: 0 } }), [['f:loop', 'f:ring']], ['a loop']);
  ok(m.groups.find(x => x.label === 'a loop')?.pids.length === 2, 'applyMerge joins free groups under the LLM label');
  const m2 = K.applyMerge(K.groupConsensus(opts, { a: { option: 0 } }), [['o0', 'o1']]);
  ok(m2.groups.length === 3, 'applyMerge never merges two options');
}

// optional LLM merge through the oracle (2d interface: hasKey, mergeSynonyms; fallback complete)
{
  const opts = ['a circle'];
  const grouping = K.groupConsensus(opts, { a: { free: 'ring' }, b: { free: 'loop' }, c: { free: 'round thing' } });
  const okOracle = { hasKey: () => true, mergeSynonyms: async items => ({ source: 'llm', groups: [{ label: 'a circle', ids: items.filter(i => i.text !== 'round thing').map(i => i.id) }, { label: 'round thing', ids: items.filter(i => i.text === 'round thing').map(i => i.id) }] }) };
  const r1 = await K.llmMergeConsensus(okOracle, 'What shape?', grouping);
  ok(r1.source === 'llm' && r1.groups.find(g => g.label === 'a circle')?.pids.length === 2, 'LLM merge: synonyms join the option they mean', r1.groups);
  const d1 = K.decideConsensus(r1);
  ok(d1.decree === 'a circle', 'the merged group wins the decree');
  const r2 = await K.llmMergeConsensus({ hasKey: () => false, mergeSynonyms: async () => { throw new Error('should not run'); } }, 'q', grouping);
  ok(r2.source === 'rule' && r2.groups.length === grouping.groups.length, 'no key: deterministic grouping, no call');
  const r3 = await K.llmMergeConsensus({ hasKey: () => true, mergeSynonyms: async () => { throw new Error('HTTP 500'); } }, 'q', grouping);
  ok(r3.source === 'rule' && /500/.test(r3.why), 'error: falls back to the deterministic grouping');
  const t0 = Date.now();
  const r4 = await K.llmMergeConsensus({ hasKey: () => true, mergeSynonyms: () => new Promise(() => {}) }, 'q', grouping, { timeoutMs: 50 });
  ok(r4.source === 'rule' && Date.now() - t0 < 500, 'timeout: falls back quickly');
  const r5 = await K.llmMergeConsensus({ hasKey: () => true, mergeSynonyms: async () => ({ source: 'rule', groups: [] }) }, 'q', grouping);
  ok(r5.source === 'rule', 'the oracle\'s own rule fallback is not mistaken for an LLM merge');
  const r6 = await K.llmMergeConsensus({ hasKey: () => true, complete: async () => '{"groups":[{"label":"circle","members":[0,1,2]},{"label":"round thing","members":[3]}]}' }, 'q', grouping);
  ok(r6.source === 'llm' && r6.groups[0].pids.length === 2, 'oracle without mergeSynonyms: complete() path works', r6.groups);
  const r7 = await K.llmMergeConsensus({ hasKey: () => true, complete: async () => 'not json' }, 'q', grouping);
  ok(r7.source === 'rule', 'unparseable reply: deterministic grouping');
}

// Prophecy, minute, crossed pairs, ghosts, descendants, Brier
{
  const p = K.scoreProphecy({ a: { pid: 'x' }, b: { pid: 'x' }, c: { pid: 'y' }, x: { pid: 'x' } });
  ok(eq(p.chosen, ['x']) && days(p.awards, 'x') === 37 && days(p.awards, 'a') === 7 && days(p.awards, 'c') === 0, 'prophecy: chosen +30, each believer +7 (self-vote counts)');
  const p2 = K.scoreProphecy({ a: { pid: 'x' }, b: { pid: 'y' } });
  ok(p2.chosen.length === 2 && days(p2.awards, 'x') === 30 && days(p2.awards, 'y') === 30 && days(p2.awards, 'a') === 7, 'prophecy tie: each chosen +30');
  const m = K.scoreMinute({ a: { ms: 59000 }, b: { ms: 62000 }, c: { ms: 45000 }, d: { ms: 90000 } });
  ok(days(m.awards, 'a') === 30 && days(m.awards, 'b') === 14 && days(m.awards, 'c') === 7 && m.median === 60500 && m.shortest === 'c' && m.longest === 'd', 'minute: closest to 60 s, median, shortest, longest');
  const m61 = K.scoreMinute({ a: { ms: 60000 }, b: { ms: 61000 } }, { target: 61000 });
  ok(days(m61.awards, 'b') === 30, 'chaos plus-second (H13b): scored against 61 s');
  ok(K.steadiest({ a: 50000, b: 60000 }, { a: 70000, b: 61000 }).pid === 'b', 'steadiest: smallest change between the runs');
  const entries = 'abcdefg'.split('').map(pid => ({ pid, then: 'T' + pid, now: 'N' + pid, private: pid === 'g' }));
  for (let s = 1; s < 30; s++) {
    const pairs = K.crossPairs(entries, { pairs: 5, rng: seeded(s) });
    const crossed = pairs.filter(x => !x.same);
    if (!(crossed.length === 5 && crossed.every(x => x.then.pid !== x.now.pid) && pairs.at(-1).same && pairs.at(-1).then.pid === pairs.at(-1).now.pid && !pairs.some(x => x.then.pid === 'g' || x.now.pid === 'g'))) { ok(false, 'crossed pairs (seed ' + s + ')', pairs); break; }
    if (s === 29) ok(true, 'crossed pairs: 5 crossed, never self, then one same-author pair last; "Only for me" never shown (29 seeds)');
  }
  ok(K.crossPairs(entries.slice(0, 2), {}).length === 2 && K.crossPairs([entries[0]], {}).length === 1, 'crossed pairs with 2 and 1 entries');
  const pr = { then: { text: 'lived in Berlin.' }, now: { text: 'live in Rome' } };
  ok(K.pairSentence(pr) === 'On the 1st of January 2026, it was true that I lived in Berlin. Now it is true that I live in Rome.', 'pair sentence');
  ok(K.pairSentence(pr, { presentFirst: true }).startsWith('Now it is true that I live in Rome. On the 1st'), 'chaos present-first (H6b): reversed sentence');
  const drawings = Array.from({ length: 15 }, (_, i) => ({ n: i + 1, pid: 'p' + i }));
  const guessers = [...drawings.map(d => d.pid), 'late1', 'late2'];
  const asg = K.assignGhosts(drawings, guessers, { rng: seeded(3) });
  const load = {}; for (const ns of Object.values(asg)) for (const n of ns) load[n] = (load[n] || 0) + 1;
  ok(drawings.every(d => asg[d.pid].length === 3 && !asg[d.pid].includes(d.n)) && asg.late1.length === 3, 'ghost assignment: three each, never one\'s own; non-drawers too');
  ok(Math.max(...Object.values(load)) - Math.min(...Object.values(load)) <= 1, 'ghost assignment is balanced (each drawing 3–4 guessers)', load);
  const g = { a: { guesses: { 1: 'p0', 2: 'x' } }, b: { guesses: { 1: 'y' } }, c: { guesses: { 1: 'z', 2: 'x' } } };
  ok(eq(K.disputed([{ n: 1 }, { n: 2 }], K.guessesByDrawing(g), { count: 1 }), [1]), 'disputed: guesses spread over the most names');
  const sg = K.scoreGhosts([{ n: 1, pid: 'p0' }, { n: 2, pid: 'p1' }], { a: { guesses: { 1: 'p0', 2: 'p1' } }, b: { guesses: { 1: 'p0' } } });
  ok(days(sg, 'a') === 28 && days(sg, 'b') === 14 && days(sg, 'p0') === 6 && days(sg, 'p1') === 3, 'ghosts: +14 per correct attribution, artist +3 per recognizer');
  const dz = K.scoreDescendants([{ id: 'e1', pid: 'a', text: 'x' }, { id: 'e2', pid: 'b', text: 'y' }, { id: 'ghost', pid: null, text: 'z' }], { a: { entry: 'e1' }, b: { entry: 'e1' }, c: { entry: 'ghost' }, d: { entry: 'e2' } });
  ok(days(dz.awards, 'a') === 7 && days(dz.awards, 'b') === 7 && dz.counts.ghost === 1 && dz.awards.every(x => x.pid), 'descendants: +7 per vote, own vote ignored, the ghost\'s votes give days to nobody');
  ok(K.brierDays(90, 1) === 59 && K.brierDays(90, 0) === -37 && K.brierDays(50, 1) === 30 && K.brierDays(50, 0) === 30 && K.brierDays(1, 1) === 60 && K.brierDays(1, 0) === -60 && K.brierDays(0.9, 1) === 59, 'Brier rule: +59, −37, +30, ±60 (STORY §3 #12)');
  const cap = K.timeCapsule({ predictions: [{ pid: 'a', text: 't', confidence: 90 }] });
  ok(cap.predictions[0].ifTrue === 59 && cap.predictions[0].ifFalse === -37 && cap.openOn === '2027-12-31', 'time capsule carries the rule and both outcomes');
  ok(K.equalAwards(['a', 'b']).every(a => a.days === 14), 'equal awards +14');
  ok(K.dateInScoreYear(0).full === '1 January 2026' && K.dateInScoreYear(364).full === '31 December 2026' && K.dateInScoreYear(365).full === '1 January 2027', 'dates: day 0 = 1 January 2026, day 364 = tonight, day 365 = 2027 (user, 2026-12-31)');
}

console.log('— part 2: round modules against an in-memory host —');

const content = (await import('../content/index.js')).default;

// A minimal host: the same ctx and step logic as js/host.js, without DOM, transport or timers.
async function makeHost(segIds, { oracle = null, players = 6 } = {}) {
  const segments = content.segments.filter(s => segIds.includes(s.id));
  const forks = (content.forks || []).filter(p => p.every(id => segIds.includes(id)));
  const state = S.newGame({});
  const tl = new Timeline(createData(segments, { forks }), { onChange: () => { state.timeline = tl.data; } });
  const rounds = {};
  for (const k of new Set(segments.map(s => s.kind))) rounds[k] = (await import(`../js/rounds/${k}.js`)).default;
  const slides = [], dialogs = [], marks = [];
  tl.on('reveal', e => marks.push(e));
  let t = Date.parse('2026-12-31T20:00:00');
  for (let i = 0; i < players; i++) S.join(state, 'p' + i, { name: 'P' + i, sigil: { name: 'P' + i } }, t + i);
  const contentSeg = id => content.segments.find(s => s.id === tl.contentId(id));
  const currentRun = () => { const q = tl.queue(); return q?.current ? tl.runKey(q.current) : tl.contentId(); };
  const pub = () => S.players(state).map(p => ({ pid: p.pid, name: p.name, sigil: p.sigil }));
  function makeCtx() {
    const id = tl.id, seg = contentSeg(id);
    return {
      id, def: tl.def, seg, content, store: (state.rounds[id] ||= {}),
      get run() { return currentRun(); },
      peek: s => state.rounds[s] || {}, players: pub, name: pid => state.players[pid]?.name ?? '?',
      scores: () => S.scores(state), now: () => t, save() {}, log() {}, timeline: tl, oracle, stage: null,
      async show(archetype, data = {}) { state.view.slide = { archetype, data }; slides.push({ archetype, data, seg: id }); },
      update(patch) { if (state.view.slide) Object.assign(state.view.slide.data, patch); },
      dialog(spec) { dialogs.push(spec); return { clicked: Promise.resolve(null), close() {} }; },
      counter() {}, say(l) { state.view.say = l; },
      ask(kind, spec = {}, opts = {}) {
        const iid = `${id}:${(state.view.nInput = (state.view.nInput || 0) + 1)}:${kind}`;
        S.openInput(state, { id: iid, kind, spec, run: opts.run ?? currentRun(), seg: id, owner: opts.owner || 'round', to: opts.to || null, until: opts.clock === false ? null : opts.seconds ? t + opts.seconds * 1000 : null, overlay: !!opts.overlay }, t);
        state.inputs[iid].per = opts.per || null;
        if ((opts.owner || 'round') === 'round' && !opts.strict) state.inputs[iid].soft = true;   // as js/host.js (v2 note 1)
        if (opts.clock === false) state.inputs[iid].noClock = true;
        state.view.inputs = [...(state.view.inputs || []), iid];
        return iid;
      },
      close(iid) { const ids = iid ? [iid] : (state.view.inputs || []).filter(x => state.inputs[x]?.seg === id); for (const x of ids) S.closeInput(state, x); state.view.inputs = (state.view.inputs || []).filter(x => !ids.includes(x)); },
      answers: iid => S.answersOf(state, iid),
      inputs: run => run ? S.inputsOfRun(state, run) : Object.values(state.inputs).filter(i => i.seg === id),
      items: { candidates: n => tl.itemCandidates(n), begin: i => tl.beginItem(i), end: () => tl.endItem(), remaining: () => tl.remaining(), ended: () => !!tl.queue()?.ended, current: () => tl.queue()?.current ?? null, add: l => tl.addItems(id, l) },
    };
  }
  async function reveal(again = false) {
    const r = rounds[tl.def.kind]; if (!r.reveal) return;
    const ctx = makeCtx(), run = ctx.run;
    if (state.view.revealed?.[run] && !again) return;
    tl.mark('reveal', { run, item: tl.queue()?.current ?? null });
    await r.reveal(ctx);
    if (r.score) S.setAwards(state, run, (await r.score(ctx)) || []);
    (state.view.revealed ||= {})[run] = true;
  }
  async function enterNext() {
    if (tl.started && !tl.over) { const r = rounds[tl.def.kind]; if (r.end) await r.end(makeCtx()); makeCtx().close(); }
    state.view.inputs = [];
    const id = await tl.advance();
    if (id) await rounds[tl.def.kind].start(makeCtx());
    return id;
  }
  const host = {
    state, tl, rounds, slides, dialogs, marks, makeCtx,
    tick(ms) { t += ms; },
    slide: () => state.view.slide,
    async next() {
      if (!tl.started || tl.over) return enterNext();
      const r = rounds[tl.def.kind], ctx = makeCtx();
      const res = r.next ? await r.next(ctx) : (!state.view.revealed?.[ctx.run] ? 'reveal' : 'done');
      if (res === 'reveal') return reveal();
      if (res === 'done') return enterNext();
    },
    reveal: () => reveal(),
    async override(args) { const r = rounds[tl.def.kind]; const res = r.override ? await r.override(makeCtx(), args) : null; if (res === 'reveal') await reveal(true); },
    // The open inputs, as a phone sees them in the broadcast.
    open: kind => (state.view.inputs || []).map(i => state.inputs[i]).filter(i => i && !i.closed && (!kind || i.kind === kind)),
    async answer(pid, iid, value) {
      const inp = state.inputs[iid];
      if (!S.answer(state, pid, iid, value, t)) return false;
      if (inp.owner === 'round' && inp.seg === tl.id) await rounds[tl.def.kind].onItem?.(makeCtx(), { pid, input: iid, value, kind: inp.kind, run: inp.run });
      return true;
    },
    async answerAll(kind, fn) { const inp = host.open(kind)[0]; if (!inp) throw new Error('no open input ' + kind); for (const p of S.players(state)) if (!inp.to || inp.to.includes(p.pid)) await host.answer(p.pid, inp.id, fn(p.pid, inp)); return inp; },
    scores: () => S.scores(state),
    awards: run => state.awards[run] || [],
    pids: () => S.players(state).map(p => p.pid),
  };
  return host;
}
const pidN = pid => +pid.slice(1);

// #1 end, #2 prophecy, #15 beginning (with an override on the prophecy)
{
  const h = await makeHost(['end', 'prophecy', 'beginning']);
  await h.next();
  ok(h.slide().archetype === 'the-end' && h.slide().data.date === '31 December 2026' && h.slide().data.players.length === 6, '#1: the final scoreboard first, everyone on 31 December 2026 (tonight)');
  await h.next(); ok(h.slide().archetype === 'round-card', '#2: round card');
  await h.next(); await h.answerAll('vote-players', pid => ({ pid: pidN(pid) < 4 ? 'p1' : 'p2' }));
  ok(h.slide().data.count === 6, '#2: the live count follows the votes');
  await h.next();
  ok(eq(h.state.rounds.prophecy.chosen, ['p1']) && h.scores().p1 === 37 && h.scores().p0 === 7 && h.scores().p5 === 0, '#2: p1 chosen +30 (+7 own vote), believers +7', h.scores());
  { const pro = content.segments.find(x => x.id === 'prophecy'), tpl = pro.tv?.reveal ?? pro.host?.reveal?.[0];
    ok(h.slide().data.line === K.fill(tpl, { Name: 'P1' }), '#2: reveal line names the chosen (the TV line from content: tv.reveal, else host.reveal)', h.slide().data.line); }
  await h.override({ kind: 'winner', pid: 'p5', days: 30 });
  ok(h.scores().p5 === 30 && h.scores().p1 === 0, 'override winner on a results slide replaces the run\'s awards (the named player is the chosen)', h.scores());
  await h.next();   // → beginning step 1
  ok(h.slide().archetype === 'beginning' && h.slide().data.rows[0].days >= h.slide().data.rows.at(-1).days, '#15 step 1: rows by days');
  await h.next(); ok(/The prophecy chose P5\. The year chose P5\./.test(h.slide().data.line) && h.slide().data.fulfilled, '#15 step 2: X, Y, and the prophecy fulfilled itself', h.slide().data);
  await h.next(); ok(/P5 has lived until 31 January 2026\./.test(h.slide().data.line), '#15 step 3: [Y] has lived until [date] 2026', h.slide().data.line);
  await h.next(); ok(h.dialogs.some(d => d.text === 'Restart the year?' && eq(d.buttons, ['Yes'])), '#15 step 4: "Restart the year? [Yes]"');
  await h.next(); ok(h.slide().archetype === 'the-end' && h.slide().data.loop, '#15: the loop to the opening slide');
  await h.next(); ok(h.slide().data.line === 'Welcome to our moment of shared reality.', '#15 step 5: the last line');
  ok(h.marks.filter(m => m.seg === 'beginning').length === 5, '#15: each step after the first emits a reveal mark');
  const id = await h.next(); ok(id == null && h.tl.over, '#15: next ends the evening');
}

// #3 red asked → #8 red returned (delayed reveal; individual answers never shown; count override)
{
  const h = await makeHost(['red-asked', 'red-returned']);
  await h.next(); await h.next();
  const asked = content.segments.find(s => s.id === 'red-asked'), returned = content.segments.find(s => s.id === 'red-returned');
  ok(h.open('yesno').length === 1 && h.open('number').length === 0, 'v2 note 7: #3 asks only yes/no; no count yet');
  ok(h.slide().data.prompt === h.open('yesno')[0].spec.prompt && h.slide().data.onPhone, 'v2 note 3: #3\'s TV shows the phone\'s own prompt and the phone cue', h.slide().data.prompt);
  ok(h.state.inputs[h.open('yesno')[0].id].soft && h.state.inputs[h.open('yesno')[0].id].until - Date.parse('2026-12-31T20:00:00') >= 60000, 'v2 note 1: the yes/no is soft with a guide of at least 60 s');
  await h.answerAll('yesno', pid => ({ yes: pidN(pid) < 2 }));
  await h.next();   // the yes/no closes and #3 ends: no reveal, no score, no "you will see it later" slide (user, 2026-12-31) → #8
  ok(Object.keys(h.state.awards).length === 0 && h.open().length === 0 && !/later/i.test(h.slide().data.prompt || ''), '#3: no reveal, no score, no "later" slide; the yes/no is closed', h.slide().data.prompt);
  ok(h.slide().archetype === 'returned' && h.slide().data.prompt === returned.tv?.intro, '#8: the returned slide, the question nested');
  await h.next();   // #8 asks the count now
  const cnt = h.open('number')[0], want = returned.phone?.count?.prompt ?? asked.phone?.count?.prompt;
  ok(cnt && cnt.spec.max === 6 && cnt.spec.prompt === want && h.slide().data.prompt === want && h.slide().data.onPhone, 'v2 note 7: #8 asks the count (its own phone.count, else red-asked\'s), TV = phone prompt; max = players', cnt?.spec.prompt);
  await h.answerAll('number', pid => ({ n: pidN(pid) }));
  await h.next();
  ok(h.slide().data.answerLabel === '2 of 6 of you are wearing red underwear.', '#8: [k] of [n]', h.slide().data.answerLabel);
  ok(h.scores().p2 === 30 && h.scores().p1 === 14 && h.scores().p3 === 14 && h.scores().p0 === 0, '#8: closest to the count of yes: +30 / +14 / +14 (tie)', h.scores());
  ok(!JSON.stringify(h.slide().data).includes('"yes"'), '#8: individual yes/no answers are never on the slide');
  await h.override({ kind: 'count', n: 4 });
  ok(h.scores().p4 === 30 && h.scores().p2 === 0 && /^4 of 6/.test(h.slide().data.answerLabel), '#8: the hands-up count (override) re-scores', h.scores());
}

// #4 Round 7: opener, group choice, ranks, exact, median, Never, chaos room-median, skip, rewind replay
{
  const h = await makeHost(['red-asked', 'year', 'minute']);
  await h.next(); await h.next();                 // red: card, ask
  await h.next();                                 // the yes/no closes, red ends (no "later" slide) → year card
  ok(h.slide().archetype === 'round-card', '#4: round card');
  await h.next();
  ok(h.tl.queue().current === 'P1' && h.open('number')[0].spec.era && h.open('number')[0].spec.never, '#4: P1 opens, BCE/CE on; v2 note 4: Never on every item');
  ok(!('category' in h.slide().data) && h.slide().data.prompt === h.open('number')[0].spec.prompt, 'v2 notes 3, 4: no category on the slide; the TV prompt is the phone\'s', h.slide().data.prompt);
  await h.answerAll('number', pid => ({ n: [1582, 1580, 1590, 1500, 1700, 2000][pidN(pid)] }));
  await h.next();
  ok(h.awards('year/P1').length && days(h.awards('year/P1'), 'p0') === 60 && days(h.awards('year/P1'), 'p1') === 14 && days(h.awards('year/P1'), 'p2') === 7, '#4: exact +30 +30, then 14, 7', h.awards('year/P1'));
  const P1 = content.decks.year.find(d => d.id === 'P1');
  ok(h.slide().archetype === 'spiral' && h.slide().data.answerLabel === '1582' && h.slide().data.line === (P1.reveal || '') && !('category' in h.slide().data), '#4: spiral reveal with the deck\'s line, no category');
  const catOf = id => h.state.timeline.items.year.pool.find(i => i.id === id).cat;
  // v2 note 4: after the opener, two past items; then a random mix
  let vote = h.open('group-choice')[0], pastVotes = 0;
  for (let k = 0; k < 2; k++) {
    ok(vote && vote.spec.options.length >= 2 && vote.spec.options.every(o => catOf(o.id) === 'past'), `v2 note 4: vote ${k + 1} after the opener offers past items only`, vote?.spec.options.map(o => o.id).join());
    if (vote.spec.options.every(o => catOf(o.id) === 'past')) pastVotes++;
    const pick = vote.spec.options[0].id;
    for (const pid of h.pids()) await h.answer(pid, vote.id, { option: pick });
    ok(!h.open('group-choice').length, 'v2 note 1: the next-item vote closes once everyone has voted');
    await h.next();
    ok(h.tl.queue().current === pick, 'the voted item plays');
    await h.answerAll('number', pid => ({ n: 1900 + pidN(pid) }));
    await h.next();
    vote = h.open('group-choice')[0];
  }
  // then a mix: a vote that offers an unknowable item comes within a few items (deterministic per order)
  let u = null, mixed = false;
  for (let k = 0; k < 10 && vote; k++) {
    if (new Set(vote.spec.options.map(o => catOf(o.id))).size > 1) mixed = true;
    u = vote.spec.options.find(o => catOf(o.id) === 'unknowable')?.id ?? null;
    if (u) break;
    const pick = vote.spec.options[0].id;
    for (const pid of h.pids()) await h.answer(pid, vote.id, { option: pick });
    await h.next(); await h.answerAll('number', pid => ({ n: 1900 + pidN(pid) })); await h.next();
    vote = h.open('group-choice')[0];
  }
  ok(mixed && u, 'v2 note 4: after two past items the votes mix the categories', u);
  for (const pid of h.pids()) await h.answer(pid, vote.id, { option: u });
  await h.next();
  ok(h.tl.queue().current === u && h.open('number')[0].spec.never, '#4: the voted item plays; unknowable items add Never');
  await h.answerAll('number', pid => (pidN(pid) < 4 ? { never: true } : { n: 2100 }));
  await h.next();
  ok(h.slide().data.answerLabel === 'Never' && days(h.awards(`year/${u}`), 'p0') === 30 && days(h.awards(`year/${u}`), 'p5') === 0, '#4: more than half Never → Never, +30 each');
  ok(h.state.rounds.year.truths?.[`year:${u}`]?.text.endsWith('Never'), '#4: a room-decided year joins the truths');
  // chaos H4d on the next P/S item, applied while it is open
  const v2 = h.open('group-choice')[0], ps = v2.spec.options.find(o => !o.id.startsWith('U')).id;
  for (const pid of h.pids()) await h.answer(pid, v2.id, { option: ps });
  await h.next();
  const ctx = h.makeCtx();
  ok(h.rounds.year.canChaos(ctx, 'room-median').ok, '#4: chaos room-median is legal on a P/S item');
  ok(h.rounds.year.chaos(ctx, { effect: 'room-median', by: 'p3' }).ok, '#4: chaos room-median applied');
  await h.answerAll('number', pid => ({ n: 1000 + pidN(pid) * 100 }));
  await h.next();
  const official = K.fill(content.segments.find(s => s.id === 'year').tv?.official ?? 'Official, by decision of this room: [median].', { median: '1250' });
  ok(h.slide().data.decree.startsWith(official) && /said [\d,]+( BCE)?\.$/.test(h.slide().data.decree), '#4: H4d decree (content\'s words) with the record', h.slide().data.decree);
  ok(days(h.awards(`year/${ps}`), 'p2') + days(h.awards(`year/${ps}`), 'p3') === 60, '#4: H4d scored by the median (1250: p2 and p3 tie at 50, both +30)', h.awards(`year/${ps}`));
  // skip: the round ends after this item
  await h.tl.apply('skip', {}, 'ghost');
  const before = Object.keys(h.state.awards).length;
  await h.next();
  ok(h.tl.id === 'minute' && Object.keys(h.state.awards).length === before, '#4: after a skip, next ends the round');
  // rewind P1 after the round: a replay segment year~1 plays only P1 and scores again under year/P1#2
  ok(h.tl.can('rewind', { seg: 'year', item: 'P1' }).ok, 'rewind P1 is legal after Round 7');
  await h.tl.apply('rewind', { seg: 'year', item: 'P1' }, 'ghost');
  await h.next(); await h.answerAll('timed-tap', pid => ({ ms: 60000 })); await h.next();   // minute (its card is already up)
  await h.next();
  ok(h.tl.id === 'year~1' && h.tl.queue().current === 'P1' && h.slide().archetype === 'question', 'rewind: the replay skips the card and asks P1');
  await h.answerAll('number', pid => ({ n: pidN(pid) === 5 ? 1582 : 1000 }));
  await h.next();
  ok(days(h.awards('year/P1#2'), 'p5') === 60 && days(h.awards('year/P1'), 'p0') === 60, 'rewind scores again under year/P1#2; the first play\'s awards stay');
  ok(h.slide().data.line === 'Same ten days. Still missing.', 'rewind of P1: the replay line (H13c)');
  await h.next();
  ok(h.tl.over, 'the replay ends after its one item');
}

// #5 / #13 the minute, both runs; chaos plus-second on run 2; override
{
  const h = await makeHost(['minute', 'minute-again']);
  await h.next(); await h.next();
  { const tap = h.open('timed-tap')[0];
    ok(tap && tap.until == null && !('until' in h.slide().data) && h.state.inputs[tap.id].noClock, 'v2 note 6: the minute has no countdown: no deadline on the phone input, no until on the TV slide');
    ok(h.slide().data.prompt === tap.spec.prompt && h.slide().data.onPhone, 'v2 note 3: the minute\'s TV shows the phone prompt and the phone cue'); }
  await h.answerAll('timed-tap', pid => ({ ms: [59000, 62000, 45000, 70000, 90000, 30000][pidN(pid)] }));
  await h.next();
  ok(days(h.awards('minute'), 'p0') === 30 && days(h.awards('minute'), 'p1') === 14 && days(h.awards('minute'), 'p3') === 7, '#5: closest to 60 s');
  { const mn = content.segments.find(x => x.id === 'minute'), tpl = mn.tv?.reveal ?? mn.host?.reveal?.[0];
    ok(h.slide().data.line === K.fill(tpl, { median: '60.5', Shortest: 'P5', Longest: 'P4' }) && h.slide().data.shortest === 'p5' && h.slide().data.longest === 'p4', '#5: median, shortest, longest (line from content)', h.slide().data.line); }
  await h.next(); await h.next();
  const ctx = h.makeCtx();
  ok(h.rounds.minute.chaos(ctx, { effect: 'plus-second', by: 'p2' }).ok, '#13: chaos plus-second before START');
  await h.answerAll('timed-tap', pid => ({ ms: [61000, 60000, 50000, 58000, 91000, 31000][pidN(pid)] }));
  await h.next();
  ok(days(h.awards('minute-again'), 'p0') === 30 && days(h.awards('minute-again'), 'p1') === 14, '#13: scored against 61 s');
  ok(h.slide().data.extra === 'This minute had 61 seconds, at the request of P2.', '#13: the reveal names who asked', h.slide().data.extra);
  ok(h.slide().data.rows.length === 2 && /a minute lasted 60\.5 seconds\. Now it lasts 59\.0/.test(h.slide().data.line) && h.slide().data.steadiest.pid === 'p4', '#13: two rows, both medians, the steadiest named', h.slide().data);
  ok(!h.awards('minute-again').some(a => /steadiest/.test(a.reason)), '#13: the steadiest gets no points');
  ok(!h.rounds.minute.canChaos(h.makeCtx(), 'plus-second').ok, '#13: chaos refused after the reveal');
}

// #6 Then / Now: crossed pairs, private entries, equal awards, present-first
{
  const h = await makeHost(['thennow']);
  await h.next(); await h.next();
  await h.answerAll('longtext', pid => ({ fields: { then: 'was ' + pid, now: 'am ' + pid }, private: pid === 'p5' }));
  const ctx = h.makeCtx();
  ok(h.rounds.thennow.chaos(ctx, 'present-first').ok, '#6: chaos present-first accepted');
  await h.next();
  const pairs = h.state.rounds.thennow.pairs;
  ok(pairs.length >= 2 && pairs.at(-1).same && pairs.slice(0, -1).every(p => p.then.pid !== p.now.pid) && !JSON.stringify(pairs).includes('p5'), '#6: crossed pairs, one same-author pair last, "Only for me" left out');
  ok(h.slide().data.presentFirst && h.slide().data.sentence.startsWith('Now it is true that I am'), '#6: the next crossed pair reads present first');
  ok(h.pids().every(p => h.scores()[p] === 14), '#6: +14 for every player, the private writer included');
  while (!h.tl.over) await h.next();
  ok(h.slides.filter(s => s.archetype === 'crossed-pair').at(-1).data.line === 'This one belongs together.', '#6: last slide "This one belongs together."');
}

// #7 the players' ghosts
{
  const h = await makeHost(['ghosts'], { players: 8 });
  await h.next(); await h.next();
  await h.answerAll('draw', pid => (pid === 'p7' ? {} : { img: 'data:image/webp;base64,AAAA' + pid }));
  await h.next();
  const g = h.open('guess-author')[0], st = h.state.rounds.ghosts;
  ok(st.drawings.length === 7 && Object.values(g.per).every(x => x.items.length === 3), '#7: 7 drawings; each phone gets three');
  ok(st.drawings.every(d => !g.per[d.pid].items.some(i => i.n === d.n)), '#7: never one\'s own drawing');
  const author = Object.fromEntries(st.drawings.map(d => [d.n, d.pid]));
  for (const pid of h.pids()) await h.answer(pid, g.id, { guesses: Object.fromEntries(g.per[pid].items.map(i => [i.n, pid === 'p0' ? author[i.n] : 'p7'])) });
  await h.next();
  ok(days(h.awards('ghosts'), 'p0') === 42, '#7: +14 per correct attribution', h.awards('ghosts'));
  ok(st.focus.length === 4 && h.slide().archetype === 'gallery' && h.slide().data.step === 'drawing' && !h.slide().data.entries.some(e => e.name), '#7: four disputed ghosts; names hidden at first');
  const artistAwards = Object.fromEntries(st.drawings.map(d => [d.pid, days(h.awards('ghosts'), d.pid)]));
  const byP0 = g.per.p0.items.map(i => author[i.n]);
  ok(Object.entries(artistAwards).every(([p, d]) => d === (byP0.includes(p) ? 3 : 0) + (p === 'p0' ? 42 : 0)), '#7: each artist +3 per recognizer', artistAwards);
  await h.next(); ok(h.slide().data.step === 'bars' && h.slide().data.guesses, '#7: then the guesses as bars');
  await h.next(); ok(h.slide().data.step === 'artist' && /, who is this ghost\?$/.test(h.slide().data.line), '#7: then the artist');
  for (let i = 0; i < 10; i++) await h.next();
  ok(h.slide().data.names && h.slide().data.entries.every(e => e.name), '#7: the full gallery with names');
  ok(!JSON.stringify(h.state.rounds.ghosts).includes('base64'), '#7: images are not copied into the round store');
}

// #9 Consensus Reality, with the LLM merge stub, a minority decree and a rewind
{
  const oracle = { hasKey: () => true, mergeSynonyms: async items => {
    const groups = items.map(i => ({ label: i.text, ids: [i.id] }));
    const loop = items.find(i => i.text === 'loop'), circle = items.find(i => i.text === 'a circle');
    if (loop && circle) { groups.find(g => g.ids[0] === circle.id).ids.push(loop.id); groups.splice(groups.findIndex(g => g.ids[0] === loop.id), 1); return { source: 'llm', groups }; }
    return { source: 'rule', groups };
  } };
  const h = await makeHost(['consensus', 'descendants'], { oracle });
  await h.next(); await h.next();
  ok(h.tl.queue().current === 'C2' && h.open('choice')[0].spec.options.length === 5 && h.open('choice')[0].spec.free.max === 40, '#9: C2 opens with options and the free field');
  await h.answerAll('choice', pid => (pidN(pid) < 3 ? { option: 3, free: null } : pidN(pid) < 5 ? { option: null, free: ' The Longer. ' } : { option: null, free: 'blah' }));
  await h.next();
  ok(h.slide().archetype === 'decree' && h.slide().data.decree === "By decision of this room, it is now true that: it isn't over.", '#9: the decree', h.slide().data.decree);
  ok(days(h.awards('consensus/C2'), 'p0') === 21 && days(h.awards('consensus/C2'), 'p3') === 0, '#9: +21 for the majority');
  ok(h.slide().data.options.some(o => o.label === 'longer') && eq(h.slide().data.minority, ['blah']), '#9: "The Longer." joins the option "longer"; a single is a minority report', h.slide().data);
  const shape = h.open('group-choice')[0].spec.options.find(o => o.id === 'C4') || null;
  const v = h.open('group-choice')[0];
  for (const pid of h.pids()) await h.answer(pid, v.id, { option: shape ? 'C4' : v.spec.options[0].id });
  await h.next();
  if (h.tl.queue().current === 'C4') {
    await h.answerAll('choice', pid => (pidN(pid) < 2 ? { option: 0 } : pidN(pid) < 4 ? { option: 1 } : { free: 'loop' }));
    await h.next();
    ok(h.state.rounds.consensus.runs['consensus/C4'].merge.source === 'llm' && h.slide().data.decree.endsWith(': a circle.'), '#9: the LLM merge joins "loop" to "a circle", which wins', h.slide().data);
  } else ok(false, '#9: C4 should have been a vote option');
  const ctx = h.makeCtx();
  ok(h.rounds.consensus.chaos(ctx, { effect: 'minority-decree', by: 'p1' }).ok, '#9: chaos minority-decree queued for the next question');
  const v3 = h.open('group-choice')[0];
  for (const pid of h.pids()) await h.answer(pid, v3.id, { option: v3.spec.options[0].id });
  await h.next();
  const q3 = h.tl.queue().current;
  await h.answerAll('choice', pid => (pidN(pid) < 5 ? { option: 0 } : { option: 1 }));
  await h.next();
  ok(/^By decision of this room's minority, it is now true that: /.test(h.slide().data.decree) && days(h.awards(`consensus/${q3}`), 'p5') === 21 && days(h.awards(`consensus/${q3}`), 'p0') === 0, '#9: H9e minority decree; its voters get the majority\'s days', h.slide().data.decree);
  // rewind C2 inside the running round (H9f): forced next, new decree replaces the old one
  await h.tl.apply('rewind', { seg: 'consensus', item: 'C2' }, 'ghost');
  await h.next();
  ok(h.tl.queue().current === 'C2', 'rewind of C2 inside Round 3: it plays next');
  await h.answerAll('choice', () => ({ option: 4 }));
  await h.next();
  ok(h.slide().data.decree === "Previously, by decision of this room: it isn't over. Now: it never really started.", '#9: "Previously … Now …"', h.slide().data.decree);
  ok(days(h.awards('consensus/C2#2'), 'p3') === 21 && days(h.awards('consensus/C2'), 'p0') === 21, 'rewind scores again under C2#2');
  const truths = K.collectTruths(h.state.rounds).filter(t => t.key === 'consensus:C2');
  ok(truths.length === 1 && truths[0].text === 'it never really started', 'the new decree replaces the old one in the truths');
  // the round's timer: once it is up, the current item finishes and the round ends
  h.tick(400 * 1000);
  await h.next();
  ok(h.tl.id === 'descendants', '#9: timer up → the round ends at the next tap');
}

// #10 the Descendants, with the ghost's entry and winner-first
{
  const h = await makeHost(['descendants']);
  await h.next(); await h.next();
  ok(h.rounds.descendants.chaos(h.makeCtx(), 'ghost-entry').ok, '#10: H10b ghost entry before the vote');
  await h.answerAll('text', pid => ({ text: 'absurd ' + pid }));
  await h.next();
  const v = h.open('vote-entries')[0];
  ok(v.spec.entries.length === 7 && v.spec.entries.some(e => e.id === 'ghost'), '#10: the vote lists every entry and the ghost\'s');
  const own = h.state.rounds.descendants.entries.find(e => e.pid === 'p0').id;
  ok(!v.per.p0.entries.some(e => e.id === own) && v.per.p0.entries.length === 6, '#10: own entry left out, per player');
  ok(!h.rounds.descendants.canChaos(h.makeCtx(), 'ghost-entry').ok, '#10: the ghost entry is refused once the vote has opened');
  ok(h.rounds.descendants.chaos(h.makeCtx(), 'winner-first').ok, '#10: H10c winner-first');
  const e1 = h.state.rounds.descendants.entries.find(e => e.pid === 'p1').id;
  for (const pid of h.pids()) await h.answer(pid, v.id, { entry: pid === 'p1' ? 'ghost' : pidN(pid) < 4 ? e1 : 'ghost' });
  await h.next();
  ok(days(h.awards('descendants'), 'p1') === 21 && !h.awards('descendants').some(a => !a.pid), '#10: +7 per vote; ghost votes give days to nobody', h.awards('descendants'));
  ok(h.slide().data.entries.length === 1 && h.slide().data.entries[0].rank === 1 && !h.slide().data.entries[0].name, '#10: winner first, entry before author');
  await h.next(); ok(h.slide().data.entries[0].name === content.ghost.titles.named || h.slide().data.entries[0].name === 'P1', '#10: then its author');
}

// #11 the Oracle: prefetch, items at runtime, answer-first, phones get their cards, equal awards
{
  const asked = [];
  const oracle = { hasKey: () => false, _c: new Map(),
    prefetch(id, q) { asked.push(id); if (!this._c.has(id)) this._c.set(id, Promise.resolve({ n: 13, name: 'The Ghost Who Stayed', answer: 'A: ' + q, source: 'deck' })); return this._c.get(id); },
    get(id) { return this._c.get(id) || null; } };
  const h = await makeHost(['oracle']);
  h.makeCtx; // eslint
  h.makeCtx = h.makeCtx;
  const hh = await makeHost(['oracle'], { oracle });
  await hh.next(); await hh.next();
  await hh.answerAll('ask', pid => ({ text: 'Will ' + pid + ' be fine?' }));
  ok(asked.length === 6 && hh.state.timeline.items.oracle.pool.length === 6, '#11: each question becomes an item and its card is prefetched on arrival');
  await hh.next();
  ok(hh.slide().archetype === 'oracle-card' && !hh.slide().data.turned && hh.slide().data.question, '#11: the question first, the card face down');
  await hh.next();
  ok(hh.slide().data.turned && hh.slide().data.card.name === 'The Ghost Who Stayed', '#11: the card turns');
  ok(hh.state.rounds.oracle.runs[hh.state.timeline.items.oracle.played[0].run].card === 13, '#11: the card number is kept (H11e)');
  ok(hh.rounds.oracle.chaos(hh.makeCtx(), 'answer-first').ok, '#11: H11b answer-first');
  const v = hh.open('group-choice')[0];
  ok(v && v.spec.options.length === 3, '#11: the room picks among three unread questions');
  await hh.next();
  ok(hh.slide().data.turned && hh.slide().data.question === '' && hh.slide().data.answerFirst, '#11: the next card turns before its question');
  await hh.next();
  await hh.tl.apply('skip', {}, 'ghost');
  await hh.next();
  ok(/Look at your phone/.test(hh.slide().data.line), '#11: after a skip the reading ends: "Look at your phone."');
  const show = hh.open('show')[0];
  ok(show && show.to.length === 6 && Object.values(show.per).every(x => /^The Ghost Who Stayed — A: Will/.test(x.text)), '#11: every phone gets its own question and card');
  ok(hh.pids().every(p => hh.scores()[p] === 14), '#11: +14 for every player');
  ok(hh.marks.filter(m => m.seg === 'oracle').length >= 2, '#11: each turned card emits a reveal mark');
  await hh.next(); ok(hh.tl.over, '#11: done');
}

// #12 Sealed and the time capsule
{
  const h = await makeHost(['sealed']);
  await h.next(); await h.next();
  ok(h.rounds.sealed.chaos(h.makeCtx(), 'ghost-prediction').ok, '#12: H12b accepted before the capsule is saved');
  await h.answerAll('longtext', pid => ({ fields: { prediction: 'I will ' + pid, confidence: String(pidN(pid) * 20) } }));
  await h.next();
  const cap = JSON.parse(localStorage.getItem('way:capsule'));
  ok(cap.predictions.length === 7 && cap.predictions.at(-1).name === content.ghost.titles.named && cap.predictions.at(-1).confidence === 100, '#12: capsule saved with the ghost\'s prediction');
  ok(cap.predictions[1].ifTrue === K.brierDays(20, 1) && cap.predictions[5].confidence === 100, '#12: confidences parsed and clamped');
  ok(/^7 predictions sealed until 31 December 2027\. One of them is mine\.$/.test(h.slide().data.line) && h.slide().archetype === 'seal', '#12: the seal slide', h.slide().data.line);
  ok(Object.values(h.scores()).every(d => d === 0), '#12: nothing scored tonight');
  ok(!h.rounds.sealed.canChaos(h.makeCtx(), 'ghost-prediction').ok, '#12: H12b refused after the capsule is saved');
}

// #14 Midnight
{
  const h = await makeHost(['consensus', 'midnight']);
  await h.next(); await h.next();
  await h.answerAll('choice', () => ({ option: 1 })); await h.next();
  h.tick(400000); await h.next();
  await h.next();
  await h.answerAll('midnight', pid => (pidN(pid) % 2 ? { text: 'hello ' + pid, share: true } : { share: false }));
  await h.next();
  const st = h.state.rounds.midnight;
  ok(st.shared.length === 3 && st.shared.every(m => m.sigil && !('name' in m) && !('pid' in m)) && st.kept === 3, '#14: shared messages with sigil, without name; kept ones never arrive');
  ok(st.truths.includes('exactly as long'), '#14: the room\'s truths collected for 00:00');
  ok(h.pids().every(p => days(h.awards('midnight'), p) === 14), '#14: +14 for every player');
}

// an early "reveal" tap on a round card must not reveal or score
{
  const h = await makeHost(['prophecy']);
  await h.next();
  await h.reveal();
  ok(h.slide().archetype === 'round-card', 'early reveal on the card: the round stays on its card');
  await h.next(); await h.answerAll('vote-players', () => ({ pid: 'p3' }));
  await h.next(); await h.next();
  ok(h.slide().data.revealed && h.state.rounds.prophecy.chosen[0] === 'p3', 'after an early reveal tap, next still reveals (by the round itself)');
}

console.log(`\n${fails ? '✗' : '✓'} ${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
