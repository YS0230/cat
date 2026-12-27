import { BODY, TICK_DT } from '@shared/constants/index.ts';
import type { PackedEntity, ServerMessageType, ServerPayloads } from '@shared/protocols/index.ts';
import { createMoveState, stepMovement } from '@shared/sim/movement.ts';
import type { MapDef, MapId, MoveInput, MoveState, Role, SelfState } from '@shared/types/index.ts';
import type { Rng } from '../game/random.ts';
import { CatBot, type CatTraits } from './catBot.ts';
import { HumanBot, type HumanTraits } from './humanBot.ts';
import type { Brain, Send } from './view.ts';

export interface BotOptions {
  maps: Readonly<Record<MapId, MapDef>>;
  human: HumanTraits;
  cat: CatTraits;
  rng: Rng;
  send: Send;
}

/**
 * A computer player seen from the network: server messages go in, client messages come out. It holds no
 * reference to the room or the match, so it cannot know more than a person at the same seat.
 */
export class BotPlayer {
  private brain: Brain | null = null;
  private role: Role = 'cat';
  private phase = '';
  private paused = false;
  /** Total length of all pauses. The brain's clock stands still during them, so no plan or memory runs out. */
  private pauses = 0;
  private last = 0;
  private seq = 0;
  /** The own body, predicted between snapshots like on a real client. */
  private body: MoveState = createMoveState(0, 0, 0);
  private fresh = false;
  private self: SelfState | null = null;
  private keys: MoveInput | null = null;

  constructor(private readonly o: BotOptions) {}

  private get clock(): number { return this.last - this.pauses; }

  receive<T extends ServerMessageType>(t: T, p: ServerPayloads[T]): void {
    if (t === 'ROOM_STATE') {
      const { room } = p as ServerPayloads['ROOM_STATE'];
      this.phase = room.phase;
      this.paused = room.pause !== undefined;
      if (this.brain) this.brain.live = this.phase === 'PLAYING';
    } else if (t === 'GAME_STARTED') this.start(p as ServerPayloads['GAME_STARTED']);
    else this.brain?.view.receive({ t, p, at: this.clock });
  }

  private start(p: ServerPayloads['GAME_STARTED']): void {
    const { maps, human, cat, rng, send } = this.o;
    this.role = p.role;
    this.brain = p.role === 'human' ? new HumanBot(maps[p.map], human, rng, send) : new CatBot(maps[p.map], cat, rng, send);
    this.brain.view.start(p);
    this.brain.live = this.phase === 'PLAYING';
  }

  snapshot(ents: readonly PackedEntity[], self: SelfState): void {
    this.self = self; this.fresh = true;
    this.brain?.view.snapshot(ents, self, this.clock, this.pauses);
  }

  /** Once per server tick, before the match moves on. */
  tick(now: number): void {
    const elapsed = this.last ? now - this.last : 0;
    this.last = now;
    if (this.paused) { this.pauses += elapsed; return; }
    if (!this.brain || !this.self || (this.phase !== 'PREPARATION' && this.phase !== 'PLAYING')) return;
    this.predict(this.self);
    const keys = this.brain.tick(this.clock, this.body);
    this.keys = { seq: ++this.seq, mx: keys.mx, mz: keys.mz, yaw: keys.yaw, sprint: keys.sprint, jump: keys.jump, crouch: keys.crouch };
    this.o.send('PLAYER_INPUT', { inputs: [this.keys] });
  }

  private predict(self: SelfState): void {
    if (this.fresh) { this.body = { ...self.move }; this.fresh = false; } else if (this.keys && !self.locked && this.brain) stepMovement(this.body, this.keys, BODY[this.role], this.brain.view.map, TICK_DT, self.speedMul);
  }
}
