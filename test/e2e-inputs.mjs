// test/e2e-inputs.mjs — item 2b. Every phone input component, submitted once from a headless
// phone through its real UI (taps, typing, drawing with the pointer), and checked on the host.
// The host opens each input itself through the round ctx (window.WAY.api.ctx().ask), addressed
// to one phone, so no round module is needed. owner 'test' keeps the host from routing the answer
// to a round's onItem: in the lobby there is no round (host.js reads tl.def.kind, and tl.def is null).
//
//   node test/e2e-inputs.mjs [--local | --brokers=… | --public] [--shots=<dir>]
//
// --shots writes one phone screenshot per component (390×780) for the design review.

import fs from 'node:fs';
import path from 'node:path';
import { startServer, relayFor, launch, openHost, openPhone, until, checker, newSink, sleep } from './lib.mjs';

const { check, summary } = checker();
const shotsDir = process.argv.find(a => a.startsWith('--shots='))?.slice(8) || null;
if (shotsDir) fs.mkdirSync(shotsDir, { recursive: true });

const sink = newSink();
const srv = await startServer();
const browser = await launch();
const relay = await relayFor(browser, srv.url);
console.log('brokers:', relay.brokers.join(', '), '·', relay.note);

let host, A, B, C;
try {
  host = await openHost(browser, srv.url, { brokers: relay.brokers, sink });
  const H = (fn, arg) => host.page.evaluate(fn, arg);
  await until(() => H(() => window.WAY.transport.status().some(b => b.connected)), { label: 'host connected' });
  const playerUrl = await H(() => window.WAY.playerUrl());
  [A, B, C] = await Promise.all(['A', 'B', 'C'].map(n => openPhone(browser, playerUrl, { name: 'phone' + n, sink })));
  const pa = A.page;
  const shot = async (name, page = pa) => { if (shotsDir) { await sleep(700); } if (shotsDir) await page.screenshot({ path: path.join(shotsDir, name + '.png') }); };
  const pid = p => p.page.evaluate(() => window.WAY.pid);
  const [pidA, pidB, pidC] = await Promise.all([A, B, C].map(pid));

  // ---------- join: name, then the sigil pad ----------
  await until(() => pa.evaluate(() => window.WAY.current()?.kind === 'join'), { label: 'A join screen' });
  await until(() => pa.locator('[data-join-name]').isVisible(), { label: 'A name field' });
  await shot('01-join-name');
  check(await pa.locator('[data-join-next]').isDisabled(), 'join: "next" waits for a name');
  await pa.locator('[data-join-name]').fill('Mara');
  await pa.locator('[data-join-next]').click();
  await until(() => pa.locator('[data-join-pad]').isVisible(), { label: 'A pad' });
  const box = await pa.locator('[data-join-pad]').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2, R = box.width * 0.22;
  // a wobbly loop, a shaky zigzag and a tick, like the mockup check (DESIGN §4.2)
  const stroke = async pts => { await pa.mouse.move(...pts[0]); await pa.mouse.down(); for (const p of pts.slice(1)) await pa.mouse.move(...p, { steps: 2 }); await pa.mouse.up(); };
  await stroke([...Array(41)].map((_, i) => { const a = i / 40 * Math.PI * 2; return [cx + Math.cos(a) * R + Math.sin(i) * 2, cy - R * .4 + Math.sin(a) * R]; }));
  await stroke([...Array(13)].map((_, i) => [cx - R * 1.4 + i * R * .23, cy + R * .9 + (i % 2 ? -R * .35 : 0) + (i % 3)]));
  await stroke([[cx + R * .1, cy - R * 1.8], [cx - R * .05, cy - R * 1.2]]);
  await pa.locator('.ink').nth(3).click();
  await sleep(1600);                                              // the figure gathers into the ring
  await shot('02-join-sigil');
  const live = await pa.locator('.pad-live polyline, .pad-live circle').count();
  check(live >= 3, 'join: the drawing morphs live into sigil shapes', `${live} svg shapes`);
  await pa.locator('[data-join-done]').click();
  await shot('03-join-sent');
  await until(() => H(p => window.WAY.state().players[p]?.name === 'Mara', pidA), { label: 'A joined on host' });
  const sigA = await H(p => window.WAY.state().players[p].sigil, pidA);
  const sigBytes = JSON.stringify(sigA || {}).length;
  check(sigA && sigA.name === 'Mara' && sigA.shapes.length >= 2 && sigA.shapes.some(s => s.t === 'circle') && sigA.ink === '#2de2c4',
    'join: name and drawn sigil arrive; the loop became a circle; the chosen ink is kept', `${sigA?.shapes.length} shapes, ${sigBytes} bytes`);
  check(sigBytes < 2500, 'join: the sigil stays one small message', `${sigBytes} bytes`);

  // B skips drawing: the year draws it (a generated sigil). C joins through the test hook.
  await until(() => B.page.locator('[data-join-name]').isVisible(), { label: 'B name field' });
  await B.page.locator('[data-join-name]').fill('Jonas');
  await B.page.locator('[data-join-name]').press('Enter');
  await B.page.locator('[data-join-skip]').click();
  await until(() => C.page.evaluate(() => window.WAY.current()?.kind === 'join'), { label: 'C join screen' });
  await C.page.evaluate(() => window.WAY.join('Leni'));
  await until(() => H(() => Object.keys(window.WAY.state().players).length === 3), { label: '3 players' });
  const sigB = await H(p => window.WAY.state().players[p].sigil, pidB);
  check(sigB && sigB.name === 'Jonas' && sigB.shapes.length > 0, 'join: "let the year draw it" sends a generated sigil', `${sigB?.shapes.length} shapes`);
  await until(() => pa.evaluate(() => window.WAY.joined() && window.WAY.pub().players.length === 3), { label: 'A sees 3 players' });

  // ---------- the inputs: the host opens one for phone A; A answers through the UI ----------
  const open = (kind, spec, opts = {}) => H(([kind, spec, opts]) => window.WAY.api.ctx().ask(kind, spec, opts), [kind, spec, { to: [pidA], owner: 'test', ...opts }]);
  const shown = iid => until(() => pa.evaluate(id => window.WAY.current()?.id === id && !!document.querySelector('#main .inp'), iid), { label: 'phone shows ' + iid });
  const got = iid => until(() => H(([id, p]) => window.WAY.state().answers[id]?.[p] && window.WAY.state().answers[id][p].value, [iid, pidA]), { label: 'answer to ' + iid });
  const close = iid => H(id => window.WAY.api.ctx().close(id), iid);
  const voice = () => pa.locator('#main .inp-voice').first().textContent();
  const run = async (label, kind, spec, act, ok, opts) => {
    const iid = await open(kind, spec, opts);
    await shown(iid);
    let v;
    try {
      await act(iid);
      v = await got(iid);
      check(ok(v), `${kind}: ${label}`, JSON.stringify(v).slice(0, 120));
    } catch (e) { check(false, `${kind}: ${label}`, e.message.split('\n')[0]); }
    await close(iid);
    return v;
  };

  await run('BCE year through the keypad → historians\' numbering', 'number',
    { prompt: 'What year?', era: true, never: false, voice: { input: 'type a year. any year. they all exist.', bce: 'before the counting started', never: 'never' } },
    async () => {
      check((await voice()) === 'type a year. any year. they all exist.', 'number: shows the voice line from spec.voice');
      await pa.locator('[data-number]').fill('0');
      check(await pa.locator('[data-send]').isDisabled(), 'number: year 0 is refused (no year 0)');
      await pa.locator('[data-number]').fill('46');
      await pa.locator('[data-era=bce]').click();
      await shot('04-number-era');
      await pa.locator('[data-send]').click();
    }, v => v.n === -46);
  await run('"never" sends {never: true}', 'number',
    { prompt: 'When will a machine win this quiz?', era: true, never: true, voice: { input: 'type a year. any year. they all exist.', bce: 'before the counting started', never: 'never' } },
    async () => { await shot('05-number-never'); await pa.locator('[data-never]').click(); }, v => v.never === true);
  await run('count with − / + inside 0…players', 'number',
    { prompt: 'How many of the people playing are wearing red underwear?', min: 0, max: 'players' },
    async () => {
      for (let i = 0; i < 6; i++) await pa.locator('.num-step[data-step="1"]').click();   // 0,1,2,3,3,3: capped at 3 players
      await shot('06-number-count');
      await pa.locator('[data-send]').click();
    }, v => v.n === 3);
  await run('one tap on "no"', 'yesno',
    { prompt: 'Are you wearing red underwear right now? Nobody will see your answer.', voice: 'nobody will see this. you will know.' },
    async () => { await shot('07-yesno'); await pa.locator('[data-yes="0"]').click(); }, v => v.yes === false);
  await run('one line, Enter sends', 'text',
    { prompt: 'What do they find most absurd about how we lived?', max: 80, voice: 'they are reading this in school. be honest.' },
    async () => {
      await pa.locator('#main input[name=text]').fill('We heated whole rooms to warm one person.');
      await shot('08-text');
      await pa.locator('#main input[name=text]').press('Enter');
    }, v => v.text === 'We heated whole rooms to warm one person.');
  await run('two fields on two screens, "Only for me" on', 'longtext',
    { private: { label: 'Only for me' }, voice: { then: 'write about someone who no longer exists. you knew them well.', now: 'and about someone who didn\'t exist yet.' },
      fields: [{ key: 'then', prompt: 'On the 1st of January 2026, it was true that I …', hint: 'something that is no longer true', max: 200 },
        { key: 'now', prompt: 'Now it is true that I …', hint: 'something that wasn\'t true back then', max: 200 }] },
    async () => {
      check((await voice()).startsWith('write about someone'), 'longtext: the first field has its own voice');
      await pa.locator('[data-field=then]').fill('lived in Leipzig');
      await shot('09-longtext-then');
      await pa.locator('[data-next]').click();
      check((await voice()).startsWith('and about someone'), 'longtext: the second field has its own voice');
      await pa.locator('[data-field=now]').fill('live by the sea');
      await pa.locator('.toggle').click();
      await shot('10-longtext-now');
      await pa.locator('[data-send]').click();
    }, v => v.fields.then === 'lived in Leipzig' && v.fields.now === 'live by the sea' && v.private === true);
  await run('prediction + confidence slider', 'longtext',
    { voice: { prediction: 'write it as if you already know. you will.', confidence: 'how sure? the future is listening.' },
      fields: [{ key: 'prediction', prompt: 'One prediction for 2027, about you, this group or the world. Make it checkable.', max: 280 },
        { key: 'confidence', type: 'number', prompt: 'How sure are you? (0–100 %)', min: 0, max: 100 }] },
    async () => {
      await pa.locator('[data-field=prediction]').fill('Leni will run a marathon.');
      await pa.locator('[data-next]').click();
      await pa.locator('[data-field=confidence]').fill('70');
      await shot('11-longtext-confidence');
      await pa.locator('[data-send]').click();
    }, v => v.fields.prediction === 'Leni will run a marathon.' && v.fields.confidence === 70 && !('private' in v));
  await run('one tap on an option', 'choice',
    { prompt: 'How long was 2026?', options: ['shorter than 2025', 'exactly as long', 'longer', "it isn't over", 'it never really started'],
      free: { prompt: 'Or say what is true: …', max: 40 }, voice: { input: 'vote with the others, or be wrong alone.', free: 'or say what is true. if enough of you say it, it is.' } },
    async () => { await shot('12-choice'); await pa.locator('[data-option="3"]').click(); }, v => v.option === 3 && v.free === null);
  await run('free text only (C17)', 'choice',
    { prompt: 'Close your eyes and picture rain. What colour is it?', options: [], free: { prompt: 'Or say what is true: …', max: 40 },
      voice: { input: 'vote with the others, or be wrong alone.', free: 'or say what is true. if enough of you say it, it is.' } },
    async () => {
      check((await voice()).startsWith('or say what is true'), 'choice: free-only shows the free-text voice');
      await pa.locator('#main input[name=free]').fill('grey');
      await shot('13-choice-free');
      await pa.locator('[data-send-free]').click();
    }, v => v.option === null && v.free === 'grey');
  await run('strokes in two pigments → a small image', 'draw',
    { prompt: 'Draw the ghost of your 2026: what haunted you, followed you, or kept you company.', voice: 'draw what followed you this year. it is probably standing behind you.' },
    async () => {
      const b = await pa.locator('[data-draw-canvas]').boundingBox();
      const X = x => b.x + b.width * x, Y = y => b.y + b.height * y;
      await pa.mouse.move(X(.3), Y(.8)); await pa.mouse.down();
      for (let i = 0; i <= 30; i++) { const a = Math.PI * (1 + i / 30); await pa.mouse.move(X(.5 + Math.cos(a) * .2), Y(.45 + Math.sin(a) * .25)); }
      await pa.mouse.move(X(.7), Y(.8)); await pa.mouse.up();
      await pa.locator('.ink').nth(4).click();
      for (const ex of [.42, .58]) { await pa.mouse.move(X(ex), Y(.4)); await pa.mouse.down(); await pa.mouse.move(X(ex + .01), Y(.44), { steps: 3 }); await pa.mouse.up(); }
      await shot('14-draw');
      await pa.locator('[data-send]').click();
    }, v => /^data:image\/(webp|jpeg);base64,/.test(v.img) && v.img.length < 150 * 1024 * 4 / 3 && v.img.length > 1000);
  await run('a vote over names takes select + confirm', 'vote-players',
    { prompt: 'Who will win tonight?', self: true, voice: 'pick who wins. they have already won, in some direction.' },
    async () => {
      const n = await pa.locator('.tile').count();
      check(n === 3, 'vote-players: self included (self: true)', `${n} names`);
      await pa.locator(`.tile[data-key="${pidB}"]`).click();
      await shot('15-vote-players');
      await pa.locator('[data-send]').click();
    }, v => v.pid === pidB);
  await run('entries as text, own entry left out via per', 'vote-entries',
    { prompt: 'Which one is the most absurd?', entries: [{ id: 'e1', text: 'We heated whole rooms to warm one person.' }, { id: 'e2', text: 'People paid to walk on treadmills indoors.' }, { id: 'e3', text: 'We asked machines what to think.' }], voice: 'pick the one they\'ll put in the textbook.' },
    async () => {
      const n = await pa.locator('.tile').count();
      check(n === 2, 'vote-entries: the per-player spec hides the own entry', `${n} entries`);
      await pa.locator('.tile[data-key="e3"]').click();
      await shot('16-vote-entries');
      await pa.locator('[data-send]').click();
    }, v => v.entry === 'e3', { per: { [pidA]: { entries: [{ id: 'e2', text: 'People paid to walk on treadmills indoors.' }, { id: 'e3', text: 'We asked machines what to think.' }] } } });
  await run('one tap on the second of three', 'group-choice',
    { prompt: 'What comes next?', options: [{ id: 'P2', title: 'The ten days that never happened' }, { id: 'S1', title: 'A year that is scheduled' }, { id: 'U2', title: 'A machine wins' }] },
    async () => { await shot('17-group-choice'); await pa.locator('[data-option="S1"]').click(); }, v => v.option === 'S1');
  await run('three ghosts, one per screen, "no idea" leaves a gap', 'guess-author',
    { prompt: 'Who drew ghost [n]?', voice: 'you know who drew this. you knew before they drew it.' },
    async () => {
      check((await pa.locator('#main .inp-prompt').textContent()) === 'Who drew ghost 4?', 'guess-author: [n] is filled');
      const own = await pa.locator(`.tile[data-pid="${pidA}"]`).count();
      check(own === 0, 'guess-author: the own name is not offered');
      await shot('18-guess-author');
      await pa.locator(`.tile[data-pid="${pidB}"]`).click();
      await until(() => pa.locator('#main .inp-prompt').textContent().then(t => t === 'Who drew ghost 7?'), { label: 'ghost 7' });
      await pa.locator(`.tile[data-pid="${pidC}"]`).click();
      await until(() => pa.locator('#main .inp-prompt').textContent().then(t => t === 'Who drew ghost 9?'), { label: 'ghost 9' });
      await pa.locator('[data-pass]').click();
    }, v => v.guesses['4'] === pidB && v.guesses['7'] === pidC && !('9' in v.guesses),
    { per: { [pidA]: { items: [{ n: 4 }, { n: 7 }, { n: 9 }] } } });
  await run('START → STOP measured on the phone', 'timed-tap',
    { prompt: 'close your eyes. the minute starts when you do.', start: 'START', stop: 'STOP',
      voice: { before: 'close your eyes. the minute starts when you do.', after: 'received. your minute lasted [x] seconds. it was also exactly one minute.' } },
    async () => {
      await shot('19-timed-tap');
      await pa.locator('[data-tap]').click();
      await sleep(1500);
      check((await pa.locator('[data-tap]').textContent()) === 'STOP', 'timed-tap: START turns into STOP');
      await shot('20-timed-tap-running');
      await pa.locator('[data-tap]').click();
      await until(() => pa.locator('.inp-after').isVisible(), { label: 'after line' });
      const t = await pa.locator('.inp-after').textContent();
      check(/lasted \d+\.\d seconds/.test(t), 'timed-tap: the after-line names the measured seconds', t);
      await shot('21-timed-tap-after');
    }, v => v.ms >= 1400 && v.ms < 4000);
  await run('a question with its note', 'ask',
    { prompt: 'Ask the year one question. Anything you want to know.', max: 140, note: 'It may be read aloud, without your name.', voice: 'ask. the answer is already on its way.' },
    async () => {
      check((await pa.locator('#main .field-hint').textContent()).startsWith('It may be read aloud'), 'ask: the note shows under the field');
      await pa.locator('#main textarea').fill('Will I finally learn to swim?');
      await shot('22-ask');
      await pa.locator('[data-send]').click();
    }, v => v.text === 'Will I finally learn to swim?');
  const midSpec = { prompt: 'A message for midnight.', voice: { writing: 'write to midnight. to yourself, or to all of us.', after: 'sealed. it will find you at 00:00.' },
    keep: { label: 'Keep it for me', note: 'It stays on this phone. Nobody else will read it.' },
    share: { label: 'Share it with everyone at midnight', note: 'At 00:00 it appears on every phone, with your sigil and without your name.' } };
  await run('"Keep it for me": the text stays on the phone', 'midnight', midSpec,
    async () => {
      await pa.locator('#main textarea').fill('Call your sister.');
      await shot('23-midnight');
      await pa.locator('[data-mode=keep]').click();
    }, v => v.share === false && !('text' in v));
  const kept = await pa.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('way:local:')).map(([, v]) => JSON.parse(v).midnight?.text)[0]);
  check(kept === 'Call your sister.', 'midnight: the kept text is in this phone\'s local store, and nowhere else', kept);
  const leaked = await H(() => JSON.stringify(window.WAY.state()).includes('Call your sister.'));
  check(!leaked, 'midnight: the kept text never reached the host');
  await run('"Share it with everyone": the text goes to the host', 'midnight', midSpec,
    async () => { await pa.locator('#main textarea').fill('We made it.'); await pa.locator('[data-mode=share]').click(); },
    v => v.share === true && v.text === 'We made it.');

  // The built-in dialog (play.js) wears this item's CSS: the ghost on one phone.
  {
    const iid = await open('dialog', { title: 'System', text: 'That one was too easy. Shall we do it again?', buttons: ['Again', 'Let it go'] }, { overlay: true });
    await until(() => pa.locator('#overlay .dialog').isVisible(), { label: 'overlay dialog' });
    await shot('24-dialog');
    await pa.locator('#overlay .dialog button').nth(1).click();
    const v = await got(iid);
    check(v.button === 1, 'dialog (built in): the overlay is styled and tappable', JSON.stringify(v));
    await close(iid);
  }
  // An offer (review-3 minor): the phone line above the window and a 30 s bar that empties.
  {
    const iid = await open('dialog', { title: '2026', text: 'May I add one?', buttons: ['Add it', 'No'], voice: 'it is asking you.', seconds: 30 }, { overlay: true, seconds: 30 });
    await until(() => pa.locator('#overlay .dlg-bar i').isVisible(), { label: 'offer bar' });
    await sleep(600);
    const o = await pa.evaluate(() => ({ voice: document.querySelector('#overlay .dlg-voice')?.textContent, w: document.querySelector('#overlay .dlg-bar i').getBoundingClientRect().width, full: document.querySelector('#overlay .dlg-bar').getBoundingClientRect().width }));
    await shot('24b-offer');
    check(o.voice === 'it is asking you.' && o.w > 0 && o.w < o.full, 'dialog (offer): "it is asking you." above it and an emptying 30 s bar', JSON.stringify(o));
    await pa.locator('#overlay .dialog button').nth(1).click();
    await got(iid); await close(iid);
  }
  await until(() => pa.evaluate(() => !!document.querySelector('#main .waiting')), { label: 'waiting screen' });
  await shot('25-waiting');

  // Every phone input kind that play.js preloads has a component in js/inputs/.
  const src = fs.readFileSync(new URL('../js/play.js', import.meta.url), 'utf8');
  const want = JSON.parse(src.match(/INPUT_KINDS = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  const files = fs.readdirSync(new URL('../js/inputs/', import.meta.url)).map(f => f.replace(/\.js$/, ''));
  const missing = want.filter(k => !files.includes(k));
  check(want.length >= 14 && !missing.length, 'every kind in INPUT_KINDS has a file in js/inputs/', missing.join(', ') || `all ${want.length}`);
  const stubbed = await pa.evaluate(() => [...document.querySelectorAll('.stub-input')].length);
  check(stubbed === 0, 'no stub component rendered');
} catch (e) {
  check(false, 'test run', e.stack || e.message);
} finally {
  check(sink.errors.length === 0, 'no page errors', sink.errors.join(' | '));
  check(sink.console.length === 0, 'no console errors', sink.console.join(' | ').slice(0, 400));
  for (const p of [A, B, C, host]) await p?.close().catch(() => {});
  await browser.close();
  relay.close?.();
  srv.close();
}
const ok = summary();
if (relay.fallback) console.log('!! ran on a local broker: NOT VERIFIED AGAINST PUBLIC BROKERS');
process.exit(ok ? 0 : 1);
