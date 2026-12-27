import { wrapAngle } from '@shared/sim/movement.ts';
import type { MoveInput } from '@shared/types/index.ts';
import { PITCH_MAX, PITCH_MIN } from '../camera/thirdPersonCamera.ts';

export type InputCommand = 'act' | 'interact' | 'skills' | 'transform' | 'pause' | `slot${1 | 2 | 3 | 4 | 5}`;
const COMMAND_KEYS: Record<string, InputCommand> = {
  KeyQ: 'act', KeyE: 'interact', KeyR: 'skills', KeyF: 'transform', Escape: 'pause',
  Digit1: 'slot1', Digit2: 'slot2', Digit3: 'slot3', Digit4: 'slot4', Digit5: 'slot5',
};
const HELD = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space', 'KeyC']);
const RADIANS_PER_PIXEL = 0.0023;

const typing = (t: EventTarget | null) => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement;

/** Keyboard, mouse and pointer lock. `act` is the Q key: catching for the human, for a cat whatever its task needs here. Produces camera angles, held movement and one-shot commands. */
export class InputController {
  yaw = 0;
  pitch = 0.3;
  aim = false;
  sensitivity = 1;
  onCommand: (c: InputCommand) => void = () => {};
  /** The player left mouse-look without a menu being opened (Esc or alt-tab). */
  onLockLost: () => void = () => {};
  private readonly held = new Set<string>();
  private jumpLatched = false;
  private active = false;
  private menuOpen = false;
  private lockBroken = false;
  private retry = 0;
  /** The browser confirmed the lock and we have not given it up since. */
  private lockHeld = false;
  private readonly abort = new AbortController();

  constructor(private readonly canvas: HTMLCanvasElement) {
    const o = { signal: this.abort.signal };
    addEventListener('keydown', this.keydown, o);
    addEventListener('keyup', (e) => this.held.delete(e.code), o);
    addEventListener('blur', () => this.release(), o);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.release(); }, o);
    document.addEventListener('pointerlockchange', () => {
      if (this.locked) { this.lockHeld = true; return; }
      // Chrome may send several late "unlocked" events for one release, also after a menu has closed again.
      // Only the end of a confirmed lock that we did not ask for means the player left.
      const lost = this.lockHeld;
      this.lockHeld = false;
      if (lost && this.looking) { this.release(); this.onLockLost(); }
    }, o);
    canvas.addEventListener('mousedown', this.mousedown, o);
    addEventListener('mouseup', (e) => { if (e.button === 2) this.aim = false; }, o);
    addEventListener('mousemove', this.mousemove, o);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), o);
  }

  get locked(): boolean { return document.pointerLockElement === this.canvas; }
  get looking(): boolean { return this.active && !this.menuOpen; }

  /** Match running or not. */
  setActive(on: boolean): void {
    if (this.active === on) return;
    this.active = on;
    this.release();
    if (on) this.lock(); else this.unlock();
  }

  setMenuOpen(open: boolean): void {
    if (this.menuOpen === open) return;
    this.menuOpen = open;
    this.release();
    if (!this.active) return;
    if (open) this.unlock(); else this.lock();
  }

  lock(): void {
    clearTimeout(this.retry);
    if (!this.looking || this.locked) return;
    // Refused without a gesture, and for about a second after Esc: try once more, then wait for a click.
    this.request().catch(() => { this.retry = window.setTimeout(() => { if (this.looking) this.request().catch(() => {}); }, 1300); });
  }

  private async request(): Promise<void> {
    if (!this.canvas.requestPointerLock) { this.lockBroken = true; return; }
    await this.canvas.requestPointerLock();
  }

  private unlock(): void {
    clearTimeout(this.retry);
    if (this.locked) { this.lockHeld = false; document.exitPointerLock(); }
  }

  /** Drops everything held, so nothing sticks after focus loss or a menu. */
  release(): void { this.held.clear(); this.jumpLatched = false; this.aim = false; }

  private readonly keydown = (e: KeyboardEvent): void => {
    if (!this.active || typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    const cmd = COMMAND_KEYS[e.code];
    if (cmd) {
      // With a menu open only its own toggles pass; digits belong to the menu.
      const toggle = cmd === 'skills' || cmd === 'pause';
      if (!e.repeat && (!this.menuOpen || toggle)) { e.preventDefault(); this.onCommand(cmd); }
      return;
    }
    if (!HELD.has(e.code) || this.menuOpen) return;
    e.preventDefault();
    if (e.code === 'Space' && !e.repeat) this.jumpLatched = true;
    this.held.add(e.code);
  };

  private readonly mousedown = (e: MouseEvent): void => {
    if (!this.looking) return;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (e.button === 2) this.aim = true;
    if (!this.locked && !this.lockBroken) this.lock();
  };

  private readonly mousemove = (e: MouseEvent): void => {
    if (!this.looking || !(this.locked || (e.buttons & 2) !== 0 || this.lockBroken)) return;
    // Chrome occasionally reports a huge jump right after locking.
    if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
    const k = RADIANS_PER_PIXEL * this.sensitivity * (this.aim ? 0.55 : 1);
    this.yaw = wrapAngle(this.yaw - e.movementX * k);
    this.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, this.pitch + e.movementY * k));
  };

  /** Input for one simulation tick, relative to the camera. */
  sample(seq: number): MoveInput {
    const on = (...k: string[]) => k.some((c) => this.held.has(c));
    const f = (on('KeyW', 'ArrowUp') ? 1 : 0) - (on('KeyS', 'ArrowDown') ? 1 : 0);
    const r = (on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0);
    const n = Math.hypot(f, r) || 1, s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const jump = this.jumpLatched || on('Space');
    this.jumpLatched = false;
    return {
      seq, mx: (s * f - c * r) / n, mz: (c * f + s * r) / n, yaw: this.yaw,
      sprint: on('ShiftLeft', 'ShiftRight'), jump, crouch: on('KeyC'),
    };
  }

  dispose(): void { this.unlock(); clearTimeout(this.retry); this.abort.abort(); }
}
