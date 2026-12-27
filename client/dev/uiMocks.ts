import { CATCH, DETECT_SKILLS } from '@shared/constants/index.ts';
import { MAPS } from '@shared/maps/index.ts';
import type { CatSkinId, Clue, DetectSkillId, GameResults, PlayerInfo, PlayerResult, Role, RoomInfo, RoomPhase, SelfState } from '@shared/types/index.ts';
import type { GameStore } from '../src/store/gameStore.ts';
import type { useUi } from '../src/ui/uiStore.ts';

type Ui = Partial<ReturnType<typeof useUi.getState>>;
export interface Scenario { game: Partial<GameStore>; ui?: Ui; toasts?: [string, 'info' | 'good' | 'bad' | 'score'][] }

const CAST: [string, CatSkinId][] = [['小橘', 'orange'], ['Mochi 麻糬', 'white'], ['深夜罐頭獵人協會會長', 'black'], ['芝麻', 'cow'], ['瓊瑤', 'persian'], ['豆花', 'ragdoll'], ['鱻味罐罐', 'gray'], ['Tiger', 'tabby'], ['年糕', 'calico']];
const SCORES = [980, 0, 1240, 760, 640, 520, 410, 300, 130];

function players(n: number, o: { role?: boolean; human?: number; ready?: (i: number) => boolean; host?: number; bot?: (i: number) => boolean } = {}): PlayerInfo[] {
  return CAST.slice(0, n).map(([name, skin], i) => ({
    id: `p${i}`, name, skin, ready: o.ready?.(i) ?? false, connected: i !== 6 || (o.bot?.(i) ?? false), isHost: i === (o.host ?? 0), isBot: o.bot?.(i) ?? false, wish: o.role || o.bot?.(i) ? 'random' : (['human', 'cat', 'human', 'random'] as const)[i % 4] ?? 'random',
    role: o.role ? (i === (o.human ?? 1) ? 'human' : 'cat') : null, score: o.role ? SCORES[i] ?? 0 : 0,
  }));
}
const room = (phase: RoomPhase, list: PlayerInfo[], seconds = 0): RoomInfo => ({ code: 'NYAN7', isPublic: false, phase, phaseEndsAt: seconds ? Date.now() + seconds * 1000 : 0, map: 'living_room', players: list, botDifficulty: 'normal' });

const now = Date.now();
const self = (o: Partial<SelfState>): SelfState => ({
  entityId: 1, ack: 0, locked: false, speedMul: 1, score: 0, teams: { cat: 1840, human: 1950, factor: 4.5 }, catches: 0, cooldowns: {},
  move: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, grounded: true, stamina: 0.7, jumpHeld: false, airTime: 0 },
  task: { id: 'steal-1', text: '偷吃 2 份食物', progress: 1, goal: 2, reward: 150, done: false }, ...o,
});
const own = (o: Partial<NonNullable<GameStore['own']>> = {}): GameStore['own'] => ({ skin: 'tabby', action: 'none', hidden: false, crouch: false, invulnerable: false, ...o });
const food = MAPS.living_room.interactables.find((i) => i.skill === 'steal_food'), prop = MAPS.living_room.interactables.find((i) => i.skill === 'break_vase');
const box = MAPS.living_room.interactables.find((i) => i.kind === 'box');
const promptFor = (d: typeof food): GameStore['prompt'] => (d ? { objectId: d.id, label: d.label } : null);

const cat = (o: Partial<GameStore> = {}, phase: RoomPhase = 'PLAYING', seconds = 214): Partial<GameStore> => ({
  selfId: 'p0', role: 'cat', room: room(phase, players(6, { role: true }), seconds), rtt: 42, own: own(), copySkin: 'gray', self: self({ score: 980 }), ...o,
});
const human = (o: Partial<GameStore> = {}, phase: RoomPhase = 'PLAYING', seconds = 214): Partial<GameStore> => ({
  selfId: 'p1', role: 'human', room: room(phase, players(6, { role: true }).map((p) => (p.role === 'human' ? p : { ...p, score: 0, connected: true })), seconds), rtt: 42, own: own(),
  self: self({ score: 650, catches: 3, task: null }), ...o,
});
const clue = (kind: DetectSkillId, markers: number, left: number): Clue => ({ kind, expiresAt: now + left, markers: Array.from({ length: markers }, () => ({ pos: { x: 0, y: 0, z: 0 }, radius: 2, strength: 1 })) });

