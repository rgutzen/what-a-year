// timeline.js — the running order as data: a list of segments, a cursor, item queues and a history.
// The ghost of 2026 (SPECS §G) operates on this data through fork / rewind / skip / chaos / presence.
// The guard is deterministic: an operation is offered only if every segment's deps stay before it
// and every fixed segment keeps its position. Nothing is ever removed (dec-22791492).
//
// No DOM, no imports: this file runs in the browser and in Node (unit tests).
// All state lives in one JSON object (`data`), persisted by the host inside its own state.

export const VERSION = 1;
// Hook events, one per haunt trigger kind (SPECS §G, dec-66720719) plus bookkeeping:
//   enter    {seg, def, again}               segment start
//   exit     {seg, next}                     segment end; AWAITED before the next segment (a fork goes here)
//   item     {seg, item, run, n}             the n-th item of a segment starts (n from 1)
//   item-end {seg, item, run, n}
//   reveal   {seg, run, item, n}             a reveal; n = how many reveals this segment has had (n-th item)
//   timer    {seg, input, kind, elapsed, remaining}  once per second while an input with a deadline is open
//   join     {pid, name, count}              a phone joined (or re-joined)
//   submit   {pid, input, kind, run, seg, count, total}  a phone's answer was accepted
//   step     {seg, cmd, stepKey}             any conductor step (next / prev / reveal)
//   op       {op, args, by, result, seg}     a ghost or conductor operation was applied
// Only 'exit' is awaited (capped at hookTimeoutMs). Every other listener runs fire-and-forget, so a
// 30 s offer started from a 'submit' or 'reveal' hook never blocks messages or commands.
export const EVENTS = ['enter', 'exit', 'item', 'item-end', 'reveal', 'timer', 'join', 'submit', 'step', 'op'];
export const OPS = ['presence', 'fork', 'rewind', 'skip', 'chaos'];

// ---------- construction ----------

// segments: content segment objects (content/schema.md). Only structural fields are copied.
// forks: the fixed pairs a fork may decide between, e.g. [['year','thennow'], ['consensus','descendants']]
// (SPECS §G, dec-66720719). Both members of a pair must be droppable.
export function createData(segments, { forks = [] } = {}) {
  const defs = {}, items = {};
  for (const s of segments) {
    if (!s.id || !s.kind) throw new Error('segment needs id and kind: ' + JSON.stringify(s).slice(0, 80));
    if (defs[s.id]) throw new Error('duplicate segment id ' + s.id);
    defs[s.id] = {
      id: s.id, kind: s.kind,
      deps: [...(s.deps || [])],
      repeatable: !!s.repeatable,
      droppable: !!s.droppable,       // only a fork drops, and only these (#4, #6, #9, #10)
      fixed: !!s.fixed,               // never moves, never dropped, no replay is inserted while it runs
      itemHeavy: !!(s.items || s.itemHeavy),
      opener: s.opener || null,
      of: null,                       // set on replay instances (rewind into a finished segment)
    };
    if (defs[s.id].itemHeavy) items[s.id] = newQueue((s.items || []).map(itemRef));
  }
  for (const d of Object.values(defs)) for (const dep of d.deps)
    if (!defs[dep]) throw new Error(`segment ${d.id} depends on unknown ${dep}`);
  for (const pair of forks) {
    if (pair.length !== 2) throw new Error('a fork pair has two segments: ' + pair);
    for (const id of pair) if (!defs[id]?.droppable) throw new Error(`fork member ${id} is unknown or not droppable`);
  }
  const data = { v: VERSION, defs, order: segments.map(s => s.id), cursor: -1, played: [], dropped: [],
    forks: forks.map(p => [...p]), items, runs: {}, history: [], seq: 0 };
  const bad = checkOrder(data, data.order);
  if (bad) throw new Error('content order breaks its own deps: ' + bad);
  return data;
}

const itemRef = it => (typeof it === 'string' ? { id: it, cat: null } : { id: it.id, cat: it.cat ?? null });
const newQueue = pool => ({ pool, played: [], forced: [], current: null, ended: false });

