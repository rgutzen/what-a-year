# ARCHITECTURE — What a Year

This file is the contract that the wave-2 items (2a–2f) and wave-3 items
(3a, 3b) build against in parallel. The code in `js/` implements it, and
`node test/e2e-core.mjs` checks it. When this file and the code disagree,
the code is wrong unless the item that owns the code says otherwise in its
report.

Vanilla ES modules with no build step. Two vendored libraries live in
`vendor/`: `mqtt.esm.js` 5.18.1 and `qrcode.mjs` (qrcode-generator 2.0.4).
Nothing loads from a CDN.

```mermaid
flowchart TB
  P[index.html · play.js<br/>inputs/*.js · conductor.js] -- "up/&lt;pid&gt;: join · answer · cmd<br/>(outbox, resend 3 s until acked)" --> B[(MQTT brokers)]
  B -- "up/+" --> H[host.html · host.js<br/>state.js · timeline.js]
  H -- "state: 1 broadcast/s<br/>(inputs, acks, scores, cond)" --> B
  B --> P
  H --> R[rounds/&lt;kind&gt;.js]
  H --> S[stage/index.js]
  H --> O[oracle.js]
  H --> G[ghost.js]
  R -. ctx .-> H
  G -. hooks .-> T[timeline.js]
```

## 1. Files and owners

| File | Owner | Role |
|---|---|---|
| `index.html`, `js/play.js` | 1a, then 3b | the phone: renders the broadcast and holds no round logic |
| `js/conductor.js` | 1a | the conductor panel on the phone that has `&c=<token>` |
| `host.html`, `js/host.js` | 1a, then 3b | the TV: state, timeline, routing, broadcast, settings |
| `js/transport.js` | 1a, then 3e | brokers, encryption, outbox, failover |
| `js/state.js` | 1a | host state helpers and persistence; no DOM, Node can import it |
| `js/timeline.js` | 1a | running order, guard, ghost operations, hooks; no DOM |
| `content/*.js` | 2a | the evening as data (`content/schema.md`) |
| `js/inputs/<kind>.js`, `css/phone.css` | 2b | phone input components |
| `js/rounds/<kind>.js`, `js/scoring.js` | 2c | host-side round logic |
| `js/oracle.js` | 2d | Mistral and the deck fallback |
| `js/stage/**`, `css/host.css` | 2f | the TV's look: archetypes, transitions, dialogs |
| `js/ghost.js` | 3a | the ghost of 2026 |
| `js/midnight.js` | 3b | 00:00 on the phones and the TV |
| `test/lib.mjs` | 1a | the shared test harness (§ 11) |

## 2. Loading: modules plug in by file

The host and the phone look for each module by its path. A missing module
falls back to a stub, so the evening runs at every stage of the build:

| Looked up | Export | Fallback |
|---|---|---|
| `content/index.js` | `default` | `DEMO` in `host.js` (three segments) |
| `js/rounds/<kind>.js`, for every `kind` in the content | `default` (a round module) | `STUB_ROUNDS[kind]`, else `STUB_ROUNDS.generic` (a round card the conductor steps past) |
| `js/stage/index.js` | `createStage(root, opts)` | `stubStage`: plain text, sets `#stage[data-archetype]` |
| `js/oracle.js` | `createOracle(opts)` | `stubOracle`: a seeded card from `content.decks.oracle.cards` |
| `js/ghost.js` | `createGhost(api)` | none: the evening runs without a ghost |
| `js/inputs/<kind>.js`, for every kind in `INPUT_KINDS` (`play.js`) | `default` (a component) | the stubs in `play.js` |

The host preloads every round kind at boot. The phone preloads every input
kind, so nothing loads in the middle of a round. The browser logs a 404 for
each module that does not exist yet. Tests count those 404s and do not fail
on them (`watch()` in `test/lib.mjs`).

`host.html?content=demo` forces the demo, and `e2e-core` uses it. Item 3b
may replace the file lookup with static imports, but it must keep the
fallbacks.

## 3. URLs

- The player link is `<base>#r=<room>&k=<key>[&brokers=<url,url>]`. The
  fragment never leaves the phone. `brokers` appears only when the list
  differs from `DEFAULT_BROKERS` (HiveMQ 8884, then EMQX 8084).
- The conductor link is the player link plus `&c=<token>`. It is shown only
  in the host settings (⚙, top right) as a QR code.
