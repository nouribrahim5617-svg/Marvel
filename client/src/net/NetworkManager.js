// Dual-mode networking. The game always talks to a Transport; offline play
// uses LocalTransport (an in-process loopback that runs the same room logic
// as the server), online play uses SocketTransport (WebSocket to the
// authoritative Node server in server/server.js).
//
// Protocol (JSON):
//   c->s  { t:'join', name, char }
//   s->c  { t:'welcome', id, tick }
//   c->s  { t:'state', p:[x,y,z], h, hp, d }        (player state, 10 Hz)
//   c->s  { t:'ability', kind, dir }                 (ability event relay)
//   s->c  { t:'snapshot', players:[{id,name,char,p,h,hp,d}] }
//   s->c  { t:'ability', id, kind, dir }
//   s->c  { t:'leave', id }

export class NetworkManager {
  constructor(transport) {
    this.transport = transport;
    this.id = null;
    this.handlers = { snapshot: [], ability: [], leave: [], welcome: [] };
    transport.onMessage((msg) => this._dispatch(msg));
  }

  _dispatch(msg) {
    if (msg.t === 'welcome') this.id = msg.id;
    const list = this.handlers[msg.t];
    if (list) for (const fn of list) fn(msg);
  }

  on(type, fn) {
    (this.handlers[type] ??= []).push(fn);
  }

  join(name, charId) {
    this.transport.send({ t: 'join', name, char: charId });
  }

  sendState(player) {
    this.transport.send({
      t: 'state',
      p: [
        +player.position.x.toFixed(2),
        +player.position.y.toFixed(2),
        +player.position.z.toFixed(2),
      ],
      h: +player.heading.toFixed(3),
      hp: Math.round(player.health),
      d: player.dead ? 1 : 0,
    });
  }

  sendAbility(ev) {
    this.transport.send({ t: 'ability', kind: ev.kind, dir: ev.dir });
  }

  close() {
    this.transport.close();
  }
}

// In-process loopback "server" for offline/single-player. Mirrors the room
// logic in server/server.js so the game code path is identical either way.
export class LocalTransport {
  constructor() {
    this._onMessage = null;
    this._id = 'local';
  }

  onMessage(fn) {
    this._onMessage = fn;
  }

  send(msg) {
    // authoritative echo: the local server acknowledges join and reflects
    // nothing else (there are no other players offline)
    if (msg.t === 'join') {
      queueMicrotask(() =>
        this._onMessage({ t: 'welcome', id: this._id, tick: 15 })
      );
    }
  }

  close() {}
}

export class SocketTransport {
  constructor(url, { onStatus } = {}) {
    this.url = url;
    this.onStatus = onStatus || (() => {});
    this._onMessage = null;
    this._queue = [];
    this._open = false;
    this._connect();
  }

  _connect() {
    this.onStatus('connecting');
    this.ws = new WebSocket(this.url);
    this.ws.onopen = () => {
      this._open = true;
      this.onStatus('connected');
      for (const m of this._queue) this.ws.send(m);
      this._queue.length = 0;
    };
    this.ws.onmessage = (e) => {
      if (!this._onMessage) return;
      try {
        this._onMessage(JSON.parse(e.data));
      } catch {
        // malformed frame from server; ignore
      }
    };
    this.ws.onclose = () => {
      this._open = false;
      this.onStatus('disconnected');
    };
    this.ws.onerror = () => this.onStatus('error');
  }

  onMessage(fn) {
    this._onMessage = fn;
  }

  send(msg) {
    const data = JSON.stringify(msg);
    if (this._open) this.ws.send(data);
    else this._queue.push(data);
  }

  close() {
    try {
      this.ws.close();
    } catch {
      // already closed
    }
  }
}
