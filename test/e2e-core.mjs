// test/e2e-core.mjs — item 1a. Part 1: the timeline guard, in Node. Part 2: a host, a conductor
// and 5 headless phones join, answer one `number` item, survive a host reload with state kept,
// and see the reveal score. Default brokers: the public pair; --local uses an aedes broker.
//
//   node test/e2e-core.mjs [--local | --brokers=wss://…]

import { startServer, relayFor, launch, openHost, openPhone, until, checker, newSink, sleep } from './lib.mjs';
import * as TL from '../js/timeline.js';

const { check, summary } = checker();

// ---------- part 1: timeline as data, the guard ----------

// The structure of STORY §0 with the rulings of SPECS §G (dec-66720719).
const SEGS = [
  { id: 'end', kind: 'end', fixed: true },
  { id: 'prophecy', kind: 'prophecy' },
  { id: 'red-asked', kind: 'red' },
  { id: 'year', kind: 'year', droppable: true, repeatable: true, opener: 'P1', items: [{ id: 'P1', cat: 'P' }, { id: 'P2', cat: 'P' }, { id: 'S1', cat: 'S' }, { id: 'U2', cat: 'U' }] },
  { id: 'minute', kind: 'minute' },
  { id: 'thennow', kind: 'thennow', droppable: true },
  { id: 'ghosts', kind: 'ghosts' },
  { id: 'red-returned', kind: 'red', deps: ['red-asked'] },
  { id: 'consensus', kind: 'consensus', droppable: true, repeatable: true, opener: 'C2', items: ['C2', 'C3', 'C4'] },
  { id: 'descendants', kind: 'descendants', droppable: true },
  { id: 'oracle', kind: 'oracle', itemHeavy: true },
  { id: 'sealed', kind: 'sealed', fixed: true },
  { id: 'minute-again', kind: 'minute', deps: ['minute'] },
  { id: 'midnight', kind: 'midnight', fixed: true },
  { id: 'beginning', kind: 'beginning', fixed: true, deps: ['prophecy'] },
];
const FORKS = [['year', 'thennow'], ['consensus', 'descendants']];

