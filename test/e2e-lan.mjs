// test/e2e-lan.mjs — item 3e: plan B, the offline LAN mode, through serve-lan.sh itself.
//
//   node test/e2e-lan.mjs
//
// The browser maps the name "quiz.lan" to 127.0.0.1, so the pages load over plain http from a non-local
// host name: not a secure context, no crypto.subtle — exactly a phone on the venue wifi. No proxy, no
// internet. Case 1: host and phones on quiz.lan. Case 2: the host on localhost (a secure context that
// could encrypt) with phones on quiz.lan: they must still understand each other (transport.lanOnly).

import { spawn } from 'node:child_process';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { ROOT, until, checker, sleep, newSink, watch } from './lib.mjs';

const { check, summary } = checker();
const PORT = 18000 + Math.floor(Math.random() * 1000), BPORT = PORT + 1000;
const sink = newSink();
const srv = spawn('bash', [path.join(ROOT, 'serve-lan.sh')], { env: { ...process.env, PORT: String(PORT), BROKER_PORT: String(BPORT), LAN_HOST: 'quiz.lan' }, stdio: ['ignore', 'pipe', 'pipe'] });
let out = ''; srv.stdout.on('data', d => { out += d; }); srv.stderr.on('data', d => { out += d; });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--host-resolver-rules=MAP quiz.lan 127.0.0.1', '--no-proxy-server'] });

async function page(url, name, viewport = { width: 390, height: 780 }) {
  const ctx = await browser.newContext({ viewport }); const p = await ctx.newPage(); watch(p, name, sink);
  await p.goto(url); await p.evaluate(() => window.WAY.ready); return p;
}

async function round(hostBase, label) {
  const hostUrl = `${hostBase}/host.html?new&content=demo&brokers=ws://quiz.lan:${BPORT}`;
  const host = await page(hostUrl, 'host ' + label, { width: 1280, height: 720 });
  const H = (fn, a) => host.evaluate(fn, a);
  await until(() => H(() => window.WAY.transport.status().some(b => b.connected)), { label: label + ': host connected to the LAN broker' });
  const playerUrl = await H(() => window.WAY.playerUrl());
  if (label === 'LAN host') check(playerUrl.startsWith(`http://quiz.lan:${PORT}/`), `${label}: the QR points phones at the LAN address`, playerUrl.slice(0, 60));
  else check(playerUrl.startsWith('http://localhost'), `${label}: (known trap) a host opened on localhost puts localhost in its QR; open the printed LAN URL on the TV`, playerUrl.slice(0, 40));
  const phoneUrl = playerUrl.replace(/^http:\/\/[^/]+/, `http://quiz.lan:${PORT}`);
  const phones = await Promise.all([0, 1, 2].map(i => page(phoneUrl, `${label} p${i}`)));
  check(await phones[0].evaluate(() => !globalThis.crypto?.subtle && !isSecureContext), `${label}: phones run without WebCrypto (plain http, not a secure context)`);
  await Promise.all(phones.map((p, i) => until(() => p.evaluate(n => window.WAY.join(n), 'Lan ' + i), { label: 'join ' + i })));
  await until(() => H(() => Object.keys(window.WAY.state().players).length === 3), { timeout: 20000, label: label + ': 3 joined' });
  check(true, `${label}: 3 phones joined over the LAN broker`);
  await H(() => window.WAY.cmd('next')); await sleep(400); await H(() => window.WAY.cmd('next')); await sleep(400); await H(() => window.WAY.cmd('next'));
  await Promise.all(phones.map(p => until(() => p.evaluate(() => window.WAY.current()?.kind === 'number'), { timeout: 20000, label: 'number input' })));
  await Promise.all(phones.map((p, i) => p.evaluate(v => window.WAY.send({ n: v }), [3, 4, 9][i])));
  const iid = await H(() => window.WAY.state().view.inputs[0]);
  await until(() => H(id => Object.keys(window.WAY.state().answers[id] || {}).length === 3, iid), { timeout: 20000, label: label + ': 3 answers' });
  check(true, `${label}: answers arrive and are acknowledged`);
  await Promise.all(phones.map(p => until(() => p.evaluate(() => window.WAY.stats().pending === 0), { label: 'acked' })));
  for (const p of phones) await p.context().close();
  await host.context().close();
}

try {
  await until(() => out.includes('ready'), { timeout: 15000, label: 'serve-lan.sh ready' });
  check(out.includes(`OPEN ON THE TV:\n  http://quiz.lan:${PORT}/host.html?new&brokers=ws://quiz.lan:${BPORT}`), 'serve-lan.sh prints the host URL', out.split('\n').find(l => l.includes('host.html'))?.trim());
  await round(`http://quiz.lan:${PORT}`, 'LAN host');
  await round(`http://localhost:${PORT}`, 'localhost host');
} catch (e) {
  check(false, 'lan run', e.message);
} finally {
  check(sink.errors.length === 0, 'no uncaught page errors', sink.errors.slice(0, 4).join(' | '));
  await browser.close(); srv.kill();
}
process.exit(summary() ? 0 : 1);
