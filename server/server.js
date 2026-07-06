// Headless authoritative multiplayer server for Marvel Open World.
// Single global room; validates movement speed, ticks snapshots at 15 Hz,
// relays ability events. Run with: node server/server.js [port]
//
// Protocol documented in client/src/net/NetworkManager.js.
import { WebSocketServer } from 'ws';

const PORT = Number(process.argv[2] || process.env.PORT || 8080);
const TICK_HZ = 15;
const MAX_SPEED = 60; // units/sec — generous cap covering flight + dashes
const VALID_CHARS = new Set([
  'spiderman', 'ironman', 'thor', 'hulk', 'blackwidow',
  'drstrange', 'captainamerica', 'scarletwitch', 'wolverine', 'storm',
]);

const wss = new WebSocketServer({ port: PORT });
const players = new Map(); // id -> { ws, name, char, p, h, hp, d, lastUpdate }
let nextId = 1;

function send(ws, msg) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

function broadcast(msg, exceptId = null) {
  const data = JSON.stringify(msg);
  for (const [id, pl] of players) {
    if (id !== exceptId && pl.ws.readyState === pl.ws.OPEN) pl.ws.send(data);
  }
}

wss.on('connection', (ws) => {
  const id = String(nextId++);
  let joined = false;

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    if (msg.t === 'join' && !joined) {
      const name = String(msg.name || 'Hero').slice(0, 20);
      const char = VALID_CHARS.has(msg.char) ? msg.char : 'spiderman';
      players.set(id, {
        ws, name, char,
        p: [0, 2, 0], h: 0, hp: 100, d: 0,
        synced: false, // first state packet seeds the position unchecked
        lastUpdate: Date.now(),
      });
      joined = true;
      send(ws, { t: 'welcome', id, tick: TICK_HZ });
      console.log(`[+] ${name} (${char}) joined as #${id} — ${players.size} online`);
      return;
    }
    if (!joined) return;
    const pl = players.get(id);

    if (msg.t === 'state' && Array.isArray(msg.p) && msg.p.length === 3) {
      const p = msg.p;
      // reject anything that isn't a plain finite number (null/strings/Inf)
      if (p.some((v) => typeof v !== 'number' || !Number.isFinite(v))) return;
      // authoritative speed validation
      const now = Date.now();
      const dt = Math.max((now - pl.lastUpdate) / 1000, 1 / 60);
      const dx = p[0] - pl.p[0];
      const dy = p[1] - pl.p[1];
      const dz = p[2] - pl.p[2];
      const speed = Math.sqrt(dx * dx + dy * dy + dz * dz) / dt;
      if (!pl.synced || speed <= MAX_SPEED || pl.d) {
        pl.p = p;
        pl.synced = true;
      } // else: keep server position; next snapshot snaps the client back
      pl.h = Number(msg.h) || 0;
      pl.hp = Math.max(0, Math.min(500, Number(msg.hp) || 0));
      pl.d = msg.d ? 1 : 0;
      pl.lastUpdate = now;
    } else if (msg.t === 'ability') {
      const kind = String(msg.kind || '').slice(0, 16);
      const dir = Array.isArray(msg.dir) ? msg.dir.slice(0, 3).map(Number) : null;
      broadcast({ t: 'ability', id, kind, dir }, id);
    }
  });

  ws.on('close', () => {
    if (players.delete(id)) {
      broadcast({ t: 'leave', id });
      console.log(`[-] #${id} left — ${players.size} online`);
    }
  });
});

setInterval(() => {
  if (players.size === 0) return;
  const snapshot = {
    t: 'snapshot',
    players: [...players.entries()].map(([id, pl]) => ({
      id, name: pl.name, char: pl.char, p: pl.p, h: pl.h, hp: pl.hp, d: pl.d,
    })),
  };
  broadcast(snapshot);
}, 1000 / TICK_HZ);

console.log(`Marvel Open World server listening on ws://0.0.0.0:${PORT} (tick ${TICK_HZ} Hz)`);
