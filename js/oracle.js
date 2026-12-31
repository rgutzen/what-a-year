// js/oracle.js — the Oracle (item 2d, DESIGN §3, STORY §4.3).
// Mistral from the host browser; the key lives in host localStorage only. Any failure → a card from the
// prepared deck, seeded per question and without repeats. No DOM at import time, so Node can test it.
//
//   createOracle({content, storage, fetch, timeoutMs, model}) → {
//     hasKey(), setKey(k), setModel(m),
//     ask(question, {seed}) → card        card = {name, answer, source: 'llm'|'deck', ms, [echoes], [why]}
//     prefetch(id, question) → Promise<card>   (cached per id; the same card is returned later)
//     get(id) → Promise<card> | null
//     complete(messages, {json}) → string      generic Mistral call; throws on no key / timeout / error
//     mergeSynonyms(answers, {question}) → {groups: [{label, ids}], source: 'llm'|'rule', why?}
//     test() → {ok, ms, card|error}            the "test the oracle" button
//     mountSettings(el)
//   }
// Also exported: PERSONA, mergeSynonymsRule(answers), parseCard(text), KEY_STORAGE.

export const KEY_STORAGE = 'way:mistral-key';
export const MODEL_STORAGE = 'way:mistral-model';
export const DEFAULT_MODEL = 'mistral-medium-latest';
export const ENDPOINT = 'https://api.mistral.ai/v1/chat/completions';
export const TIMEOUT_MS = 12000;   // a 100-word answer takes longer than the 30-word one DESIGN §3 timed

// STORY §4.3, verbatim. content.decks.oracle.persona overrides it when present.
export const PERSONA = `You are the Oracle of What a Year, consulted at a New Year's Eve party on 31 December 2026, a few hours before midnight. You perceive all of time at once: past, present and future are equally visible to you, and you find the humans' one-way experience of time touching and a little funny. A guest has asked you one question. Answer in at most 100 words, in English, in this form: an invented card name ("The …", never a real tarot card), an em dash, then the answer. Speak like an oracle: confident, slightly cryptic, warm, absurd when that helps, never cruel or preachy, and specific enough to be funny. You may refer to the party, midnight, ancestors and descendants, or time not being linear. If the question touches illness, death or grief, answer gently and give no advice.`;

const LAST_RESORT = [{ name: 'The Unwritten Card', answer: 'The answer is still being written. Ask again after midnight.' }];

