# Content format

The content is data in ES modules under `content/`, transcribed from
`STORY.md` (item 2a). The host imports `content/index.js` and uses its
default export. Without that file, or with `host.html?content=demo`, the host
runs the three-segment `DEMO` in `js/host.js`. Text is verbatim from
`STORY.md`. Placeholders such as `[Name]`, `[k]`, `[n]` and `[answer]` stay
in the strings, and round modules fill them.

## Version 2 (SPECS §5, item 5a)

- **TV = phone.** Wherever a phone input has a `prompt`, the segment's `tv` block holds the same string
  (`test/content.mjs` lists the 13 pairs). Year items: the phone spec has no prompt; both screens show
  `decks.year[].prompt`. Consensus: both show `question`.
- **Short screens.** Prompts ≤ 15 words, TV and reveal lines ≤ 13, phone voice lines ≤ 12. The rest is in
  `host` (the conductor's notes, spoken) and in `note` on year and consensus items (conductor only, after the
  reveal; it may contain the answer).
- **New fields:** `prophecy.tv.points` (the scoring in one line), `prophecy.tv.reveal`, `minute.tv.reveal`,
  `descendants.tv.vote` / `tv.reveal` (short TV versions of lines the code used to take from `host`),
  `red-returned.phone.count` and `red-returned.tv.prompt`, `phone.*.seconds` (≥ 60 on every input but join),
  `thennow.phone.write.prompt`, `sealed.phone.predict.prompt`, `meta.onPhone`, `year.phone.guess.neverOn: 'all'`.
- **Removed:** `red-asked.phone.count`, `red-asked.scoring`, `year.tv.item`, `year.phone.guess.prompt`.
- **Ghost:** `titles.named = 'ghost of 2026'`, `titles.closed = 'ghost of 2026 (not responding)'`; every dialog
  title that was "2026" now reads one of these.

The examples below predate version 2 in places; `content/rounds.js` is the reference.

## Top level: `content/index.js`

```js
export default {
  meta: { title: 'What a Year', start: '2026-12-31T20:00', day0: '2027-01-01' },
  segments: [ /* 15 segments, in the running order of STORY §0 */ ],
  forks: [['year', 'thennow'], ['consensus', 'descendants']],   // SPECS §G, dec-66720719
  decks: { year: [...], consensus: [...], oracle: { persona: '...', cards: [...] } },
  voice: { end: {...}, prophecy: {...}, /* one per segment id */ midnight00: {...} },
  sections: [...],          // STORY §1.2 transition lines
  haunts: [...],            // optional here; see § Haunt points
};
```

2a can split the file, for example into `content/decks.js` and
`content/voice.js`, and import the parts into `index.js`. Only `index.js` is
loaded by name.

## Segments

Each segment is one row of `STORY.md` §0. The ids and kinds below are fixed:
round modules (`js/rounds/<kind>.js`), deps and haunt points refer to them.

| # | `id` | `kind` | `label` | flags |
|---|---|---|---|---|
| 1 | `end` | `end` | THE END | fixed |
| 2 | `prophecy` | `prophecy` | Round 9 | |
| 3 | `red-asked` | `red` | Round 8 | |
| 4 | `year` | `year` | Round 7 | droppable, repeatable, items |
| 5 | `minute` | `minute` | Round 6 | |
| 6 | `thennow` | `thennow` | Round 5 | droppable |
| 7 | `ghosts` | `ghosts` | Round 4 | |
| 8 | `red-returned` | `red` | Round 8, returned | deps `red-asked` |
| 9 | `consensus` | `consensus` | Round 3 | droppable, repeatable, items |
| 10 | `descendants` | `descendants` | Round 2 | droppable |
| 11 | `oracle` | `oracle` | Round 1 | items (added at runtime) |
| 12 | `sealed` | `sealed` | Round −1 | fixed |
| 13 | `minute-again` | `minute` | Round 6, again | deps `minute` |
| 14 | `midnight` | `midnight` | Round 0 | fixed |
| 15 | `beginning` | `beginning` | THE BEGINNING | fixed, deps `prophecy` |