{
  const d = TL.createData(SEGS, { forks: FORKS });
  check(TL.offers(d).length === 0, 'timeline: no offers before the evening starts');
  TL.advance(d); TL.advance(d);                       // end → prophecy
  check(JSON.stringify(TL.forkOptions(d)) === JSON.stringify(FORKS), 'timeline: both fork pairs offered while all four are ahead');
  check(!TL.can(d, 'fork', { keep: 'year', drop: 'red-asked' }).ok, 'guard: a fork cannot drop a segment outside its pair');
  check(!TL.can(d, 'fork', { winner: 'prophecy' }).ok, 'guard: prophecy is no fork member');
  check(TL.createData.length >= 1 && (() => { try { TL.createData(SEGS, { forks: [['year', 'minute']] }); return false; } catch { return true; } })(), 'guard: a non-droppable fork member is refused at load');
  check(!TL.can(d, 'skip').ok, 'guard: skip refused outside an item-heavy segment');
  check(!TL.can(d, 'rewind', { seg: 'year', item: 'P1' }).ok, 'guard: rewind refused before the item was played');
  TL.advance(d); TL.advance(d);                       // red-asked → year
  check(JSON.stringify(TL.itemCandidates(d)) === '["P1"]', 'items: the opener plays first');
  TL.beginItem(d, 'P1');
  check(JSON.stringify(TL.forkOptions(d)) === JSON.stringify([FORKS[1]]), 'guard: the year/thennow fork is gone once year is playing');
  TL.endItem(d);
  check(JSON.stringify(TL.itemCandidates(d)) === '["P2","S1","U2"]', 'items: group choice draws one per category', JSON.stringify(TL.itemCandidates(d)));
  check(TL.can(d, 'skip').ok, 'guard: skip allowed in the year round');
  const r1 = TL.apply(d, 'rewind', { seg: 'year', item: 'P1' });
  check(r1.where === 'queue' && JSON.stringify(TL.itemCandidates(d)) === '["P1"]', 'rewind inside the round: the item is forced next');
  const run2 = TL.beginItem(d, 'P1');
  check(run2 === 'year/P1#2', 'rewind scores again under its own run key', run2);
  TL.endItem(d);
  TL.apply(d, 'skip', {});
  check(TL.itemCandidates(d).length === 0, 'skip: the round has no more items');
  TL.advance(d);                                      // minute
  const r2 = TL.apply(d, 'rewind', { seg: 'year', item: 'P1' });
  check(r2.where === 'segment' && TL.upcoming(d)[0] === 'year~1', 'rewind after the round: a replay segment is inserted next', TL.upcoming(d).join());
  TL.advance(d);
  check(TL.contentId(d, TL.currentId(d)) === 'year' && TL.beginItem(d, 'P1') === 'year/P1#3', 'replay segment reads year content, third run of P1');
  TL.advance(d);                                      // thennow (year~1 done)
  check(TL.currentId(d) === 'thennow', 'order continues after the replay', TL.currentId(d));
  const f = TL.apply(d, 'fork', { winner: 'descendants' });
  check(f.drop === 'consensus' && !d.order.includes('consensus') && d.dropped.includes('consensus'), 'fork: the loser is dropped, the winner stays');
  check(TL.forkOptions(d).length === 0, 'fork: a decided pair is not offered again');
  while (TL.currentId(d) !== 'midnight') TL.advance(d);
  check(!TL.can(d, 'rewind', { seg: 'year', item: 'P2' }).ok, 'guard: no replay is slipped in during a fixed segment');
  check(d.order.indexOf('red-asked') < d.order.indexOf('red-returned') && d.order.indexOf('minute') < d.order.indexOf('minute-again') && d.order.at(-1) === 'beginning',
    'guard: deps and fixed segments kept after every operation');
  const d2 = TL.createData(SEGS.map(s => s.id === 'thennow' ? { ...s, deps: ['red-asked'] } : s.id === 'minute-again' ? { ...s, deps: ['minute', 'thennow'] } : s), { forks: FORKS });
  check(TL.forkOptions(d2).length === 1 && TL.forkOptions(d2)[0][0] === 'consensus', 'guard: a fork that would orphan a dependant is not offered');

  // hooks: every haunt trigger has an event; only 'exit' is awaited
  const t = TL.Timeline.fromSegments(SEGS, { forks: FORKS, hookTimeoutMs: 2000 });
  const seen = [];
  for (const ev of TL.EVENTS) t.on(ev, p => { seen.push(ev); });
  t.on('exit', async () => { await sleep(50); seen.push('exit-done'); });
  await t.advance(); await t.advance();
  check(seen.indexOf('exit-done') < seen.lastIndexOf('enter'), 'hooks: the next segment is entered only after the exit hook resolved');
  t.signal('join', { pid: 'x' }); t.signal('submit', {}); t.signal('timer', { elapsed: 5 }); t.mark('reveal', { run: 'r' }); t.mark('step', {});
  await t.apply('presence', {});
  await sleep(10);
  check(['enter', 'exit', 'join', 'submit', 'timer', 'reveal', 'step', 'op'].every(e => seen.includes(e)), 'hooks: enter, exit, join, submit, timer, reveal, step, op all fire', [...new Set(seen)].join(','));
}

// ---------- part 2: end to end in browsers ----------

