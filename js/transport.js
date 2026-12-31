// transport.js — the encrypted relay over public MQTT brokers (DESIGN §1, verified in spike/).
//
// Phone → host: each message is kept in an outbox (also in localStorage) and published to
//   <ns>/<room>/up/<pid> with QoS 1, immediately and then every RESEND_MS until the host
//   acknowledges its id in a broadcast.
// Host → phones: one broadcast on <ns>/<room>/state about every BROADCAST_MS (QoS 0). It carries the
//   slide, the input spec and the acked ids. The host never sends per-player messages.
// Brokers: the host connects to all of them at once; a phone tries them in order and moves on when
//   no connection comes up within FAILOVER_MS, or when it hears no broadcast for SILENCE_MS.
// Encryption: AES-GCM with the 128-bit key from the URL fragment. Without crypto.subtle (plain http on
//   a LAN, plan B) or with key "none", messages travel as plain JSON.
//
// Swappable: host.js and play.js use only hostTransport() / phoneTransport() and the returned objects.

import mqtt from '../vendor/mqtt.esm.js';

export const NS = 'way1';
export const DEFAULT_BROKERS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'];
export const RESEND_MS = 3000, BROADCAST_MS = 1000, MIN_GAP_MS = 300, FAILOVER_MS = 8000, SILENCE_MS = 12000;

// ---------- fragment: #r=<room>&k=<key>[&c=<token>][&brokers=<url,url>] ----------

export function parseFragment(hash = location.hash) {
  const q = new URLSearchParams(String(hash).replace(/^#/, ''));
  const brokers = q.get('brokers');
  return {
    room: q.get('r') || null,
    key: q.get('k') || null,
    token: q.get('c') || null,
    brokers: brokers ? brokers.split(',').filter(Boolean) : null,
  };
}

// base: the directory URL of the app, e.g. https://robingutzen.com/what-a-year/
export function joinUrl(base, { room, key, token = null, brokers = null }) {
  const q = new URLSearchParams({ r: room, k: key });
  if (token) q.set('c', token);
  if (brokers && brokers.join(',') !== DEFAULT_BROKERS.join(',')) q.set('brokers', brokers.join(','));
  return `${base.replace(/[^/]*$/, '')}#${q.toString().replace(/%2C/g, ',').replace(/%3A/g, ':').replace(/%2F/g, '/')}`;
}

// ---------- codec ----------

const enc = new TextEncoder(), dec = new TextDecoder();
const fromB64url = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));

// Plan B (3e): when every broker is plain ws:// on a LAN address, both sides travel in plaintext, so a host
// opened on localhost (a secure context, which could encrypt) still understands phones on plain http
// (no crypto.subtle). ws://localhost keeps encryption, so local test runs still exercise AES-GCM.
export const lanOnly = (brokers = []) => brokers.length > 0 && brokers.every(b => /^ws:\/\//.test(b) && !/^ws:\/\/(localhost|127\.)/.test(b));

export async function makeCodec(key, brokers = []) {
  const subtle = globalThis.crypto?.subtle;
  if (!key || key === 'none' || !subtle || lanOnly(brokers)) {
    return { encrypted: false, seal: async o => enc.encode(JSON.stringify(o)), open: async b => JSON.parse(dec.decode(new Uint8Array(b))) };
  }
  const k = await subtle.importKey('raw', fromB64url(key), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return {
    encrypted: true,
    async seal(o) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(JSON.stringify(o))));
      const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out;
    },
    async open(b) {
      const u = new Uint8Array(b);
      return JSON.parse(dec.decode(await subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, k, u.slice(12))));
    },
  };
}

const clientId = role => `way-${role}-${Math.random().toString(36).slice(2, 10)}`;
const topics = room => ({ up: pid => `${NS}/${room}/up/${pid}`, upAll: `${NS}/${room}/up/+`, state: `${NS}/${room}/state` });

// Registers the message handler once per client, not inside on('connect'): mqtt.js fires connect
// again on every reconnect (DESIGN §6 trap).
function connectOne(url, role, { onConnect, onMessage, log }) {
  const cl = mqtt.connect(url, { clientId: clientId(role), connectTimeout: 6000, reconnectPeriod: 2000, keepalive: 30, clean: true });
  cl.on('error', e => log?.(`error ${url} ${e.message}`));
  cl.on('connect', () => { log?.(`connected ${url}`); onConnect(cl); });
  cl.on('close', () => log?.(`closed ${url}`));
  cl.on('message', (t, p) => onMessage(t, p, cl));
  return cl;
}

// ---------- host ----------

