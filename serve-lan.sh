#!/usr/bin/env bash
# serve-lan.sh — plan B: the internet is down but the wifi works (DESIGN §1 Fallbacks, item 3e).
#
# Starts a local MQTT broker (aedes, WebSocket) and serves this folder over plain http, both on every
# interface of the laptop, then prints the URL to open on the TV. Phones join from the QR code as usual;
# messages travel in plaintext on the LAN (no internet, no encryption: plain http has no WebCrypto).
#
#   ./serve-lan.sh                 # needs node and `npm install` once in this folder (aedes, ws)
#   PORT=8000 BROKER_PORT=8883 LAN_HOST=192.168.1.23 ./serve-lan.sh
#
# Stop with Ctrl+C. Open the printed host URL on the laptop that drives the TV.
set -euo pipefail
cd "$(dirname "$0")"
[ -d node_modules/aedes ] || { echo "run 'npm install' in $(pwd) first (it needs aedes and ws)"; exit 1; }
exec node --input-type=module - "$@" <<'EOF'
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { Aedes } from 'aedes'; import { WebSocketServer, createWebSocketStream } from 'ws';
const ROOT = process.cwd(), PORT = +(process.env.PORT || 8000), BPORT = +(process.env.BROKER_PORT || 8883);
const lan = process.env.LAN_HOST || Object.values(os.networkInterfaces()).flat().find(i => i && i.family === 'IPv4' && !i.internal)?.address || '127.0.0.1';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const aedes = await Aedes.createBroker();
const wss = new WebSocketServer({ port: BPORT, host: '0.0.0.0' });
wss.on('connection', ws => aedes.handle(createWebSocketStream(ws)));
http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || p.includes('/node_modules/') || p.includes('/.git/')) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end('not found'); } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(d); });
}).listen(PORT, '0.0.0.0', () => {
  const host = `http://${lan}:${PORT}/host.html?new&brokers=ws://${lan}:${BPORT}`;
  console.log(`broker  ws://${lan}:${BPORT}\nserving ${ROOT} at http://${lan}:${PORT}/\n\nOPEN ON THE TV:\n  ${host}\n\n(phones join from the QR code on the TV; they must be on the same wifi)\nready`);
});
EOF