const N = 5;
const sink = newSink();
const srv = await startServer();
const browser = await launch();
const relay = await relayFor(browser, srv.url);
console.log('\nbrokers:', relay.brokers.join(', '), '·', relay.note);
const t0 = Date.now();
let host, cond, phones = [];
try {
  host = await openHost(browser, srv.url, { brokers: relay.brokers, sink });
  const H = (fn, arg) => host.page.evaluate(fn, arg);
  await until(() => H(() => window.WAY.transport.status().some(b => b.connected)), { label: 'host connected to a broker' });
  const room = await H(() => window.WAY.state().room);
  const playerUrl = await H(() => window.WAY.playerUrl());
  const conductorUrl = await H(() => window.WAY.conductorUrl());
  check(playerUrl.includes('#r=') && !playerUrl.includes('c='), 'player URL carries room and key, no conductor token');
  check(conductorUrl.includes('&c='), 'conductor URL carries the token');

  cond = await openPhone(browser, conductorUrl, { name: 'conductor', sink });
  phones = await Promise.all([...Array(N)].map((_, i) => openPhone(browser, playerUrl, { name: 'p' + i, sink })));
  await Promise.all(phones.map(p => until(() => p.page.evaluate(() => window.WAY.current()?.kind === 'join'), { label: p.name + ' join screen' })));
  await Promise.all(phones.map((p, i) => p.page.evaluate(n => window.WAY.join(n), 'Player ' + i)));
  await until(() => H(() => Object.keys(window.WAY.state().players).length >= 5), { timeout: 30000, label: '5 players joined' });
  const tJoin = Date.now() - t0;
  check(true, `5 phones joined`, `${tJoin} ms from start`);
  const pids = await Promise.all(phones.map(p => p.page.evaluate(() => window.WAY.pid)));
  await Promise.all(phones.map(p => until(() => p.page.evaluate(() => window.WAY.joined() && window.WAY.stats().pending === 0), { label: p.name + ' join acked' })));
  check(true, 'every phone sees itself joined and its outbox empty');

  // A forged command (wrong token) is ignored.
  await phones[0].page.evaluate(() => window.WAY.forge('next'));
  await until(() => H(() => window.WAY.log.some(([, s]) => s.startsWith('cmd refused'))), { label: 'forged cmd refused' });
  check(await H(() => window.WAY.timeline.data.cursor === -1), 'forged next from a player is refused; the lobby stays');

  // Conductor steps: wait until the conductor has seen the host's current stepKey, then send.
  const step = async (cmd, label) => {
    const key = await H(() => window.WAY.broadcast().stepKey);
    await until(() => cond.page.evaluate(k => window.WAY.pub()?.stepKey === k, key), { label: 'conductor sees ' + key });
    await cond.page.evaluate(c => window.WAY.cmd(c), cmd);
    await until(() => H(k => window.WAY.broadcast().stepKey !== k, key), { timeout: 20000, label });
  };
  await step('next', 'THE END');
  check(await H(() => window.WAY.timeline.id === 'end' && window.WAY.state().view.slide.archetype === 'the-end'), 'conductor next: THE END shows the final results');
  await step('next', 'round card');
  await step('next', 'question');
  const inputId = await H(() => window.WAY.state().view.inputs[0]);
  check(inputId && (await H(() => window.WAY.state().view.slide.archetype)) === 'question', 'the number item is open', inputId);
  await Promise.all(phones.map(p => until(() => p.page.evaluate(() => window.WAY.current()?.kind === 'number'), { label: p.name + ' number input' })));
  check(true, 'all 5 phones show the number input');

  const values = [3, 2, 4, 1, 10];
  await Promise.all(phones.slice(0, 4).map((p, i) => p.page.evaluate(v => window.WAY.send({ n: v }), values[i])));
  await until(() => H(id => Object.keys(window.WAY.state().answers[id]).length === 4, inputId), { label: '4 answers' });
  check(true, '4 answers arrived before the reload');
  await until(() => cond.page.evaluate(() => window.WAY.pub()?.cond.count === 4), { label: 'conductor count' });
  check(true, 'the conductor sees the live count 4 / 5');
  // v2 note 2: the conductor's phone did not join, shows no input, and its panel names who is missing
  const cv = await cond.page.evaluate(() => ({ cur: window.WAY.current(), main: getComputedStyle(document.querySelector('#main')).display, missing: document.querySelector('#conductor .missing')?.textContent || '', count: document.querySelector('#conductor .count')?.textContent || '' }));
  check(!cv.cur && cv.main === 'none' && (await H(() => Object.keys(window.WAY.state().players).length)) === 5, 'v2 note 2: the conductor phone shows no slide and no input, and is not a player', JSON.stringify(cv));
  await until(() => cond.page.evaluate(() => /Player 4/.test(document.querySelector('#conductor .missing')?.textContent || '') && window.WAY.pub()?.cond.missing?.length === 1), { label: 'conductor: missing names' });
  check(true, 'v2 note 2: the conductor panel shows 4 / 5 and the name still missing (Player 4)');
  // v2 note 1: the input is soft: after its guide runs out it stays open, and +30 s still works
  await H(() => window.WAY.cmd('timer', { seconds: 1 }));
  await sleep(2500);
  const soft = await H(id => ({ closed: window.WAY.state().inputs[id].closed, inB: window.WAY.broadcast().inputs.some(i => i.id === id) }), inputId);
  check(!soft.closed && soft.inB, 'v2 note 1: the input stays open after its guide ran out', JSON.stringify(soft));
  await cond.page.evaluate(() => window.WAY.cmd('timer', { add: 30 }));
  await until(() => H(id => window.WAY.state().inputs[id].until > Date.now() + 25000, inputId), { label: '+30 s after the guide' });
  check(true, 'v2 note 1: +30 s from the conductor works after the guide ran out');

  // Host reload; the fifth phone answers while the host is gone.
  const before = await H(() => JSON.stringify({ room: window.WAY.state().room, players: Object.keys(window.WAY.state().players).length, cursor: window.WAY.timeline.data.cursor }));
  const url = host.page.url();
  check(!url.includes('new'), 'the host URL dropped ?new, so a reload restores', url);
  await host.page.goto('about:blank');
  await phones[4].page.evaluate(v => window.WAY.send({ n: v }), values[4]);
  await sleep(1500);
  await host.page.goto(url);
  await host.page.evaluate(() => window.WAY.ready);
  const after = await H(() => JSON.stringify({ room: window.WAY.state().room, players: Object.keys(window.WAY.state().players).length, cursor: window.WAY.timeline.data.cursor }));
  check(before === after, 'host reload keeps room, players and cursor', after);
  check(await H(id => Object.keys(window.WAY.state().answers[id]).length >= 4, inputId), 'host reload keeps the answers');
  await until(() => H(id => Object.keys(window.WAY.state().answers[id]).length === 5, inputId), { timeout: 30000, label: '5th answer after reload' });
  check(true, 'the answer sent while the host was down arrives after the reload (resend until acked)');
  await until(() => phones[4].page.evaluate(() => window.WAY.stats().pending === 0), { label: 'phone 4 acked' });
  check(true, 'and it is acknowledged');
  await until(() => cond.page.evaluate(() => document.querySelector('#conductor .progress')?.dataset.state === 'all' && window.WAY.pub()?.cond.allIn), { label: 'conductor: all answered' });
  check(true, 'v2 note 2: the conductor panel shows the all-answered state');
  // v2 note 1: 'close answers' closes the open input; next then reveals
  await cond.page.evaluate(() => window.WAY.cmd('close'));
  await until(() => H(id => window.WAY.state().inputs[id].closed, inputId), { label: 'close answers' });
  check(true, 'v2 note 1: the conductor\'s "close answers" closes the input');

  await step('next', 'reveal');
  const sc = await H(() => window.WAY.state() && window.WAY.broadcast().scores);
  const want = { [pids[0]]: 30, [pids[1]]: 14, [pids[2]]: 14, [pids[3]]: 0, [pids[4]]: 0 };
  check(JSON.stringify(pids.map(p => sc[p])) === JSON.stringify(pids.map(p => want[p])), 'reveal scores closest +30, tied second +14 each', JSON.stringify(pids.map(p => sc[p])));
  check(await H(() => window.WAY.state().view.slide.archetype === 'spiral'), 'the reveal shows the spiral archetype');
  await until(() => phones[0].page.evaluate(() => window.WAY.pub()?.scores?.[window.WAY.pid] === 30), { label: 'phone sees its score' });
  check(true, 'phone 0 sees its 30 days');

  // A phone reload keeps the player (pid in localStorage) and does not ask to join again.
  await phones[1].page.reload(); await phones[1].page.evaluate(() => window.WAY.ready);
  await until(() => phones[1].page.evaluate(() => window.WAY.joined()), { label: 'phone 1 rejoined state' });
  check(await phones[1].page.evaluate(p => window.WAY.pid === p && window.WAY.current() === null, pids[1]), 'phone reload: same player, no join screen, no input');

  // The conductor's spoken fallback: a manual award.
  await cond.page.evaluate(p => window.WAY.cmd('award', { pid: p, days: 7 }), pids[3]);
  await until(() => H(p => window.WAY.broadcast().scores[p] === 7, pids[3]), { label: 'manual award' });
  check(true, 'conductor manual award reaches the scores');

  await step('next', 'the beginning');
  check(await H(() => window.WAY.timeline.id === 'beginning' && window.WAY.state().view.slide.archetype === 'beginning'), 'next: THE BEGINNING shows the scoreboard');
  check(await H(() => window.WAY.timeline.history().filter(e => e.ev === 'enter').length === 3), 'the history records every segment entered');
} catch (e) {
  check(false, 'e2e run', e.message);
} finally {
  check(sink.errors.length === 0, 'no uncaught page errors', sink.errors.slice(0, 5).join(' | '));
  if (sink.console.length) console.log('console errors (not failing):', sink.console.slice(0, 8));
  if (relay.fallback) console.log('!! relay: local fallback; the public brokers were NOT exercised in this run');
  console.log(`missing optional modules (404, expected before wave 2): ${sink.missing}; total ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await browser.close(); srv.close(); relay.close();
}
process.exit(summary() ? 0 : 1);
