// test/evening.mjs — item 3b: the whole evening, real content, 15 headless phones and a conductor.
//
//   node test/evening.mjs [--public|--local|--brokers=a,b] [--n=15]
//
// Every phone runs an autopilot: it answers whatever its screen shows and taps the ghost's dialogs
// (button 0). The conductor presses "next" until The Beginning; in item-heavy rounds it skips after
// a few items. The room keeps "What year was this?" in the first fork and Consensus in the second, so
// the evening plays one drop each and the C2 rewind (H9f). Then both clocks jump to 00:00.

import fs from 'node:fs';
import { startServer, relayFor, launch, openHost, openPhone, until, checker, newSink, sleep } from './lib.mjs';

const { check, summary } = checker();
const argv = process.argv.slice(2);
const N = +(argv.find(a => a.startsWith('--n='))?.slice(4) || 15);
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const SHOTS = argv.find(a => a.startsWith('--shots='))?.slice(8) || null;
const KEEP = { 'year': 'year', 'thennow': 'year', 'consensus': 'consensus', 'descendants': 'consensus' };

if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const sink = newSink();
const srv = await startServer();
const browser = await launch();
const relay = await relayFor(browser, srv.url, argv);
console.log('brokers:', relay.brokers.join(', '), '·', relay.note);
const t0 = Date.now();
let host, cond, phones = [], stopPilots = false;
const visited = [];

// The autopilot, run inside a phone page: one answer for whatever is on screen.
function pilotStep({ PNG, KEEP, i }) {
  const W = window.WAY, pub = W.pub(); if (!pub) return null;
  const ov = pub.inputs.find(x => x.overlay && (!x.to || x.to.includes(W.pid)) && !x.done.includes(W.pid));
  if (ov && W.tapOverlay({ button: 0 })) return 'dialog';
  const cur = W.current(); if (!cur || cur.id === 'join') return null;
  const inp = pub.inputs.find(x => x.id === cur.id); if (!inp) return null;
  const spec = inp.per?.[W.pid] ? { ...inp.spec, ...inp.per[W.pid] } : inp.spec;
  const others = pub.players.filter(p => p.pid !== W.pid);
  let v;
  switch (cur.kind) {
    case 'number': v = spec.era ? { n: 1500 + i * 37 } : { n: (i % 6) }; break;
    case 'yesno': v = { yes: i % 3 === 0 }; break;
    case 'text': case 'ask': v = { text: `entry ${i}: ${cur.kind === 'ask' ? 'will it snow?' : 'paying for water in bottles'}` }; break;
    case 'longtext': v = { fields: Object.fromEntries((spec.fields || []).map(f => [f.key, f.type === 'number' ? 60 + i : `field ${f.key} by ${i}`])), private: i === 1 }; break;
    case 'choice': v = (spec.options || []).length ? { option: i % 2, free: i === 2 ? 'grey' : null } : { option: null, free: i % 2 ? 'grey' : 'Gray' }; break;
    case 'draw': v = { img: PNG }; break;
    case 'vote-players': v = { pid: pub.players[0].pid }; break;
    case 'vote-entries': v = { entry: spec.entries?.[0]?.id }; break;
    case 'group-choice': {
      const ids = (spec.options || []).map(o => o.id);
      const want = ids.map(id => KEEP[id]).find(Boolean);
      v = { option: want && ids.includes(want) ? want : ids[0] }; break;
    }
    case 'guess-author': v = { guesses: Object.fromEntries((spec.items || []).map(it => [it.n, others[(i + it.n) % Math.max(1, others.length)]?.pid])) }; break;
    case 'timed-tap': v = { ms: 52000 + i * 1300 }; break;
    case 'midnight': {
      // through the component itself: type, then tap "Keep it for me" (odd phones) or "Share" (even phones)
      const ta = document.querySelector('#main [data-component="midnight"] textarea');
      const b = document.querySelector(`#main [data-component="midnight"] [data-mode="${i % 2 ? 'keep' : 'share'}"]`);
      if (!ta || !b) return null;
      if (!ta.value) { ta.value = i % 2 ? `kept by ${i}` : `shared by ${i}`; ta.dispatchEvent(new Event('input', { bubbles: true })); }
      b.click();
      return 'midnight';
    }
    case 'show': return null;   // display only (the phone's own oracle card)
    default: v = { text: 'ok' };
  }
  return W.send(v) ? cur.kind : null;
}