The players' ghost drawings are kind `ghosts`, plural. `js/ghost.js` is the
ghost of 2026, the engine, which is something else.

### Fields every segment has

| Field | Type | Meaning |
|---|---|---|
| `id`, `kind` | string | as in the table |
| `label` | string | the slide label ("ROUND 7") |
| `title` | string | "WHAT YEAR?" |
| `minutes` | number | the planned length (STORY §0) |
| `section` | `'end'｜'past'｜'present'｜'future'｜'beginning'` | STORY §1.2 |
| `w` | number 0–1 | the weirdness dial (DESIGN §4.3). Use one value; where DESIGN gives a range, use its upper end |
| `mode` | `'wheel'｜'droste'` | DESIGN §4.4: droste for `thennow`, `red-returned`, `descendants`, `oracle` and `minute-again` |
| `deps` | string[] | segments that must play first. Default `[]` |
| `droppable` | bool | a fork may drop this segment. Set only on `year`, `thennow`, `consensus` and `descendants` |
| `repeatable` | bool | a rewind may replay its items. Set on `year` and `consensus` |
| `fixed` | bool | never dropped, and no replay is inserted while it runs |
| `tv` | object | text on the TV, per step (below) |
| `phone` | object | the input spec(s) the round sends (`ARCHITECTURE.md` § Input components) |
| `host` | string[] | the host's spoken lines, verbatim; keyed lines go in an object, e.g. `{ intro: [...], reveal: [...] }` |
| `fallback` | string | the spoken fallback, verbatim |
| `scoring` | object | award values in days, so the numbers live in one place |
| `transition` | string | optional: the entering transition (DESIGN §4.5) |
| `from` | string | optional: the segment whose stored data this one reads (`red-returned`, `minute-again`), via `ctx.peek(from)` |