function results(winner: Role | 'draw', n: number): GameResults {
  const list: PlayerResult[] = CAST.slice(0, n).map(([name, skin], i) => ({
    id: `p${i}`, name, skin, role: i === 1 ? 'human' : 'cat', score: i === 1 ? (winner === 'human' ? 1950 : 650) : winner === 'human' ? Math.round((SCORES[i] ?? 0) / 20) * 10 : SCORES[i] ?? 0,
    mischief: 9 - i, escapes: 4 - (i % 4), deceptions: i % 3, timesCaught: i % 4, catches: i === 1 ? 5 : 0,
  }));
  const cats = list.filter((p) => p.role === 'cat').reduce((s, p) => s + p.score, 0), h = Math.round((list[1]?.score ?? 0) * Math.max(1, (n - 1) / 2));
  list.sort((a, b) => b.score - a.score);
  return { winner, catTeamScore: winner === 'draw' ? h : cats, humanTeamScore: h, mvpId: list[0]?.id ?? '', players: list };
}
const ended = (winner: Role | 'draw', n: number, selfId: string): Partial<GameStore> => ({ selfId, role: selfId === 'p1' ? 'human' : 'cat', room: room('RESULTS', players(n, { role: true }), 38), results: results(winner, n) });

const lobby = (o: Partial<GameStore> = {}): Partial<GameStore> => ({ selfId: 'p0', room: room('WAITING', players(4, { ready: (i) => i > 1 })), ...o });
const ready9 = (i: number): boolean => i !== 0;