// ---------- reading ----------

export const currentId = d => (d.cursor >= 0 && d.cursor < d.order.length ? d.order[d.cursor] : null);
export const current = d => d.defs[currentId(d)] || null;
export const upcoming = d => d.order.slice(d.cursor + 1);
export const isOver = d => d.cursor >= d.order.length;
export const queueOf = (d, seg = currentId(d)) => d.items[seg] || null;

// The source segment of a replay instance, or the segment itself. Rounds read content through this.
export const contentId = (d, seg) => d.defs[seg]?.of || seg;

// Returns null if `order` is legal, else a reason: every dep of a segment in the order is played
// or earlier in the order, and no segment in the order depends on a dropped one.
export function checkOrder(d, order) {
  for (let i = 0; i < order.length; i++) {
    const def = d.defs[order[i]];
    for (const dep of def.deps) {
      const j = order.indexOf(dep);
      if (j < 0) return `${order[i]} needs ${dep}, which would be gone`;
      if (j > i) return `${order[i]} would come before ${dep}`;
    }
  }
  return null;
}

// ---------- the guard: what the ghost may do now ----------

// A fork drops `drop` and keeps `keep`. Legal when both are still ahead of the cursor (neither
// playing nor played), the pair is declared, both are droppable and dropping keeps every dep.
export function canDrop(d, keep, drop) {
  const pair = d.forks.find(p => p.includes(keep) && p.includes(drop) && keep !== drop);
  if (!pair) return `${keep} / ${drop} is not a fork pair`;
  for (const id of pair) {
    if (d.order.indexOf(id) <= d.cursor) return `${id} is playing, played or dropped`;
    if (!d.defs[id].droppable) return `${id} is not droppable`;
  }
  return checkOrder(d, d.order.filter(x => x !== drop));
}

// The pairs a fork may decide right now: [[a, b], ...], each with both outcomes legal.
export function forkOptions(d) {
  return d.forks.filter(([a, b]) => !canDrop(d, a, b) && !canDrop(d, b, a)).map(p => [...p]);
}

// Items that a rewind may replay: played items of repeatable segments, not already forced again.
export function rewindCandidates(d) {
  const out = [];
  for (const [seg, q] of Object.entries(d.items)) {
    const def = d.defs[seg];
    if (!def.repeatable || def.of) continue;
    for (const p of q.played) {
      if (out.some(o => o.seg === seg && o.item === p.item)) continue;
      if (q.forced.includes(p.item) || q.current === p.item) continue;
      const inQueued = Object.values(d.defs).some(x => x.of === seg && d.order.indexOf(x.id) > d.cursor && d.items[x.id]?.pool.some(i => i.id === p.item));
      if (!inQueued) out.push({ seg, item: p.item });
    }
  }
  return out;
}

// A rewind that inserts a replay segment needs a running, non-fixed segment (no replay is slipped
// in during Sealed, Midnight or The Beginning). A rewind inside the running segment needs it to be
// repeatable and not yet ended. Returns null when a rewind is possible at all.
export function canRewind(d) {
  const cur = current(d);
  if (!cur) return 'evening not running';
  if (cur.fixed) return `${cur.id} is fixed`;
  return null;
}

export function forkArgs(d, args = {}) {
  if (args.keep && args.drop) return { keep: args.keep, drop: args.drop };
  const w = args.winner ?? args.keep;
  const pair = d.forks.find(p => p.includes(w));
  return pair ? { keep: w, drop: pair.find(x => x !== w) } : {};
}

export function canSkip(d) {
  const q = queueOf(d);
  return !!(q && !q.ended && remaining(d).length > 0);
}

// Every operation legal right now, with its arguments. The ghost picks from this list only.
export function offers(d) {
  const out = [];
  if (isOver(d) || d.cursor < 0) return out;
  out.push({ op: 'presence' });
  const f = forkOptions(d); if (f.length) out.push({ op: 'fork', pairs: f });
  const r0 = canRewind(d); if (!r0) { const r = rewindCandidates(d); if (r.length) out.push({ op: 'rewind', candidates: r }); }
  if (canSkip(d)) out.push({ op: 'skip' });
  out.push({ op: 'chaos', seg: currentId(d) });
  return out;
}