try {
  host = await openHost(browser, srv.url, { brokers: relay.brokers, sink, content: null, query: '&speed=0.1' });
  const H = (fn, arg) => host.page.evaluate(fn, arg);
  await until(() => H(() => window.WAY.transport.status().some(b => b.connected)), { label: 'host connected' });
  check(await H(() => window.WAY.timeline.data.order.length === 15 && !!window.WAY.api && window.WAY.state().ghost), 'host boots the real content (15 segments) with the ghost');
  const playerUrl = await H(() => window.WAY.playerUrl()), conductorUrl = await H(() => window.WAY.conductorUrl());

  cond = await openPhone(browser, conductorUrl, { name: 'conductor', sink });
  phones = await Promise.all([...Array(N)].map((_, i) => openPhone(browser, playerUrl, { name: 'p' + i, sink })));
  await Promise.all(phones.map((p, i) => until(() => p.page.evaluate(n => window.WAY.join(n), 'Player ' + i), { label: p.name + ' join' })));
  await until(() => H(n => Object.keys(window.WAY.state().players).length >= n, N), { timeout: 60000, label: `${N} joined` });
  check(true, `${N} phones joined`, `${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // the conductor plays too, joining last (so H1b, which goes to the second joiner, is not about it)
  await until(() => cond.page.evaluate(n => window.WAY.join(n), 'Conductor'), { label: 'conductor join' });
  await until(() => H(n => Object.keys(window.WAY.state().players).length >= n, N + 1), { timeout: 30000, label: 'conductor joined' });
  const condPid = await cond.page.evaluate(() => window.WAY.pid);

  // autopilots
  const pilots = [...phones, cond].map((p, i) => (async () => { while (!stopPilots) { try { await p.page.evaluate(pilotStep, { PNG, KEEP, i }); } catch {} await sleep(400); } })());

  const step = async (cmd, label) => {
    const key = await H(() => window.WAY.broadcast().stepKey);
    await until(() => cond.page.evaluate(k => window.WAY.pub()?.stepKey === k, key), { timeout: 20000, label: 'conductor sees ' + key });
    await cond.page.evaluate(c => window.WAY.cmd(c), cmd);
    await until(() => H(k => window.WAY.broadcast().stepKey !== k, key), { timeout: 120000, label });
  };
  const skipped = new Set();
  let earlyTried = false;
  for (let s = 0; s < 500; s++) {
    const st = await H(() => ({ id: window.WAY.timeline.id, over: window.WAY.timeline.over, arch: window.WAY.state().view.slide?.archetype,
      open: (window.WAY.state().view.inputs || []).map(i => window.WAY.state().inputs[i]).filter(i => i && !i.closed && !i.overlay && i.owner !== 'ghost').map(i => ({ id: i.id, n: Object.keys(window.WAY.state().answers[i.id] || {}).length, need: i.to ? i.to.length : Object.keys(window.WAY.state().players).length })),
      items: window.WAY.timeline.history().filter(e => e.ev === 'item' && e.seg === window.WAY.timeline.id).length, heavy: !!window.WAY.timeline.queue() }));
    if (st.id && visited.at(-1) !== st.id) visited.push(st.id);
    if (st.over || (st.id === 'beginning' && s > 0 && (await H(() => window.WAY.state().rounds?.beginning?.step >= 4)))) break;
    // let the phones answer (at most 10 s per open input)
    if (st.open.some(o => o.n < o.need)) { try { await until(() => H(ids => ids.every(([id, need]) => Object.keys(window.WAY.state().answers[id] || {}).length >= need), st.open.map(o => [o.id, o.need])), { timeout: 10000, label: 'answers' }); } catch {} }
    if (st.heavy && st.items >= 3 && !skipped.has(st.id)) { skipped.add(st.id); await cond.page.evaluate(() => window.WAY.cmd('skip')); await sleep(300); }
    if (SHOTS) { const n = String(s).padStart(3, '0'); await host.page.evaluate(() => window.WAY.stage.settled()).catch(() => {}); await sleep(2500); await host.page.screenshot({ path: `${SHOTS}/tv-${n}-${st.id}.png` }).catch(() => {}); await phones[3].page.screenshot({ path: `${SHOTS}/ph-${n}-${st.id}.png` }).catch(() => {}); }
    // review-3 #4: a "reveal" tap on the Prophecy's title card is too early: nothing is marked, no haunt fires
    if (st.id === 'prophecy' && !earlyTried) {
      earlyTried = true;
      await step('reveal', 'early reveal');
      const e = await H(() => ({ n: window.WAY.timeline.history().filter(x => x.ev === 'reveal' && x.seg === 'prophecy').length, h2a: window.WAY.state().ghost.fired.includes('H2a'), rev: Object.keys(window.WAY.state().view.revealed || {}).filter(k => /prophecy/.test(k)).length, awards: Object.keys(window.WAY.state().awards || {}).filter(k => /prophecy/.test(k)).length }));
      check(e.n === 0 && !e.h2a && e.rev === 0 && e.awards === 0, 'an early reveal tap neither marks, nor fires H2a, nor scores', JSON.stringify(e));
    }
    await step('next', `step ${s} in ${st.id}`);
  }
  const tl = await H(() => ({ order: window.WAY.timeline.data.order, dropped: window.WAY.timeline.data.dropped, hist: window.WAY.timeline.history().filter(e => e.ev === 'op').map(e => `${e.op}:${e.by}:${JSON.stringify(e.result)}`) }));
  console.log('visited:', visited.join(' → '));
  console.log('ops:', tl.hist.join(' | '));
  check(visited[0] === 'end' && visited.includes('beginning'), 'the evening runs from THE END to THE BEGINNING');
  check(tl.dropped.includes('thennow') && tl.dropped.includes('descendants') && !visited.includes('thennow') && !visited.includes('descendants'), 'two ghost forks: Then/Now and Descendants dropped by the room, never entered', tl.dropped.join());
  check(tl.hist.some(h => h.startsWith('rewind')) && visited.some(v => v.startsWith('consensus')), 'the ghost rewind replayed C2', tl.hist.filter(h => h.startsWith('rewind')).join());
  const sc = await H(() => window.WAY.broadcast().scores);
  const days = Object.values(sc);
  const pr = await H(() => ({ n: window.WAY.timeline.history().filter(x => x.ev === 'reveal' && x.seg === 'prophecy').length, h2a: window.WAY.state().ghost.fired.includes('H2a') }));
  check(pr.n === 1 && pr.h2a, 'the real Prophecy reveal is marked once and H2a fires then', JSON.stringify(pr));
  const gh = await H(() => { const s = window.WAY.state(); return { cpid: s.conductorPid, picked: (s.ghost.results || []).map(r => r.pid).filter(Boolean), to: Object.values(s.inputs).filter(i => i.owner === 'ghost' && i.to).flatMap(i => i.to) }; });
  check(gh.cpid === condPid && gh.picked.length >= 3 && !gh.picked.includes(condPid) && !gh.to.includes(condPid), 'the ghost never picks the conductor\'s phone (review-3 #3)', `${gh.picked.length} offers, ${gh.to.length} one-phone dialogs`);
  check(days.length === N + 1 && days.every(d => d > 0) && new Set(days).size > 1, 'every player scored days, and the scores differ', `min ${Math.min(...days)}, max ${Math.max(...days)}`);
  const c2 = await H(() => { const a = window.WAY.state().awards || {}; return { first: (a['consensus/C2'] || []).length, again: (a['consensus/C2#2'] || []).length, days: (a['consensus/C2#2'] || []).reduce((t, x) => t + x.days, 0) }; });
  check(c2.first > 0 && c2.again > 0 && c2.days > 0, 'the rewound C2 scored again: awards under consensus/C2 and under consensus/C2#2', JSON.stringify(c2));
  const leak = await H(() => { const t = JSON.stringify(window.WAY.state()) + JSON.stringify(window.WAY.broadcast()); return /kept by/.test(t); });
  check(!leak, 'a kept midnight message never reaches the host: not in its state, not in the broadcast');
  check(await H(() => !!localStorage.getItem('way:capsule') && JSON.parse(localStorage.getItem('way:capsule')).predictions?.length > 0), 'the time capsule is saved on the host');
  check(await H(() => (window.WAY.state().ghost?.fired || []).length >= 15), 'the ghost haunted', `${await H(() => window.WAY.state().ghost?.fired?.length)} haunt points fired`);
  check(await H(() => window.WAY.state().ghost?.title === '2026'), 'after Round 4 the ghost is named "2026"');

  // ---------- midnight ----------
  const shared = await H(() => window.WAY.broadcast().midnight?.shared?.length || 0);
  check(shared > 0, 'the shared midnight messages travel in the broadcast before 00:00', `${shared}`);
  await sleep(2500);   // phones store them
  // watch the TV's dialog layer for the "not responding" window (review-3 #6)
  await H(() => { window.__hung = []; const t0 = performance.now(); new MutationObserver(ms => { for (const m of ms) for (const [sign, list] of [['+', m.addedNodes], ['-', m.removedNodes]]) list.forEach(n => { if (n.classList?.contains('sysdlg') && /not responding/.test(n.textContent)) window.__hung.push([sign, Math.round(performance.now() - t0)]); }); }).observe(document.querySelector('.dlg-layer'), { childList: true }); });
  const offset = await H(() => new Date(new Date().getFullYear() + 1, 0, 1).getTime() - Date.now() + 2000);
  await Promise.all([host, cond, ...phones].map(p => p.page.evaluate(o => { window.WAY_CLOCK_OFFSET = o; }, offset)));
  // at 00:00 every phone first shows the ghost's last dialog; [Let it go] opens the messages (STORY §4.5.6)
  await until(() => phones[0].page.evaluate(() => window.WAY.midnightHung()), { timeout: 15000, label: 'phone 0: 2026 stops responding at 00:00' });
  const hungText = await phones[0].page.evaluate(() => document.querySelector('#midnight .midnight-hung')?.textContent || '');
  check(/stopped responding/.test(hungText) && /Let it go/.test(hungText) && await phones[0].page.evaluate(() => !document.querySelector('#midnight .midnight-open')),
    'phone at 00:00: "2026 has stopped responding. [Let it go]" before any message', hungText.trim());
  const letGo = p => p.page.evaluate(() => { document.querySelector('#midnight .letgo')?.click(); return window.WAY.midnightOpen(); });
  await until(() => phones[1].page.evaluate(() => window.WAY.midnightHung()), { timeout: 15000, label: 'phone 1 hung' });
  check(await letGo(phones[0]) && await letGo(phones[1]), 'the [Let it go] tap opens the midnight messages');
  // read every page of phones 0 (shared) and 1 (kept)
  const readAll = p => p.page.evaluate(async () => { const out = []; for (let k = 0; k < 40; k++) { const el = document.querySelector('#midnight .midnight-open'); if (!el) break; out.push(el.textContent.trim()); const b = el.querySelector('.next'); if (!b) break; b.click(); await new Promise(r => setTimeout(r, 30)); } return out; });
  const p0 = await readAll(phones[0]), p1 = await readAll(phones[1]);
  check(p0[0]?.includes('2027') && p0.at(-1)?.includes('shared reality'), 'phone at 00:00: "it is 2027" first, "shared reality" last', `${p0.length} pages`);
  check(p0.some(t => t.includes('shared by')) && p1.some(t => t.includes('shared by')), 'shared messages open on every phone');
  check(p1.some(t => t.includes('kept by 1')) && !p0.some(t => t.includes('kept by')), 'a kept message opens only on its own phone');
  check(!p0.concat(p1).some(t => /Player \d/.test(t)), 'midnight messages carry no names');
  await until(() => H(() => window.WAY.state().midnightPlayed && window.WAY.state().ghost?.fired?.includes('H00a')), { timeout: 15000, label: 'host midnight' });
  check(await H(() => window.WAY.state().ghost.title === '2026 (not responding)'), 'the TV: 2026 stops responding at 00:00');
  // review-3 #6: the TV's "not responding" dialog fades before the truths and never covers them
  await until(() => H(() => window.__hung.some(e => e[0] === '-')), { timeout: 10000, label: 'the TV dialog closes' }).catch(() => {});
  const hung = await H(() => window.__hung);
  const after = await H(() => window.WAY.stage.dialogs().filter(x => /not responding/.test(x.spec.title || '')).length);
  const sawHung = hung.some(e => e[0] === '+') && hung.some(e => e[0] === '-');
  check(sawHung && after === 0, 'the TV: the "not responding" dialog shows, then closes', JSON.stringify(hung) + ` · open after: ${after}`);
  // a phone reloaded after midnight still opens its messages (by its own clock, from localStorage)
  await phones[2].page.reload(); await phones[2].page.evaluate(o => { window.WAY_CLOCK_OFFSET = o; }, offset); await phones[2].page.evaluate(() => window.WAY.ready);
  await until(() => phones[2].page.evaluate(() => window.WAY.midnightHung()), { timeout: 10000, label: 'reloaded phone: [Let it go]' });
  await until(() => letGo(phones[2]), { timeout: 5000, label: 'reloaded phone opens' });
  check(true, 'a phone reloaded after 00:00 opens its messages');
} catch (e) {
  check(false, 'evening run', e.message);
  if (host) { const l = await host.page.evaluate(() => window.WAY.log.slice(-25).map(x => x.join(' '))).catch(() => []); console.log('host log tail:\n  ' + l.join('\n  ')); }
  console.log('visited:', visited.join(' → '));
} finally {
  stopPilots = true;
  check(sink.errors.length === 0, 'no uncaught page errors', sink.errors.slice(0, 5).join(' | '));
  if (sink.console.length) console.log('console errors (not failing):', sink.console.slice(0, 8));
  if (relay.fallback) console.log('!! relay: local fallback; the public brokers were NOT exercised in this run');
  console.log(`total ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await browser.close(); srv.close(); relay.close();
}
process.exit(summary() ? 0 : 1);
