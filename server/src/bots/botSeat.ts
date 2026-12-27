import type { ClientMessageType, ClientPayload, PackedEntity, ServerMessageType, ServerPayloads } from '@shared/protocols/index.ts';
import type { BotDifficulty, MapDef, MapId, MimicAction, MoveInput, SelfState } from '@shared/types/index.ts';
import type { GameRequest } from '../game/match.ts';
import { secureRng } from '../game/random.ts';
import { ACTIONS_PER_SEC, RateLimiter } from '../network/rateLimiter.ts';
import { BotPlayer } from './botPlayer.ts';
import { BOT_SKILL } from './difficulty.ts';

const MAX_FAILURES = 3;

export interface BotLink {
  /** For the log. */
  name: string;
  maps: Readonly<Record<MapId, MapDef>>;
  difficulty: BotDifficulty;
  request(msg: GameRequest): void;
  mimic(action: MimicAction): void;
  /** Sends the room and match state again, as after a reconnect. */
  resync(): void;
  /** The computer is given up: leave its body in a harmless state. */
  abandon(): void;
  /** Chance that a moving body's input comes one tick late, copied from the real players in the match. */
  jitter(): number;
  defer(run: () => void): void;
}

/** The place of a socket for a computer player. Keeps its errors away from the room. */
export class BotSeat {
  private player: BotPlayer;
  private failures = 0;
  private stopped = false;
  private late: MoveInput | null = null;
  private wasMoving = false;
  private now = 0;
  private readonly actions = new RateLimiter(ACTIONS_PER_SEC);

  constructor(private readonly link: BotLink) { this.player = this.create(); }

  private create(): BotPlayer {
    const skill = BOT_SKILL[this.link.difficulty];
    return new BotPlayer({
      maps: this.link.maps, rng: secureRng, human: { skill: skill.human, style: 'think' }, cat: { skill: skill.cat, style: 'play' },
      send: (t, p) => this.fromPlayer(t, p),
    });
  }

  receive<T extends ServerMessageType>(t: T, p: ServerPayloads[T]): void { this.guard(() => this.player.receive(t, p)); }
  snapshot(ents: readonly PackedEntity[], self: SelfState): void { this.guard(() => this.player.snapshot(ents, self)); }
  tick(now: number): void { this.now = now; this.guard(() => this.player.tick(now)); }
  stop(): void { this.stopped = true; }

  private guard(run: () => void): void {
    if (this.stopped) return;
    try { run(); } catch (err) { this.fail(err); }
  }

  /** Starts over with a fresh mind; a computer that keeps failing is retired. */
  private fail(err: unknown): void {
    this.failures++;
    console.error(`[bot ${this.link.name}] failed (${this.failures})`, err);
    try {
      if (this.failures >= MAX_FAILURES) { this.stopped = true; this.link.abandon(); return; }
      this.player = this.create();
      this.link.resync();
    } catch (e) { this.stopped = true; console.error(`[bot ${this.link.name}] stopped`, e); }
  }

  /** Same requests, limits and checks as for a message from the network, only without the JSON. */
  private fromPlayer<T extends ClientMessageType>(t: T, p: ClientPayload<T>): void {
    if (t === 'PLAYER_INPUT') return this.input((p as ClientPayload<'PLAYER_INPUT'>).inputs);
    if (!this.actions.allow(this.now)) return;
    if (t === 'PLAYER_ACTION') {
      const a = p as ClientPayload<'PLAYER_ACTION'>;
      if (a.kind === 'mimic') this.link.mimic(a.action);
      return;
    }
    const send = (): void => this.link.request({ t, room: '', pid: '', seq: 0, p } as unknown as GameRequest);
    // NPCs meow on the tick, and a computer's meow should look like theirs.
    if (t === 'USE_SKILL' && (p as ClientPayload<'USE_SKILL'>).skill === 'meow') return send();
    this.link.defer(() => this.guard(send));
  }

  /** Perfectly regular steps would stand out among people whose inputs arrive with network jitter. */
  private input(inputs: MoveInput[]): void {
    const last = inputs[inputs.length - 1], moved = this.wasMoving;
    this.wasMoving = last !== undefined && Math.hypot(last.mx, last.mz) > 0.1;
    if (last && moved && !this.late && Math.random() < this.link.jitter()) { this.late = last; return; }
    const all = this.late ? [this.late, ...inputs] : inputs;
    this.late = null;
    this.link.request({ t: 'PLAYER_INPUT', room: '', pid: '', seq: 0, p: { inputs: all } });
  }
}
