// A protocol player: a real WebSocket that sends inputs like the browser client and can find its way around.
import { WebSocket } from 'ws';
import { unpackEntity } from '../../../shared/protocols/index.ts';
import { MAPS, route, spotFor } from './route.mjs';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const any = (list) => list[Math.floor(Math.random() * list.length)];

export class Bot {
  id = ''; token = ''; code = ''; room = null; role = null; map = null; self = null; results = null; allies = null;
  ents = new Map(); objects = {}; errors = []; counts = {}; events = []; bytes = 0; closeCode = 0; snapGaps = [];
  /** Every message of these types is kept in `events`. */
  static KEEP = new Set(['WORLD_EVENT', 'PLAYER_CAUGHT', 'PLAYER_RESPAWNED', 'PLAYER_TRANSFORMED', 'PLAYER_MOVED', 'CLUE', 'SCORE_UPDATED', 'PLAYER_LEFT', 'PLAYER_JOINED', 'OBJECT_UPDATED']);
  #seq = 0; #input = 1; #loop = null; #lastSnap = 0; #path = null; #at = 0; #stuck = { x: 0, z: 0, at: 0, side: 0, until: 0 };
  /** Set to an array to keep every message as it came. */
  log = null;
  keys = { mx: 0, mz: 0, yaw: 0, sprint: false, jump: false, crouch: false };
  /** Called 30 times a second while running. */
  think = null;

  constructor(name) { this.name = name; }

