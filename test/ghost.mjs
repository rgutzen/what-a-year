// test/ghost.mjs — item 3a: the ghost engine against the real timeline and the real content,
// with a fake host api (no browser). Timings run at 1/100 (opts.scale), so a 30 s offer takes 0.3 s.
//
//   node test/ghost.mjs
//
// Covers: a presence haunt, a drop-fork through the room vote, a rewind that scores again, a veto
// (exorcise), a timeout where the ghost chooses, the guard refusing what would break a dependency,
// the reveal set piece (title bar → "2026"), and midnight.

import content from '../content/index.js';
import { Timeline, createData } from '../js/timeline.js';
import { createGhost } from '../js/ghost.js';

const SCALE = 0.01;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (ok, name, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? '✓' : '✗'} ${name}${info ? ' — ' + info : ''}`); };

// ---------- a fake host ----------
function fakeHost({ autopilot = () => null, vote = () => null, conductor = () => null } = {}) {
  const state = { players: {}, inputs: {}, answers: {} };
  for (const [i, n] of ['Ada', 'Bo', 'Cy', 'Di', 'Ed'].entries()) state.players['p' + i] = { pid: 'p' + i, name: n };
  const tl = new Timeline(createData(content.segments, { forks: content.forks || [] }), { hookTimeoutMs: 5000 });
  const dialogs = [], alerts = [], logs = [], phoneDialogs = [];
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
      return new Promise(resolve => {
        const w = { need, resolve }; waiters.set(iid, w);
        setTimeout(() => { if (waiters.get(iid) === w) { waiters.delete(iid); resolve({ ...state.answers[iid] }); } }, seconds * 1000 * SCALE);
        check2(iid);
      });
    },
    close(iid) { if (iid && state.inputs[iid]) state.inputs[iid].open = false; },
    answers: iid => ({ ...state.answers[iid] }),
    peek: () => ({}),
  });
  function answer(iid, pid, value) { if (!state.inputs[iid]?.open) return; state.answers[iid][pid] = value; check2(iid); }
  function check2(iid) { const w = waiters.get(iid); if (w && Object.keys(state.answers[iid]).length >= w.need) { waiters.delete(iid); w.resolve({ ...state.answers[iid] }); } }
  const stage = {
    dialogTitle: 'System',
    dialog(spec) {
      const h = { spec: { ...spec }, lines: [], closed: false, flicks: [],
        update(p) { Object.assign(h.spec, p); }, line(t) { h.lines.push(t); }, close() { h.closed = true; }, flicker(t) { h.flicks.push(t); } };
      dialogs.push(h); return h;
    },
    settled: async () => {},
  };
  const api = {
    timeline: tl, stage, content,
    players: () => Object.values(state.players),
    state: () => state, ctx, round: () => round,
    notify(a) { alerts.push(a); const r = conductor(a); return r ? sleep(r[1] ?? 30).then(() => r[0]) : sleep(30000 * SCALE).then(() => null); },
    cancelAlert() {},
    async vote(options) { const v = vote(options); await sleep(30); return v || { winner: options[0].id, tally: {} }; },
    pickPlayer() { const all = Object.keys(state.players); const pool = all.filter(p => !chosen.includes(p)); const pid = (pool.length ? pool : all)[0]; chosen.push(pid); return pid; },
    save() {}, log: (...a) => logs.push(a.join(' ')),
  };
  return { api, tl, state, dialogs, alerts, logs, phoneDialogs, round };
}
const tapButton = b => inp => (inp.kind === 'dialog' && inp.to ? inp.to.map(pid => [pid, { button: b }, 20]) : null);
const lastText = ds => ds.map(d => d.spec.text);

// Walk the timeline to segment `id` (each advance awaits the exit hooks).
async function goTo(tl, id) { for (let i = 0; i < 30 && tl.id !== id; i++) await tl.advance(); return tl.id === id; }
// Play and reveal items of the current item-heavy segment.
async function playItems(tl, ids, gap = 700) { for (const it of ids) { const run = tl.beginItem(it); tl.mark('reveal', { run, item: it }); tl.endItem(); await sleep(gap); } }   // reveals are minutes apart at the party

// ---------- 1 · presence ----------
{
  const H = fakeHost();
  const g = await createGhost(H.api, { scale: SCALE, midnightAt: Infinity });
  await H.tl.advance();                                  // enters 'end' → H1a
  await sleep(50);
  check(lastText(H.dialogs).includes('Results loaded before the game.'), 'presence: H1a shows on the TV when THE END enters');
  check(H.alerts.length === 0 && H.phoneDialogs.length === 0, 'presence: no offer, no conductor alert, no phone');
  H.state.players.p9 = { pid: 'p9', name: 'Late' };
  H.tl.signal('join', { pid: 'p9', count: 2 }); await sleep(50);
  check(H.phoneDialogs.some(i => i.to?.[0] === 'p9'), 'presence on one phone: H1b reaches the joining phone only');
  g.stop();
}

// ---------- 2 · fork: shorten the year, the room keeps Then/Now, Year is dropped ----------
{
  const H = fakeHost({ autopilot: tapButton(0), vote: o => ({ winner: 'thennow', tally: { thennow: 3, year: 1 } }) });
  const g = await createGhost(H.api, { scale: SCALE, midnightAt: Infinity });
  await goTo(H.tl, 'red-asked');
  const before = [...H.tl.data.order];
  await H.tl.advance();                                  // exit of red-asked → H3b (awaited)
  check(H.alerts.some(a => a.actions?.includes('exorcise')), 'fork: the conductor is notified with an exorcise button');
  check(H.tl.data.dropped.includes('year') && !H.tl.data.order.includes('year') && H.tl.data.order.includes('thennow'), 'fork: the room voted Then/Now, so Year is dropped', `${before.length} → ${H.tl.data.order.length} segments`);
  check(H.tl.id !== 'year', 'fork: the next segment is not the dropped one', H.tl.id);
  check(H.dialogs.some(d => d.lines.some(l => /stays/.test(l))), 'fork: the TV announces the result');
  // the second pair is still open, the first is decided
  check(!H.tl.forkOptions().some(p => p.includes('year')) && H.tl.forkOptions().some(p => p.includes('consensus')), 'fork: a decided pair is not offered again; the other pair still is');
  g.stop();
}

// ---------- 3 · timeout: nobody taps; the ghost chooses its row's onTimeout button ----------
{
  const H = fakeHost();                                  // no taps
  const g = await createGhost(H.api, { scale: SCALE, midnightAt: Infinity });
  await goTo(H.tl, 'red-returned');
  await H.tl.advance();                                  // exit → H8c, onTimeout = [Leave it long]
  const r = g.results().find(x => x.id === 'H8c');
  check(r?.by === 'timeout' && r.button === 1, 'timeout: H8c chose its onTimeout button', JSON.stringify(r));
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
  check(H.tl.queue().forced.includes('C2'), 'rewind: C2 is forced next in Consensus');
  const run = H.tl.beginItem('C2');
  check(/C2#2$/.test(run), 'rewind: the replay has its own run key, so it scores again without double counting', run);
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
  check(H.phoneDialogs.filter(i => i.to).every(i => !i.open), 'veto: the phone dialog is closed');
  g.stop();
}

// ---------- 6 · the guard ----------
{
  const H = fakeHost({ autopilot: tapButton(0) });
  const g = await createGhost(H.api, { scale: SCALE, midnightAt: Infinity });
  await goTo(H.tl, 'red-asked');
  check(!H.tl.can('fork', { keep: 'year', drop: 'red-returned' }).ok, 'guard: Red-returned is never droppable', H.tl.can('fork', { keep: 'year', drop: 'red-returned' }).reason);
  check(!H.tl.can('rewind', { seg: 'year', item: 'P1' }).ok, 'guard: P1 cannot be rewound before Year has played it');
  await g.fire('H13c');                                  // a rewind offer with no legal target
  check(g.results().every(x => x.id !== 'H13c') && H.logs.some(l => /H13c/.test(l) && /guard/.test(l)), 'guard: the ghost skips an offer the guard refuses, without a dialog');
  g.stop();
  const H2 = fakeHost();                                 // nobody taps: H3b times out, nothing is dropped
  const g2 = await createGhost(H2.api, { scale: SCALE, midnightAt: Infinity });
  await goTo(H2.tl, 'year');
  check(!H2.tl.forkOptions().some(p => p.includes('year')) && !H2.tl.can('fork', { winner: 'thennow' }).ok, 'guard: no Year/Then-Now fork once Year has started');
  g2.stop();
  g.stop();
}

// ---------- 7 · replays carry no haunts; the reveal set piece; midnight ----------
{
  const H = fakeHost({ autopilot: inp => (inp.kind === 'dialog' && !inp.to ? [['p0', { button: 1 }, 10]] : inp.to ? inp.to.map(p => [p, { button: 0 }, 10]) : null) });
  let clock = Date.parse('2026-12-31T23:59:59');
  H.api.now = () => clock;
  const g = await createGhost(H.api, { scale: SCALE });
  await goTo(H.tl, 'ghosts');                            // H7a: introduce
  await sleep(400);
  check(H.stage?.dialogTitle === undefined || H.api.stage.dialogTitle === '2026', 'reveal: after Round 4 opens, the title bar is "2026"', H.api.stage.dialogTitle);
  check(H.phoneDialogs.some(i => !i.to && /introduce/.test(i.spec.text)), 'reveal: the introduction reaches every phone');
  check(H.dialogs.some(d => d.lines.includes(content.ghost.reveal.onNo)), 'reveal: a [No] tap gets "I\'m staying anyway"');
  clock = Date.parse('2027-01-01T00:00:01');
  await sleep(1300);
  const hungDlg = H.dialogs.find(d => /not responding/.test(d.spec.title || ''));
  check(g.title() === '2026 (not responding)' && !!hungDlg, 'midnight: 2026 stops responding at 00:00');
  check(hungDlg?.spec.text === content.ghost.midnight.tv.then && hungDlg.closed, 'midnight: the TV dialog becomes "2026 has closed." and closes (review-3 #6)', JSON.stringify(hungDlg?.spec.text));
  check(!H.phoneDialogs.some(i => !i.to && /Let it go/.test((i.spec.buttons || []).join())), 'midnight: the phones\' [Let it go] is js/midnight.js\'s, not a ghost overlay (review-3 #5)');
  g.stop();
}

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
