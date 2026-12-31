// test/shots.mjs — item 2f. Screenshots every stage archetype (DESIGN §4.6) and every transition
// (§4.5, four frames each) on the real host page, checks the stage's mechanics (modes, Droste
// depth, truths, the prophecy planet, the oracle thumbnail, the System dialog's title-bar states,
// the lying counter, reload), and fails on any page error or console error.
//
//   node test/shots.mjs [--out=<dir>]     default out: $TMPDIR/way-shots
//
// The host runs ?content=demo on a local aedes broker: this test is about the TV's look, not the
// relay. Missing wave-2 modules (404s) are counted, not failed, as everywhere (test/lib.mjs watch).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer, startLocalBroker, launch, until, checker, newSink, watch, sleep } from './lib.mjs';

const { check, summary } = checker();
const OUT = process.argv.find(a => a.startsWith('--out='))?.slice(6) || path.join(os.tmpdir(), 'way-shots');
fs.mkdirSync(OUT, { recursive: true });

const server = await startServer();
const broker = await startLocalBroker();
const browser = await launch();
const sink = newSink();
const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await context.newPage();
watch(page, 'host', sink);
const url = `${server.url}host.html?new&content=demo&store=way:shots&brokers=${encodeURIComponent(broker.url)}`;

try {
  await page.goto(url);
  await page.evaluate(() => window.WAY.ready);
  check(await page.evaluate(() => !window.WAY.stage.stub && Array.isArray(window.WAY.stage.archetypes)), 'host loads js/stage/index.js (not the stub)');
  check(await page.evaluate(() => window.WAY.stage.archetypes.length === 15 && window.WAY.stage.transitions.length === 8), '15 archetypes and 8 transitions registered',
    await page.evaluate(() => window.WAY.stage.archetypes.join(', ')));

  // Fixtures, built in the page (sigils from the engine, ghost drawings on a canvas).
  await page.evaluate(async () => {
    const { genSigil } = await import('./js/stage/sigil.js');
    const NAMES = ['Mara', 'Jonas', 'Leni', 'Kofi', 'Ines', 'Theo', 'Yuki', 'Robin', 'Sam', 'Noor', 'Ada', 'Pim', 'Vera', 'Luca', 'Zoe'];
    const players = NAMES.map((n, i) => ({ pid: 'p' + i, name: n, sigil: genSigil('p-' + n, n) }));
    const ghost = i => {
      const c = document.createElement('canvas'); c.width = c.height = 384; const g = c.getContext('2d');
      g.strokeStyle = ['#d9a441', '#b8432f', '#efe4cf', '#2de2c4', '#ff3fa4'][i % 5]; g.lineWidth = 10; g.lineJoin = 'round';
      g.beginPath(); for (let k = 0; k <= 24; k++) { const a = k / 24 * Math.PI * 2, r = 120 + 25 * Math.sin(a * 3 + i); g[k ? 'lineTo' : 'moveTo'](192 + Math.cos(a) * r * .8, 192 + Math.sin(a) * r); } g.stroke();
      g.fillStyle = g.strokeStyle; g.beginPath(); g.arc(160, 170, 14, 0, 7); g.arc(225, 165, 14, 0, 7); g.fill();
      return c.toDataURL('image/webp', .6);
    };
    const pick = k => players.slice(0, k).map(p => p.pid);
    const P = window.WAY_FIX = { players, pick, ghost };
    window.SHOW = async (...a) => { window.WAY.stage.show(...a); await window.WAY.stage.settled(); };   // show, then wait for the animation
    P.slides = [
      ['threshold', { title: 'WHAT A YEAR', prompt: 'Join on your phone.', url: location.origin + '/what-a-year/', players: players.slice(0, 9), counter: 'slide 0 of 15 · not started · also over' }, 'wheel', .05],
      ['the-end', { seg: 'end', label: 'THE END', title: 'FINAL RESULTS', players, date: '31 December 2027', counter: 'slide 1 of 15 · also slide 15 of 15' }, 'wheel', .15],
      ['round-card', { seg: 'prophecy', label: 'ROUND 9', title: 'THE PROPHECY', prompt: 'Who will win tonight?', upcoming: ['9', '8', '7'], prophecy: { pid: 'p9', name: 'Noor' }, counter: 'round 9 of 9 · counting down, as one does' }, 'wheel', .2],
      ['question', { seg: 'year', label: 'ROUND 7', title: 'WHAT YEAR WAS THIS?', category: 'past', prompt: 'Thursday the 4th of October was followed directly by Friday the 15th of October. The Pope deleted ten days from the calendar. What year?', input: 'x', count: 11, total: 15, until: Date.now() + 14000, answered: pick(11), counter: 'written in 2026 about a year you are about to guess, for people in 2027' }, 'wheel', .3],
      ['spiral', { seg: 'year', label: 'ROUND 7', title: 'WHAT YEAR WAS THIS?', prompt: '…', answer: 1582, answerLabel: '1582', guesses: [1500, 1610, 1582, 1700, 1450, 1066, 1620, 1580, 1789, 1600, 1550].map((v, i) => ({ pid: 'p' + i, value: v })), closest: [{ pid: 'p2', name: 'Leni', value: 1582, days: 60, rank: 1 }, { pid: 'p7', name: 'Robin', value: 1580, days: 14, rank: 2 }, { pid: 'p9', name: 'Noor', value: 1600, days: 7, rank: 3 }], line: 'For ten days nobody was born, nobody died, and nothing happened. Very restful.', counter: 'written in 2026 about 1582, for people in 2027' }, 'wheel', .35],
      ['crossed-pair', { seg: 'thennow', label: 'ROUND 5', title: 'THEN / NOW', then: { text: 'believed I would never move cities again.', pid: 'p3' }, now: { text: 'own a houseplant that depends on me emotionally.', pid: 'p4' }, same: false, counter: 'slide 6 of 15 · about two people · one of them no longer exists' }, 'droste', .45],
      ['gallery', { seg: 'ghosts', label: 'ROUND 4', title: 'THE GHOST OF 2026', kicker: 'who drew which ghost?', entries: Array.from({ length: 10 }, (_, i) => ({ n: i + 1, img: ghost(i) })), counter: 'drawn in 2026 · haunting until further notice' }, 'wheel', .5],
      ['returned', { seg: 'red-returned', label: 'ROUND 8, RETURNED', title: 'RED', prompt: 'How many…', answerLabel: '6 of 15', line: 'of you are wearing red underwear. underwear is very stable.', nested: 'red-asked', closest: [{ pid: 'p5', name: 'Theo', value: 6, days: 30 }], counter: 'asked at 20:03 · answered at 20:23 · nothing changed in between' }, 'droste', .6],
      ['decree', { seg: 'consensus', label: 'ROUND 3', title: 'CONSENSUS REALITY', question: 'What shape is a year?', options: [['a line', 2], ['a circle', 3], ['a spiral', 6], ['a racetrack', 1], ['a blob', 3]].map(([label, k], j) => ({ label, pids: players.slice(j * 3, j * 3 + k).map(p => p.pid) })), decree: 'a year is a spiral.', counter: 'truth: provisional · pending vote' }, 'wheel', .7],
      ['museum', { seg: 'descendants', label: 'ROUND 2', title: 'THE DESCENDANTS', entries: [['2126.0042', 'They paid to sit in a metal tube to look at a different sea.', 3], ['2126.0107', 'They set an alarm to stop sleeping.', 5], ['2126.0311', 'They told a box in their kitchen to play music, and said thank you.', 1]].map(([acc, text, votes]) => ({ acc, text, votes })), counter: 'written in 2126 · read in 2026 · about 2026' }, 'droste', .75],
      ['oracle-card', { seg: 'oracle', label: 'ROUND 1', title: 'THE ORACLE', question: 'Will I finally learn to cook this year?', card: { name: 'The Spiral', answer: 'Yes, then no, then yes again, slightly higher up.', source: 'deck' }, counter: 'answer written before the question · this is normal' }, 'droste', .85],
      ['seal', { seg: 'sealed', label: 'ROUND −1', title: 'SEALED', count: 13, players: players.slice(0, 13), counter: 'scored on 31 December 2027 · please wait 365 days' }, 'wheel', .6],
      ['echo', { seg: 'minute-again', label: 'ROUND 6, AGAIN', title: 'A MINUTE, LATER', nested: 'minute', rows: [{ label: '20:11', values: [41, 48, 52, 55, 58, 60, 63, 66, 71, 79, 90].map((s, i) => ({ pid: 'p' + i, ms: s * 1000 })), median: 60000 }, { label: 'now', values: [44, 50, 54, 57, 59, 61, 61, 64, 68, 72, 77].map((s, i) => ({ pid: 'p' + i, ms: s * 1000 })), median: 61000 }], steadiest: { pid: 'p6', name: 'Yuki' }, counter: 'same minute as before · different length' }, 'droste', .7],
      ['midnight', { seg: 'midnight', label: 'ROUND 0', title: 'MIDNIGHT', year: '2027', truths: ['a year is a spiral', 'a minute lasts 61 seconds', 'humans will be born on Mars in 2051'], messages: [{ text: 'see you on the other side', sigil: players[2].sigil }, { text: 'call your mother', sigil: players[5].sigil }, { text: 'it was a good one', sigil: null }], counter: 'opens at 00:00 · it is later than it looks' }, 'wheel', .25],
      ['beginning', { seg: 'beginning', label: 'THE BEGINNING', title: 'THE BEGINNING', step: 2, rows: players.map((p, i) => ({ pid: p.pid, name: p.name, days: [61, 95, 120, 140, 150, 162, 170, 181, 196, 205, 214, 228, 240, 256, 12][i], date: ['1 March', '5 April', '30 April', '20 May', '30 May', '11 June', '19 June', '30 June', '15 July', '24 July', '2 August', '16 August', '28 August', '14 September', '13 January'][i] + ' 2027' })), prophecy: { pid: 'p9', name: 'Noor' }, winner: { pid: 'p13', name: 'Luca' }, counter: 'slide 15 of 15 · also slide 1 of 15' }, 'wheel', 1],
    ];
  });

  // Earlier slides that callbacks point at: red-asked (for returned), minute (for echo), a year spiral (oracle echo).
  await page.evaluate(async () => {
    const S = window.WAY.stage;
    SHOW('question', { seg: 'red-asked', label: 'ROUND 8', title: 'RED', prompt: 'Are you wearing red underwear right now?', input: 'r', count: 0, total: 15 }, 'wheel', .3, 'none');
    SHOW('question', { seg: 'minute', label: 'ROUND 6', title: 'HOW LONG IS A MINUTE?', prompt: 'Close your eyes. Tap START. Tap STOP after one minute.', input: 'm', count: 0, total: 15 }, 'wheel', .4, 'none');
    await S.settled();
  });

  // ---------- 1 · every archetype, settled ----------
  const names = await page.evaluate(() => window.WAY_FIX.slides.map(s => s[0]));
  for (let i = 0; i < names.length; i++) {
    await page.evaluate(async i => { const [a, d, m, w] = window.WAY_FIX.slides[i]; window.WAY.stage.show(a, d, m, w, 'none'); await window.WAY.stage.settled(); }, i);
    await sleep(names[i] === 'oracle-card' ? 5200 : names[i] === 'midnight' ? 4500 : 2600);
    const info = await page.evaluate(() => ({ arch: document.querySelector('#stage').dataset.archetype, mode: document.querySelector('#stage').dataset.mode,
      slides: document.querySelectorAll('.now > .slide').length, meta: document.querySelector('.now > .slide > .meta')?.textContent || '', dbg: window.WAY.stage.debug() }));
    const want = await page.evaluate(i => window.WAY_FIX.slides[i], i);
    check(info.arch === names[i] && info.slides === 1 && info.mode === want[2] && info.meta === want[1].counter,
      `archetype ${String(i + 1).padStart(2, '0')} ${names[i]}: renders in ${want[2]} mode with its counter`, info.mode === 'droste' ? `droste depth ${info.dbg.depth}` : '');
    await page.screenshot({ path: path.join(OUT, `arch-${String(i + 1).padStart(2, '0')}-${names[i]}.png`) });
  }

  // ---------- 2 · mechanics ----------
  const m = await page.evaluate(async () => {
    const S = window.WAY.stage, F = window.WAY_FIX, q = s => document.querySelector(s), r = {};
    r.truths = S.debug().truths;
    r.wheelTruths = document.querySelectorAll('.wheelbox .truth').length;
    r.prophecy = S.debug().prophecy;
    r.planetOnBeginning = !!q('.now .sg[data-pid="p9"] .prophecy-planet') && document.querySelectorAll('.now .prophecy-planet').length === 1;
    // the oracle card that echoes the year round shows that round's slide on its back
    await SHOW('oracle-card', { ...F.slides[10][1], echo: 'year', card: { name: 'The Thirtieth of February', answer: 'It happened. You were there.' } }, 'droste', .85, 'none');
    r.thumb = !!q('.now .card.echoed .back .thumb .thumb-in .slide, .now .card.echoed .back .thumb .thumb-in .spiral');
    r.thumbArch = q('.now .card .back .thumb-in svg.spiral') ? 'spiral' : '';
    // droste depth follows w: 5 layers at w = 1
    await SHOW('museum', { ...F.slides[9][1], seg: 'descendants' }, 'droste', 1, 'none');
    r.depthHigh = S.debug().depth;
    await SHOW('crossed-pair', F.slides[5][1], 'droste', .2, 'none');
    r.depthLow = S.debug().depth;
    await new Promise(z => setTimeout(z, 1300));   // the wheel fades out over 1 s
    r.droneNoWheel = getComputedStyle(q('.wheelbox')).opacity;
    // live update: a tally grows, existing sigils keep their element keys
    await SHOW('question', { ...F.slides[3][1], answered: F.pick(3), count: 3 }, 'wheel', .3, 'none');
    S.update({ answered: F.pick(5), count: 5 });
    r.updated = document.querySelectorAll('.now .sg').length === 5 && q('.now .count').textContent.startsWith('5');
    r.arriving = document.querySelectorAll('.now .sg.arrive').length;   // only the 2 new ones arrive
    S.counter('this slide lasts one minute · according to you');
    r.counter = q('.now .meta').textContent;
    return r;
  });
  check(m.truths.includes('a year is a spiral.') && m.wheelTruths >= 3, 'truth glyphs: decrees and midnight truths join the wheel rim', `${m.wheelTruths} glyphs`);
  check(m.prophecy === 'p9' && m.planetOnBeginning, 'prophecy planet: the prophesied sigil carries an orbiting planet on The Beginning');
  check(m.thumb && m.thumbArch === 'spiral', 'oracle card echo: the back shows a thumbnail of the year round from the history');
  check(m.depthHigh === 5 && m.depthLow === 1, 'Droste history: depth 1 at low w, 5 at w = 1', `${m.depthLow} → ${m.depthHigh}`);
  check(+m.droneNoWheel === 0, 'droste mode hides the wheel (one time device per slide)');
  check(m.updated && m.arriving === 2, 'stage.update: the tally grows, only new sigils arrive', `${m.arriving} arriving`);
  check(m.counter === 'this slide lasts one minute · according to you', 'stage.counter: the lying counter changes in place');
  await page.screenshot({ path: path.join(OUT, 'mech-question-update.png') });

  // the oracle answer may run to 100 words (user, 2026-12-31): the wide card must hold it
  const longFits = await page.evaluate(async () => {
    await SHOW('oracle-card', { seg: 'oracle', label: 'ROUND 1', title: 'THE ORACLE', question: 'Will I finally learn to cook this year?', card: { name: 'The Kitchen Out of Time', answer: 'You will learn to cook, but not in the order you expect. First you will burn rice on a Tuesday in March, then you will make one perfect omelette by accident and spend the summer failing to repeat it. Your great-grandmother is laughing at this from 1951 and also from 2126, which is the same place for her. By December the kitchen will smell of something you invented and cannot name. Name it after tonight. Midnight is a convention; garlic is not. Begin with garlic.' } }, 'droste', .85, 'none');
    await new Promise(r => setTimeout(r, 5200));
    const p = document.querySelector('.now .card.long .face p'), f = p && p.closest('.face');
    return !!p && p.getBoundingClientRect().bottom <= f.getBoundingClientRect().bottom + 1 && p.getBoundingClientRect().right <= f.getBoundingClientRect().right + 1;
  });
  await page.screenshot({ path: path.join(OUT, 'oracle-long.png') });
  check(longFits, 'oracle card: a ~95-word answer fits inside the wide card');

  // ---------- 3 · the System dialog and its title-bar states (STORY §4.5.1) ----------
  const d = await page.evaluate(async () => {
    const S = window.WAY.stage, r = {};
    await SHOW('round-card', { seg: 'ghosts', label: 'ROUND 4', title: 'THE GHOST OF 2026' }, 'wheel', .5, 'none');
    const a = S.dialog({ title: 'System', text: 'May I introduce myself?', buttons: ['Yes', 'You already have'] });
    r.s1 = a.el.dataset.state;
    a.flicker('2026', 200); r.flick = a.el.dataset.state; await new Promise(z => setTimeout(z, 300)); r.back = a.el.dataset.state;
    a.update({ title: '2026', text: "I am the ghost of 2026. I've been in your dialogs all evening. I'd like to stay a little past midnight.", buttons: ['Hello', 'No'] });
    a.line("Noted. I'm staying anyway.");
    r.s2 = a.el.dataset.state; r.title2 = a.el.querySelector('.bar span').textContent;
    const b = S.dialog({ title: '2026 (not responding)', text: '2026 has stopped responding.', buttons: ['Wait', 'Let it go'], place: { top: 380, left: 80 } });
    r.s3 = b.el.dataset.state;
    const c = S.dialog({ title: '2026', text: 'That one was too easy. Shall we do it again?', buttons: ['Again', 'Let it go'], footer: 'Waiting for Mara.', seconds: 30, place: { top: 420, right: 120 } });
    r.bar = !!c.el.querySelector('.countdown i');
    await new Promise(z => setTimeout(z, 900));
    r.html = document.querySelectorAll('.dlg-layer .sysdlg').length;
    c.el.querySelector('button[data-i="0"]').click(); r.clicked = await c.clicked;
    window.__dlg = [a, b];
    return r;
  });
  check(d.s1 === 'system' && d.flick === 'ghost' && d.back === 'system', 'dialog: "System" title bar, flickers to "2026" for 200 ms (H5a)');
  check(d.s2 === 'ghost' && d.title2 === '2026', 'dialog: the reveal turns the title bar into "2026"');
  check(d.s3 === 'hung', 'dialog: "2026 (not responding)" shows the hung state');
  check(d.bar && d.html === 3 && d.clicked === 0, 'dialog: offer footer, 30 s bar, click resolves the button index');
  await page.screenshot({ path: path.join(OUT, 'dialog-states.png') });
  const closed = await page.evaluate(async () => { const [a, b] = window.__dlg; a.close(); b.close(); const r = await a.clicked; await new Promise(z => setTimeout(z, 500)); return r === null && !document.querySelector('.dlg-layer .sysdlg'); });
  check(closed, 'dialog: close() resolves null and removes it');

  // ---------- 4 · every transition, four frames each ----------
  const TX = [ // [name, from slide index, to slide index]
    ['turn', 1, 2], ['seed', 0, 1], ['eclipse', 12, 13], ['freeze', 4, 5], ['thaw', 5, 6], ['file', 9, 10], ['dive', 6, 7], ['surface', 14, 1]];
  for (const [name, from, to] of TX) {
    const dur = await page.evaluate(async ([name, from]) => {
      const [a, d, m, w] = window.WAY_FIX.slides[from]; window.WAY.stage.show(a, d, m, w, 'none'); await window.WAY.stage.settled(); return window.WAY.stage.durations[name];
    }, [name, from]);
    await sleep(900);
    const t0 = Date.now();
    await page.evaluate(([to, name]) => { const [a, d, m, w] = window.WAY_FIX.slides[to]; window.WAY.stage.show(a, d, m, w, name); window.__tx = window.WAY.stage.settled(); }, [to, name]);
    for (let k = 1; k <= 4; k++) {
      const at = dur * k / 5; const wait = t0 + at - Date.now(); if (wait > 0) await sleep(wait);
      await page.screenshot({ path: path.join(OUT, `tx-${name}-${k}.png`) });
    }
    await page.evaluate(() => window.__tx);
    const took = Date.now() - t0;
    const after = await page.evaluate(to => ({ mode: document.querySelector('#stage').dataset.mode, want: window.WAY_FIX.slides[to][2], last: window.WAY.stage.debug().lastTx,
      slides: document.querySelectorAll('.now > .slide').length, fx: document.querySelector('.fx').children.length, cam: getComputedStyle(document.querySelector('.cam')).transform }), to);
    check(after.last === name && after.mode === after.want && after.slides === 1 && after.fx === 0 && (after.cam === 'none' || after.cam === 'matrix(1, 0, 0, 1, 0, 0)'),
      `transition ${name}: ends settled in ${after.want} mode`, `${took} ms (spec ${dur} ms)`);
    await sleep(700);
    await page.screenshot({ path: path.join(OUT, `tx-${name}-5.png`) });
  }

  const commit = await page.evaluate(async () => {
    const S = window.WAY.stage, F = window.WAY_FIX, t = performance.now();
    await S.show(...F.slides[1], 'seed'); const ms = performance.now() - t;
    S.counter('queued counter'); S.update({ line: 'queued line' });
    await S.settled();
    return { ms, counter: document.querySelector('.now .meta').textContent, line: document.querySelector('.now .slide').textContent.includes('queued line') };
  });
  check(commit.ms < 200 && commit.counter === 'queued counter' && commit.line, 'show() resolves at commit; counter and update reach the queued slide', `${Math.round(commit.ms)} ms`);

  // The mode rule when no transition is named, and a burst of shows (later ones skip animation).
  const rule = await page.evaluate(async () => {
    const S = window.WAY.stage, F = window.WAY_FIX, r = [];
    await SHOW(...F.slides[3], 'none');
    await SHOW('spiral', { ...F.slides[4][1], seg: 'consensus' }, 'wheel', .35, null); r.push(S.debug().lastTx);   // first reveal of a segment
    await SHOW(...F.slides[5], null); r.push(S.debug().lastTx);           // wheel → droste
    await SHOW(...F.slides[9], null); r.push(S.debug().lastTx);           // droste → droste
    await SHOW(...F.slides[11], null); r.push(S.debug().lastTx);          // droste → wheel
    const t = performance.now(); [0, 1, 2, 3].forEach(i => S.show(...F.slides[i], 'turn')); await S.settled(); r.push(Math.round(performance.now() - t));
    return r;
  });
  check(rule.slice(0, 4).join() === 'eclipse,freeze,file,thaw', 'mode rule: reveal → eclipse, wheel→droste freeze, droste→droste file, droste→wheel thaw', rule.slice(0, 4).join());
  check(rule[4] < 4000, 'a burst of four shows does not queue four animations', `${rule[4]} ms`);

  // ---------- 5 · reload keeps the history, sigils and truths ----------
  await sleep(600);
  await page.reload();
  await page.evaluate(() => window.WAY.ready);
  const re = await page.evaluate(() => ({ hist: window.WAY.stage.history().length, truths: window.WAY.stage.debug().truths.length, prophecy: window.WAY.stage.debug().prophecy }));
  check(re.hist >= 5 && re.truths >= 3 && re.prophecy === 'p9', 'host reload: the stage restores its history, truths and prophecy', JSON.stringify(re));

  const fps = await page.evaluate(async () => { const a = window.WAY.stage.debug().plasmaFrames; await new Promise(r => setTimeout(r, 1000)); return window.WAY.stage.debug().plasmaFrames - a; });
  check(fps > 10, 'plasma runs (headless, software rendering)', `${fps} fps`);
} catch (e) {
  check(false, 'shots run', e.stack || e.message);
} finally {
  check(sink.errors.length === 0, 'no page errors', sink.errors.slice(0, 5).join(' | '));
  check(sink.console.length === 0, 'no console errors', sink.console.slice(0, 5).join(' | '));
  console.log(`(${sink.missing} missing-module 404s, expected while wave 2 is incomplete)`);
  console.log(`screenshots: ${OUT}`);
  await browser.close(); broker.close(); server.close();
}
process.exit(summary() ? 0 : 1);
