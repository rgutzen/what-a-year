// test/shots.mjs — item 2f. Screenshots every stage archetype (DESIGN §4.6) and every transition
// (§4.5, four frames each) on the real host page, checks the stage's mechanics (modes, Droste
// depth, truths, the prophecy planet, the oracle thumbnail, the System dialog's title-bar states,
// the lying counter, reload), and fails on any page error or console error.
// v2 (item 5c): the progress bar (with a dropped and a replayed segment), the scoreboard, the phone
// cue, the countdown only with data.until, and the stage's own placement of ghost dialogs.
//
//   node test/shots.mjs [--out=<dir>]     default out: $TMPDIR/way-shots
//
// The host runs ?content=demo on a local aedes broker: this test is about the TV's look, not the
// relay. Missing wave-2 modules (404s) are counted, not failed, as everywhere (test/lib.mjs watch).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer, startLocalBroker, launch, until, checker, newSink, watch, sleep, openPhone } from './lib.mjs';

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
  check(await page.evaluate(() => window.WAY.stage.archetypes.length === 16 && window.WAY.stage.archetypes.includes('scoreboard') && window.WAY.stage.transitions.length === 8), '16 archetypes (incl. scoreboard) and 8 transitions registered',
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
      ['the-end', { seg: 'end', label: 'THE END', title: 'FINAL RESULTS', players, date: '31 December 2026', counter: 'slide 1 of 15 · also slide 15 of 15' }, 'wheel', .15],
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
      ['beginning', { seg: 'beginning', label: 'THE BEGINNING', title: 'THE BEGINNING', step: 2, rows: players.map((p, i) => ({ pid: p.pid, name: p.name, days: [61, 95, 120, 140, 150, 162, 170, 181, 196, 205, 214, 228, 240, 256, 12][i], date: ['1 March', '5 April', '30 April', '20 May', '30 May', '11 June', '19 June', '30 June', '15 July', '24 July', '2 August', '16 August', '28 August', '14 September', '13 January'][i] + ' 2026' })), prophecy: { pid: 'p9', name: 'Noor' }, winner: { pid: 'p13', name: 'Luca' }, counter: 'slide 15 of 15 · also slide 1 of 15' }, 'wheel', 1],
      ['scoreboard', { seg: 'year', label: 'ROUND 7', title: 'WHAT YEAR WAS THIS?', players: players.map((p, i) => { const dd = [181, 90, 61, 61, 12, 0, 0, 0, 140, 33, 270, 300, 5, 214, 63][i]; return { ...p, days: dd, date: new Date(Date.UTC(2026, 0, 1 + dd)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) }; }), moved: { p0: 60, p1: 30, p8: 14, p13: 60 }, counter: 'the year so far · also the year so far next year' }, 'wheel', .3],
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

  // ---------- 6 · v2 (item 5c): progress bar, scoreboard, phone cue, countdown, dialog placement ----------
  const SEGS = [['end', 'THE END', 'FINAL RESULTS'], ['prophecy', 'ROUND 9', 'THE PROPHECY'], ['red-asked', 'ROUND 8', 'RED'], ['year', 'ROUND 7', 'WHAT YEAR'],
    ['thennow', 'ROUND 5', 'THEN / NOW'], ['minute', 'ROUND 6', 'A MINUTE'], ['ghosts', 'ROUND 4', 'THE GHOST OF 2026'], ['red-returned', 'ROUND 8, RETURNED', 'RED'],
    ['consensus', 'ROUND 3', 'CONSENSUS REALITY'], ['year~1', 'ROUND 7, AGAIN', 'WHAT YEAR'], ['descendants', 'ROUND 2', 'THE DESCENDANTS'], ['oracle', 'ROUND 1', 'THE ORACLE'],
    ['sealed', 'ROUND −1', 'SEALED'], ['minute-again', 'ROUND 6, AGAIN', 'A MINUTE, LATER'], ['midnight', 'ROUND 0', 'MIDNIGHT'], ['beginning', 'THE BEGINNING', 'THE BEGINNING']];
  // the replay plays now (current), after a fork dropped Then/Now
  const progA = { segments: SEGS.map(([id, label, title], i) => ({ id, label, title, state: id === 'thennow' ? 'dropped' : i < 9 ? 'done' : i === 9 ? 'current' : 'next' })), at: 9 };
  // the replay is queued (state 'replay') right after the current segment
  const progB = { segments: SEGS.map(([id, label, title], i) => ({ id, label, title, state: id === 'thennow' ? 'dropped' : i < 8 ? 'done' : i === 8 ? 'current' : id === 'year~1' ? 'replay' : 'next' })), at: 8 };
  const pr = await page.evaluate(async ([A, B]) => {
    const S = window.WAY.stage, F = window.WAY_FIX, q = s => document.querySelector(s), r = {};
    await SHOW(...F.slides[3], 'none');
    S.progress(A); await new Promise(z => setTimeout(z, 1300));
    const mk = [...document.querySelectorAll('.progress .mk')], x = id => { const m = mk.find(e => e.dataset.id === id); return m ? m.getBoundingClientRect().x : NaN; };
    r.n = mk.length; r.cur = mk.filter(e => e.classList.contains('current')).map(e => e.dataset.id);
    r.done = mk.filter(e => e.classList.contains('done')).length;
    r.dropped = mk.filter(e => e.classList.contains('dropped')).map(e => e.dataset.id); r.strike = !!q('.progress .mk.dropped .strike');
    r.replay = mk.filter(e => e.classList.contains('replay')).map(e => e.dataset.id); r.loop = document.querySelectorAll('.progress .loop').length;
    r.order = x('consensus') < x('year~1') && x('year~1') < x('descendants') && x('year') < x('thennow') && x('thennow') < x('minute');
    const pb = q('.progress').getBoundingClientRect(); r.bottom = [Math.round(pb.top), Math.round(pb.bottom)];
    const box = q('.progress svg .mk.current').getBoundingClientRect(); r.curY = Math.round(box.y);
    r.opacity = +getComputedStyle(q('.progress')).opacity;
    // drawn on every slide: it survives shows of other archetypes and modes
    await SHOW(...F.slides[5], 'none'); r.onDroste = document.querySelectorAll('.progress .mk').length;
    await SHOW(...F.slides[4], 'none'); r.onSpiral = document.querySelectorAll('.progress .mk').length;
    S.progress(B); r.queued = [...document.querySelectorAll('.progress .mk.replay')].map(e => e.dataset.state);
    r.curB = [...document.querySelectorAll('.progress .mk.current')].map(e => e.dataset.id);
    return r;
  }, [progA, progB]);
  check(pr.n === 16 && pr.cur.join() === 'year~1' && pr.done === 8, 'progress: one mark per segment, the current one lit, done ones filled', `${pr.n} marks, current ${pr.cur}, ${pr.done} done`);
  check(pr.dropped.join() === 'thennow' && pr.strike, 'progress: the dropped segment is struck through');
  check(pr.replay.join() === 'year~1' && pr.loop === 1 && pr.order, 'progress: the replay is an inserted mark, tied back to its segment by a loop', JSON.stringify(pr.replay));
  check(pr.bottom[1] === 720 && pr.bottom[0] >= 675 && pr.curY >= 680 && pr.opacity > .5, 'progress: thin, at the bottom edge', `band ${pr.bottom.join('–')} px`);
  check(pr.onDroste === 16 && pr.onSpiral === 16, 'progress: drawn on every slide (wheel, droste, reveal)');
  check(pr.queued.join() === 'next replay' && pr.curB.join() === 'consensus', 'progress: a queued replay shows as an inserted, hollow teal mark', pr.queued.join());
  await page.evaluate(async A => { window.WAY.stage.progress(A); await SHOW(...window.WAY_FIX.slides[3], 'none'); }, progA);
  await sleep(1400);
  await page.screenshot({ path: path.join(OUT, 'v2-progress.png') });
  await page.screenshot({ path: path.join(OUT, 'v2-progress-zoom.png'), clip: { x: 260, y: 640, width: 760, height: 80 } });
  await page.evaluate(B => window.WAY.stage.progress(B), progB); await sleep(300);
  await page.screenshot({ path: path.join(OUT, 'v2-progress-replay-queued-zoom.png'), clip: { x: 260, y: 640, width: 760, height: 80 } });
  await page.evaluate(A => window.WAY.stage.progress(A), progA);

  // the scoreboard: the year ring with months and ticks, sigils at their days with name and date
  const sbIdx = (await page.evaluate(() => window.WAY_FIX.slides.map(x => x[0]))).indexOf('scoreboard');
  await page.evaluate(async i => { await SHOW(...window.WAY_FIX.slides[i], 'none'); }, sbIdx);
  await sleep(3200);
  const sb = await page.evaluate(() => {
    const q = s => document.querySelector(s), st = q('.way-stage').getBoundingClientRect(), k = st.width / 1280;
    const at = pid => { const b = q(`.now .sg[data-pid="${pid}"]`).getBoundingClientRect(); return [(b.x + b.width / 2 - st.x) / k, (b.y + b.height / 2 - st.y) / k]; };
    const sgs = [...document.querySelectorAll('.now .arch-scoreboard .sg')];
    const all = sgs.map(e => at(e.dataset.pid));
    return {
      months: [...document.querySelectorAll('.now .year-ring .month')].map(t => t.textContent), ticks: document.querySelectorAll('.now .year-ring line').length,
      n: sgs.length, captions: sgs.filter(e => e.querySelector('small b')?.textContent).length,
      dates: (() => { const shown = new Set(sgs.map(e => e.querySelector('small em')?.firstChild?.textContent).filter(Boolean)); return [...new Set([...document.querySelectorAll('.now .arch-scoreboard .sg')].map(e => e.dataset.pid))].every(pid => { const p = window.WAY_FIX.slides.find(x => x[0] === 'scoreboard')[1].players.find(x => x.pid === pid); return shown.has(p.date.replace(/ 2026$/, '')); }); })(),
      moved: sgs.filter(e => e.classList.contains('moved')).map(e => e.dataset.pid).sort().join(), tags: document.querySelectorAll('.now .sg.moved small .plus').length, trails: document.querySelectorAll('.now .ring-trails path').length,
      rule: q('.now .score-rule')?.textContent || '', jul: at('p0'), apr: at('p1'), jan: at('p5'), date0: q('.now .sg[data-pid="p0"] small em')?.firstChild?.textContent,
      inside: all.every(([x, y]) => x > 20 && x < 1260 && y > 40 && y < 690), moons: getComputedStyle(q('.wheelbox .moons')).opacity,
      overlap: all.some((a, i) => all.some((b, j) => j > i && Math.hypot(a[0] - b[0], a[1] - b[1]) < 40)),
    };
  });
  check(sb.months.length === 12 && sb.months[0] === 'January' && sb.months[11] === 'December' && sb.ticks >= 48, 'scoreboard: twelve month names and tick marks on the year ring', `${sb.ticks} ticks`);
  check(sb.n === 15 && sb.captions === 15 && sb.dates && sb.date0 === '1 July', 'scoreboard: every sigil with its name; every date written (once per row for players who share it)', `${sb.captions} captions`);
  check(sb.jan[1] < 200 && sb.jul[1] > 560 && sb.apr[0] > 1000 && sb.inside, 'scoreboard: the place on the circle is the day (1 Jan top, 1 Apr right, 1 Jul bottom)', `jan ${sb.jan.map(Math.round)}, apr ${sb.apr.map(Math.round)}, jul ${sb.jul.map(Math.round)}`);
  check(sb.moved === 'p0,p1,p13,p8' && sb.tags === 4 && sb.trails === 4, 'scoreboard: who moved this round is highlighted, with +days and a trail');
  check(/circle is your score/.test(sb.rule), 'scoreboard: a label says the position on the circle is the score', sb.rule);
  check(!sb.overlap, 'scoreboard: three players on 1 January and two on 2 March do not sit on each other');
  check(+sb.moons === 0, 'scoreboard: the ring\'s months replace the wheel\'s moons');
  await page.screenshot({ path: path.join(OUT, 'v2-scoreboard.png') });
  // many players on the first day: the first scoreboard of an evening of 20
  await page.evaluate(async () => {
    const F = window.WAY_FIX, more = Array.from({ length: 20 }, (_, i) => ({ ...F.players[i % 15], pid: 'q' + i, name: F.players[i % 15].name + (i >= 15 ? '2' : ''), days: i < 12 ? 0 : 14, date: i < 12 ? '1 January 2026' : '15 January 2026' }));
    window.WAY.stage.players(more);
    await SHOW('scoreboard', { seg: 'prophecy', label: 'ROUND 9', title: 'THE PROPHECY', players: more, moved: Object.fromEntries(more.slice(12).map(p => [p.pid, 14])) }, 'wheel', .2, 'none');
  });
  await sleep(3200);
  const crowd = await page.evaluate(() => { const st = document.querySelector('.way-stage').getBoundingClientRect(); const c = [...document.querySelectorAll('.now .sg')].map(e => { const b = e.getBoundingClientRect(); return [b.x - st.x + b.width / 2, b.y - st.y + b.height / 2]; }); return { n: c.length, close: c.filter((a, i) => c.some((b, j) => j > i && Math.hypot(a[0] - b[0], a[1] - b[1]) < 40)).length }; });
  check(crowd.n === 20 && crowd.close === 0, 'scoreboard: 20 players, 12 still on 1 January, all visible apart', `${crowd.close} too close`);
  await page.screenshot({ path: path.join(OUT, 'v2-scoreboard-crowd.png') });
  for (const name of ['the-end', 'beginning']) {
    const i = await page.evaluate(n => window.WAY_FIX.slides.findIndex(x => x[0] === n), name);
    await page.evaluate(async i => { await SHOW(...window.WAY_FIX.slides[i], 'none'); }, i);
    const months = await page.evaluate(() => [...document.querySelectorAll('.now .year-ring .month')].map(t => t.textContent).join());
    check(months === sb.months.join(), `${name}: the same month labels as the scoreboard`);
    await sleep(2400);
    await page.screenshot({ path: path.join(OUT, `v2-${name}-ring.png`) });
  }

  // the phone cue (data.onPhone) and the countdown only with data.until
  const cueR = await page.evaluate(async () => {
    const S = window.WAY.stage, F = window.WAY_FIX, q = s => document.querySelector(s), r = {};
    const base = { ...F.slides[3][1] }; delete base.until;
    await SHOW('question', { ...base, onPhone: true, prompt: 'How many people in this room are wearing red underwear?' }, 'wheel', .3, 'none');
    const vis = () => { const e = q('.onphone'); return e.classList.contains('on') && getComputedStyle(e).display !== 'none' ? e.textContent : ''; };
    r.t1 = vis(); r.glyph = !!q('.onphone .phone-glyph'); r.timer1 = !!q('.now .orbit-timer');
    const c = q('.onphone').getBoundingClientRect(), row = [...document.querySelectorAll('.now .sg')].map(e => e.getBoundingClientRect().bottom), k = q('.way-stage').getBoundingClientRect().width / 1280;
    r.clear = row.every(b => b <= c.top + 1) && c.bottom <= q('.progress').getBoundingClientRect().top + 30 * k;
    r.size = Math.round(parseFloat(getComputedStyle(q('.onphone')).fontSize));
    S.update({ onPhone: 'tap your answer on the phone' }); r.t2 = vis();
    S.update({ onPhone: null }); r.t3 = vis();
    await SHOW(...F.slides[3], 'none'); r.t4 = vis(); r.timer4 = !!q('.now .orbit-timer');
    await SHOW('question', { ...base, prompt: 'Close your eyes. Tap START, then STOP after one minute.' }, 'wheel', .4, 'none'); r.timer5 = !!q('.now .orbit-timer'); r.t5 = vis();
    return r;
  });
  check(cueR.t1 === 'answer on your phone' && cueR.glyph && cueR.size >= 24, 'phone cue: a phone glyph and "answer on your phone" when data.onPhone is true', `${cueR.size} px`);
  check(cueR.clear, 'phone cue: sits between the answered sigils and the progress bar');
  check(cueR.t2 === 'tap your answer on the phone' && cueR.t3 === '' && cueR.t4 === '', 'phone cue: the given string; gone when onPhone is cleared or absent');
  check(!cueR.timer1 && cueR.timer4 && !cueR.timer5, 'question: a countdown only when data.until is set (the minute round passes none)');
  await page.evaluate(async () => { const F = window.WAY_FIX, b = { ...F.slides[3][1] }; delete b.until; await SHOW('question', { ...b, onPhone: true, prompt: 'How many people in this room are wearing red underwear?' }, 'wheel', .3, 'none'); });
  await sleep(1500);
  await page.screenshot({ path: path.join(OUT, 'v2-phone-cue.png') });
  await page.evaluate(async () => { const S = window.WAY.stage; await SHOW(...window.WAY_FIX.slides[4], 'none'); S.update({ onPhone: true, votePrompt: 'Which year next?' }); });
  await sleep(1500);
  const vp = await page.evaluate(() => { const e = document.querySelector('.onphone'), st = document.querySelector('.way-stage').getBoundingClientRect(), b = e.getBoundingClientRect(), k = st.width / 1280; return { text: e.textContent, top: e.classList.contains('top'), y1: (b.bottom - st.top) / k }; });
  check(vp.text === 'Which year next?vote on your phone', 'phone cue: a reveal\'s next-item vote shows its prompt in the cue', vp.text);
  check(vp.top && vp.y1 < 140, 'phone cue: on a spiral reveal it moves to the top, off the reveal line', `bottom at ${Math.round(vp.y1)} px`);
  await page.screenshot({ path: path.join(OUT, 'v2-phone-cue-vote.png') });

  // dialog placement: "System" stays top right and stacks; the ghost moves around, away from the text
  const dp = await page.evaluate(async () => {
    const S = window.WAY.stage, F = window.WAY_FIX, r = {};
    const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    S.closeDialogs(); await new Promise(z => setTimeout(z, 400));
    await SHOW(...F.slides[3], 'none');
    S.dialogTitle = 'System';
    const s1 = S.dialog({ text: 'Continue reading time in one direction?', buttons: ['Continue', 'Both directions'] });
    const s2 = S.dialog({ text: 'Reality updated. 1 truth changed.', buttons: ['OK', 'Undo 2026'] });
    r.sys = [s1.where, s2.where]; r.sysHit = hit(s1._box, s2._box); r.sysRight = s1._box.x + s1._box.w;
    s1.close(); s2.close(); await new Promise(z => setTimeout(z, 400));
    S.dialogTitle = 'ghost of 2026';
    const slides = [[3, .3, 'k1'], [8, .6, 'k2'], [4, .95, 'k3']], hs = [];
    r.each = [];
    for (const [i, w, seed] of slides) {
      const [a, d, m] = F.slides[i];
      await SHOW(a, { ...d, counter: d.counter }, m, w, 'none');
      await new Promise(z => setTimeout(z, 200));
      const h = S.dialog({ text: ['I moved the question. You did not notice.', 'Reality updated. 1 truth changed.', 'That one was too easy. Shall we do it again?'][hs.length], buttons: ['OK', 'Undo 2026'], seed });
      hs.push(h);
      const av = S.debug().avoid.filter(t => !t.soft);
      r.each.push({ slot: h.where.slot, tilt: h.tilt, w, title: h.spec.title, state: h.state(), clear: !av.some(t => hit(h._box, t)), box: h._box, hits: [h._box, ...av.filter(t => hit(h._box, t))] });
      window.__shot = (window.__shot || 0) + 1;
      await new Promise(z => setTimeout(z, 900));
      await window.__snap?.(hs.length);
    }
    r.slots = [...new Set(r.each.map(e => e.slot))].length;
    r.together = hs.every((a, i) => hs.every((b, j) => j <= i || !hit(a._box, b._box)));
    r.stillClear = !S.debug().avoid.filter(t => !t.soft).some(t => hs.some(h => hit(h._box, t)));
    window.__ghostDlgs = hs;
    return r;
  });
  check(dp.sys[0].slot === 'top-right' && dp.sysRight === 1220 && !dp.sysHit, 'dialog: "System" stays in the top-right corner; a second one stacks below, not over it', JSON.stringify(dp.sys.map(x => [x.slot, x.y])));
  check(dp.each.every(e => e.title === 'ghost of 2026' && e.state === 'ghost'), 'dialog: the title "ghost of 2026" is the ghost state');
  check(dp.each.every(e => e.clear), 'dialog: each ghost dialog avoids the slide\'s main text, the label, the counter and the bar', dp.each.map(e => `${e.slot} ${e.clear ? '' : JSON.stringify(e.hits)}`).join(', '));
  check(dp.slots >= 2, 'dialog: ghost dialogs appear in varied places', dp.each.map(e => e.slot).join(', '));
  check(dp.each.every(e => Math.abs(e.tilt) >= 1.5 + 5.5 * e.w - 1e-6 && Math.abs(e.tilt) <= 2.3 + 5.5 * e.w + 1e-6) && Math.abs(dp.each[2].tilt) > Math.abs(dp.each[0].tilt),
    'dialog: the ghost\'s tilt grows with w (seeded per dialog)', dp.each.map(e => `w ${e.w}: ${e.tilt.toFixed(1)}°`).join(', '));
  check(dp.together && dp.stillClear, 'dialog: three persistent ghost dialogs stack without covering each other or the text');
  await page.screenshot({ path: path.join(OUT, 'v2-dialogs-three.png') });
  // the same seed gives the same place; a new slide with text under a dialog moves it
  const dm = await page.evaluate(async () => {
    const S = window.WAY.stage, F = window.WAY_FIX, hs = window.__ghostDlgs, hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    // 5d caps the open TV-only ghost dialogs at two; the taller Win95 windows (6a) need that room on a round card
    hs[2].close(); await new Promise(z => setTimeout(z, 400));
    await SHOW(...F.slides[2], 'none'); await new Promise(z => setTimeout(z, 1200));   // a round card: its title in the middle
    const clear = !S.debug().avoid.filter(t => !t.soft).some(t => hs.some(h => !h.closed && hit(h._box, t)));
    const op = hs.filter(h => !h.closed);
    const apart = op.every((a, i) => op.every((b, j) => j <= i || !hit(a._box, b._box)));
    const why = JSON.stringify({ boxes: hs.map(h => h._box), hard: S.debug().avoid.filter(t => !t.soft) });
    // a crowded slide (three museum labels across the middle): the text stays uncovered; windows may overlap, title bars visible
    await SHOW(...F.slides[9], 'none'); await new Promise(z => setTimeout(z, 1200));
    const crowdClear = !S.debug().avoid.filter(t => !t.soft).some(t => hs.some(h => !h.closed && hit(h._box, t)));
    const bars = op.every((a, i) => op.every((b, j) => j <= i || !hit(a._box, b._box) || Math.abs(a._box.y - b._box.y) >= 44));
    return { clear, apart, crowdClear, bars, why };
  });
  await sleep(600);
  await page.screenshot({ path: path.join(OUT, 'v2-dialogs-after-crowded.png') });
  dm.centred = await page.evaluate(async () => {
    const S = window.WAY.stage; S.closeDialogs(); await new Promise(z => setTimeout(z, 400));
    const c = S.dialog({ text: 'center piece', buttons: ['Yes'], place: 'center' }); const ok = c.where.slot === 'center' && c.el.style.left === '50%';
    c.close(); return ok;
  });
  check(dm.clear && dm.apart, 'dialog: after the next slide the two open dialogs (the 5d cap) move off its text and still avoid each other', dm.clear && dm.apart ? '' : `clear ${dm.clear} apart ${dm.apart} ${dm.why}`);
  check(dm.crowdClear && dm.bars, 'dialog: on a crowded slide the text stays uncovered; overlapping windows keep their title bars visible');
  check(dm.centred, "dialog: place 'center' stays centred (set pieces)");
  // three single ghost placements, one screenshot each
  for (const [k, i, w, seed] of [[1, 3, .3, 'k1'], [2, 8, .6, 'k2'], [3, 4, .95, 'k3']]) {
    await page.evaluate(async ([i, w, seed, k]) => {
      const S = window.WAY.stage, [a, d, m] = window.WAY_FIX.slides[i];
      S.closeDialogs(); await new Promise(z => setTimeout(z, 400));
      await SHOW(a, d, m, w, 'none'); await new Promise(z => setTimeout(z, 200));
      S.dialog({ text: ['I moved the question. You did not notice.', 'Reality updated. 1 truth changed.', 'That one was too easy. Shall we do it again?'][k - 1], buttons: ['OK', 'Undo 2026'], seed });
    }, [i, w, seed, k]);
    await sleep(1600);
    await page.screenshot({ path: path.join(OUT, `v2-dialog-ghost-${k}.png`) });
  }
  await page.evaluate(() => window.WAY.stage.closeDialogs());

  // ---------- 7 · 6a: Windows 95 dialogs (TV and phone), every answer on the spiral ----------
  const W95 = [['System', 'File not found: 2026.', ['OK', 'Retry'], 'system', 'rgb(0, 0, 128)', 'error'],
    ['ghost of 2026', 'That one was too easy. Shall we do it again?', ['Again', 'Let it go'], 'ghost', 'rgb(126, 36, 25)', 'warn'],
    ['ghost of 2026 (not responding)', '2026 has stopped responding.', ['Wait', 'Let it go'], 'hung', 'rgb(128, 128, 128)', 'error']];
  const tv95 = await page.evaluate(async W => {
    const S = window.WAY.stage; S.closeDialogs(); await new Promise(z => setTimeout(z, 400));
    await SHOW('round-card', { seg: 'ghosts', label: 'ROUND 4', title: 'THE GHOST OF 2026' }, 'wheel', .5, 'none');
    const places = [{ top: 70, left: 50 }, { top: 330, left: 70 }, { top: 120, right: 50 }];
    return W.map(([title, text, buttons], i) => {
      const h = S.dialog({ title, text, buttons, place: places[i], seconds: i === 1 ? 30 : 0 }), el = h.el, cs = (x, p) => getComputedStyle(x, p);
      const b0 = el.querySelector('.row button'), ico = el.querySelector('.lines .ico');
      return { state: el.dataset.state, icon: el.dataset.icon, face: cs(el).backgroundColor, bar: cs(el.querySelector('.bar')).backgroundColor, titleColor: cs(el.querySelector('.bar')).color,
        bevel: /inset/.test(cs(el).boxShadow), close: cs(el.querySelector('.bar i'), '::before').content, icoImg: /svg/.test(cs(ico).backgroundImage), icoW: ico.getBoundingClientRect().width,
        dotted: cs(b0).outlineStyle, font: cs(el).fontFamily, size: parseFloat(cs(el.querySelector('.txt')).fontSize), title: el.querySelector('.bar span').textContent };
    });
  }, W95);
  await sleep(900);
  await page.screenshot({ path: path.join(OUT, 'v2-w95-tv.png') });
  check(tv95.every((r, i) => r.state === W95[i][3] && r.bar === W95[i][4] && r.title === W95[i][0]), 'Win95 TV: title bars navy (System), red earth (ghost), inactive grey (not responding)', tv95.map(r => `${r.state} ${r.bar}`).join(' · '));
  check(tv95.every(r => r.face === 'rgb(192, 192, 192)' && r.bevel && r.close.includes('×') && r.dotted === 'dotted'), 'Win95 TV: grey #c0c0c0 face, bevels, a [×] box, the first button with a dotted focus rectangle', JSON.stringify(tv95.map(r => [r.face, r.bevel, r.close, r.dotted])));
  check(tv95.every((r, i) => r.icoImg && r.icoW > 30 && r.icon === W95[i][5]) && /Tahoma/.test(tv95[0].font) && tv95[0].size >= 20, 'Win95 TV: an icon left of the text (by keyword), Tahoma-first sans at sofa size', tv95.map(r => r.icon).join(', ') + ` · ${tv95[0].size} px`);
  await page.evaluate(() => window.WAY.stage.closeDialogs());

  // the same three on a phone: the built-in dialog of play.js, as an overlay
  const phone = await openPhone(browser, await page.evaluate(() => window.WAY.playerUrl()), { name: 'phone', sink });
  await phone.page.evaluate(() => window.WAY.join('Mara'));
  await until(() => phone.page.evaluate(() => window.WAY.joined()), { label: 'phone joined' });
  const pid = await phone.page.evaluate(() => window.WAY.pid);
  for (let i = 0; i < W95.length; i++) {
    const [title, text, buttons, state, bar] = W95[i];
    const iid = await page.evaluate(([title, text, buttons, pid]) => window.WAY.api.ctx().ask('dialog', { title, text, buttons }, { to: [pid], overlay: true, owner: 'test' }), [title, text, buttons, pid]);
    await until(() => phone.page.locator('#overlay .dialog').isVisible(), { label: 'phone dialog ' + state });
    await sleep(900);
    const r = await phone.page.evaluate(() => { const d = document.querySelector('#overlay .dialog'), cs = (x, p) => getComputedStyle(x, p); return { state: d.dataset.state, face: cs(d).backgroundColor, bar: cs(d.querySelector(':scope > b')).backgroundColor,
      x: cs(d.querySelector(':scope > b'), '::after').content, icon: /svg/.test(cs(d.querySelector(':scope > p'), '::before').backgroundImage), dotted: cs(d.querySelector('.buttons button')).outlineStyle }; });
    check(r.state === state && r.bar === bar && r.face === 'rgb(192, 192, 192)' && r.x.includes('×') && r.icon && r.dotted === 'dotted', `Win95 phone: the ${state} dialog (bar, face, [×], icon, focus rectangle)`, JSON.stringify(r));
    await phone.page.screenshot({ path: path.join(OUT, `v2-w95-phone-${state}.png`) });
    await phone.page.locator('#overlay .dialog button').nth(0).click();
    await until(() => page.evaluate(([id, p]) => !!window.WAY.state().answers[id]?.[p], [iid, pid]), { label: 'phone tap ' + state });
  }
  await phone.close();

  // the spiral: 15 answers, duplicates, a BCE year and two "never"
  const sp = await page.evaluate(async () => {
    const vals = [1582, 1582, 1582, 1600, 1500, -46, -46, 1066, 1700, 1789, 1450, 1610, 1580, null, null];
    await SHOW('spiral', { seg: 'year', label: 'ROUND 7', title: 'WHAT YEAR WAS THIS?', answer: 1582, answerLabel: '1582', guesses: vals.map((v, i) => v == null ? { pid: 'p' + i, never: true } : { pid: 'p' + i, value: v }),
      closest: [{ pid: 'p0', name: 'Leni', value: 1582, days: 60 }, { pid: 'p1', name: 'Robin', value: 1582, days: 60 }, { pid: 'p12', name: 'Noor', value: 1580, days: 14 }],
      line: 'For ten days nobody was born, nobody died, and nothing happened. Very restful.', counter: 'written in 2026 about 1582' }, 'wheel', .35, 'none');
    await new Promise(z => setTimeout(z, 3200));
    const R = e => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const labels = [...document.querySelectorAll('.now .spiral .guess-label')], ans = document.querySelector('.now .spiral .ans, .now .spiral g[style]');
    const block = [ans, document.querySelector('.now .closest'), document.querySelector('.now .center.bottom .kicker'), document.querySelector('.now .label')].filter(Boolean).map(R);
    return { texts: labels.map(l => l.textContent), clear: labels.every(l => block.every(b => !hit(R(l), b))), apart: labels.every((a, i) => labels.every((b, j) => j <= i || !hit(R(a), R(b)))),
      opacity: +getComputedStyle(labels[0]).opacity, never: document.querySelector('.now .closest .never')?.textContent, size: parseFloat(getComputedStyle(labels[0]).fontSize) };
  });
  check(sp.texts.includes('46 BCE ×2') && sp.texts.includes('1066') && sp.texts.length >= 10, 'spiral: every answer as a faint label, duplicates merged, BCE written out', sp.texts.join(', '));
  check(sp.clear && sp.apart, 'spiral: no label covers the answer, the closest list, the line, the label or another label');
  check(sp.opacity < .7 && sp.size >= 16 && sp.never === 'never ×2', 'spiral: labels are background (faint, sofa-sized); "never ×2" listed once', `opacity ${sp.opacity}, ${sp.size} px`);
  await page.screenshot({ path: path.join(OUT, 'v2-spiral-all-answers.png') });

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