- The host is `host.html`. It restores the last game from `localStorage`
  (`way:host`). `?new` starts a new game. `?brokers=a,b` sets the relay,
  which is part of the game: a different list starts a new room.
  `?store=<key>` uses another storage key (tests).
- The key is 128-bit AES-GCM, base64url. The room is 10 hex characters. The
  topics are `way1/<room>/up/<pid>` (phone → host, QoS 1) and
  `way1/<room>/state` (host → phones, QoS 0).

## 4. Messages and the broadcast

### Phone → host

Each message is `{id, pid, t, type, …}`. The phone queues it in its outbox
(`localStorage` key `way:outbox:<room>:<pid>`) and resends it every 3 s until
its `id` appears in `broadcast.acks[pid]`. The host stores every id, so a
duplicate is acknowledged again and otherwise ignored.

| `type` | Fields | Host action |
|---|---|---|
| `join` | `name`, `sigil` (`{name, ink, shapes}` as in `mockup/engine.js`, or null) | adds or renames the player; emits `join` |
| `answer` | `input` (the input id), `value` (§ 7) | the first answer per player and input wins; it is refused after the input closes; emits `submit`, then `round.onItem` |
| `cmd` | `token`, `cmd`, `args`, `at` (the `stepKey` the conductor saw) | acted on only if `token` matches (§ 5) |

The `pid` is random and kept in `localStorage` (`way:pid:<room>`), so a phone
reload is the same player.

### Host → phones: the broadcast

The host sends one broadcast about every second. After a change it sends one
sooner, but never closer than 300 ms to the previous one. The broadcast is
the slide sync, the acknowledgement and the reload recovery. The host never
sends a per-player message: per-player content travels inside the one
broadcast.

```js
{ v: 1, t, room,
  phase: 'lobby' | 'live' | 'over',
  seg: { id, kind, label, title, w } | null,
  stepKey: '<cursor>.<step>',
  inputs: [ { id, kind, spec, until /* ms epoch or null */, done: [pid],
              to?: [pid],              // only these players see it
              per?: { pid: specPatch },// per-player spec, merged over spec
              overlay?: true } ],      // shown on top (the ghost's dialog on one phone)
  say: 'phone voice line for the waiting screen',
  players: [ { pid, name } ],          // no sigils (size); rounds put sigils into slides, not here
  scores: { pid: days },
  acks: { pid: [msgId] },              // ids received or re-received in the last 30 s, at most 16
  cond: { label, count, total, until, items, alert: { id, text, actions } | null, revealed } }
```

A phone shows the first non-overlay input that is addressed to it and that
it has not answered. It shows the first such overlay on top. With no input,
it shows `say` (or "look up."). Several open inputs form a queue: Red asks
yes/no, then the count. Drawings never travel back to the phones
(DESIGN §5).

## 5. Commands (the conductor)