// { ok: true } or { ok: false, reason }. Same rules as offers(), checked against concrete args.
export function can(d, op, args = {}) {
  const no = reason => ({ ok: false, reason });
  if (!OPS.includes(op)) return no('unknown op ' + op);
  if (d.cursor < 0 || isOver(d)) return no('evening not running');
  switch (op) {
    case 'presence': case 'chaos': return { ok: true };
    case 'skip': return canSkip(d) ? { ok: true } : no('current segment has no items left to skip');
    case 'fork': {
      // args: {keep, drop} or {winner} (the other member of its pair is dropped)
      const { keep, drop } = forkArgs(d, args);
      if (!keep || !drop) return no(`no fork pair for ${JSON.stringify(args)}`);
      const why = canDrop(d, keep, drop);
      return why ? no(why) : { ok: true };
    }
    case 'rewind': {
      const why = canRewind(d); if (why) return no(why);
      const c = rewindCandidates(d);
      return c.some(x => x.seg === args.seg && x.item === args.item) ? { ok: true } : no(`cannot rewind ${args.seg}/${args.item}`);
    }
  }
}

// ---------- operations (mutate d; return a result object) ----------

function log(d, ev, payload, now = Date.now()) {
  const e = { n: ++d.seq, at: now, ev, seg: currentId(d), ...payload };
  d.history.push(e);
  return e;
}

// Apply a ghost operation. Throws if the guard refuses: callers check can() or use offers().
export function apply(d, op, args = {}, by = 'ghost', now = Date.now()) {
  const g = can(d, op, args);
  if (!g.ok) throw new Error('guard: ' + g.reason);
  let result = {};
  if (op === 'fork') {
    const { keep, drop } = forkArgs(d, args);
    d.order = d.order.filter(x => x !== drop);
    d.dropped.push(drop);
    result = { keep, drop };
  } else if (op === 'rewind') {
    const { seg, item } = args;
    const q = d.items[seg];
    if (currentId(d) === seg && !q.ended) {
      q.forced.push(item);
      result = { where: 'queue', seg, item };
    } else {
      // A replay instance: a one-item copy of the finished segment, inserted right after the cursor.
      const n = Object.values(d.defs).filter(x => x.of === seg).length + 1;
      const id = `${seg}~${n}`;
      d.defs[id] = { ...d.defs[seg], id, deps: [seg], fixed: false, of: seg, opener: null };
      d.items[id] = newQueue([{ id: item, cat: q.pool.find(i => i.id === item)?.cat ?? null }]);
      d.items[id].forced.push(item);
      d.order.splice(d.cursor + 1, 0, id);
      result = { where: 'segment', seg: id, of: seg, item };
    }
  } else if (op === 'skip') {
    d.items[currentId(d)].ended = true;
    result = { ended: currentId(d) };
  } else if (op === 'chaos') {
    result = { effect: args.effect ?? null };
  }
  log(d, 'op', { op, args, by, result }, now);
  return result;
}

// ---------- navigation (host and conductor) ----------

// Move to the next segment. Returns its id, or null when the evening is over.
export function advance(d, now = Date.now()) {
  const cur = currentId(d);
  if (cur) {
    if (!d.played.includes(cur)) d.played.push(cur);
    const q = d.items[cur]; if (q && q.current) endItem(d, now);
    log(d, 'exit', {}, now);
  }
  d.cursor = Math.min(d.cursor + 1, d.order.length);
  const id = currentId(d);
  if (id) log(d, 'enter', { again: d.played.includes(id) }, now);
  return id;
}

// Step back one segment (conductor mistake). The round's stored data is kept; the host calls resume.
export function retreat(d, now = Date.now()) {
  if (d.cursor <= 0) return currentId(d);
  log(d, 'exit', { back: true }, now);
  d.cursor -= 1;
  log(d, 'enter', { again: true }, now);
  return currentId(d);
}