  async open(port, { headers = {}, url = `ws://127.0.0.1:${port}/ws` } = {}) {
    const ws = this.ws = new WebSocket(url, { headers });
    this.closeCode = 0;
    ws.on('message', (d) => { if (ws === this.ws) this.#on(d); });
    ws.on('close', (c) => { if (ws === this.ws) this.closeCode = c; });
    await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
    ws.on('error', () => {});
    return this;
  }

  #on(d) {
    this.bytes += d.length;
    const { t, p } = JSON.parse(d);
    this.log?.push({ t, p });
    this.counts[t] = (this.counts[t] ?? 0) + 1;
    if (Bot.KEEP.has(t)) this.events.push({ t, p, at: Date.now() });
    if (t === 'GAME_STATE') {
      const now = performance.now();
      if (this.#lastSnap) this.snapGaps.push(now - this.#lastSnap);
      this.#lastSnap = now;
      this.self = p.self;
      this.snapshot = p;
      this.ents = new Map(p.ents.map((e) => [e[0], unpackEntity(e)]));
    } else if (t === 'ROOM_STATE') {
      this.room = p.room;
      if (p.room.phase === 'WAITING') { this.role = null; this.results = null; this.self = null; }
      if (p.you) this.id = p.you;
      if (p.token) { this.token = p.token; this.code = p.room.code; }
    } else if (t === 'GAME_STARTED') { this.role = p.role; this.map = p.map; this.objects = { ...p.objects }; this.allies = p.allies ?? null; }
    else if (t === 'OBJECT_UPDATED') this.objects[p.id] = p.state;
    else if (t === 'PLAYER_RESPAWNED' && p.allies) this.allies = p.allies;
    else if (t === 'GAME_ENDED') this.results = p.results;
    else if (t === 'ERROR') this.errors.push(p.code);
  }

  send(t, p) { if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ t, room: this.code, pid: this.id, seq: this.#seq++, p })); }
  raw(text) { this.ws.send(text); }
  get phase() { return this.room?.phase ?? null; }
  get me() { return this.self ? this.ents.get(this.self.entityId) : undefined; }
  of(t) { return this.events.filter((e) => e.t === t).map((e) => e.p); }
  clear() { this.events = []; this.errors = []; this.counts = {}; this.bytes = 0; this.snapGaps = []; this.#lastSnap = 0; }

  async until(what, ok, ms = 10000) {
    const end = Date.now() + ms;
    for (;;) {
      const v = ok(); if (v) return v;
      if (Date.now() > end) throw new Error(`${this.name}: timeout waiting for ${what} (phase ${this.phase}, errors ${this.errors.slice(-3)})`);
      await sleep(15);
    }
  }
  /** `solo` = { role, players, difficulty } starts at once against computers. */
  async create(map = 'living_room', isPublic = false, solo = undefined) {
    this.token = ''; this.send('CREATE_ROOM', { name: this.name, skin: 'orange', isPublic, map, ...(solo ? { solo } : {}) });
    await this.until('room', () => this.token);
    return this.code;
  }
  async join(code, extra = {}) {
    this.token = ''; this.send('JOIN_ROOM', { code, name: this.name, skin: 'gray', ...extra });
    await this.until('seat', () => this.token);
  }
  /** Back into the seat on a new socket. */
  async resume(port) {
    const { token, code } = this;
    await this.open(port);
    this.room = null; this.role = null; this.self = null; this.ents = new Map();
    this.send('JOIN_ROOM', { code, token, name: this.name, skin: 'gray' });
    this.errors = [];
    await this.until('resumed seat', () => this.room || this.errors.length);
    if (!this.room) throw new Error(`seat refused: ${this.errors}`);
  }
  drop() { this.stop(); this.ws.terminate(); }

  run() {
    this.stop();
    this.#loop = setInterval(() => {
      if (this.think) this.think();
      this.send('PLAYER_INPUT', { inputs: [{ seq: this.#input++, ...this.keys }] });
    }, 1000 / 30);
    return this;
  }
  stop() { clearInterval(this.#loop); this.#loop = null; }
  halt() { Object.assign(this.keys, { mx: 0, mz: 0, sprint: false, jump: false }); }

  head(yaw, sprint = false) { Object.assign(this.keys, { mx: Math.sin(yaw), mz: Math.cos(yaw), yaw, sprint }); }
  dist(p) { return this.self ? Math.hypot(p.x - this.self.move.x, p.z - this.self.move.z) : Infinity; }

  /** One steering step towards a point; true when there. Plans when `to` changes by more than a metre. */
  walkTo(to, near = 0.25, sprint = false) {
    const s = this.self?.move;
    if (!s) return false;
    if (this.dist(to) <= near) { this.halt(); this.#path = null; return true; }
    const p = this.#path, now = Date.now(), st = this.#stuck;
    if (!p || Math.hypot(p.to.x - to.x, p.to.z - to.z) > 1) { this.#path = { to: { ...to }, way: route(this.map, s, to) ?? [] }; this.#at = 0; }
    const { way } = this.#path;
    while (this.#at < way.length && Math.hypot(way[this.#at].x - s.x, way[this.#at].z - s.z) < 0.3) this.#at++;
    const next = way[this.#at] ?? to;
    if (now - st.at > 700) {
      if (Math.hypot(s.x - st.x, s.z - st.z) < 0.1 && !this.self.locked) { st.side = Math.random() < 0.5 ? 1.4 : -1.4; st.until = now + 500; this.#path = null; }
      Object.assign(st, { x: s.x, z: s.z, at: now });
    }
    this.head(Math.atan2(next.x - s.x, next.z - s.z) + (now < st.until ? st.side : 0), sprint);
    return false;
  }

  /** Walks until it arrives. */
  async go(to, near = 0.25, ms = 15000) {
    this.think = () => this.walkTo(to, near);
    try { await this.until(`arrival at ${to.x.toFixed(1)},${to.z.toFixed(1)}`, () => this.dist(to) <= near, ms); }
    finally { this.think = null; this.halt(); }
  }

  usable(filter = () => true) {
    return MAPS[this.map].interactables.filter((o) => (this.objects[o.id] ?? 'intact') === 'intact' && filter(o) && spotFor(this.map, o));
  }

  /* ---------- free play ---------- */

  /** Mischief, looks, meows and hiding, one errand after the other. */
  playCat() {
    let goal = null, wait = 0;
    this.think = () => {
      const now = Date.now(), m = this.me;
      if (this.phase !== 'PLAYING' || !m || now < wait || this.self.locked) { this.halt(); if (m?.hidden && Math.random() < 0.01) this.send('USE_SKILL', { skill: 'hide_box' }); return; }
      goal ??= any(this.usable());
      if (!goal) return;
      if (!this.walkTo(spotFor(this.map, goal), 0.25, Math.random() < 0.2)) { if (Math.random() < 0.002) goal = null; return; }
      this.send('INTERACT_OBJECT', { objectId: goal.id });
      goal = null; wait = now + 1500;
      const r = Math.random();
      if (r < 0.25) this.send('TRANSFORM', {});
      else if (r < 0.5) this.send('USE_SKILL', { skill: any(['meow', 'dash', 'act_npc', 'fake_sleep']) });
    };
    return this.run();
  }

  /** Chases whatever cat is near, like a hasty human. */
  playHuman() {
    let target = null, since = 0;
    this.think = () => {
      const now = Date.now();
      if (this.phase !== 'PLAYING' || !this.self) return this.halt();
      if (!this.ents.has(target) || now - since > 6000) {
        const cats = [...this.ents.values()].filter((e) => e.kind === 'cat' && e.y < 0.6).sort((a, b) => this.dist(a) - this.dist(b));
        target = any(cats.slice(0, 5))?.id; since = now;
      }
      const e = this.ents.get(target);
      if (!e) return this.halt();
      if (this.walkTo(e, 1.2, true)) this.swing(e);
      if (Math.random() < 0.003) this.send('USE_SKILL', { skill: any(['sound_trace', 'inspect_objects', 'focus', 'food_check', 'area_scan']) });
    };
    return this.run();
  }

  swing(e) {
    if ((this.self.cooldowns.catch ?? 0) > this.snapshot.now) return;
    const s = this.self.move;
    this.send('CATCH_ATTEMPT', { targetId: e.id, yaw: Math.atan2(e.x - s.x, e.z - s.z) });
  }
}

/** A room of `n` ready protocol players, the first of them host, and `computers` played by the server. */
export async function lobby(port, n, { map = 'living_room', isPublic = false, tag = '', computers = 0 } = {}) {
  const host = await new Bot(`${tag}P0`).open(port);
  await host.create(map, isPublic);
  const rest = [];
  for (let i = 1; i < n; i++) {
    const b = await new Bot(`${tag}P${i}`).open(port);
    await b.join(host.code);
    b.send('READY', { ready: true });
    rest.push(b);
  }
  for (let i = 0; i < computers; i++) host.send('PLAYER_ACTION', { kind: 'add_bot' });
  await host.until('everyone ready', () => host.room.players.filter((p) => p.ready).length === n - 1 + computers);
  return [host, ...rest];
}
export async function start(bots) {
  bots[0].send('PLAYER_ACTION', { kind: 'start' });
  await Promise.all(bots.map((b) => b.until('start', () => b.role)));
  return { human: bots.find((b) => b.role === 'human'), cats: bots.filter((b) => b.role === 'cat') };
}
export const inPhase = (bots, phase, ms = 60000) => Promise.all(bots.map((b) => b.until(phase, () => b.phase === phase, ms)));
export const quantile = (list, q) => { const s = [...list].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * q))] ?? 0; };