| `cmd` | `args` | Effect |
|---|---|---|
| `next` | | `round.next(ctx)`: the result `'reveal'` reveals, `'done'` ends the segment (§ 6) |
| `prev` | | `round.prev(ctx)`; if that is missing or returns `'back'`, the host retreats one segment and calls `resume` or `start` |
| `reveal` | | reveal and score the current run (at most once per run) |
| `skip` | | timeline `skip` by the conductor: the item-heavy round ends after this item |
| `override` | `{kind: 'count', n}` or `{kind: 'winner', pid, days}` | `round.override(ctx, args)`; the result `'reveal'` re-reveals and re-scores. Without a round handler, `winner` adds a manual award |
| `award` | `{pid, days, reason}` | a manual award: the spoken fallback |
| `timer` | `{seconds}` | resets the deadline of the open inputs (0 = none) |
| `alert` | `{id, action}` | answers a conductor alert (the ghost's "exorcise") |

The step commands (`next`, `prev`, `reveal`, `skip`, `override`) run one at
a time in a queue. When their `at` differs from the current `stepKey`, the
host ignores them as stale. This turns a double tap, or a resend that
arrives late, into a single step. `award`, `timer` and `alert` bypass the
queue, so a veto works while a round awaits a vote. Messages never wait in
the queue. The host keyboard sends the same commands without a token: → or
space for next, ← for prev, `r` for reveal.

## 6. Round modules (`js/rounds/<kind>.js`, host side)

```js
export default {
  start(ctx),               // entering the segment: show the first slide, maybe open an input
  next(ctx),                // conductor "next" → undefined (stay) | 'reveal' | 'done'
  onItem(ctx, msg),         // an accepted answer: msg = {pid, input, value, kind, run}
  reveal(ctx),              // show the result (called once per run; again after an override)
  score(ctx),               // → [{pid, days, reason}] for ctx.run; replaces that run's awards
  // optional:
  prev(ctx),                // → 'back' to let the host retreat a segment
  resume(ctx),              // after a host reload or a retreat; default: re-show the saved slide
  onTimeout(ctx, inputId),  // an input's deadline passed (the host has closed it)
  onJoin(ctx, player),      // a late joiner
  override(ctx, args),      // spoken fallback (§ 5)
  chaos(ctx, effect),       // a ghost chaos effect for this round (3a calls it)
  end(ctx),                 // leaving the segment (the host closes its open inputs after this)
};
```

The default `next`, when a module has none: reveal if the run has not been
revealed, else `'done'`. The host calls `score` right after `reveal`, and
the awards are stored under `ctx.run`. Scoring a run again (an override, or
a rewind that gives a new run key) replaces or adds awards, and never
double-counts them.

### `ctx`

| Member | Meaning |
|---|---|
| `id`, `def`, `seg` | the timeline id (`year~1` for a replay), its timeline def, its content segment (the source's content for a replay) |
| `run` | the current run key: `seg`, `seg/item` or `seg/item#2` (getter) |
| `content` | the whole content module |
| `store` | this segment's persistent object (`state.rounds[id]`); mutate it, then `save()` |
| `peek(segId)` | another segment's store (`red-returned` reads `red-asked`) |
| `players()`, `name(pid)`, `scores()` | joined players `[{pid, name, sigil}]`, a name, days per pid |
| `show(archetype, data, {mode, w, transition})` | the stage (§ 8). `mode` and `w` default to the segment's; the slide is saved for reload |
| `update(patch)` | merges into the live slide's data (a tally, sigils arriving) |
| `dialog(spec)`, `counter(text)` | a System dialog on the TV, and the lying counter |
| `say(line)` | the phone's waiting-screen line |
| `ask(kind, spec, {to, per, seconds, until, overlay, owner, run})` | opens an input and returns its id |
| `close(inputId?)` | closes one input, or all of this segment's |
| `answers(inputId)` | `{pid: value}` |
| `inputs(run?)` | input records of a run, or of this segment |
| `wait(inputId, {need, seconds})` | resolves `{pid: value}` when `need` answers arrived or at the deadline |
| `vote(options, {seconds, prompt})` | the three-option group choice (STORY §1.4) → `{winner, tally}`; ties break at random |
| `items.candidates(n)`, `items.begin(id)` → run, `items.end()`, `items.remaining()`, `items.ended()`, `items.current()`, `items.add(list)` | item-heavy rounds (§ 9) |
| `timeline`, `oracle`, `stage`, `now()`, `save()`, `log()` | direct access when needed |

Awaiting `ctx.vote` or `ctx.wait` inside `next` is safe, because messages do
not wait for commands. It does block further step commands until the wait
resolves.

## 7. Input components (`js/inputs/<kind>.js`, phone side)

```js
export default {
  kind: 'number',
  render(spec, send, ctx) { /* return an HTMLElement */ },
};
// send(value): call once; play.js sends it with resend-until-acked and replaces the component.
// ctx: { pid, players: [{pid, name}], name, input: {id, kind, until}, local: {get, set}, say }
// The element may have el.destroy() for cleanup (timers, canvas listeners).
```

`play.js` keeps a component mounted while the same input id is open, so text
the player has typed survives the broadcasts. Use `data-*` hooks as you
like. Tests drive answers through `window.WAY.send(value)` (§ 11), so the
markup can change freely.

| `kind` | `spec` | `value` |
|---|---|---|
| `join` | `{prompt}` | `{name, sigil}`, sent as a `join` message |
| `number` | `{prompt, min, max, era: bool, never: bool}` | `{n}` with historians' numbering (46 BCE = −46), or `{never: true}` |
| `yesno` | `{prompt, yes, no}` | `{yes: bool}` |
| `text` | `{prompt, max, hint}` | `{text}` |
| `longtext` | `{prompt?, fields: [{key, prompt, hint, max, type?: 'number', min, max}], private?: {label}}` | `{fields: {key: value}, private?: bool}` |
| `choice` | `{prompt, options: [string], free?: {prompt, max}}` | `{option: index｜null, free: string｜null}` |
| `draw` | `{prompt}` | `{img: 'data:image/webp;base64,…'}`: 384 px, q≈0.6, ≤ 150 KB |
| `vote-players` | `{prompt, self: bool}` | `{pid}` |
| `vote-entries` | `{prompt, entries: [{id, text?}]}`; per player via `per` (own entry left out) | `{entry: id}` |
| `group-choice` | `{prompt, options: [{id, title}]}` | `{option: id}` |
| `guess-author` | `{prompt: 'Who drew ghost [n]?', items: [{n}]}` via `per` | `{guesses: {n: pid}}` |
| `timed-tap` | `{prompt, start, stop}` | `{ms}`, measured on the phone with `performance.now()` |
| `ask` | `{prompt, max, note}` | `{text}` |
| `midnight` | `{prompt, keep: {label, note}, share: {label, note}}` | `{text, share: true}`; a kept message calls `ctx.local.set('midnight', {text, t})` and sends `{share: false}` without the text |
| `dialog` (built in) | `{title, text, buttons: [label]}` | `{button: index}` |
| `show` (built in) | `{title, text}` | display only: an oracle card on its own phone |

The phone voice line for an input goes in `spec.voice`. The component shows
it.

## 8. The stage (`js/stage/index.js`, TV)

```js
export async function createStage(root, { joinUrl, qr /* svg string */, content }) → stage
stage.show(archetype, data, mode /* 'wheel'|'droste' */, w /* 0..1 */, transition /* name|null */) → Promise
stage.update(patch)                       // merge into the current slide's data, animate the change
stage.dialog({title, text, buttons, tilt}) → { clicked: Promise<index|null>, close() }
stage.counter(text)                       // the lying counter, bottom right
stage.setW(w)
```

A `transition` of `null` means no animation (reload, live update). Valid
names are `turn`, `seed`, `eclipse`, `freeze`, `thaw`, `file`, `dive` and
`surface`. With no transition named, the stage picks one by the mode rule in
DESIGN §4.5. The stage records every slide in its history, for the Droste
frames and the oracle thumbnails. Every archetype accepts `label`, `title`
and `counter`. The table gives the further fields:

| Archetype | Further data |
|---|---|
| `threshold` | `prompt, url, qr, players: [{pid, name, sigil}]` |
| `the-end` | `players, date: '31 December 2027'` |
| `round-card` | `upcoming: [label]` (the counter's list of rounds still to come) |
| `question` | `prompt, category?, input, count, total, until, options?: [string], tally?: {option: [pid]}` |
| `spiral` | `prompt, answer, answerLabel, guesses: [{pid, value}], closest: [{pid, name, value, days, rank}], line, approx?` |
| `crossed-pair` | `then: {text, pid}, now: {text, pid}, same: bool, sentence` |
| `gallery` | `entries: [{n, img, pid?, name?}], focus?: n, guesses?: {pid: count}` |
| `returned` | `prompt, answerLabel, nested: <history ref or slide>, guesses, closest` |
| `decree` | `question, options: [{label, pids}], decree, truths: [string]` |
| `museum` | `entries: [{acc: '2126.0042', text, votes, name?}]` |
| `oracle-card` | `question, card: {name, answer, source}, echo?: segId` |
| `seal` | `count, players` |
| `echo` | `rows: [{label: '20:11', values: [{pid, ms}], median}], steadiest?: {pid, name}` |
| `midnight` | `year: '2027', truths, messages: [{text, sigil}]` |
| `beginning` | `rows: [{pid, name, days, date, sigil}], prophecy: {pid, name}, winner: {pid, name}, step` |

Sigils arrive in `players()` from the host. The stage never reads the host
state directly.

## 9. The timeline (`js/timeline.js`): the running order as data

`data = {defs, order, cursor, played, dropped, forks, items, runs, history}`
is plain JSON and is persisted inside the host state. `order` is the list of
segment ids, and `cursor` indexes it. `history` is append-only:
`{n, at, ev, seg, …}` for `enter`, `exit`, `item`, `item-end`, `reveal`,
`step` and `op`.

### Item-heavy segments (`year`, `consensus`, `oracle`)

`items[seg] = {pool: [{id, cat}], played: [{item, run}], forced, current, ended}`.

- `itemCandidates(n = 3)` returns, in this order of precedence:
  1. a forced item alone (a rewind);
  2. the opener alone, before anything has played;
  3. otherwise one item per category in pool order, then filled from the
     rest. An empty list means the round is over.
- `beginItem(id)` returns the run key; any unplayed item can begin, which
  lets the conductor override the vote. `endItem()` closes the item.
- `addItems(seg, list)` adds items at runtime (the Oracle's questions).
- The round's own timer (`seg.timer`) lives in the round module. When the
  time is up, the module stops beginning items.

### Ghost operations and the guard (SPECS §G, dec-66720719)

| Operation | `apply(op, args)` | The guard allows it when |
|---|---|---|
| `presence` | `{}`; logs only | the evening is running |
| `fork` | `{winner}` or `{keep, drop}`; drops the loser from `order`, into `dropped` | the pair is in `forks` (`year`/`thennow`, `consensus`/`descendants`); both are still ahead of the cursor; both are `droppable`; nothing left in the order depends on the loser |
| `rewind` | `{seg, item}`. If `seg` is running, the item is forced next; otherwise a one-item replay segment `seg~n` is inserted right after the cursor. A replay scores again under `seg/item#k` | the item was played in a `repeatable` segment, is not already queued again, and the current segment is not `fixed` |
| `skip` | `{}`; marks the current item queue ended | the current segment is item-heavy with items left |
| `chaos` | `{effect}`; logs only; the effect is the round's `chaos(ctx, effect)` | the evening is running |

`offers()` lists every legal operation with its arguments:
`{op: 'fork', pairs}`, `{op: 'rewind', candidates: [{seg, item}]}` and so on.
`can(op, args)` returns `{ok, reason}`. `apply` throws when the guard
refuses. There is no reorder and no other drop. Fixed segments (`end`,
`sealed`, `midnight`, `beginning`) are never dropped and never forked.
`checkOrder` keeps deps before their dependants (`red-asked` before
`red-returned`, `minute` before `minute-again`, `prophecy` before
`beginning`).

### Hooks: one per haunt trigger

`timeline.on(event, fn)` returns an unsubscribe function. Payloads:

| Event | Payload | Haunt trigger |
|---|---|---|
| `enter` | `{seg, def, again}` | segment start |
| `exit` | `{seg, next}`; **awaited** before the next segment is entered (capped at 75 s), so a fork goes here | segment end |
| `item` / `item-end` | `{seg, item, run, n}` | the n-th item starts or ends |
| `reveal` | `{seg, run, item, n}`, where n counts this segment's reveals | the reveal of the n-th item |
| `timer` | `{seg, input, kind, elapsed, remaining}`, once per second while an input with a deadline is open | n seconds into a phase timer |
| `join` | `{seg, pid, name, count}` | a phone joins |
| `submit` | `{seg, pid, input, kind, run, count, total}` | a phone submits |
| `step` | `{seg, cmd, stepKey}` | any conductor step |
| `op` | `{op, args, by, result, seg}` | an operation was applied |

Every hook except `exit` runs fire-and-forget. A listener can start a 30 s
offer from `submit` or `reveal` without blocking messages or commands.

## 10. Ghost (`js/ghost.js`, item 3a)

```js
export async function createGhost(api) { /* register timeline hooks; return anything */ }
```

| `api` member | Meaning |
|---|---|
| `timeline`, `stage`, `content` | as above; `timeline.offers()` and `timeline.apply(op, args, 'ghost')` |
| `players()`, `state()`, `ctx()` | the players, the raw host state (read only), a fresh round ctx |
| `round()` | the current round module (for `chaos`) |
| `pickPlayer()` | a random player not chosen before; the list starts over when everyone has been chosen |
| `offer(pid, spec, {seconds: 30})` | a `dialog` overlay on that phone → `{button}` or null at the timeout |
| `notify({text, actions: ['exorcise']}, {seconds})` | a conductor alert → the action tapped, or null; `cancelAlert()` closes it |
| `vote(options, {seconds, prompt})` | the room's group choice, used for the fork |
| `save()`, `log()` | |

The offer flow is this. `pickPlayer()` chooses a player. The ghost then runs
`stage.dialog(spec)` on the TV, `offer(pid, spec)` on the phone and
`notify(...)` for the conductor, all at once. The first result wins: an
exorcise cancels the offer, a tap applies the button's operation, and
silence lets the ghost choose. The ghost closes whatever is left. A fork
runs `vote()` between the pair's two segment titles, inside an `exit` hook
or earlier.

## 11. Tests (`test/lib.mjs`)

| Helper | Use |
|---|---|
| `startServer()` | serves `what-a-year/` on a random port, the way Pages does → `{url, close}` |
| `launch()` | headless `/usr/bin/chromium` through `HTTPS_PROXY` |
| `relayFor(browser, base)` | the public brokers if one is reachable; else a local aedes broker with a loud "NOT VERIFIED AGAINST PUBLIC BROKERS"; `--public` makes that a failure; `--local` or `--brokers=` choose directly |
| `openHost(browser, base, {brokers, content: 'demo', fresh})` | the TV in its own context |
| `openPhone(browser, url, {name, sink})` | a phone in its own context (own `localStorage`) |
| `until(fn, {timeout, label})`, `checker()`, `newSink()`, `watch()` | polling, ✓/✗ lines, error collection |

The test API in the pages:

- **Host:** `window.WAY.{ready, state(), broadcast(), log, playerUrl(), conductorUrl(), timeline, stage, transport, cmd(name, args), api}`.
- **Phone:** `window.WAY.{ready, pid, pub(), joined(), join(name, sigil), send(value), tapOverlay(value), current(), stats(), cmd(name, args)}`.
  `cmd` works on the conductor phone only, and `forge()` sends a command
  with a wrong token.

## 12. Reload and failure behaviour

- **Host reload.** The host restores the state, the timeline and the last
  slide. It does not call `start` again: it calls `resume`, or re-shows the
  saved slide without a transition. Pending `wait`, `vote`, `offer` and
  `notify` promises are lost. Their inputs stay open until their deadline,
  then close, and no module acts on them. A round that needs its vote result
  after a reload must read `ctx.answers` in `resume`.
- **Phone reload.** The phone keeps its pid, its outbox and the input ids it
  has answered (`way:done:<room>:<pid>`). The host's `done` list covers a
  phone that has lost its storage.
- **Brokers.** The host connects to all brokers. A phone fails over after
  8 s without a connection, or after 12 s without a broadcast. On waking
  from sleep it reconnects at once.
- **No `crypto.subtle`** (plain http on a LAN, or `k=none`): messages travel
  as plain JSON. This is in place, but only item 3e verifies it.

## 13. Version 2 changes (2026-12-31, items 5a–5d; details in `../reports/5a.md`–`5c.md`)

These amend the sections above; where they disagree, this section wins.

- **§ 5 commands:** `close` closes the open answers (a round input stays open after its guide time until
  then, or until `next`); `close-dialogs` (TV key `d`) closes the ghost's TV-only dialogs; `timer` takes
  `{add}` seconds and works after the guide ran out.
- **§ 6 ctx.ask:** round inputs are soft by default (guide ≥ 60 s, the input record carries `soft`); `strict:
  true` keeps the old hard deadline (ghost offers, 30 s); `clock: false` shows no countdown (`noClock`; the minute
  rounds).
- **§ 4 broadcast `cond`:** adds `answered, total, missing, allIn, notes {seg, item}, scores, dialogs`, plus
  `input` and `board`. An item's note travels only after its reveal. The conductor phone never joins and shows
  no slide and no input.
- **§ 8 stage:** `stage.progress({segments: [{id, label, title, state}], at})` (state `done | current | next |
  dropped | replay`), drawn on every slide; archetype `scoreboard` (16 archetypes), shown as an extra step after
  every segment that awarded days; `data.onPhone` shows the "answer on your phone" cue; `data.points`; a question
  slide counts down only with `data.until`. Dialog placement is the stage's: "System" top right, the ghost's
  dialogs in varied seeded places; `place: 'center'` for set pieces. The opening slide takes `qrWifi`, `wifiName`,
  `wifiPass` (from ⚙, stored in this browser as `way:wifi`; stripped from the saved history).
- **§ 9 timeline:** the awaited `exit` hook cap is 150 s (offer 30 s + room vote 60 s). The Year round plays its
  opener, then two past-only votes, then a mix; categories never reach the slides; Never is on every item.
- **§ 10 ghost:** `openDialogs()`, `closeDialogs()`; TV-only presences stay until closed, at most two at a time
  (a third closes the oldest). Title after the reveal: `content.ghost.titles.named` ("ghost of 2026").
- **§ 11 tests:** hooks `WAY.progress()` and `WAY.ghost`; `evening.mjs --shots=<dir>` writes a TV, a player and
  a conductor frame per step.
