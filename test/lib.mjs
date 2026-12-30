// test/lib.mjs — shared harness for every test in what-a-year/test/ (ARCHITECTURE § Tests).
// Static server for the app, headless Chromium through the egress proxy, an optional local MQTT
// broker (aedes), isolated phones (one browser context each, so each has its own localStorage).
//
//   node test/lib.mjs --serve [port]   serve the app on http://localhost:<port>/ (default 8770)

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PUBLIC_BROKERS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'];
export const sleep = ms => new Promise(r => setTimeout(r, ms));

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.md': 'text/plain; charset=utf-8' };

// Serves ROOT like GitHub Pages: "/" → index.html, 404 for missing files. Returns {url, close}.
export function startServer(port = 0, root = ROOT) {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(root, p);
      if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
      fs.readFile(f, (e, d) => {
        if (e) { res.writeHead(404); return res.end('not found'); }
        res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
        res.end(d);
      });
    }).listen(port, '127.0.0.1', () => resolve({ url: `http://localhost:${srv.address().port}/`, close: () => srv.close() }));
  });
}

// Local MQTT over WebSocket (plan B broker, and offline tests). Returns {url, close}.
export async function startLocalBroker(port = 0) {
  const { Aedes } = await import('aedes');
  const { WebSocketServer, createWebSocketStream } = await import('ws');
  const aedes = await Aedes.createBroker();
  const wss = new WebSocketServer({ port });
  await new Promise(r => wss.on('listening', r));
  wss.on('connection', ws => aedes.handle(createWebSocketStream(ws)));
  return { url: `ws://localhost:${wss.address().port}`, close: () => { wss.close(); aedes.close(); } };
}

// --local → a local aedes broker; --brokers=a,b or BROKERS=a,b → those; default: the public pair.
export async function brokersFromArgs(argv = process.argv.slice(2)) {
  if (argv.includes('--local')) { const b = await startLocalBroker(); return { brokers: [b.url], close: b.close, local: true }; }
  const arg = argv.find(a => a.startsWith('--brokers='))?.slice(10) || process.env.BROKERS;
  return { brokers: arg ? arg.split(',') : PUBLIC_BROKERS, close: () => {}, local: false };
}

// Which of `brokers` a browser can reach from here, using the app's own vendored mqtt.js.
export async function probeBrokers(browser, base, brokers, timeoutMs = 12000) {
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  await page.goto(base + 'index.html');   // any same-origin page; no fragment → no app boot
  const ok = await page.evaluate(async ({ brokers, timeoutMs }) => {
    const { default: mqtt } = await import('./vendor/mqtt.esm.js');
    return Promise.all(brokers.map(url => new Promise(res => {
      const c = mqtt.connect(url, { connectTimeout: timeoutMs, reconnectPeriod: 0 });
      const done = v => { try { c.end(true); } catch {} res(v); };
      c.on('connect', () => done(true)); c.on('error', () => done(false));
      setTimeout(() => done(false), timeoutMs);
    })));
  }, { brokers, timeoutMs });
  await ctx.close();
  return brokers.filter((_, i) => ok[i]);
}

// The relay a test runs on. Default: the public brokers; if none is reachable from this machine
// (a sandboxed egress proxy blocks them), fall back to a local aedes broker and say so loudly.
// --public (or STRICT_BROKERS=1) makes an unreachable public relay a failure instead.
export async function relayFor(browser, base, argv = process.argv.slice(2)) {
  const r = await brokersFromArgs(argv);
  if (r.local) return { ...r, note: 'local broker (--local)' };
  const up = await probeBrokers(browser, base, r.brokers);
  if (up.length) return { ...r, brokers: r.brokers, note: `reachable ${up.join(', ')}` };
  if (argv.includes('--public') || process.env.STRICT_BROKERS) throw new Error('no broker reachable: ' + r.brokers.join(', '));
  console.log(`\n!! NOT VERIFIED AGAINST PUBLIC BROKERS: none of ${r.brokers.join(', ')} is reachable from this machine.\n!! Falling back to a local aedes broker (same client code). Run with --public to make this a failure.`);
  const b = await startLocalBroker();
  return { brokers: [b.url], close: b.close, local: true, fallback: true, note: 'local broker (public unreachable)' };
}

export async function launch() {
  const { chromium } = await import('playwright-core');
  const proxy = process.env.HTTPS_PROXY || process.env.HTTP_PROXY;
  return chromium.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    ...(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {}),
  });
}

// Uncaught page errors fail tests; console messages are kept for the report. "Failed to load
// resource" (a wave-2 module that does not exist yet) is expected and only counted.
export function watch(page, name, sink) {
  page.on('pageerror', e => sink.errors.push(`${name}: ${e.message}`));
  page.on('console', m => {
    if (m.type() !== 'error') return;
    if (/Failed to load resource|Failed to fetch dynamically imported module|error loading dynamically imported module/i.test(m.text())) sink.missing++;
    else sink.console.push(`${name}: ${m.text()}`);
  });
  return page;
}
export const newSink = () => ({ errors: [], console: [], missing: 0 });

// A phone: its own browser context (own localStorage), a phone-sized viewport.
export async function openPhone(browser, url, { name = 'phone', sink } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true });
  const page = await context.newPage();
  if (sink) watch(page, name, sink);
  await page.goto(url);
  await page.evaluate(() => window.WAY.ready);
  return { context, page, name, close: () => context.close() };
}

export async function openHost(browser, base, { brokers, content = 'demo', fresh = true, sink, query = '' } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  if (sink) watch(page, 'host', sink);
  const q = new URLSearchParams();
  if (fresh) q.set('new', '');
  if (content) q.set('content', content);
  if (brokers && brokers.join() !== PUBLIC_BROKERS.join()) q.set('brokers', brokers.join(','));
  await page.goto(`${base}host.html?${q.toString().replace('new=', 'new')}${query}`);
  await page.evaluate(() => window.WAY.ready);
  return { context, page, close: () => context.close() };
}

// Polls fn (node-side, may be async) until it returns truthy. Throws with `label` on timeout.
export async function until(fn, { timeout = 20000, every = 200, label = 'condition' } = {}) {
  const t0 = Date.now(); let last;
  while (Date.now() - t0 < timeout) {
    try { last = await fn(); if (last) return last; } catch (e) { last = e; }
    await sleep(every);
  }
  throw new Error(`timeout after ${timeout} ms waiting for ${label}` + (last instanceof Error ? `: ${last.message}` : ''));
}

// Tiny assertion helpers that record ✓/✗ lines.
export function checker() {
  const results = [];
  const check = (ok, label, detail = '') => { results.push({ ok: !!ok, label, detail }); console.log(`${ok ? '✓' : '✗'} ${label}${detail ? ' — ' + detail : ''}`); return !!ok; };
  const summary = () => { const bad = results.filter(r => !r.ok); console.log(`\n${results.length - bad.length}/${results.length} checks passed`); return bad.length === 0; };
  return { check, summary, results };
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes('--serve')) {
  const port = +process.argv[process.argv.indexOf('--serve') + 1] || 8770;
  startServer(port).then(s => console.log('serving', ROOT, 'at', s.url, '→ open', s.url + 'host.html'));
}
