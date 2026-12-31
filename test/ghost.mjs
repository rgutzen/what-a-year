// test/ghost.mjs — item 3a: the ghost engine against the real timeline and the real content,
// with a fake host api (no browser). Timings run at 1/100 (opts.scale), so a 30 s offer takes 0.3 s.
//
//   node test/ghost.mjs
//
// The fake stage follows js/stage/dialog.js: show() closes every closeOnShow dialog opened before it, and
// `adv()` calls show() right after tl.advance(), as host.js does with round.start (review-3 #1).
//
// v2 (item 5b): TV-only presence dialogs stay until the conductor closes them; the fork's room vote has
// 60 s and ends when everyone voted; the ghost's names come from content.ghost.titles.
//
// Covers: a presence haunt, a drop-fork through the room vote, a rewind that scores again, a veto
// (exorcise), a timeout where the ghost chooses, the guard refusing what would break a dependency,
// the reveal set piece (title bar → "2026"), and midnight.

import content from '../content/index.js';
// The engine tests use haunts that tonight's schedule keeps quiet (user, 2026-12-31: the ghost waits a few
// slides before its first dialog); switch them on here so their mechanics stay tested. content.mjs checks the schedule.
for (const h of content.haunts) if (['H1a', 'H1b', 'H2a', 'H3a', 'H3b', 'H4c'].includes(h.id)) h.on = true;
import { Timeline, createData, apply as applyOp, checkOrder } from '../js/timeline.js';
import { createGhost } from '../js/ghost.js';