// Items of the current (or given) segment that have not been played.
export function remaining(d, seg = currentId(d)) {
  const q = d.items[seg]; if (!q) return [];
  const done = new Set(q.played.map(p => p.item));
  return q.pool.filter(i => !done.has(i.id) && i.id !== q.current);
}

// What may play next in an item-heavy segment, for the group choice (STORY §1.4):
// a forced item (rewind) alone; the opener alone before anything played; otherwise up to n items,
// one per category in pool order while categories last, then filled from the rest. [] = round over.
export function itemCandidates(d, n = 3, seg = currentId(d)) {
  const q = d.items[seg]; if (!q) return [];
  if (q.forced.length) return [q.forced[0]];
  if (q.ended) return [];
  const left = remaining(d, seg);
  const def = d.defs[seg];
  if (def.opener && !q.played.length && left.some(i => i.id === def.opener)) return [def.opener];
  const picked = [], cats = [];
  for (const i of left) if (!cats.includes(i.cat)) cats.push(i.cat);
  for (const c of cats) { if (picked.length >= n) break; picked.push(left.find(i => i.cat === c).id); }
  for (const i of left) { if (picked.length >= n) break; if (!picked.includes(i.id)) picked.push(i.id); }
  return picked;
}

// Add items at runtime (the Oracle's questions are player-written).
export function addItems(d, seg, list) {
  const q = d.items[seg] || (d.items[seg] = newQueue([]));
  d.defs[seg].itemHeavy = true;
  for (const it of list.map(itemRef)) if (!q.pool.some(p => p.id === it.id)) q.pool.push(it);
}

// The key under which inputs, answers and awards of one play are stored.
// "seg" for a plain segment, "seg/item" for an item, "seg/item#2" for its second play (rewind).
export function runKey(d, seg, item) {
  const base = item ? `${contentId(d, seg)}/${item}` : contentId(d, seg);
  const n = d.runs[base] || 0;
  return n <= 1 ? base : `${base}#${n}`;
}

// Start an item; returns its run key. The item must be one of itemCandidates() or forced.
export function beginItem(d, item, now = Date.now()) {
  const seg = currentId(d), q = d.items[seg];
  if (!q) throw new Error(`${seg} has no items`);
  if (q.current) endItem(d, now);
  // Any unplayed item may start (the conductor can override the vote); a forced one is consumed.
  const fi = q.forced.indexOf(item);
  if (fi >= 0) q.forced.splice(fi, 1);
  else if (!remaining(d, seg).some(i => i.id === item)) throw new Error(`item ${item} is not playable in ${seg}`);
  const base = `${contentId(d, seg)}/${item}`;
  d.runs[base] = (d.runs[base] || 0) + 1;
  q.current = item;
  const run = runKey(d, seg, item);
  log(d, 'item', { item, run, replay: d.runs[base] > 1 }, now);
  return run;
}

export function endItem(d, now = Date.now()) {
  const seg = currentId(d), q = d.items[seg];
  if (!q || !q.current) return null;
  const item = q.current, run = runKey(d, seg, item);
  q.played.push({ item, run });
  q.current = null;
  log(d, 'item-end', { item, run }, now);
  return run;
}

// Record any other moment (reveal, step) so that the history is complete; returns the entry.
export const mark = (d, ev, payload = {}, now = Date.now()) => log(d, ev, payload, now);

// ---------- the wrapper with hooks ----------

// Timeline wraps `data` and emits the events above. The host keeps one instance and persists
// `timeline.data` inside its state on every onChange.
export class Timeline {
  constructor(data, { onChange = () => {}, hookTimeoutMs = 150000, now = () => Date.now() } = {}) {   // v2: a 30 s offer + a 60 s room vote + result lines fit
    this.data = data; this.onChange = onChange; this.hookTimeoutMs = hookTimeoutMs; this.now = now;
    this.listeners = Object.fromEntries(EVENTS.map(e => [e, []]));
  }
  static fromSegments(segments, opts = {}) { return new Timeline(createData(segments, opts), opts); }

