// test/content.mjs — item 2a: the content in content/*.js against STORY.md and content/schema.md.
//   node test/content.mjs
// Checks: counts (19 year items, 9 Consensus questions, 50 oracle cards, 15 voice rows + 00:00, 44 haunt
// points with 14 offers, 32 on, 11 spare), schema shape of every segment/item/haunt, that the text is
// verbatim (every quoted string and table cell of STORY §3, §4.1–4.5 occurs in the content, and every
// haunt-point id of §4.5 and §4.4 is in content/ghost.js), that fixed clock times became tokens, and that
// retired ids do not appear.
// Version 2 (SPECS §5, item 5a): a question shows the same words on the TV and the phone; prompts ≤ 15 words,
// TV reveal lines ≤ 13 words (the contract's "~12"), phone voice lines ≤ 12; every phone input ≥ 60 s; Red asks
// only yes/no at #3 and the scored count at #8; the Prophecy states the scoring in one line; the ghost is
// named "ghost of 2026"; nothing a player sees before a year reveal names the item's category.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STORY = path.resolve(ROOT, '..', 'STORY.md');
const story = fs.readFileSync(STORY, 'utf8');
const lines = story.split('\n');

let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; console.log('  ✓', name); } else { fail++; console.log('  ✗', name, detail !== undefined ? '\n      ' + (Array.isArray(detail) ? detail.slice(0, 12).join('\n      ') + (detail.length > 12 ? `\n      … ${detail.length - 12} more` : '') : detail) : ''); } };
const section = (start, end) => { const a = lines.findIndex(l => l.startsWith(start)); const b = lines.findIndex((l, i) => i > a && l.startsWith(end)); if (a < 0) throw new Error('STORY section not found: ' + start); return lines.slice(a, b < 0 ? undefined : b); };
const cells = l => l.replace(/^\|/, '').replace(/\|\s*$/, '').split('|').map(s => s.trim());

const content = (await import(pathToFileURL(path.join(ROOT, 'content/index.js')).href)).default;