const SCALE = 0.01;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (ok, name, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? '✓' : '✗'} ${name}${info ? ' — ' + info : ''}`); };

// ---------- a fake host ----------
function fakeHost({ autopilot = () => null, conductor = () => null, scale = SCALE } = {}) {
  const state = { players: {}, inputs: {}, answers: {} };
  for (const [i, n] of ['Ada', 'Bo', 'Cy', 'Di', 'Ed'].entries()) state.players['p' + i] = { pid: 'p' + i, name: n };
  const tl = new Timeline(createData(content.segments, { forks: content.forks || [] }), { hookTimeoutMs: 5000 });
  const dialogs = [], alerts = [], logs = [], phoneDialogs = [], waits = [];
  let seq = 0, chosen = [];
  const waiters = new Map();
  const round = { chaosCalls: [], canChaos: () => ({ ok: true }), chaos(ctx, e) { this.chaosCalls.push(e); return { ok: true }; } };
  const ctx = () => ({
    ask(kind, spec, o = {}) {
      const id = `i${++seq}`;
      state.inputs[id] = { id, kind, spec, to: o.to || null, overlay: !!o.overlay, open: true, seg: tl.id };
      state.answers[id] = {};
      if (kind === 'dialog') phoneDialogs.push(state.inputs[id]);
      // the phones answer on their own schedule (autopilot returns [[pid, value, afterMs], …])
      for (const [pid, value, after = 20] of autopilot(state.inputs[id]) || []) setTimeout(() => answer(id, pid, value), after);
      return id;
    },
    wait(iid, { need, seconds }) {
      waits.push({ iid, need, seconds, kind: state.inputs[iid]?.kind, t0: Date.now() });
      return new Promise(resolve => {
        const w = { need, resolve }; waiters.set(iid, w);
        setTimeout(() => { if (waiters.get(iid) === w) { waiters.delete(iid); resolve({ ...state.answers[iid] }); } }, seconds * 1000 * scale);
        check2(iid);
      });
    },
    close(iid) { if (iid && state.inputs[iid]) state.inputs[iid].open = false; },
    answers: iid => ({ ...state.answers[iid] }),
    peek: () => ({}),
  });
  function answer(iid, pid, value) {
    const inp = state.inputs[iid]; if (!inp?.open) return;
    state.answers[iid][pid] = value; check2(iid);
    tl.signal('submit', { pid, input: iid, kind: inp.kind, count: Object.keys(state.answers[iid]).length });
  }
  function check2(iid) { const w = waiters.get(iid); if (w && Object.keys(state.answers[iid]).length >= w.need) { waiters.delete(iid); w.resolve({ ...state.answers[iid] }); } }
  let showSeq = 0;
  const stage = {
    dialogTitle: 'System',
    dialog(spec) {
      const h = { spec: { ...spec }, lines: [], closed: false, flicks: [], seq: showSeq, closeOnShow: !!spec.closeOnShow, openedAt: Date.now(), closedAt: null,
        update(p) { Object.assign(h.spec, p); }, line(t) { h.lines.push(t); }, close() { if (!h.closed) { h.closed = true; h.closedAt = Date.now(); } }, flicker(t) { h.flicks.push(t); } };
      if (spec.autoClose) setTimeout(() => h.close(), spec.autoClose);   // as dialog.js
      dialogs.push(h); return h;
    },
    // a slide shows: as dialog.js onShow, close the closeOnShow dialogs opened before it
    show() { showSeq++; for (const h of dialogs) if (h.closeOnShow && h.seq < showSeq) h.close(); },
    settled: async () => {},
  };
  const api = {
    timeline: tl, stage, content,
    players: () => Object.values(state.players),
    state: () => state, ctx, round: () => round,
    notify(a) { alerts.push(a); const r = conductor(a); return r ? sleep(r[1] ?? 30).then(() => r[0]) : sleep(30000 * scale).then(() => null); },
    cancelAlert() {},
    async vote() { throw new Error('the fork votes through ctx.ask, so an exorcise can close it'); },
    pickPlayer() { const all = Object.keys(state.players); const pool = all.filter(p => !chosen.includes(p)); const pid = (pool.length ? pool : all)[0]; chosen.push(pid); return pid; },
    save() {}, log: (...a) => logs.push(a.join(' ')),
  };
  return { api, tl, state, dialogs, alerts, logs, phoneDialogs, round, waits };
}
const tapButton = b => inp => (inp.kind === 'dialog' && inp.to ? inp.to.map(pid => [pid, { button: b }, 20]) : null);
// The chosen phone taps button b; the room votes for the given options in order, one phone each.
const tapAndVote = (b, votes) => inp => (inp.kind === 'group-choice' ? votes.map((o, i) => ['p' + i, { option: o }, 20]) : tapButton(b)(inp));
const lastText = ds => ds.map(d => d.spec.text);

// Walk the timeline to segment `id` (each advance awaits the exit hooks).
async function goTo(tl, id, stage) { for (let i = 0; i < 30 && tl.id !== id; i++) { await tl.advance(); stage?.show(); } return tl.id === id; }
const adv = async H => { await H.tl.advance(); H.api.stage.show(); };   // the host: advance, then the round's first slide
// Play and reveal items of the current item-heavy segment.
async function playItems(tl, ids, gap = 700) { for (const it of ids) { const run = tl.beginItem(it); tl.mark('reveal', { run, item: it }); tl.endItem(); await sleep(gap); } }   // reveals are minutes apart at the party

// ---------- 1 · presence ----------
{
  const H = fakeHost();
  const g = await createGhost(H.api, { scale: SCALE, midnightAt: Infinity });
  await adv(H);                                          // enters 'end' → H1a, then THE END's first slide
  await sleep(60);
  const h1a = H.dialogs.find(d => d.spec.text === 'Results loaded before the game.');
  check(!!h1a, 'presence: H1a shows on the TV when THE END enters');
  check(h1a && !h1a.closed && h1a.seq === 1, 'presence: the enter dialog opens after the segment\'s first slide, so that slide does not close it (review-3 #1)', h1a ? `seq ${h1a.seq}, closed ${h1a.closed}` : 'none');
  await sleep(200);                                      // far beyond the old 8 s (scaled: 80 ms)
  H.api.stage.show();                                    // and a new slide shows
  check(h1a && !h1a.closed && !h1a.spec.autoClose && !h1a.closeOnShow, 'v2 note 5: the TV-only presence H1a stays after its 8 s and after the next slide (no autoClose, no closeOnShow)', h1a ? `closed ${h1a.closed}` : '');
  check(g.openDialogs().length === 1 && g.openDialogs()[0].text === h1a?.spec.text, 'v2 note 5: the ghost lists it as an open TV-only dialog (the conductor\'s "close ghost dialogs (n)")', JSON.stringify(g.openDialogs()));
  check(g.closeDialogs() === 1 && h1a?.closed && g.openDialogs().length === 0, 'v2 note 5: closeDialogs() closes it (the conductor button, the key d)');
  check(H.alerts.length === 0 && H.phoneDialogs.length === 0, 'presence: no offer, no conductor alert, no phone');
  // 5d safety cap: at most two TV-only dialogs stay open; a third closes the oldest first.
  for (const id of ['H3a', 'H5a', 'H8a']) { await g.fire(id); await sleep(80); }
  const open3 = g.openDialogs().map(d => d.text), all3 = H.dialogs.filter(d => ['H3a', 'H5a', 'H8a'].map(i => content.haunts.find(x => x.id === i)?.dialog?.text).includes(d.spec.text));
  check(open3.length === 2 && all3.length === 3 && all3[0].closed && !all3[1].closed && !all3[2].closed, 'cap: three TV-only dialogs leave the newest two open; the oldest closed', JSON.stringify(open3));
  g.closeDialogs();
  H.state.players.p9 = { pid: 'p9', name: 'Late' };
  H.tl.signal('join', { pid: 'p9', count: 2 }); await sleep(50);
  check(H.phoneDialogs.some(i => i.to?.[0] === 'p9'), 'presence on one phone: H1b reaches the joining phone only');
  g.stop();
}

// ---------- 2 · fork: shorten the year, the room keeps Then/Now, Year is dropped ----------
{
  const H = fakeHost({ autopilot: tapAndVote(0, ['year', 'thennow', 'thennow', 'thennow']) });
  const g = await createGhost(H.api, { scale: SCALE, midnightAt: Infinity });
  await goTo(H.tl, 'red-asked', H.api.stage);
  const before = [...H.tl.data.order];
  await H.tl.advance();                                  // exit of red-asked → H3b (awaited)
  check(H.alerts.some(a => a.actions?.includes('exorcise')), 'fork: the conductor is notified with an exorcise button');
  check(H.tl.data.dropped.includes('year') && !H.tl.data.order.includes('year') && H.tl.data.order.includes('thennow'), 'fork: the room voted Then/Now 3:1, so Year is dropped', `${before.length} → ${H.tl.data.order.length} segments`);
  const vin = Object.values(H.state.inputs).find(i => i.kind === 'group-choice');
  check(vin && !vin.open && vin.spec.options.map(o => o.id).join() === 'year,thennow', 'fork: the room vote is a group choice between the pair, closed afterwards');
  check(H.tl.id !== 'year', 'fork: the next segment is not the dropped one', H.tl.id);
  check(H.dialogs.some(d => d.lines.some(l => /stays/.test(l))), 'fork: the TV announces the result');
  // the second pair is still open, the first is decided
  check(!H.tl.forkOptions().some(p => p.includes('year')) && H.tl.forkOptions().some(p => p.includes('consensus')), 'fork: a decided pair is not offered again; the other pair still is');
  g.stop();
}

// ---------- 2a · v2: the room vote has 60 s and ends as soon as everyone voted ----------
{
  const H = fakeHost({ autopilot: tapAndVote(0, ['thennow', 'thennow', 'year', 'thennow', 'thennow']) });   // all 5 vote
  const g = await createGhost(H.api, { scale: SCALE, midnightAt: Infinity });
  await goTo(H.tl, 'red-asked', H.api.stage);
  const t0 = Date.now(); await adv(H);
  const w = H.waits.find(x => x.kind === 'group-choice');
  const offerWait = H.waits.find(x => x.kind === 'dialog' && x.need === 1 && x.seconds === 30);
  check(w?.seconds === 60 && w.need === 5, 'v2: the fork\'s room vote waits 60 s for all five players', JSON.stringify(w));
  check(!!offerWait, 'v2: the offer itself keeps its strict 30 s (user ruling)');
  check(H.tl.data.dropped.join() === 'year' && Date.now() - t0 < 60000 * SCALE, 'v2: with everyone voted it ends early and drops Year', `${Date.now() - t0} ms (60 s scaled = ${60000 * SCALE} ms)`);
  g.stop();
  const tl2 = new Timeline(createData(content.segments, { forks: content.forks || [] }));
  check(tl2.hookTimeoutMs >= 30000 + 60000 + 2 * 3000, 'v2: the exit-hook cap fits a 30 s offer plus a 60 s vote', `${tl2.hookTimeoutMs} ms`);
}

// ---------- 2b · fork ties: the ghost's choice (STORY §4.5.4: Then/Now for H3b, Consensus for H8c) ----------
{
  const H = fakeHost({ autopilot: tapAndVote(0, ['year', 'thennow', 'year', 'thennow']) });   // 2 : 2
  const g = await createGhost(H.api, { scale: SCALE, midnightAt: Infinity });
  await goTo(H.tl, 'red-asked', H.api.stage); await adv(H);
  check(H.tl.data.dropped.join() === 'year', 'fork tie 2:2 at H3b: Then/Now stays (onTie), Year is dropped', H.tl.data.dropped.join());
  g.stop();
  const H2 = fakeHost({ autopilot: tapAndVote(0, []) });                                      // nobody votes
  const g2 = await createGhost(H2.api, { scale: SCALE, midnightAt: Infinity });
  await goTo(H2.tl, 'red-asked', H2.api.stage); await adv(H2);                                 // H3b: tapped, nobody votes → year dropped
  await goTo(H2.tl, 'red-returned', H2.api.stage); await adv(H2);                              // H8c: tapped, nobody votes
  check(H2.tl.data.dropped.includes('descendants') && H2.tl.data.order.includes('consensus'), 'fork with no votes at H8c: Consensus stays (onTie)', H2.tl.data.dropped.join());
  g2.stop();
}

// ---------- 2c · exorcise during the room vote cancels the drop (STORY §4.5.2 step 2; review-3 #2) ----------
{
  const H = fakeHost({ autopilot: tapAndVote(0, ['thennow', 'thennow', 'thennow']),
    conductor: a => (/room votes/.test(a.text) ? ['exorcise', 5] : null) });                  // stage 1 is not vetoed; stage 2 is
  const g = await createGhost(H.api, { scale: SCALE, midnightAt: Infinity });
  await goTo(H.tl, 'red-asked', H.api.stage); await adv(H);
  const r1 = g.results().find(x => x.id === 'H3b' && !x.stage), r2 = g.results().find(x => x.id === 'H3b' && x.stage === 2);
  check(r1?.by === 'tap' && r1.button === 0, 'stage 2 veto: stage 1 was accepted ([Shorten it])', JSON.stringify(r1));
  check(H.alerts.some(a => /room votes/.test(a.text) && a.actions?.includes('exorcise')), 'stage 2 veto: the conductor gets an exorcise button during the room vote');
  check(r2?.by === 'exorcise' && H.tl.data.dropped.length === 0 && H.tl.data.order.includes('year') && H.tl.data.order.includes('thennow'), 'stage 2 veto: the exorcise cancels the drop; both segments stay', JSON.stringify(r2));
  const vin = Object.values(H.state.inputs).find(i => i.kind === 'group-choice');
  check(vin && !vin.open, 'stage 2 veto: the room vote is closed on the phones at once');
  check(H.dialogs.some(d => d.lines.some(l => /^Exorcised/.test(l))) && !H.dialogs.some(d => d.lines.some(l => /stays/.test(l))), 'stage 2 veto: the TV shows an exorcise line, no result line');
  g.stop();
}

// ---------- 3 · timeout: nobody taps; the ghost chooses its row's onTimeout button ----------
{
  const H = fakeHost();                                  // no taps
  const g = await createGhost(H.api, { scale: SCALE, midnightAt: Infinity });
  await goTo(H.tl, 'red-returned', H.api.stage);
  await adv(H);                                          // exit → H8c, onTimeout = [Leave it long]
  const r = g.results().find(x => x.id === 'H8c');
  check(r?.by === 'timeout' && r.button === 1, 'timeout: H8c chose its onTimeout button', JSON.stringify(r));
  const offerDlg = H.phoneDialogs.find(i => i.to?.[0] === r?.pid && (i.spec.buttons || []).length);
  check(offerDlg?.spec.voice === content.ghost.flow.open.phone && offerDlg.spec.seconds === 30, 'timeout: the phone dialog carries "it is asking you." and its 30 s (for the bar)', JSON.stringify(offerDlg?.spec.voice));
  check(H.phoneDialogs.some(i => i.to?.[0] === r?.pid && !(i.spec.buttons || []).length && i.spec.voice === content.ghost.flow.timeout.phone), 'timeout: the chosen phone then reads "it chose for you."');
  check(H.tl.data.dropped.length === 0, 'timeout: [Leave it long] drops nothing');
  g.stop();
}

// ---------- 4 · rewind scores again ----------
{
  const H = fakeHost({ autopilot: tapButton(0) });
  const g = await createGhost(H.api, { scale: SCALE, midnightAt: Infinity });
  await goTo(H.tl, 'consensus');
  const q = H.tl.queue();
  const ids = q.pool.map(i => i.id).filter(x => x !== 'C2').slice(0, 2);
  await playItems(H.tl, ['C2', ...ids]);                 // reveal 3 → H9f offers to replay C2
  check(g.results().some(x => x.id === 'H9f' && x.by === 'tap'), 'rewind: H9f was offered and tapped');
  check(H.phoneDialogs.some(i => !(i.spec.buttons || []).length && i.spec.voice === content.ghost.flow.tap.phone), 'tap: the chosen phone reads "done. it will remember that."');
  check(H.tl.queue().forced.includes('C2'), 'rewind: C2 is forced next in Consensus');
  const run = H.tl.beginItem('C2');
  check(/C2#2$/.test(run), 'rewind: the replay has its own run key (its awards are checked in evening.mjs)', run);
  g.stop();
}

// ---------- 5 · veto: the conductor exorcises; nothing happens ----------
{
  const H = fakeHost({ conductor: a => (a.actions?.includes('exorcise') ? ['exorcise', 40] : null) });
  const g = await createGhost(H.api, { scale: SCALE, midnightAt: Infinity });
  await goTo(H.tl, 'red-asked');
  await H.tl.advance();                                  // H3b, exorcised
  const r = g.results().find(x => x.id === 'H3b');
  check(r?.by === 'exorcise', 'veto: the exorcise wins the race');
  check(H.tl.data.dropped.length === 0 && H.tl.data.order.includes('year'), 'veto: no segment dropped');
  check(H.dialogs.some(d => d.lines.some(l => /^Exorcised/.test(l))), 'veto: the TV shows an exorcise line');
  const isNote = i => (i.spec.buttons || []).length === 0;
  check(H.phoneDialogs.filter(i => i.to && !isNote(i)).every(i => !i.open), 'veto: the phone dialog is closed');
  const exLine = H.dialogs.flatMap(d => d.lines).find(l => /^Exorcised/.test(l));
  check(H.phoneDialogs.some(i => isNote(i) && i.to?.[0] === r.pid && i.spec.voice === exLine), 'veto: the chosen phone shows the same exorcise line', exLine);
  g.stop();
}

// ---------- 6 · the guard ----------
{
  const H = fakeHost({ autopilot: tapButton(0) });
  const g = await createGhost(H.api, { scale: SCALE, midnightAt: Infinity });
  await goTo(H.tl, 'red-asked');
  check(!H.tl.can('rewind', { seg: 'year', item: 'P1' }).ok, 'guard: P1 cannot be rewound before Year has played it');
  await g.fire('H13c');                                  // a rewind offer with no legal target
  check(g.results().every(x => x.id !== 'H13c') && H.logs.some(l => /H13c/.test(l) && /guard/.test(l)), 'guard: the ghost skips an offer the guard refuses, without a dialog');
  g.stop();
  const H2 = fakeHost();                                 // nobody taps: H3b times out, nothing is dropped
  const g2 = await createGhost(H2.api, { scale: SCALE, midnightAt: Infinity });
  await goTo(H2.tl, 'year');
  check(!H2.tl.forkOptions().some(p => p.includes('year')) && !H2.tl.can('fork', { winner: 'thennow' }).ok, 'guard: no Year/Then-Now fork once Year has started');
  g2.stop();
}

// ---------- 6b · the guard on every offer of the evening: deps keep their order ----------
// Walk the whole running order, play items where there are some, and at every cursor apply every legal
// offer (each fork outcome, each rewind candidate, skip) to a copy. Red-asked must stay before
// Red-returned, Minute before Minute-again, Prophecy before The Beginning, and the fixed segments in order.
{
  const tl = new Timeline(createData(content.segments, { forks: content.forks || [] }));
  const DEPS = [['red-asked', 'red-returned'], ['minute', 'minute-again'], ['prophecy', 'beginning']];
  const FIXED = ['sealed', 'midnight', 'beginning'];
  const broken = order => {
    for (const [a, b] of DEPS) if (order.includes(b) && !(order.indexOf(a) >= 0 && order.indexOf(a) < order.indexOf(b))) return `${b} before ${a}`;
    const f = order.filter(x => FIXED.includes(x)); if (f.join() !== FIXED.join()) return 'fixed segments moved: ' + f.join();
    return null;
  };
  check(broken(['end', 'red-returned', 'red-asked', 'minute', 'minute-again', 'prophecy', 'sealed', 'midnight', 'beginning']) && checkOrder(tl.data, tl.data.order.filter(x => x !== 'red-asked')),
    'guard walk: the order check itself catches Red-returned without or before Red-asked');
  let tried = 0, bad = [], offeredRedReturned = false;
  for (let k = 0; k < 40 && !tl.over; k++) {
    await tl.advance();
    if (tl.over) break;
    const q = tl.queue();
    if (q) for (const id of tl.itemCandidates(2).slice(0, 2)) { tl.beginItem(id); tl.endItem(); }
    for (const o of tl.offers()) {
      const variants = o.op === 'fork' ? o.pairs.flatMap(([a, b]) => [{ winner: a }, { winner: b }])
        : o.op === 'rewind' ? o.candidates : o.op === 'skip' ? [{}] : [];
      for (const args of variants) {
        if (o.op === 'fork' && o.pairs.some(p => p.includes('red-returned') || p.includes('red-asked'))) offeredRedReturned = true;
        const copy = JSON.parse(JSON.stringify(tl.data));
        try { applyOp(copy, o.op, args, 'ghost'); tried++; } catch (e) { bad.push(`${o.op} ${JSON.stringify(args)} threw ${e.message}`); continue; }
        const why = broken(copy.order) || checkOrder(copy, copy.order);
        if (why) bad.push(`${tl.id}: ${o.op} ${JSON.stringify(args)} → ${why}`);
      }
    }
  }
  check(tried >= 10 && bad.length === 0 && !offeredRedReturned, 'guard walk: every offer at every cursor keeps Red-asked → Red-returned, Minute → Minute-again, Prophecy → Beginning and the fixed order', `${tried} offers applied${bad.length ? '; ' + bad.slice(0, 3).join(' | ') : ''}`);
  check(!tl.can('fork', { keep: 'red-asked', drop: 'red-returned' }).ok && !tl.can('fork', { keep: 'year', drop: 'red-returned' }).ok, 'guard: Red-returned can never be dropped by a fork');
}

// ---------- 7 · replays carry no haunts; the reveal set piece; midnight ----------
{
  const H = fakeHost({ autopilot: inp => (inp.kind === 'dialog' && !inp.to ? [['p0', { button: 1 }, 10]] : inp.to ? inp.to.map(p => [p, { button: 0 }, 10]) : null) });
  let clock = Date.parse('2026-12-31T23:59:59');
  H.api.now = () => clock;
  const g = await createGhost(H.api, { scale: SCALE });
  check(H.api.stage.dialogTitle === 'System', 'reveal: before Round 4 the title bar is "System"', H.api.stage.dialogTitle);
  await goTo(H.tl, 'ghosts', H.api.stage);              // H7a: introduce
  await sleep(400);
  check(H.api.stage.dialogTitle === content.ghost.titles.named, `reveal: after Round 4 opens, the title bar is "${content.ghost.titles.named}" (content.ghost.titles.named)`, H.api.stage.dialogTitle);
  check(H.phoneDialogs.some(i => !i.to && /introduce/.test(i.spec.text)), 'reveal: the introduction reaches every phone');
  check(H.dialogs.some(d => d.lines.includes(content.ghost.reveal.onNo)), 'reveal: a [No] tap gets "I\'m staying anyway"');
  clock = Date.parse('2027-01-01T00:00:01');
  await sleep(1300);
  const hungDlg = H.dialogs.find(d => /not responding/.test(d.spec.title || ''));
  check(g.title() === content.ghost.titles.closed && !!hungDlg, 'midnight: 2026 stops responding at 00:00', g.title());
  check(hungDlg?.spec.text === content.ghost.midnight.tv.then && hungDlg.closed, 'midnight: the TV dialog becomes "2026 has closed." and closes (review-3 #6)', JSON.stringify(hungDlg?.spec.text));
  check(!H.phoneDialogs.some(i => !i.to && /Let it go/.test((i.spec.buttons || []).join())), 'midnight: the phones\' [Let it go] is js/midnight.js\'s, not a ghost overlay (review-3 #5)');
  g.stop();
}

// ---------- 8 · the reveal's second step comes on the first phone's tap, not after all of them ----------
{
  const S = 0.1;   // a coarser scale: step 2 is due after 4 s × 0.1 = 400 ms unless a phone taps
  const H = fakeHost({ scale: S, autopilot: inp => (inp.kind === 'dialog' && !inp.to && /introduce/.test(inp.spec.text) ? [['p3', { button: 0 }, 20]] : null) });
  const g = await createGhost(H.api, { scale: S, midnightAt: Infinity });
  await goTo(H.tl, 'ghosts', H.api.stage);
  await sleep(2 * 1000 * S + 250);   // H7a's 2 s delay, then the first tap at 20 ms
  const steps = H.phoneDialogs.filter(i => !i.to);
  check(steps.length >= 2 && /ghost of 2026/.test(steps[1].spec.text) && H.api.stage.dialogTitle === content.ghost.titles.named, 'reveal: one phone\'s tap brings step 2 at once (4 s would be 400 ms here)', `${steps.length} all-phone dialogs`);
  g.stop();
}

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
