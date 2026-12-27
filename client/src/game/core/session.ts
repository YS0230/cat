import type { ServerPayloads } from '@shared/protocols/index.ts';
import type { CatSkinId } from '@shared/types/index.ts';
import type { NetClient } from '../../multiplayer/netClient.ts';
import { useGame } from '../../store/gameStore.ts';

const KEY = 'cat-act-normal.seat';
interface Seat { code: string; token: string; name: string; skin: CatSkinId }

function load(): Seat | null {
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Seat | null; } catch { return null; }
}

/** Keeps the seat token for this tab and takes the seat back after a drop or a reload. */
export class Session {
  private identity: { name: string; skin: CatSkinId } = { name: '喵喵', skin: 'orange' };
  private resuming = false;
  /** Called when we are no longer in any room. */
  onGone: () => void = () => {};

  constructor(private readonly net: NetClient) {
    net.on('ROOM_STATE', (p) => this.onRoom(p));
    net.on('ERROR', (p) => this.onError(p));
  }

  remember(name: string, skin: CatSkinId): void { this.identity = { name, skin }; }

  /** The socket (re)opened: any seat we had belongs to the old socket. */
  onOpen(): void {
    const seat = load();
    if (!seat) return;
    this.resuming = true;
    this.identity = { name: seat.name, skin: seat.skin };
    this.net.send('JOIN_ROOM', { code: seat.code, token: seat.token, name: seat.name, skin: seat.skin });
  }

  private onRoom(p: ServerPayloads['ROOM_STATE']): void {
    // A late broadcast for a room we already left.
    if (!p.you && !this.net.pid) return;
    this.net.room = p.room.code;
    if (p.you) this.net.pid = p.you;
    if (p.token) {
      sessionStorage.setItem(KEY, JSON.stringify({ code: p.room.code, token: p.token, ...this.identity } satisfies Seat));
    }
    if (p.you && this.resuming) { this.resuming = false; useGame.getState().toast('已回到房間', 'good'); }
    useGame.getState().set({ room: p.room, selfId: this.net.pid, ...(p.you ? { notice: null } : {}) });
  }

  private onError(p: ServerPayloads['ERROR']): void {
    const { toast, set } = useGame.getState();
    if (p.code === 'SERVER_SHUTDOWN') { set({ notice: 'shutdown' }); return; }
    if (this.resuming && (p.code === 'ROOM_NOT_FOUND' || p.code === 'SESSION_EXPIRED' || p.code === 'ROOM_FULL' || p.code === 'GAME_IN_PROGRESS')) {
      this.clear();
      set({ notice: 'room_lost' });
      return;
    }
    toast(p.message, 'bad');
    // Closed room or seat taken over by another window.
    if (p.code === 'SESSION_EXPIRED') this.clear();
  }

  leave(): void { this.net.send('LEAVE_ROOM', {}); this.clear(); }

  private clear(): void {
    this.resuming = false;
    sessionStorage.removeItem(KEY);
    this.net.room = ''; this.net.pid = '';
    this.onGone();
  }
}