const hash = s => [...String(s)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

// "The Fog — Unclear." → {name, answer}; null when it has no card name and an answer.
export function parseCard(text) {
  const t = String(text ?? '').trim().replace(/^["“*_]+|["”*_]+$/g, '').trim();
  const m = t.match(/^(.{3,60}?)\s*(?:—|–|\s-\s|--)\s*([\s\S]+)$/);
  if (!m) return null;
  const name = m[1].replace(/[*_"“”]/g, '').trim(), answer = m[2].replace(/^["“*_]+|["”*_]+$/g, '').trim();
  if (!/^the\b/i.test(name) || !answer) return null;
  return { name, answer };
}

// ---- deterministic synonym grouping (the fallback for Consensus Reality's free text) ----
const norm = s => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w && !['a', 'an', 'the', 'of', 'to', 'is', 'it'].includes(w))
  .map(w => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w)).join(' ');
const asItems = answers => answers.map((a, i) => typeof a === 'string' ? { id: i, text: a } : { id: a.id ?? a.pid ?? i, text: String(a.text ?? a.value ?? '') });

// answers: [string | {id|pid, text}] → {groups: [{label, ids}], source: 'rule'}, biggest group first.
export function mergeSynonymsRule(answers) {
  const by = new Map();
  for (const it of asItems(answers)) {
    const k = norm(it.text) || `\u0000${it.id}`;      // empty text stays alone
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(it);
  }
  const groups = [...by.values()].map(items => {
    const freq = new Map(); for (const x of items) freq.set(x.text.trim(), (freq.get(x.text.trim()) || 0) + 1);
    return { label: [...freq.entries()].sort((a, b) => b[1] - a[1])[0][0], ids: items.map(x => x.id) };
  });
  groups.sort((a, b) => b.ids.length - a.ids.length);
  return { groups, source: 'rule' };
}

export function createOracle({ content, storage, fetch: fetchImpl, timeoutMs = TIMEOUT_MS, model, endpoint = ENDPOINT } = {}) {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  const doFetch = fetchImpl ?? ((...a) => globalThis.fetch(...a));
  const deck = content?.decks?.oracle?.cards?.length ? content.decks.oracle.cards : LAST_RESORT;
  const persona = content?.decks?.oracle?.persona && content.decks.oracle.persona.length > 40 && !content.decks.oracle.persona.startsWith('…')
    ? content.decks.oracle.persona : PERSONA;
  const used = new Set(), cache = new Map();
  const cleanKey = k => String(k || '').trim().replace(/^bearer\s+/i, '').replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim();   // pasted with quotes or a Bearer prefix
  const getKey = () => { try { return cleanKey(store?.getItem(KEY_STORAGE)); } catch { return ''; } };
  const getModel = () => { try { return model || store?.getItem(MODEL_STORAGE) || DEFAULT_MODEL; } catch { return model || DEFAULT_MODEL; } };

  // the seeded fallback: same seed → same card; a card already used is skipped until the deck is spent
  function deckCard(seed) {
    if (used.size >= deck.length) used.clear();
    let i = hash(seed) % deck.length;
    while (used.has(i)) i = (i + 1) % deck.length;
    used.add(i);
    const c = deck[i];
    return { ...c, source: 'deck' };
  }

  async function complete(messages, { json = false, max_tokens = 120, temperature = 0.9 } = {}) {
    const key = getKey();
    if (!key) throw new Error('no key');
    const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timer;
    const timeout = new Promise((_, rej) => { timer = setTimeout(() => { ac?.abort(); rej(new Error(`timeout after ${timeoutMs} ms`)); }, timeoutMs); });
    const call = (async () => {
      const body = { model: getModel(), messages, max_tokens, temperature };
      if (json) body.response_format = { type: 'json_object' };
      const r = await doFetch(endpoint, { method: 'POST', signal: ac?.signal,
        headers: { 'content-type': 'application/json', accept: 'application/json', authorization: `Bearer ${key}` },
        body: JSON.stringify(body) });
      if (!r.ok) { let why = ''; try { const j = await r.json(); why = j?.message || j?.detail || j?.error?.message || ''; if (typeof why !== 'string') why = JSON.stringify(why); } catch {} throw new Error(`HTTP ${r.status}${why ? ` (${String(why).slice(0, 120)})` : ''}`); }
      const data = await r.json();
      const text = data?.choices?.[0]?.message?.content;
      const out = Array.isArray(text) ? text.map(p => p.text ?? '').join('') : text;
      if (typeof out !== 'string' || !out.trim()) throw new Error('empty reply');
      return out;
    })();
    call.catch(() => {});                  // the loser of the race must not become an unhandled rejection
    try { return await Promise.race([call, timeout]); } finally { clearTimeout(timer); }
  }

  async function ask(question, { seed = question } = {}) {
    const t0 = Date.now();
    if (getKey()) {
      try {
        const text = await complete([{ role: 'system', content: persona }, { role: 'user', content: String(question) }], { max_tokens: 300 });
        const card = parseCard(text);
        if (!card) throw new Error('unparseable reply');
        return { ...card, source: 'llm', ms: Date.now() - t0 };
      } catch (e) {
        return { ...deckCard(seed), ms: Date.now() - t0, why: e.message };
      }
    }
    return { ...deckCard(seed), ms: 0, why: 'no key' };
  }

  function prefetch(id, question) {
    if (!cache.has(id)) cache.set(id, ask(question, { seed: id }));
    return cache.get(id);
  }

  // answers: [string | {id|pid, text}] → {groups: [{label, ids}], source}. Never throws; the rule is the fallback.
  async function mergeSynonyms(answers, { question = '' } = {}) {
    const rule = mergeSynonymsRule(answers);
    if (!getKey() || rule.groups.length < 2) return { ...rule, why: getKey() ? 'nothing to merge' : 'no key' };
    try {
      const items = asItems(answers);
      const list = items.map((it, i) => `${i}: ${it.text}`).join('\n');
      const text = await complete([
        { role: 'system', content: 'You group short free-text answers that mean the same thing (synonyms, spelling variants, singular/plural). Reply with JSON only: {"groups": [{"label": "<shortest clear wording>", "members": [<indices>]}]}. Every index appears in exactly one group. Do not merge answers that merely relate to one another.' },
        { role: 'user', content: `Question: ${question}\nAnswers:\n${list}` }], { json: true, max_tokens: 400, temperature: 0 });
      const parsed = JSON.parse(text.replace(/^```(?:json)?|```$/g, '').trim());
      const seen = new Set(), groups = [];
      for (const g of parsed.groups) {
        const mem = g.members;
        if (!Array.isArray(mem) || !mem.length || typeof g.label !== 'string') throw new Error('bad group');
        for (const i of mem) { if (!Number.isInteger(i) || i < 0 || i >= items.length || seen.has(i)) throw new Error('bad index'); seen.add(i); }
        groups.push({ label: g.label.trim() || items[mem[0]].text, ids: mem.map(i => items[i].id) });
      }
      if (seen.size !== items.length) throw new Error('indices missing');
      groups.sort((a, b) => b.ids.length - a.ids.length);
      return { groups, source: 'llm' };
    } catch (e) {
      return { ...rule, why: e.message };
    }
  }

  // The settings button: one real call, latency shown. Does not touch the deck's no-repeat memory on success.
  async function test() {
    if (!getKey()) return { ok: false, error: 'no key saved' };
    const t0 = Date.now();
    try {
      const text = await complete([{ role: 'system', content: persona }, { role: 'user', content: 'Will the year end on time?' }], { max_tokens: 300 });
      const card = parseCard(text);
      return { ok: true, ms: Date.now() - t0, card: card ?? { name: '(no card name)', answer: text.trim() }, formatted: !!card };
    } catch (e) { return { ok: false, ms: Date.now() - t0, error: e.message }; }
  }

  function mountSettings(el) {
    const doc = el.ownerDocument;
    el.innerHTML = `<h3 style="margin:.8em 0 .3em">Oracle (Mistral)</h3>
      <p class="o-state" style="margin:.2em 0"></p>
      <input class="o-key" type="password" autocomplete="off" placeholder="paste Mistral API key" style="width:22em;max-width:100%">
      <button class="o-save">save key</button> <button class="o-clear">clear</button><br>
      <label>model <input class="o-model" style="width:14em"></label>
      <button class="o-test">test the oracle</button>
      <p class="o-out" style="margin:.4em 0;min-height:1.4em"></p>`;
    const q = s => el.querySelector(s);
    const refresh = () => { q('.o-state').textContent = getKey() ? 'key saved on this computer only (not in the repo, not on phones)' : 'no key: answers come from the prepared deck'; q('.o-model').value = getModel(); };
    q('.o-save').onclick = () => { const v = q('.o-key').value.trim(); if (v) { store.setItem(KEY_STORAGE, v); q('.o-key').value = ''; } refresh(); };
    q('.o-clear').onclick = () => { store.removeItem(KEY_STORAGE); refresh(); };
    q('.o-model').onchange = () => { const v = q('.o-model').value.trim(); v ? store.setItem(MODEL_STORAGE, v) : store.removeItem(MODEL_STORAGE); };
    q('.o-test').onclick = async () => {
      const v = q('.o-key').value.trim(); if (v) { store.setItem(KEY_STORAGE, v); q('.o-key').value = ''; }
      const m = q('.o-model').value.trim(); if (m) store.setItem(MODEL_STORAGE, m);
      refresh(); q('.o-out').textContent = 'asking…';
      const r = await test();
      q('.o-out').textContent = r.ok ? `✓ ${r.ms} ms · ${r.card.name} — ${r.card.answer}${r.formatted ? '' : ' (reply had no card name: it will fall back to the deck)'}`
        : `✗ ${r.error}${r.ms != null ? ` after ${r.ms} ms` : ''}: the deck will answer instead`;
    };
    refresh();
  }

  return { hasKey: () => !!getKey(), setKey: k => store?.setItem(KEY_STORAGE, String(k).trim()), clearKey: () => store?.removeItem(KEY_STORAGE),
    setModel: m => store?.setItem(MODEL_STORAGE, m), ask, prefetch, get: id => cache.get(id) || null, complete, mergeSynonyms, test, mountSettings };
}

export default createOracle;