// ---- text universe -------------------------------------------------------------------------------
const strings = [];
const walk = v => { if (typeof v === 'string') strings.push(v); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
walk(content);
for (const sg of content.segments) strings.push(`${sg.label} · ${sg.title}`);   // the slide heading is label · title
const universe = strings.join('\n');
const tokenize = s => s.replace(/20:03/g, '[t3]').replace(/20:11/g, '[t5]').replace(/20:23/g, '[t8]');
const missing = (needles) => [...new Set(needles.map(tokenize))].filter(n => !universe.includes(n));
const stripButtons = s => s.replace(/\s*(\[[^\]]+\]\s*)+$/, '').trim();
const quoted = (ls, min = 4) => ls.flatMap(l => [...l.matchAll(/"([^"]+)"/g)].map(m => m[1])).filter(s => s.length >= min);

console.log('structure');
const FILES = fs.readdirSync(path.join(ROOT, 'content')).filter(f => f.endsWith('.js'));
const all = Object.fromEntries(FILES.map(f => [f, fs.readFileSync(path.join(ROOT, 'content', f), 'utf8')]));
ok('content/index.js, decks.js, ghost.js, rounds.js, voice.js exist', ['index.js', 'decks.js', 'ghost.js', 'rounds.js', 'voice.js'].every(f => f in all));

const ORDER = [['end', 'end'], ['prophecy', 'prophecy'], ['red-asked', 'red'], ['year', 'year'], ['minute', 'minute'], ['thennow', 'thennow'], ['ghosts', 'ghosts'], ['red-returned', 'red'],
  ['consensus', 'consensus'], ['descendants', 'descendants'], ['oracle', 'oracle'], ['sealed', 'sealed'], ['minute-again', 'minute'], ['midnight', 'midnight'], ['beginning', 'beginning']];
const segs = content.segments;
ok('15 segments, in the running order of STORY §0, with the fixed ids and kinds', segs.length === 15 && ORDER.every(([id, kind], i) => segs[i]?.id === id && segs[i]?.kind === kind), segs.map(s => s.id + ':' + s.kind).join(' '));
const need = ['id', 'kind', 'label', 'title', 'minutes', 'section', 'w', 'mode', 'fallback'];
ok('every segment has the required fields, with valid section, w and mode', segs.every(s => need.every(k => s[k] !== undefined) && ['end', 'past', 'present', 'future', 'beginning'].includes(s.section) && s.w >= 0 && s.w <= 1 && ['wheel', 'droste'].includes(s.mode)), segs.filter(s => !need.every(k => s[k] !== undefined)).map(s => s.id));
ok('every segment has host lines (array or keyed arrays of strings) and a tv or phone block', segs.every(s => s.host && (Array.isArray(s.host) ? s.host.length : Object.values(s.host).every(a => Array.isArray(a) && a.length)) && (s.tv || s.phone)), segs.filter(s => !s.host).map(s => s.id));
ok('droppable only on year, thennow, consensus, descendants', segs.filter(s => s.droppable).map(s => s.id).join() === 'year,thennow,consensus,descendants');
ok('repeatable only on year and consensus', segs.filter(s => s.repeatable).map(s => s.id).join() === 'year,consensus');
ok('fixed on end, sealed, midnight, beginning', segs.filter(s => s.fixed).map(s => s.id).join() === 'end,sealed,midnight,beginning');
ok('deps: red-returned→red-asked, minute-again→minute, beginning→prophecy', JSON.stringify(Object.fromEntries(segs.filter(s => s.deps?.length).map(s => [s.id, s.deps]))) === JSON.stringify({ 'red-returned': ['red-asked'], 'minute-again': ['minute'], beginning: ['prophecy'] }));
ok('droste mode on thennow, red-returned, descendants, oracle, minute-again only', segs.filter(s => s.mode === 'droste').map(s => s.id).join() === 'thennow,red-returned,descendants,oracle,minute-again');
ok('minutes sum to 43.5 (STORY §0)', segs.reduce((a, s) => a + s.minutes, 0) === 43.5, segs.reduce((a, s) => a + s.minutes, 0));
ok('forks are the two pairs of SPECS §G', JSON.stringify(content.forks) === JSON.stringify([['year', 'thennow'], ['consensus', 'descendants']]));

console.log('decks (STORY §4.1–4.3)');
const yr = content.decks.year, cs = content.decks.consensus, orc = content.decks.oracle;
const s41all = section('### 4.1', '### 4.2'), s41split = s41all.findIndex(l => l.startsWith('Reveal lines and sources'));
const s41 = s41all.slice(0, s41split).filter(l => /^\| (P|S|U)\d/.test(l) && cells(l).length === 4);          // id, teaser, prompt, answer
const s41b = s41all.slice(s41split).filter(l => /^\| (P|S|U)\d/.test(l) && cells(l).length === 4);           // id, reveal, note, source
const s42 = section('### 4.2', '### 4.3').filter(l => /^\| C\d/.test(l));                                   // id, teaser, question, options, reveal, note
const s43 = section('### 4.3', '### 4.4').filter(l => /^\d+\. \*\*/.test(l));
ok('19 year items, ids as in STORY §4.1', yr.length === 19 && yr.map(d => d.id).join() === s41.map(l => cells(l)[0]).join(), yr.map(d => d.id).join());
ok('13 past, 3 scheduled, 3 unknowable', ['past', 'scheduled', 'unknowable'].map(c => yr.filter(d => d.cat === c).length).join() === '13,3,3');
ok('year item schema: id, cat, teaser, prompt, answer, approx, reveal, note, source', yr.every(d => d.id && d.cat && d.teaser && d.prompt && d.reveal && typeof d.note === 'string' && d.note && 'source' in d && typeof d.approx === 'boolean' && (d.answer === 'median' ? d.cat === 'unknowable' : Number.isInteger(d.answer))));
ok('exactly one opener, P1', yr.filter(d => d.opener).map(d => d.id).join() === 'P1');
ok('answers in historians\' numbering (46 BCE = -46, no year 0), ≈ items approximate', yr.find(d => d.id === 'P2').answer === -46 && yr.find(d => d.id === 'P20').answer === -66038942 && yr.find(d => d.id === 'P20').approx && yr.find(d => d.id === 'P23').answer === -550 && yr.find(d => d.id === 'P23').approx && yr.every(d => d.answer !== 0) && yr.filter(d => d.approx).length === 2);
ok('year answers equal STORY', s41.every(l => { const [id, , , a] = cells(l); const d = yr.find(x => x.id === id); const n = parseInt(a.replace(/[^0-9]/g, ''), 10); return a === 'median' ? d.answer === 'median' : d.answer === (/BCE/.test(a) ? -n : n); }));
ok('9 Consensus questions, ids as in STORY §4.2, opener C2', cs.length === 9 && cs.map(d => d.id).join() === s42.map(l => cells(l)[0]).join() && cs.filter(d => d.opener).map(d => d.id).join() === 'C2');
ok('consensus schema (with a note, string or null); C17 is free text only', cs.every(d => d.id && d.teaser && d.question && Array.isArray(d.options) && 'reveal' in d && (d.note === null || typeof d.note === 'string')) && cs.find(d => d.id === 'C17').freeOnly && cs.find(d => d.id === 'C17').options.length === 0 && cs.filter(d => d.id !== 'C17').every(d => d.options.length >= 4));
ok('50 oracle cards, numbered 1–50, with name and answer', orc.cards.length === 50 && orc.cards.every((c, i) => c.n === i + 1 && c.name && c.answer) && s43.length === 50);
ok('oracle persona present, verbatim start', orc.persona.startsWith('You are the Oracle of What a Year') && orc.persona.includes('If the question touches illness, death or grief, answer gently and give no advice.'));
ok('echoes only name real segments', orc.cards.every(c => !c.echoes || segs.some(s => s.id === c.echoes)));
ok('segment items match the decks', JSON.stringify(segs.find(s => s.id === 'year').items.map(i => i.id)) === JSON.stringify(yr.map(d => d.id)) && JSON.stringify(segs.find(s => s.id === 'consensus').items) === JSON.stringify(cs.map(d => d.id)) && segs.find(s => s.id === 'year').opener === 'P1' && segs.find(s => s.id === 'consensus').opener === 'C2');
{
  const cellsAll = [...s41, ...s41b, ...s42].flatMap(l => cells(l).slice(1)).filter(c => c.length > 5 && c !== '—' && !/^none:/.test(c) && !/\(opener\)/.test(c) && !/^(median|≈?[\d,]+( BCE)?|free text only)$/.test(c) && !c.includes(' · ')).map(c => c.replace(/^"|"$/g, ''));
  ok('every prompt, teaser, reveal line and source of §4.1–4.2 occurs verbatim', missing(cellsAll).length === 0, missing(cellsAll));
  const opts = s42.flatMap(l => cells(l)[3].split(' · ')).filter(o => o !== 'free text only');
  ok('every Consensus option occurs verbatim', missing(opts).length === 0, missing(opts));
  const cardLines = s43.map(l => /^\d+\. \*\*(.+?)\*\* — (.+)$/.exec(l));
  ok('every oracle card name and answer occurs verbatim', missing(cardLines.flatMap(m => [m[1], m[2]])).length === 0, missing(cardLines.flatMap(m => [m[1], m[2]])));
  const persona = (() => { const a = section('### 4.3', '### 4.4'); const i = a.findIndex(l => l.startsWith('**Persona')); let t = a[i].replace(/^\*\*Persona[^*]*\*\* /, ''); for (let j = i + 1; a[j]?.trim(); j++) t += ' ' + a[j].trim(); return t; })();
  ok('the persona is verbatim', orc.persona === persona);
}

console.log('rounds (STORY §3)');
{
  const s3 = section('## 3. The rounds', '## 4. Prepared content');
  const q = missing(quoted(s3).filter(s => !/^(slide|round) /.test(s)).map(stripButtons));
  ok('every quoted TV, phone and host string of §3 occurs verbatim (clock times as tokens)', q.length === 0, q);
  const bad = ['20:03', '20:11', '20:23'].filter(t => universe.includes(t));
  ok('no fixed clock time 20:03 / 20:11 / 20:23 in any content string', bad.length === 0, bad);
  ok('the tokens [t3], [t5], [t8] occur, and meta.tokens names their segments', ['[t3]', '[t5]', '[t8]'].every(t => universe.includes(t)) && content.meta.tokens.t3 === 'red-asked' && content.meta.tokens.t5 === 'minute' && content.meta.tokens.t8 === 'red-returned');
  const only = [...universe.matchAll(/\b2\d:\d\d\b/g)].map(m => m[0]).filter(t => t !== '20:00' && t !== '23:59');  // 23:59:60 is the leap-second prompt, not a time of the evening
  ok('no other 20:xx / 2x:xx time in content', only.length === 0, only);
  const fb = missing(segs.map(s => s.fallback).filter(Boolean)); ok('fallbacks are strings', fb.length === 0);
  // fallbacks: STORY's "**Fallback:**" lines
  const fbs = s3.filter(l => l.startsWith('- **Fallback:**')).map(l => l.replace('- **Fallback:** ', '').replace(/\.$/, ''));
  ok('15 fallbacks in STORY; each segment fallback matches one (the Minute run 2 says "as #5")', fbs.length === 15 && segs.every(s => { const f = s.fallback.replace(/\.$/, ''); return fbs.some(x => x === f) || s.id === 'minute-again'; }), fbs.length);
}

console.log('voice (STORY §4.4)');
{
  const v = content.voice;
  const rows = section('### 4.4', '### 4.5').filter(l => /^\| (\d+|00:00) \|/.test(l));
  ok('15 voice rows plus the 00:00 row in STORY', rows.length === 16, rows.length);
  const ids = [...segs.map(s => s.id), 'midnight00'];
  ok('voice has one entry per segment id plus midnight00', ids.every(id => v[id]) && Object.keys(v).length === 16, Object.keys(v).join());
  ok('every entry has counter and phone', ids.every(id => v[id].counter && v[id].phone && Array.isArray(v[id].ghost)));
  const qs = rows.flatMap(l => { const c = cells(l); return quoted([c[1], c[3]]); });
  const miss = missing(qs);
  ok('every quoted counter and phone line of §4.4 occurs verbatim', miss.length === 0, miss);
  const expand = c => c.replace(/H(\d+)([a-z])–H\d+([a-z])/g, (_, n, a, b) => { let o = []; for (let x = a.charCodeAt(0); x <= b.charCodeAt(0); x++) o.push('H' + n + String.fromCharCode(x)); return o.join(' '); });
  const rowIds = rows.map(l => [...expand(cells(l)[2]).matchAll(/\bH\d+[a-z]?\b|\bH00a\b/g)].map(m => m[0]));
  ok('each voice entry lists the haunt-point ids of its §4.4 row', rows.every((l, i) => { const e = v[ids[i]]; return JSON.stringify([...e.ghost].sort()) === JSON.stringify([...new Set(rowIds[i])].sort()); }), rowIds.map(r => r.join('/')).join(' | '));
}

console.log('ghost (STORY §4.5)');
{
  const g = content.ghost, hs = content.haunts;
  ok('content.haunts is ghost.haunts', hs === g.haunts);
  const s453 = section('#### 4.5.3', '#### 4.5.4').filter(l => /^\| H(\d|00)/.test(l));
  const storyIds = s453.map(l => cells(l)[0]);
  ok('44 haunt points; the ids and their order are those of §4.5.3', hs.length === 44 && hs.map(h => h.id).join() === storyIds.join(), hs.map(h => h.id).join());
  const idSet = new Set(hs.map(h => h.id));
  const mentioned = [...new Set([...section('### 4.4', '### 4.5'), ...section('### 4.5', '## 5.')].join('\n').match(/\bH(?:\d{1,2}[a-z]?|00a)\b/g))];
  const retired = ['H4e', 'H7e', 'H9g'];
  const notIn = mentioned.filter(id => !idSet.has(id) && !retired.includes(id));
  ok('every haunt-point id in STORY §4.4 and §4.5 (retired ones aside) is in content/ghost.js', notIn.length === 0, notIn);
  ok('retired ids H4e, H7e, H9g appear in no content file', retired.every(r => !FILES.some(f => new RegExp('\\b' + r + '\\b').test(all[f]))), retired.filter(r => FILES.some(f => new RegExp('\\b' + r + '\\b').test(all[f]))));
  ok('ids are unique', idSet.size === 44);
  const offers = hs.filter(h => h.op && h.op !== 'presence');
  ok('14 offers: 2 fork, 2 rewind, 2 skip, 8 chaos', offers.length === 14 && ['fork', 'rewind', 'skip', 'chaos'].map(o => offers.filter(h => h.op === o).length).join() === '2,2,2,8', offers.map(h => h.id + ':' + h.op).join());
  ok('32 on, 11 spare, one silence (H14): the quiet start (user, 2026-12-31)', hs.filter(h => h.on).length === 32 && hs.filter(h => h.spare).length === 11 && hs.filter(h => !h.on && !h.spare).map(h => h.id).join() === 'H14');
  { const early = hs.filter(h => h.on && ['end', 'prophecy', 'red-asked'].includes(h.seg)).map(h => h.id);
    ok('quiet start: no ghost dialog in #1–#3; the first fork comes after the ghost reveals itself', early.length === 0 && hs.filter(h => h.on && h.op === 'fork').every(h => ['red-returned', 'consensus', 'descendants', 'oracle'].includes(h.seg)), early.join()); }
  ok('every row has 3d state "open"', hs.every(h => h['3d'] === 'open'));
  ok('every row but H14 has a trigger `at` with a segment of the running order', hs.every(h => h.id === 'H14' ? h.at === null : (h.at && h.at.event && (h.at.seg ? segs.some(s => s.id === h.at.seg) : h.at.event === 'join' || h.at.event === 'clock'))));
  ok('where is tv | phone | tv+phone | tv+all', hs.every(h => h.id === 'H14' ? h.where === null : ['tv', 'phone', 'tv+phone', 'tv+all'].includes(h.where)));
  ok('where agrees with the "Shows on" column', s453.every((l, i) => { const w = cells(l)[3]; const e = { 'TV': 'tv', '1 phone': 'phone', 'TV + 1': 'tv+phone', 'TV + 1, then TV + all': 'tv+phone', 'TV + all': 'tv+all', '—': null }[w]; return hs[i].where === e; }));
  ok('every offer has args, an onTimeout button index, a guard and ops on its first button only', offers.every(h => h.args && Number.isInteger(h.onTimeout) && h.onTimeout >= 0 && h.guard?.precondition && h.buttons[0] === h.op && h.buttons.slice(1).every(b => b === null)));
  ok('presence rows have only null button ops', hs.filter(h => h.op === 'presence').every(h => h.buttons.every(b => b === null)));
  ok('forks name the two fixed pairs and a stage-2 vote with a tie choice', hs.filter(h => h.op === 'fork').map(h => h.args.pair.join('/') + ':' + h.stage2.onTie).join() === 'year/thennow:thennow,consensus/descendants:consensus' && hs.filter(h => h.op === 'fork').every(h => h.stage2.buttons.length === 2 && JSON.stringify(h.args.pair) === JSON.stringify(h.stage2.options)));
  ok('rewinds target C2 (consensus) and P1 (year), skips Round 7 and Round 1', hs.filter(h => h.op === 'rewind').map(h => h.args.seg + '/' + h.args.item).join() === 'consensus/C2,year/P1' && hs.filter(h => h.op === 'skip').map(h => h.seg).join() === 'year,oracle');
  // dialogs verbatim: rebuild STORY's quote from text + buttons
  const rebuild = d => d.text + ' ' + d.buttons.map(b => `[${b}]`).join(' ');
  const bad = [];
  s453.forEach((l, i) => {
    const h = hs[i]; if (!h.dialog) return;
    const qs = [...cells(l)[4].matchAll(/"([^"]+)"/g)].map(m => m[1]);
    if (tokenize(qs[0]) !== rebuild(h.dialog)) bad.push(h.id + ': ' + qs[0]);
    if (h.stage2 && tokenize(qs[1]) !== rebuild(h.stage2)) bad.push(h.id + ' stage 2: ' + qs[1]);
    if (cells(l)[5] !== h.kindText) bad.push(h.id + ' kind cell');
    if (cells(l)[2] !== h.when) bad.push(h.id + ' when');
  });
  ok('every dialog (and stage-2 vote), "when" and "kind" cell of §4.5.3 is verbatim', bad.length === 0, bad);
  ok('H7a and H00a point at the reveal and midnight blocks; H14 is silent', hs.find(h => h.id === 'H7a').dialogRef === 'reveal' && hs.find(h => h.id === 'H00a').dialogRef === 'midnight' && hs.find(h => h.id === 'H14').dialog === null);
  // 4.5.2 / 4.5.4 / 4.5.5 / 4.5.6 words
  const words = [...section('#### 4.5.2', '#### 4.5.3'), ...section('#### 4.5.4', '#### 4.5.7'), ...section('#### 4.5.5', '#### 4.5.7')].filter(l => !/^\| H/.test(l));
  const w = missing(quoted(words).map(stripButtons).filter(s => !/^(ghost →|\[Name\] chose \[button\]|timeout →)/.test(s)));
  ok('every quoted word of §4.5.2, §4.5.4 (host lines), §4.5.5 and §4.5.6 occurs verbatim', w.length === 0, w);
  ok('four exorcise lines, in order', g.exorciseLines.length === 4 && g.exorciseLines[0] === 'Exorcised. I was only asking.');
  ok('afterDrop has the four drops with host lines; Present → Future variants for the two H8c drops', ['year', 'thennow', 'consensus', 'descendants'].every(k => g.afterDrop[k]?.host) && g.afterDrop.consensus.transition && g.afterDrop.descendants.transition && !g.afterDrop.year.transition);
  ok('the Round 4 reveal has two steps ("System" then "ghost of 2026") and the host line', g.reveal.steps.length === 2 && g.reveal.steps[0].title === 'System' && g.reveal.steps[1].title === 'ghost of 2026' && g.reveal.steps[1].text.startsWith('I am the ghost of 2026.') && g.reveal.host.startsWith('It seems the year has joined us.'));
}

console.log('transitions (STORY §1.2)');
{
  const t = content.transitions;
  const s12 = section('### 1.2', '### 1.3');
  const m = missing(t.map(x => x.line)); const q = missing(quoted(s12.filter(l => l.startsWith('- '))));
  ok('four section transitions verbatim', t.length === 4 && m.length === 0 && q.length === 0, [...m, ...q]);
  ok('five sections cover all 15 segments once', content.sections.length === 5 && content.sections.flatMap(s => s.segments).sort().join() === segs.map(s => s.id).sort().join());
  ok('each segment.section agrees with the sections list', segs.every(s => content.sections.find(x => x.id === s.section)?.segments.includes(s.id)));
}

console.log('scoring numbers (STORY §2)');
{
  const sc = id => segs.find(s => s.id === id).scoring;
  ok('prophecy 30/7; ranks 30/14/7; exact +30; majority 21; ghosts 14/3; descendants 7; equal rounds 14',
    sc('prophecy').chosen === 30 && sc('prophecy').believer === 7 && !sc('red-asked') && ['year', 'minute', 'minute-again', 'red-returned'].every(id => sc(id).ranks.join() === '30,14,7') &&
    sc('year').exact === 30 && sc('year').never === 30 && sc('consensus').majority === 21 && sc('ghosts').correct === 14 && sc('ghosts').artist === 3 && sc('descendants').perVote === 7 &&
    ['thennow', 'oracle', 'midnight'].every(id => sc(id).everyone === 14) && sc('sealed').tonight === 0);
}

console.log('version 2 screen rules (SPECS §5, item 5a)');
{
  const words = s => String(s).trim().split(/\s+/).filter(Boolean).length;
  const seg = id => segs.find(s => s.id === id);
  const tvStrings = sg => { const o = []; const w = v => { if (typeof v === 'string') o.push(v); else if (Array.isArray(v)) v.forEach(w); else if (v && typeof v === 'object') Object.values(v).forEach(w); }; w(sg.tv); return o; };
  const inputs = sg => Object.entries(sg.phone || {}).filter(([, v]) => v && typeof v === 'object' && v.kind).map(([k, v]) => ({ seg: sg.id, key: k, ...v }));
  const allInputs = segs.flatMap(inputs);
  // TV = phone
  const PAIRS = [['prophecy', 'prompt', 'vote'], ['red-asked', 'prompt', 'wearing'], ['red-returned', 'prompt', 'count'], ['minute', 'prompt', 'tap'], ['minute-again', 'prompt', 'tap'],
    ['thennow', 'prompt', 'write'], ['ghosts', 'draw', 'draw'], ['ghosts', 'guess', 'guess'], ['descendants', 'intro', 'write'], ['descendants', 'vote', 'vote'],
    ['oracle', 'intro', 'ask'], ['sealed', 'intro', 'predict'], ['midnight', 'prompt', 'message']];
  const badPair = PAIRS.filter(([id, tk, pk]) => !seg(id).phone?.[pk]?.prompt || seg(id).tv?.[tk] !== seg(id).phone[pk].prompt).map(x => x.join('.'));
  ok('each question\'s TV text is exactly its phone prompt (13 pairs)', badPair.length === 0, badPair);
  const unshown = allInputs.filter(i => i.kind !== 'join' && i.prompt && !tvStrings(seg(i.seg)).includes(i.prompt)).map(i => `${i.seg}.${i.key}: ${i.prompt}`);
  ok('every phone prompt (join aside) also stands in its segment\'s TV block', unshown.length === 0, unshown);
  ok('Year: the phone has no prompt of its own (both screens show the item prompt); Consensus: one `question` per item', !seg('year').phone.guess.prompt && cs.every(d => d.question && !d.prompt));
  // lengths
  const prompts = [...allInputs.filter(i => i.prompt).map(i => [`${i.seg}.${i.key}`, i.prompt]), ...allInputs.flatMap(i => (i.fields || []).map(f => [`${i.seg}.${i.key}.${f.key}`, f.prompt])),
    ...allInputs.filter(i => i.free?.prompt).map(i => [`${i.seg}.${i.key}.free`, i.free.prompt]), ...yr.map(d => [d.id, d.prompt]), ...cs.map(d => [d.id, d.question])];
  const longP = prompts.filter(([, t]) => words(t) > 15).map(([k, t]) => `${k} (${words(t)}): ${t}`);
  ok(`prompts ≤ 15 words (${prompts.length} prompts)`, longP.length === 0, longP);
  const promptSet = new Set(prompts.map(p => p[1]));
  // thennow.tv.pair is a template around two players' sentences; its words match the phone's field starters
  const tvLines = [...segs.flatMap(sg => tvStrings(sg).filter(t => !promptSet.has(t) && t !== sg.tv?.pair).map(t => [sg.id, t])), ...yr.map(d => [d.id, d.reveal]), ...cs.filter(d => d.reveal).map(d => [d.id, d.reveal])];
  const longT = tvLines.filter(([, t]) => words(t) > 13).map(([k, t]) => `${k} (${words(t)}): ${t}`);
  ok(`TV lines and reveal lines ≤ 13 words (${tvLines.length} lines)`, longT.length === 0, longT);
  const vlines = Object.entries(content.voice).flatMap(([id, v]) => Object.entries(v.phone || {}).map(([k, t]) => [`${id}.${k}`, t]));
  const longV = vlines.filter(([, t]) => words(t) > 12).map(([k, t]) => `${k} (${words(t)}): ${t}`);
  ok('phone voice lines ≤ 12 words', longV.length === 0, longV);
  ok('the longer words live in the conductor notes: every year item has a note; segments carry host lines', yr.every(d => d.note) && segs.every(s => s.host));
  // timers
  const short = allInputs.filter(i => i.kind !== 'join' && !(i.seconds >= 60)).map(i => `${i.seg}.${i.key}: ${i.seconds}`);
  ok('every phone input (join aside) has seconds ≥ 60', short.length === 0, short);
  ok('item rounds give each item ≥ 60 s', seg('year').itemSeconds >= 60 && seg('consensus').itemSeconds >= 60, `${seg('year').itemSeconds} / ${seg('consensus').itemSeconds}`);
  // Red split
  ok('red-asked.phone holds only `wearing` (yes/no); red-returned.phone.count is the number guess, scored there', Object.keys(seg('red-asked').phone).join() === 'wearing' && seg('red-asked').phone.wearing.kind === 'yesno' && seg('red-returned').phone?.count?.kind === 'number' && seg('red-returned').phone.count.max === 'players' && seg('red-returned').scoring.ranks.join() === '30,14,7');
  // scoring intro
  const pts = seg('prophecy').tv.points;
  ok('prophecy.tv.points: one short line on the scoring in days', typeof pts === 'string' && /days/.test(pts) && /1 January 2026/.test(pts) && words(pts) <= 13, pts);
  ok('the scoring explanation is in the Prophecy\'s host notes', (seg('prophecy').host.intro || []).some(l => /score in days/.test(l)));
  // ghost name
  const g = content.ghost;
  ok('ghost.titles: named "ghost of 2026", closed "ghost of 2026 (not responding)"', g.titles.named === 'ghost of 2026' && g.titles.closed === 'ghost of 2026 (not responding)' && g.titles.unnamed === 'System');
  const titled = []; const wt = (v, at) => { if (Array.isArray(v)) v.forEach((x, i) => wt(x, at + '/' + i)); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (k === 'title' && typeof x === 'string') titled.push([at, x]); else wt(x, at + '/' + k); } };
  wt({ haunts: g.haunts, reveal: g.reveal, midnight: g.midnight }, '');
  const bare = titled.filter(([, t]) => /^2026/.test(t)).map(([a, t]) => `${a}: ${t}`);
  ok(`no ghost dialog is titled a bare "2026" (${titled.length} titles)`, bare.length === 0 && titled.every(([, t]) => ['System', 'ghost of 2026', 'ghost of 2026 (not responding)'].includes(t)), bare);
  ok('midnight dialogs are titled "ghost of 2026 (not responding)"', g.midnight.phone.title === g.titles.closed && g.midnight.tv.title === g.titles.closed);
  // year: no category before the reveal
  const CAT = /\b(past|future|futures|scheduled|unknowable|unknown|happened|hasn't|has not|will|next)\b/i;
  const y = seg('year');
  const visible = [['label', y.label], ['title', y.title], ...tvStrings(y).map(t => ['tv', t]), ...Object.values(content.voice.year.phone).map(t => ['voice', t]),
    ...(typeof content.voice.year.counter === 'object' ? [['counter', content.voice.year.counter.question]] : []), ...yr.flatMap(d => [[d.id + ' teaser', d.teaser], [d.id + ' prompt', d.prompt]])];
  const leaks = visible.filter(([, t]) => CAT.test(t)).map(([k, t]) => `${k}: ${t}`);
  ok('Year: no title, TV line, phone line, teaser or prompt names past / future / unknowable', leaks.length === 0, leaks);
  ok('Year: no category mark on the TV (tv.item is gone) and "Never" on every item', !y.tv.item && y.phone.guess.neverOn === 'all' && y.phone.guess.never === 'Never');
  ok('Year: the title is neutral', y.title === 'WHAT YEAR?');
  // the user's own edits (commit 195393e and the uncommitted U lines) survive
  const U = 'The room has decided: [median]. If it happens earlier, the universe was wrong.';
  const userPrompts = { P2: 'What was the longest year?', P19: 'What year was the first Brazilian butt lift?', P20: 'The last dinosaur dies. What year?', P21: 'Invention of the tea bag. What year?', P22: 'The first dog gets voting rights. What year?', U2: 'Tonight is remembered for the last time. What year?' };
  ok('the user\'s edited prompts and the U reveal line are kept word for word', Object.entries(userPrompts).every(([id, p]) => yr.find(d => d.id === id).prompt === p) && yr.filter(d => d.cat === 'unknowable').every(d => d.reveal === U) && content.voice.prophecy.phone.vote === 'pick who wins. just remember.' && content.voice.ghosts.phone.draw === 'draw what followed you this year.');
  ok('STORY §3 states the version 2 screen rules', story.includes('**Screen rules (the user\'s test notes, 2026-12-31, version 2).**'));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
