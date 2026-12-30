// test/oracle.mjs — item 2d. Node only, fetch stubbed. Run: node test/oracle.mjs
import { createOracle, parseCard, mergeSynonymsRule, KEY_STORAGE, PERSONA } from '../js/oracle.js';

let fails = 0;
const ok = (c, m) => { console.log(`${c ? '✓' : '✗'} ${m}`); if (!c) fails++; };
const mem = (init = {}) => { const d = { ...init }; return { getItem: k => d[k] ?? null, setItem: (k, v) => { d[k] = String(v); }, removeItem: k => { delete d[k]; } }; };
const cards = Array.from({ length: 5 }, (_, i) => ({ name: `The Card ${i}`, answer: `a${i}` }));
const content = { decks: { oracle: { persona: PERSONA, cards } } };
const reply = (text, status = 200) => async () => ({ ok: status < 400, status, json: async () => ({ choices: [{ message: { content: text } }] }) });
const mk = (fetch, storage = mem({ [KEY_STORAGE]: 'sk-test' }), extra = {}) => createOracle({ content, storage, fetch, timeoutMs: 80, ...extra });

// no key: deck, fetch never called
{ let called = 0; const o = mk(async () => { called++; }, mem());
  const c = await o.ask('Q?', { seed: 'q1' });
  ok(!o.hasKey() && c.source === 'deck' && c.name && c.answer && called === 0, 'no key → deck card, fetch not called');
  const o2 = mk(null, mem()); const a = await o2.ask('x', { seed: 's' }); const o3 = mk(null, mem()); const b = await o3.ask('x', { seed: 's' });
  ok(a.name === b.name, 'deck card is seeded: same seed, same card');
  const seen = new Set(); for (let i = 0; i < 5; i++) seen.add((await o2.ask('x', { seed: 's' })).name);
  ok(seen.size === 5, 'no repeats within one deck pass'); }

// success: request shape, parse, persona, key header
{ let req; const o = mk(async (u, init) => { req = { u, init }; return reply('The Fog — Unclear. Honest.')(); });
  const c = await o.ask('Is it over?');
  const body = JSON.parse(req.init.body);
  ok(c.source === 'llm' && c.name === 'The Fog' && c.answer === 'Unclear. Honest.', 'success → llm card parsed at the em dash');
  ok(req.init.headers.authorization === 'Bearer sk-test' && req.u.includes('api.mistral.ai') && body.messages[0].content === PERSONA && body.messages[1].content === 'Is it over?', 'request: endpoint, bearer key, persona, question'); }

// timeout (stub ignores the abort signal)
{ const o = mk(() => new Promise(() => {})); const t = Date.now(); const c = await o.ask('slow', { seed: 'z' });
  ok(c.source === 'deck' && /timeout/.test(c.why) && Date.now() - t < 1000, 'timeout → deck card'); }

// errors: HTTP 429, network error, unparseable, empty
for (const [label, f] of [['HTTP 429', reply('x', 429)], ['network error', async () => { throw new TypeError('Failed to fetch'); }],
  ['no card format', reply('just some words')], ['empty reply', reply('')]]) {
  const c = await mk(f).ask('q', { seed: label }); ok(c.source === 'deck' && c.why, `${label} → deck card (${c.why})`); }

// prefetch caches: one call, same card at reveal
{ let n = 0; const o = mk(async () => { n++; return reply(`The Call ${n} — ok`)(); });
  const p = o.prefetch('id1', 'q'); o.prefetch('id1', 'q');
  const a = await p, b = await o.get('id1');
  ok(n === 1 && a === b && o.get('nope') === null, 'prefetch: one call per id, get returns the same card'); }

// synonym merge
{ const ans = [{ id: 'a', text: 'Sunny' }, { id: 'b', text: 'sunny!' }, { id: 'c', text: 'the sun' }, { id: 'd', text: 'Rain' }, { id: 'e', text: 'rains' }];
  const r = mergeSynonymsRule(ans);
  ok(r.source === 'rule' && r.groups.length === 3 && r.groups[0].ids.join() === 'a,b' && r.groups.some(g => g.ids.join() === 'd,e'), 'rule merge: case, punctuation, plural');
  const none = await mk(null, mem()).mergeSynonyms(ans); ok(none.source === 'rule', 'merge, no key → rule');
  const good = await mk(reply(JSON.stringify({ groups: [{ label: 'Sun', members: [0, 1, 2] }, { label: 'Rain', members: [3, 4] }] }))).mergeSynonyms(ans, { question: 'weather' });
  ok(good.source === 'llm' && good.groups[0].ids.join() === 'a,b,c' && good.groups[1].label === 'Rain', 'merge, llm → groups mapped back to ids');
  const bad = await mk(reply(JSON.stringify({ groups: [{ label: 'x', members: [0, 1] }] }))).mergeSynonyms(ans);
  ok(bad.source === 'rule' && /missing/.test(bad.why), 'merge, llm drops an index → rule');
  const junk = await mk(reply('not json')).mergeSynonyms(ans); ok(junk.source === 'rule', 'merge, invalid JSON → rule');
  const slow = await mk(() => new Promise(() => {})).mergeSynonyms(ans); ok(slow.source === 'rule' && /timeout/.test(slow.why), 'merge, timeout → rule'); }

// test button backend
{ const r = await mk(reply('The Fog — Unclear.')).test(); ok(r.ok && r.card.name === 'The Fog' && r.ms >= 0, 'test(): ok with latency');
  const e = await mk(reply('x', 401)).test(); ok(!e.ok && /401/.test(e.error), 'test(): error shown');
  const k = await mk(null, mem()).test(); ok(!k.ok && /no key/.test(k.error), 'test(): no key'); }

ok(parseCard('The Loop - Again.')?.name === 'The Loop' && parseCard('Tarot — Death') === null, 'parseCard: hyphen form; requires "The …"');
console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