Item-heavy segments also have `items` (item ids, or `{id, cat}`), `opener`
(the first item's id) and `timer` (seconds for the whole round). The items
themselves live in `decks`.

## One example per round kind

Strings are shortened with `…` here. The content files carry them in full.

```js
// end — #1 THE END. The lobby (threshold) comes before it and is not a segment.
{ id: 'end', kind: 'end', label: 'THE END', title: 'FINAL RESULTS', minutes: 2, section: 'end', w: 0.15, mode: 'wheel', fixed: true,
  tv: { before: { title: 'WHAT A YEAR', prompt: 'Join on your phone.' }, results: { title: 'FINAL RESULTS' } },
  phone: { join: { kind: 'join', prompt: 'Your name, as the people in this room know you.' } },
  host: ['Good evening, and welcome to the end. This is the final scoreboard.', '…'],
  fallback: 'the host speaks the lines; players keep score on paper.' }

// prophecy — #2, vote on players
{ id: 'prophecy', kind: 'prophecy', label: 'ROUND 9', title: 'THE PROPHECY', minutes: 1.5, section: 'end', w: 0.2, mode: 'wheel',
  tv: { prompt: 'Who will win tonight?' },
  phone: { vote: { kind: 'vote-players', prompt: 'Who will win tonight?', self: true } },
  scoring: { chosen: 30, believer: 7 },
  host: { intro: ['Before anything happens, we decide how it ends.'], reveal: ['The room has spoken. [Name] starts on the 31st of January. …'] },
  fallback: 'show of hands.' }

// red — #3 (phase 'ask') and #8 (phase 'reveal'); one module, two segments
{ id: 'red-asked', kind: 'red', phase: 'ask', label: 'ROUND 8', title: 'RED', minutes: 1, section: 'past', w: 0.3, mode: 'wheel',
  tv: { prompt: 'Are you wearing red underwear right now? Nobody will see your answer.', after: 'The answer exists. You will see it later.' },
  phone: { wearing: { kind: 'yesno', prompt: 'Are you wearing red underwear right now? Nobody will see your answer.', seconds: 60 } },   // v2: only yes/no
  host: ['In Italy, Spain and much of Latin America, red underwear …', 'We will not check. …'], fallback: 'at #8, everyone closes their eyes …' }
{ id: 'red-returned', kind: 'red', phase: 'reveal', from: 'red-asked', deps: ['red-asked'], label: 'ROUND 8, RETURNED', title: 'RED', minutes: 1,
  section: 'present', w: 0.6, mode: 'droste', transition: 'dive',
  tv: { intro: 'A question from the beginning has found its answer.', prompt: 'How many of the people playing are wearing red underwear?', answer: '[k] of [n] of you are wearing red underwear.' },
  phone: { count: { kind: 'number', prompt: 'How many of the people playing are wearing red underwear?', min: 0, max: 'players', seconds: 60 } },   // v2: the scored guess
  scoring: { ranks: [30, 14, 7] }, host: ['…'], fallback: 'the hands-up count from #3.' }

// year — #4, item-heavy, group choice; items in decks.year
{ id: 'year', kind: 'year', label: 'ROUND 7', title: 'WHAT YEAR?', minutes: 6, section: 'past', w: 0.35, mode: 'wheel',
  droppable: true, repeatable: true, opener: 'P1', timer: 360, itemSeconds: 60,
  items: [{ id: 'P1', cat: 'past' }, { id: 'S1', cat: 'scheduled' }, { id: 'U2', cat: 'unknowable' } /* all 19 */],
  tv: { intro: 'Every event has a year. Guess it.', official: 'The room has decided: [median].' },
  phone: { guess: { kind: 'number', era: true, neverOn: 'all', never: 'Never', seconds: 60 } },   // v2: no prompt here: both screens show the item's prompt; Never on every item
  scoring: { ranks: [30, 14, 7], exact: 30, never: 30 }, host: { intro: ['Round 7. What year? …'] }, fallback: 'players call out years; …' }

// minute — #5 (run 1) and #13 (run 2, compares with run 1)
{ id: 'minute', kind: 'minute', run: 1, label: 'ROUND 6', title: 'HOW LONG IS A MINUTE?', minutes: 1.5, section: 'past', w: 0.4, mode: 'wheel',
  tv: { prompt: 'Close your eyes. Tap START. Tap STOP when you think one minute has passed. …' },
  phone: { tap: { kind: 'timed-tap', prompt: 'close your eyes. the minute starts when you do.', start: 'START', stop: 'STOP' } },
  scoring: { target: 60000, ranks: [30, 14, 7] }, host: ['…'], fallback: '…' }
{ id: 'minute-again', kind: 'minute', run: 2, from: 'minute', deps: ['minute'], label: 'ROUND 6, AGAIN', title: 'A MINUTE, LATER',
  mode: 'droste', transition: 'dive', w: 0.7, /* tv, phone, scoring as above */ }

// thennow — #6, two-field long text with "Only for me"
{ id: 'thennow', kind: 'thennow', label: 'ROUND 5', title: 'THEN / NOW', minutes: 4.5, section: 'past', w: 0.45, mode: 'droste', droppable: true,
  phone: { write: { kind: 'longtext', seconds: 120, private: { label: 'Only for me' }, fields: [
    { key: 'then', prompt: 'On the 1st of January 2026, it was true that I …', hint: 'something that is no longer true', max: 200 },
    { key: 'now', prompt: 'Now it is true that I …', hint: 'something that wasn\'t true back then', max: 200 } ] } },
  tv: { pair: 'On the 1st of January 2026, it was true that I [then]. Now it is true that I [now].', last: 'This one belongs together.' },
  scoring: { everyone: 14 }, host: ['…'], fallback: 'paper slips in two hats; …' }

// ghosts — #7, drawing, then guess-the-author
{ id: 'ghosts', kind: 'ghosts', label: 'ROUND 4', title: 'THE GHOST OF 2026', minutes: 6, section: 'past', w: 0.5, mode: 'wheel',
  phone: { draw: { kind: 'draw', seconds: 150, prompt: 'Draw the ghost of your 2026: …' },
           guess: { kind: 'guess-author', seconds: 90, prompt: 'Who drew ghost [n]?', count: 3 } },
  scoring: { correct: 14, artist: 3 }, reveal: { count: 4 }, host: ['Every year leaves a ghost. …'], fallback: '…' }

// consensus — #9, item-heavy, choice + free text; questions in decks.consensus
{ id: 'consensus', kind: 'consensus', label: 'ROUND 3', title: 'CONSENSUS REALITY', minutes: 3.5, section: 'present', w: 0.7, mode: 'wheel',
  droppable: true, repeatable: true, opener: 'C2', timer: 210, itemSeconds: 20, items: ['C2', 'C3', 'C4' /* all 9 */],
  phone: { answer: { kind: 'choice', free: { prompt: 'Or say what is true: …', max: 40 } } },
  tv: { decree: 'By decision of this room, it is now true that: [answer].' },
  scoring: { majority: 21 }, host: ['In this round, truth is whatever most of you say. …'], fallback: 'show of hands.' }

// descendants — #10, short text, then vote on entries
{ id: 'descendants', kind: 'descendants', label: 'ROUND 2', title: 'THE DESCENDANTS', minutes: 3.5, section: 'future', w: 0.75, mode: 'droste',
  droppable: true,
  phone: { write: { kind: 'text', seconds: 90, max: 80, prompt: 'What do they find most absurd about how we lived?' },
           vote: { kind: 'vote-entries', prompt: 'Which one is the most absurd?' } },
  scoring: { perVote: 7 }, host: ['…'], fallback: 'entries read aloud; applause decides.' }

// oracle — #11, ask; items are the players' questions, added at runtime
{ id: 'oracle', kind: 'oracle', label: 'ROUND 1', title: 'THE ORACLE', minutes: 5.5, section: 'future', w: 0.85, mode: 'droste',
  itemHeavy: true, timer: 240,
  phone: { ask: { kind: 'ask', seconds: 90, max: 140, prompt: 'Ask the year one question. …', note: 'It may be read aloud, without your name.' } },
  tv: { end: 'Look at your phone. The year has answered you, too.' },
  scoring: { everyone: 14 }, host: ['…'], fallback: 'the host draws from a printed deck …' }

// sealed — #12, long text + confidence; exported to the time capsule
{ id: 'sealed', kind: 'sealed', label: 'ROUND −1', title: 'SEALED', minutes: 2.5, section: 'future', w: 0.6, mode: 'wheel', fixed: true,
  phone: { predict: { kind: 'longtext', seconds: 120, fields: [
    { key: 'prediction', prompt: 'One prediction for 2027, about you, this group or the world. Make it checkable.', max: 280 },
    { key: 'confidence', type: 'number', prompt: 'How sure are you? (0–100 %)', min: 0, max: 100 } ] } },
  tv: { reveal: '[n] predictions sealed until 31 December 2027.' }, scoring: { tonight: 0 }, host: ['…'], fallback: '…' }

// midnight — #14, the message in two modes
{ id: 'midnight', kind: 'midnight', label: 'ROUND 0', title: 'MIDNIGHT', minutes: 1.5, section: 'future', w: 0.25, mode: 'wheel', fixed: true,
  phone: { message: { kind: 'midnight', seconds: 90, prompt: 'A message for midnight.',
    keep: { label: 'Keep it for me', note: 'It stays on this phone. Nobody else will read it.' },
    share: { label: 'Share it with everyone at midnight', note: 'At 00:00 it appears on every phone, with your sigil and without your name.' } } },
  scoring: { everyone: 14 }, host: ['This is the only round that ends after the quiz does. …'], fallback: '…' }

// beginning — #15, the four steps and the loop
{ id: 'beginning', kind: 'beginning', label: 'THE BEGINNING', title: 'THE BEGINNING', minutes: 2, section: 'beginning', w: 1.0, mode: 'wheel',
  fixed: true, deps: ['prophecy'], transition: 'surface',
  tv: { steps: ['THE BEGINNING', 'The prophecy chose [X]. The year chose [Y].', '[Y] has lived until [date] 2027. …', 'Restart the year? [Yes]',
    'Welcome to our moment of shared reality.'], fulfilled: 'The prophecy fulfilled itself.' },
  host: ['We began at the end, so we finish at the beginning.', '…'], fallback: 'the host reads the paper scores.' }
```

In the demo, `number` is a stub kind: one closest-number question with a
fixed `answer`. It exists for item 1a and its test only.

## Decks

```js
decks.year = [   // STORY §4.1, all 19
  { id: 'P1', cat: 'past', teaser: 'Ten days go missing', opener: true,
    prompt: 'Thursday the 4th of October was followed directly by Friday the 15th of October. …',
    answer: 1582, approx: false, reveal: 'For ten days nobody was born, …', source: 'en.wikipedia.org/wiki/Gregorian_calendar: "…"',
    counter: 'written in 2026 about 1582, for people in 2027' },
  { id: 'P2', cat: 'past', answer: -46, /* 46 BCE: historians' numbering, no year 0 */ … },
  { id: 'P20', cat: 'past', answer: -66038942, approx: true, … },        // ≈: closest wins, no exact bonus
  { id: 'U2', cat: 'unknowable', answer: 'median', … },                   // the room's median; "Never" rule
];
decks.consensus = [   // STORY §4.2, all 9
  { id: 'C2', teaser: 'The length of 2026', opener: true, question: 'How long was 2026?',
    options: ['shorter than 2025', 'exactly as long', 'longer', "it isn't over", 'it never really started'],
    reveal: 'For the record, both had 365 days. The record has been outvoted.' },
  { id: 'C17', teaser: 'The colour of rain', question: 'Close your eyes and picture rain. …', options: [], freeOnly: true,
    reveal: 'By decision of this room, rain is [answer].' },
];
decks.oracle = { persona: '… (STORY §4.3, verbatim; it is the LLM system prompt)',
  cards: [ { name: 'The Thirtieth of February', answer: '…', echoes: 'year' } /* 50 cards; echoes: optional segment id */ ] };
```

Years use historians' numbering as integers: 46 BCE is `-46`, and there is no
year 0. The phone's BCE/CE switch produces exactly these values.

## Voice

The voice comes from `STORY.md` §4.4. There is one entry per segment id,
plus `midnight00` for the 00:00 row:

```js
voice.year = {
  counter: { question: 'written in 2026 about a year you are about to guess, for people in 2027', reveal: 'written in 2026 about [year], for people in 2027' },
  system: [ { at: 'after:P1', title: 'System', text: '10 days could not be found.', buttons: ['Search again', 'Let them go'] },
            { at: 'after:unknowable', text: 'The future has been edited.', buttons: ['Save', 'Save as…'] } ],
  phone: { input: 'type a year. any year. they all exist.', bce: 'before the counting started', never: '…' },
};
```

`system` entries are presence-only dialogs in the old System voice. The ghost
haunt points that act are separate (below).

## Haunt points (written by 2e into STORY §4.5; data used by 3a)

One entry per haunt point. 3a decides whether they live in
`content/haunts.js` (exported as `haunts` from `index.js`) or inside
`js/ghost.js`. The trigger names match the `timeline.js` events
(`ARCHITECTURE.md` § Ghost hooks).

```js
{ id: 'h3', at: { event: 'reveal', seg: 'year', n: 2 },          // the reveal of the 2nd item of Round 7
  where: 'tv+phone',                                              // 'tv' | 'tv+phone' | 'tv+all'
  dialog: { title: 'System', text: 'That one was too easy. Shall we do it again?', buttons: ['Again', 'Let it go'] },
  op: 'rewind', buttons: ['rewind', null] }                       // per button: an operation or null (presence)
// other triggers:
//   { event: 'enter', seg }  { event: 'exit', seg }  { event: 'timer', seg, elapsed: 30 }
//   { event: 'join', count: 10 }  { event: 'submit', seg, count: 'all' | n }
```