  on(ev, fn) {
    if (!this.listeners[ev]) throw new Error('unknown event ' + ev);
    this.listeners[ev].push(fn);
    return () => { this.listeners[ev] = this.listeners[ev].filter(f => f !== fn); };
  }
  // Awaits every listener in turn, each capped at hookTimeoutMs. Errors are logged, never thrown.
  async emitAwait(ev, payload) {
    for (const fn of [...this.listeners[ev]]) {
      let timer;
      try {
        await Promise.race([Promise.resolve().then(() => fn(payload, this)),
          new Promise(r => { timer = setTimeout(r, this.hookTimeoutMs); })]);
      } catch (e) { console.warn('timeline hook', ev, e); }
      finally { clearTimeout(timer); }
    }
  }
  // Fire-and-forget: listeners start now; nobody waits for them.
  emit(ev, payload) {
    for (const fn of [...this.listeners[ev]]) {
      try { Promise.resolve(fn(payload, this)).catch(e => console.warn('timeline hook', ev, e)); }
      catch (e) { console.warn('timeline hook', ev, e); }
    }
  }
  _changed(e) { this.onChange(this.data, e); }

  get id() { return currentId(this.data); }
  get def() { return current(this.data); }
  get over() { return isOver(this.data); }
  get started() { return this.data.cursor >= 0; }
  upcoming() { return upcoming(this.data); }
  offers() { return offers(this.data); }
  can(op, args) { return can(this.data, op, args); }
  forkOptions() { return forkOptions(this.data); }
  rewindCandidates() { return rewindCandidates(this.data); }
  itemCandidates(n) { return itemCandidates(this.data, n); }
  remaining(seg) { return remaining(this.data, seg); }
  queue(seg) { return queueOf(this.data, seg); }
  contentId(seg = this.id) { return contentId(this.data, seg); }
  history() { return this.data.history; }
  // How many reveals / items the current segment has had (for "the n-th item" haunt points).
  count(ev, seg = this.id) { return this.data.history.filter(e => e.ev === ev && e.seg === seg).length; }

  async apply(op, args, by = 'ghost') {
    const result = apply(this.data, op, args, by, this.now());
    this._changed({ op, result });
    this.emit('op', { op, args, by, result, seg: this.id });
    return result;
  }
  // Await the 'exit' hooks (which may fork), then enter the next segment.
  async advance() {
    if (this.id) await this.emitAwait('exit', { seg: this.id, next: this.upcoming()[0] ?? null });
    const id = advance(this.data, this.now());
    this._changed({ ev: 'advance', id });
    if (id) this.emit('enter', { seg: id, def: this.def, again: this.count('enter', id) > 1 });
    return id;
  }
  async retreat() {
    const id = retreat(this.data, this.now());
    this._changed({ ev: 'retreat', id });
    if (id) this.emit('enter', { seg: id, def: this.def, again: true });
    return id;
  }
  beginItem(item) {
    const run = beginItem(this.data, item, this.now());
    this._changed({ ev: 'item', item, run });
    this.emit('item', { seg: this.id, item, run, n: this.count('item') });
    return run;
  }
  endItem() {
    const item = this.queue()?.current;
    const run = endItem(this.data, this.now());
    this._changed({ ev: 'item-end', run });
    if (run) this.emit('item-end', { seg: this.id, item, run, n: this.count('item-end') });
    return run;
  }
  addItems(seg, list) { addItems(this.data, seg, list); this._changed({ ev: 'items', seg }); }
  runKey(item) { return runKey(this.data, this.id, item); }
  // Record a moment in the history (reveal, step) and emit it.
  mark(ev, payload = {}) {
    const e = mark(this.data, ev, payload, this.now());
    this._changed(e);
    if (this.listeners[ev]) this.emit(ev, { seg: this.id, ...payload, n: this.count(ev) });
    return e;
  }
  // Emit without recording (timer, join, submit: too frequent for the history).
  signal(ev, payload = {}) { this.emit(ev, { seg: this.id, ...payload }); }
}