// getBroadcast(): returns the object to broadcast (called once per tick).
// onMessage(msg): every decrypted phone message, duplicates included (the host dedups by id).
export async function hostTransport({ room, key, brokers = DEFAULT_BROKERS, getBroadcast, onMessage, log = () => {} }) {
  const codec = await makeCodec(key, brokers), T = topics(room);
  let last = 0, timer = null, closed = false, sent = 0;
  const conns = brokers.map(url => connectOne(url, 'host', {
    log,
    onConnect: cl => { cl.subscribe(T.upAll, { qos: 1 }); tick(); },
    onMessage: async (t, p) => {
      let m; try { m = await codec.open(p); } catch { return log('undecryptable message on ' + t); }
      try { await onMessage(m); } catch (e) { console.error('host onMessage', e); }
    },
  }));
  async function tick() {
    if (closed) return;
    clearTimeout(timer);
    last = Date.now();
    try {
      const body = await codec.seal(getBroadcast());
      for (const cl of conns) if (cl.connected) { cl.publish(T.state, body, { qos: 0 }); sent++; }
    } catch (e) { console.error('broadcast', e); }
    timer = setTimeout(tick, BROADCAST_MS);
  }
  timer = setTimeout(tick, 50);
  return {
    encrypted: codec.encrypted,
    // Bring the next broadcast forward after a change, but never closer than MIN_GAP_MS to the last.
    kick() { if (closed) return; clearTimeout(timer); timer = setTimeout(tick, Math.max(0, MIN_GAP_MS - (Date.now() - last))); },
    status: () => brokers.map((url, i) => ({ url, connected: conns[i].connected })),
    stats: () => ({ broadcasts: sent }),
    close() { closed = true; clearTimeout(timer); for (const c of conns) c.end(true); },
  };
}

// ---------- phone ----------

// onState(broadcast): every decrypted broadcast. Acks for this pid are handled here first.
export async function phoneTransport({ room, key, pid, brokers = DEFAULT_BROKERS, onState, storage = globalThis.localStorage, log = () => {} }) {
  const codec = await makeCodec(key, brokers), T = topics(room);
  const boxKey = `way:outbox:${room}:${pid}`;
  const outbox = new Map();
  try { for (const m of JSON.parse(storage.getItem(boxKey) || '[]')) outbox.set(m.id, m); } catch {}
  const persist = () => { try { storage.setItem(boxKey, JSON.stringify([...outbox.values()])); } catch {} };
  let bi = 0, cl = null, lastState = 0, sends = 0, closed = false, watchdog = null, seq = 0;

  function connect() {
    if (closed) return;
    const url = brokers[bi % brokers.length];
    const me = connectOne(url, 'phone', {
      log,
      onConnect: c => { c.subscribe(T.state, { qos: 0 }); lastState = Date.now(); flush(); },
      onMessage: async (t, p) => {
        let s; try { s = await codec.open(p); } catch { return; }
        lastState = Date.now();
        let changed = false;
        for (const id of s.acks?.[pid] || []) if (outbox.delete(id)) changed = true;
        if (changed) persist();
        try { onState(s); } catch (e) { console.error('onState', e); }
      },
    });
    cl = me;
    clearTimeout(watchdog);
    watchdog = setTimeout(() => { if (cl === me && !me.connected) failover('no connection'); }, FAILOVER_MS);
  }
  function failover(why) {
    log(`failover from ${brokers[bi % brokers.length]}: ${why}`);
    try { cl?.end(true); } catch {}
    bi++; connect();
  }
  async function flush() {
    if (!cl?.connected) return;
    for (const m of outbox.values()) { sends++; cl.publish(T.up(pid), await codec.seal(m), { qos: 1 }); }
  }
  const resend = setInterval(flush, RESEND_MS);
  const silence = setInterval(() => {
    if (cl?.connected && brokers.length > 1 && Date.now() - lastState > SILENCE_MS) failover('no broadcast');
  }, 2000);
  // A phone that wakes from sleep reconnects at once instead of waiting for mqtt.js's backoff.
  const wake = () => { if (document.visibilityState === 'visible') { if (cl && !cl.connected) cl.reconnect(); flush(); } };
  globalThis.document?.addEventListener('visibilitychange', wake);
  connect();

  return {
    encrypted: codec.encrypted,
    // Queue a message; returns its id. type: 'join' | 'answer' | 'cmd' (ARCHITECTURE § Messages).
    send(body) {
      const id = `${pid}-${Date.now().toString(36)}-${(seq++).toString(36)}`;
      const m = { ...body, id, pid, t: Date.now() };
      outbox.set(id, m); persist(); flush();
      return id;
    },
    pending: () => outbox.size,
    stats: () => ({ pending: outbox.size, sends, broker: brokers[bi % brokers.length], connected: !!cl?.connected, lastState }),
    close() { closed = true; clearInterval(resend); clearInterval(silence); clearTimeout(watchdog); globalThis.document?.removeEventListener('visibilitychange', wake); cl?.end(true); },
  };
}
