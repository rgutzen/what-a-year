// state.js — the host's game state: one JSON object, persisted to localStorage on every change.
// The host browser is the only place game state lives (DESIGN §1). No DOM: Node can import this.
//
// Shape (see ARCHITECTURE.md § State for the contract):
// { v, room, key, token, brokers, createdAt,
//   players: {pid: {pid, name, sigil, joinedAt, seenAt}},
//   seen:    {pid: [msgId...]}            every message id ever received (dedup)
//   recent:  {pid: [[msgId, t]...]}       ids to acknowledge in the broadcast (last ACK_KEEP, ACK_MS)
//   inputs:  {inputId: {id, kind, spec, run, seg, owner, to, openedAt, until, closed}}
//   answers: {inputId: {pid: {value, t}}}
//   awards:  {run: [{pid, days, reason}]}  scored awards; replaced when a run is scored again
//   manual:  [{pid, days, reason, run, t}] the conductor's overrides (spoken fallback)
//   rounds:  {segId: {...}}               each round module's own data (ctx.store)
//   timeline: <timeline.js data>
//   view:    {slide: {archetype, data, mode, w}, input: inputId|null, per: {pid: {input, overlay}},
//             say: string, alert: {...}|null, step: n}
// }

export const STATE_VERSION = 1;
export const ACK_KEEP = 16, ACK_MS = 30000;
export const STORAGE_KEY = 'way:host';

const rand = n => { const b = new Uint8Array(n); crypto.getRandomValues(b); return b; };
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
export const b64url = b => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function newGame({ brokers, now = Date.now() } = {}) {
  return {
    v: STATE_VERSION,
    room: hex(rand(5)),
    key: b64url(rand(16)),
    token: b64url(rand(12)),
    brokers: brokers || null,
    createdAt: now,
    players: {}, seen: {}, recent: {}, inputs: {}, answers: {}, awards: {}, manual: [], rounds: {},
    timeline: null,
    view: { slide: null, input: null, per: {}, say: '', alert: null, step: 0 },
  };
}

// ---------- messages and acknowledgement ----------

// Returns true if the message is new. Every received id (new or duplicate) is acknowledged again,
// because a resend means the phone has not seen the ack yet.
export function receive(s, msg, now = Date.now()) {
  const { pid, id } = msg;
  if (!pid || !id) return false;
  const seen = (s.seen[pid] ||= []);
  const fresh = !seen.includes(id);
  if (fresh) seen.push(id);
  const r = (s.recent[pid] ||= []).filter(([x]) => x !== id);
  r.push([id, now]);
  s.recent[pid] = r.slice(-ACK_KEEP);
  if (s.players[pid]) s.players[pid].seenAt = now;
  return fresh;
}

export function acks(s, now = Date.now()) {
  const out = {};
  for (const [pid, r] of Object.entries(s.recent)) {
    const ids = r.filter(([, t]) => now - t < ACK_MS).map(([id]) => id);
    if (ids.length) out[pid] = ids;
  }
  return out;
}

// ---------- players ----------

export function join(s, pid, { name, sigil = null }, now = Date.now()) {
  const p = s.players[pid];
  const clean = String(name || '').trim().slice(0, 40) || 'Someone';
  if (p) { p.name = clean; if (sigil) p.sigil = sigil; p.seenAt = now; return p; }
  return (s.players[pid] = { pid, name: clean, sigil, joinedAt: now, seenAt: now });
}
export const players = s => Object.values(s.players).sort((a, b) => a.joinedAt - b.joinedAt);

// ---------- inputs and answers ----------

// owner: 'round' (answers go to the round module) or any other string (host.js routes it, e.g.
// 'ghost'). to: null for everyone, or a list of pids (per-player input or overlay).
export function openInput(s, { id, kind, spec = {}, run = null, seg = null, owner = 'round', to = null, until = null, overlay = false }, now = Date.now()) {
  s.inputs[id] = { id, kind, spec, run, seg, owner, to, overlay, openedAt: now, until, closed: false };
  s.answers[id] ||= {};
  return s.inputs[id];
}
export function closeInput(s, id) { if (s.inputs[id]) s.inputs[id].closed = true; }

// Stores an answer. Returns false when the input is closed, unknown or not addressed to this pid.
// The first answer wins: a phone sends once per input (ARCHITECTURE § Inputs).
export function answer(s, pid, inputId, value, now = Date.now()) {
  const inp = s.inputs[inputId];
  if (!inp || inp.closed) return false;
  if (inp.to && !inp.to.includes(pid)) return false;
  const a = (s.answers[inputId] ||= {});
  if (a[pid]) return false;
  a[pid] = { value, t: now };
  return true;
}
export const answersOf = (s, inputId) => Object.fromEntries(Object.entries(s.answers[inputId] || {}).map(([p, a]) => [p, a.value]));
export const inputsOfRun = (s, run) => Object.values(s.inputs).filter(i => i.run === run);

// ---------- scores ----------

export function setAwards(s, run, list) { s.awards[run] = list.filter(a => a && a.pid && Number.isFinite(a.days)); }
export function addManual(s, { pid, days, reason = 'manual', run = null }, now = Date.now()) {
  s.manual.push({ pid, days: Math.round(days), reason, run, t: now });
}
// Days per player, every joined player starting at 0 (1 January 2026, SCORE_YEAR).
export function scores(s) {
  const out = Object.fromEntries(Object.keys(s.players).map(p => [p, 0]));
  for (const list of Object.values(s.awards)) for (const a of list) if (a.pid in out) out[a.pid] += a.days;
  for (const a of s.manual) if (a.pid in out) out[a.pid] += a.days;
  return out;
}

// Scores run through the year that ends tonight (user, 2026-12-31): day 0 = 1 January 2026,
// day 364 = 31 December 2026 (tonight); 365 and beyond read 2027, "ahead of time".
export const SCORE_YEAR = 2026;
// Day n as a date string (STORY §2).
export function dayToDate(n) {
  const d = new Date(Date.UTC(SCORE_YEAR, 0, 1 + Math.round(n)));
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

// ---------- persistence ----------

export class Store {
  constructor(storage = globalThis.localStorage, key = STORAGE_KEY) { this.storage = storage; this.key = key; this.timer = null; }
  load() {
    try {
      const s = JSON.parse(this.storage.getItem(this.key) || 'null');
      return s && s.v === STATE_VERSION ? s : null;
    } catch { return null; }
  }
  // Writes synchronously: a reload right after a change must find it (DESIGN §1, host reload).
  save(s) {
    try { this.storage.setItem(this.key, JSON.stringify(s)); return true; }
    catch (e) { console.error('host state not saved', e); return false; }
  }
  clear() { this.storage.removeItem(this.key); }
}