/** Every screen and HUD state, by name: open client/dev/ui.html#<name>. */
export const SCENARIOS: Record<string, () => Scenario> = {
  home: () => ({ game: {} }),
  'home-connecting': () => ({ game: { net: 'connecting' } }),
  'home-invite': () => ({ game: {}, ui: { invite: 'NYAN7' } }),
  'home-room-lost': () => ({ game: { notice: 'room_lost' } }),
  collection: () => ({ game: {}, ui: { view: 'collection', preview: { skin: 'tuxedo', move: 'none' } } }),
  'collection-play': () => ({ game: {}, ui: { view: 'collection', preview: { skin: 'ragdoll', move: 'play' } } }),
  'help-cat': () => ({ game: {}, ui: { dialog: 'help' } }),
  'help-human': () => ({ game: { role: 'human' }, ui: { dialog: 'help' } }),
  settings: () => ({ game: {}, ui: { dialog: 'settings' } }),
  'lobby-host-blocked': () => ({ game: lobby() }),
  'lobby-host-alone': () => ({ game: lobby({ room: room('WAITING', players(1)) }) }),
  'lobby-host-ready': () => ({ game: lobby({ room: room('WAITING', players(6, { ready: ready9 }).map((p) => ({ ...p, connected: true }))) }) }),
  'lobby-full-guest': () => ({ game: lobby({ selfId: 'p3', room: room('WAITING', players(9, { ready: (i) => i % 2 === 0 })) }) }),
  'lobby-bots-host': () => ({ game: lobby({ room: room('WAITING', players(5, { ready: (i) => i > 0, bot: (i) => i > 0 })) }) }),
  'lobby-bots-8': () => ({ game: lobby({ room: room('WAITING', players(8, { ready: (i) => i > 0, bot: (i) => i > 0 })) }) }),
  'lobby-bots-guest': () => ({ game: lobby({ selfId: 'p1', room: room('WAITING', players(9, { ready: (i) => i > 1, bot: (i) => i > 1 })) }) }),
  solo: () => ({ game: {}, ui: { dialog: 'solo' } }),
  'reveal-cat': () => ({ game: { ...cat({ loading: { active: true, progress: 0.4, text: '' } }, 'COUNTDOWN', 40) } }),
  'reveal-human': () => ({ game: { ...human({}, 'COUNTDOWN', 40) } }),
  loading: () => ({ game: { ...cat({ loading: { active: true, progress: 0.4, text: '貓咪們正在就定位…' } }) } }),
  countdown: () => ({ game: { ...cat({ self: null }, 'COUNTDOWN', 1.8) } }),
  'prep-cat': () => ({ game: cat({ self: self({ task: null }) }, 'PREPARATION', 14) }),
  'prep-human': () => ({ game: human({ self: self({ task: null }) }, 'PREPARATION', 14) }),
  'cat-hud': () => ({ game: cat({ prompt: promptFor(food), self: self({ score: 980, cooldowns: { transform: Date.now() + 9000, dash: Date.now() + 11000, meow: Date.now() + 2500 } }) }), toasts: [['+100 偷吃食物', 'score']] }),
  'cat-disguised': () => ({ game: cat({ own: own({ action: 'groom' }) }) }),
  'cat-hidden': () => ({ game: cat({ own: own({ action: 'hide', hidden: true }), prompt: { objectId: 'box', label: '紙箱' } }) }),
  'cat-caught': () => ({ game: cat({ own: own({ action: 'caught' }) }), toasts: [['小橘 被抓到了！', 'bad']] }),
  'cat-respawned': () => ({ game: cat({ own: own({ invulnerable: true, skin: 'persian' }) }) }),
  'cat-task-done': () => ({ game: cat({ self: self({ score: 1130, task: { id: 'x', text: '偷吃 2 份食物', progress: 2, goal: 2, reward: 150, done: true } }) }), toasts: [['+150 完成任務', 'score'], ['任務完成：偷吃 2 份食物', 'good']] }),
  'cat-last-seconds': () => ({ game: cat({}, 'PLAYING', 17) }),
  'cat-skills': () => ({ game: cat({ menu: 'skills', prompt: promptFor(prop), self: self({ score: 980, cooldowns: { dash: Date.now() + 11000, meow: Date.now() + 2500 } }) }) }),
  'cat-skills-prep': () => ({ game: cat({ menu: 'skills' }, 'PREPARATION', 14) }),
  'cat-transform': () => ({ game: cat({ copySkin: 'persian', self: self({ score: 980, cooldowns: { transform: Date.now() + 9000 } }) }) }),
  'cat-dirty': () => ({ game: cat({ copySkin: 'orange', prompt: promptFor(prop), self: self({ score: 980, pawsDirtyUntil: Date.now() + 6000 }) }) }),
  'human-hud': () => ({ game: human({ prompt: promptFor(box), clues: [clue('inspect_objects', 3, 4500)], self: self({ score: 650, catches: 3, cooldowns: { inspect_objects: Date.now() + 18000, area_scan: Date.now() + 31000 }, task: null }) }), toasts: [['+200 抓到 芝麻', 'score']] }),
  'human-locked': () => ({ game: human({ lockTarget: { entityId: 9, skin: 'siamese' } }) }),
  'human-stunned': () => ({ game: human({ own: own({ action: 'stunned' }), self: self({ score: 650, catches: 3, task: null, cooldowns: { catch: Date.now() + CATCH.COOLDOWN_MS + CATCH.NPC_STUN_MS } }) }) }),
  'human-focus': () => ({ game: human({ clues: [clue('area_scan', 4, 3000), clue('focus', 0, 4000)], self: self({ score: 650, catches: 3, task: null, cooldowns: { focus: Date.now() + DETECT_SKILLS.focus.cooldownMs } }) }) }),
  scoreboard: () => ({ game: cat(), ui: { scoreboard: true } }),
  'scoreboard-human': () => ({ game: human(), ui: { scoreboard: true } }),
  pause: () => ({ game: cat({ menu: 'pause' }) }),
  'cat-startled': () => ({ game: cat({ own: own({ action: 'startled' }) }) }),
  'cat-final-rush': () => ({ game: cat({}, 'PLAYING', 52) }),
  'human-final-rush': () => ({ game: human({}, 'PLAYING', 52) }),
  'cat-paused': () => ({ game: cat({ room: { ...room('PLAYING', players(6, { role: true })), pause: { state: 'away', until: Date.now() + 47_000, leftMs: 154_000 } } }) }),
  'cat-paused-back': () => ({ game: cat({ room: { ...room('PLAYING', players(6, { role: true })), pause: { state: 'back', until: Date.now() + 2900, leftMs: 154_000 } } }) }),
  'human-paused-back': () => ({ game: human({ room: { ...room('PLAYING', players(6, { role: true })), pause: { state: 'back', until: Date.now() + 2900, leftMs: 154_000 } } }) }),
  reconnecting: () => ({ game: cat({ net: 'reconnecting' }) }),
  'server-restart': () => ({ game: cat({ net: 'reconnecting', notice: 'shutdown' }) }),
  'other-window': () => ({ game: { net: 'closed' } }),
  toasts: () => ({ game: lobby(), toasts: [['芝麻 加入了房間', 'info'], ['已回到房間', 'good'], ['還有玩家沒準備好', 'bad']] }),
  'results-cats': () => ({ game: ended('cat', 6, 'p0') }),
  'results-human': () => ({ game: ended('human', 4, 'p1') }),
  'results-bots': () => ({ game: { ...ended('cat', 9, 'p0'), room: room('RESULTS', players(9, { role: true, bot: (i) => i > 0 }), 38) } }),
  'results-draw-9': () => ({ game: ended('draw', 9, 'p3') }),
};
