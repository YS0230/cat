import type { CatSkinId, DetectSkillId, InteractableKind, MapId, PawDirt, Role, SkillId } from '../types/index.ts';

export const NET = {
  TICK_HZ: 30,
  SNAPSHOT_HZ: 15,
  INTERP_DELAY_MS: 130,
  HEARTBEAT_MS: 10_000,
  RECONNECT_GRACE_MS: 60_000,
  /** Warning before play goes on after a pause. */
  RESUME_MS: 3000,
  MAX_MSGS_PER_SEC: 80,
  MAX_MSG_BYTES: 4096,
} as const;
export const TICK_DT = 1 / NET.TICK_HZ;

export const ROOM = {
  MIN_PLAYERS: 3, MAX_PLAYERS: 9, CODE_LENGTH: 5,
  EMPTY_TTL_MS: 30_000, NAME_MAX: 14,
} as const;

/** PREPARATION 0 = the hunt starts right after the countdown. The phase itself still works when a length is set. */
export const PHASE_SECONDS = { COUNTDOWN: 5, PREPARATION: 0, PLAYING: 360, RESULTS: 45 } as const;

export interface BodyParams {
  radius: number; height: number;
  walk: number; sprint: number; crouch: number;
  accel: number; airAccel: number; jumpSpeed: number; gravity: number; stepHeight: number;
  /** Stamina per second. */
  staminaDrain: number; staminaRegen: number;
}
/** NPC cats move with BODY.cat too, so their motion envelope equals a player's. */
export const BODY: Record<Role, BodyParams> = {
  cat: { radius: 0.24, height: 0.55, walk: 1.9, sprint: 4.9, crouch: 1.0, accel: 22, airAccel: 9, jumpSpeed: 6.3, gravity: 16, stepHeight: 0.16, staminaDrain: 0.3, staminaRegen: 0.16 },
  human: { radius: 0.32, height: 1.65, walk: 2.6, sprint: 4.6, crouch: 1.6, accel: 18, airAccel: 6, jumpSpeed: 4.6, gravity: 16, stepHeight: 0.3, staminaDrain: 0.2, staminaRegen: 0.14 },
};

/** COOLDOWN_MS runs from a swing that catches. After a miss or a wrong cat the net is ready sooner: these run from the end of the swing. */
export const CATCH = { RANGE: 1.7, HALF_ANGLE: 0.75, MAX_DY: 1.5, COOLDOWN_MS: 3500, WINDUP_MS: 250, NPC_STUN_MS: 2000, NPC_COOLDOWN_MS: 3000, MISS_STUN_MS: 400, MISS_COOLDOWN_MS: 1250 } as const;
/** CALM_MS: no pranks for that long after coming back, so being caught costs more than a change of place. */
export const RESPAWN = { CAUGHT_MS: 2600, INVULN_MS: 5000, MIN_HUMAN_DIST: 6, CALM_MS: 10_000 } as const;
/** A prank in full view of the human pays this share of its points. */
export const WITNESSED_FACTOR = 0.5;
export const TRANSFORM = { COOLDOWN_MS: 14_000, DURATION_MS: 900 } as const;

/** Pranks that make a mess underfoot. The others leave the paws clean, at the same pay. */
export const MESSY: Partial<Record<InteractableKind, PawDirt>> = {
  vase: 'wet', cup: 'wet', coffee_machine: 'wet',
  food: 'dirty', dessert: 'dirty', feed_bag: 'dirty', trash: 'dirty', shelf: 'dirty',
};
export const PAWS = {
  /** A cat prints for DIRTY_MS after its last step in a mess, and a mess rubs off for FRESH_MS. */
  DIRTY_MS: 6000, FRESH_MS: 6000, MESS_RADIUS: 0.9,
  /** A finished task dirties the paws until the cat changes its look: longer than any match. */
  TASK_DIRTY_MS: 3_600_000,
  /** Distance between two prints. */
  STEP: 0.42,
  /** A print stays clear for SHOW_MS, then fades for FADE_MS. */
  SHOW_MS: 7000, FADE_MS: 5000,
} as const;

/**
 * The human only catches. false = no detect skills and no suspect marks, for people and computers alike:
 * the server refuses them and the client offers none.
 */
export const HUMAN_TOOLS: boolean = false;

/** How near the human a cat has to be for its tasks. */
export const TASK_RANGE = { MIMIC: 6, MEOW: 9 } as const;

export const SCORE = {
  STEAL_FOOD: 100, BREAK_OBJECT: 80, CAT_TASK: 150, ESCAPE: 100, DECEIVE: 120, SURVIVE: 200,
  CATCH: 200, CLUE: 80,
} as const;

/** Everything earned in the last minute counts double, for both sides, so a lead is never safe. */
export const FINAL_RUSH = { MS: 60_000, FACTOR: 2 } as const;

/** The human sees the cats' scores, each and in total, only on this beat: a jump right after a prank would point at the cat. */
export const TEAM_SCORE_BEAT_MS = 5000;

/** The human earns this for every stretch without any mischief. Without it a team that only hides gives the human nothing to score with, and wins. */
export const PEACE = { MS: 25_000, SCORE: 75 } as const;

/** Range within which entities notice/hear a noise. */
export const NOISE_RADIUS = { meow: 9, crash: 14, thud: 10, scratch: 6, rustle: 5, machine: 10 } as const;

export interface SkillDef {
  id: SkillId; name: string; icon: string; description: string; cooldownMs: number;
  /** Object kinds it needs in range; empty = usable anywhere. */
  targets: InteractableKind[];
  score: number;
}
export const SKILLS: Record<SkillId, SkillDef> = {
  steal_food: { id: 'steal_food', name: '偷吃食物', icon: '🐟', description: '偷吃附近的食物或甜點', cooldownMs: 6000, targets: ['food', 'dessert', 'feed_bag'], score: SCORE.STEAL_FOOD },
  break_vase: { id: 'break_vase', name: '打翻花瓶', icon: '🏺', description: '匡啷！巨大聲響與一地碎片', cooldownMs: 8000, targets: ['vase', 'cup'], score: SCORE.BREAK_OBJECT },
  topple_trash: { id: 'topple_trash', name: '推倒家具', icon: '🗑️', description: '推倒垃圾桶或貨架，雜物滿地', cooldownMs: 10000, targets: ['trash', 'shelf', 'toy_bin'], score: SCORE.BREAK_OBJECT },
  scratch_sofa: { id: 'scratch_sofa', name: '抓破沙發', icon: '🛋️', description: '留下得意的爪痕', cooldownMs: 8000, targets: ['sofa'], score: SCORE.BREAK_OBJECT },
  climb_table: { id: 'climb_table', name: '跳上桌子', icon: '🪑', description: '在桌上搗亂，干擾人類視線', cooldownMs: 8000, targets: ['table'], score: SCORE.BREAK_OBJECT },
  open_cabinet: { id: 'open_cabinet', name: '打開櫃子', icon: '🚪', description: '觸發櫃子、電視或機器的異常事件', cooldownMs: 9000, targets: ['cabinet', 'tv', 'coffee_machine', 'auto_toy'], score: SCORE.BREAK_OBJECT },
  poke_item: { id: 'poke_item', name: '撥動物品', icon: '🐾', description: '用貓掌慢慢把東西推下去', cooldownMs: 5000, targets: ['item'], score: SCORE.BREAK_OBJECT },
  meow: { id: 'meow', name: '喵喵叫', icon: '🎵', description: '引誘人類，NPC 也會跟著叫', cooldownMs: 4000, targets: [], score: 0 },
  fake_sleep: { id: 'fake_sleep', name: '假裝睡覺', icon: '💤', description: '原地裝睡，偵查技能更難發現你', cooldownMs: 3000, targets: [], score: 0 },
  dash: { id: 'dash', name: '快速逃跑', icon: '💨', description: '短暫大幅加速', cooldownMs: 15000, targets: [], score: 0 },
  hide_box: { id: 'hide_box', name: '躲進紙箱', icon: '📦', description: '躲進附近的紙箱，再按一次離開', cooldownMs: 12000, targets: ['box'], score: 0 },
  act_npc: { id: 'act_npc', name: '假裝 NPC', icon: '🎭', description: '自動走動、理毛，像普通貓一樣', cooldownMs: 8000, targets: [], score: 0 },
};

export interface DetectSkillDef { id: DetectSkillId; name: string; icon: string; description: string; cooldownMs: number; durationMs: number }
export const DETECT_SKILLS: Record<DetectSkillId, DetectSkillDef> = {
  sound_trace: { id: 'sound_trace', name: '聲音追蹤', icon: '👂', description: '顯示最近異常聲音的方向', cooldownMs: 16000, durationMs: 5000 },
  inspect_objects: { id: 'inspect_objects', name: '異常調查', icon: '🔍', description: '標示被破壞的物品', cooldownMs: 20000, durationMs: 6000 },
  focus: { id: 'focus', name: '專注觀察', icon: '👁️', description: '放大觀察附近的貓咪', cooldownMs: 12000, durationMs: 5000 },
  food_check: { id: 'food_check', name: '食物檢查', icon: '🍽️', description: '找出剛被偷吃的食物', cooldownMs: 18000, durationMs: 6000 },
  area_scan: { id: 'area_scan', name: '限時掃描', icon: '📡', description: '標記可疑區域（範圍，不是貓）', cooldownMs: 35000, durationMs: 4000 },
};

export const CAT_SKINS: Record<CatSkinId, { name: string; personality: string }> = {
  orange: { name: '橘貓', personality: '活潑、貪吃' },
  white: { name: '白貓', personality: '優雅、傲嬌' },
  black: { name: '黑貓', personality: '神秘、擅長躲藏' },
  calico: { name: '三花貓', personality: '活潑、好奇' },
  tabby: { name: '虎斑貓', personality: '敏捷、調皮' },
  ragdoll: { name: '布偶貓', personality: '慵懶、可愛' },
  british: { name: '英國短毛貓', personality: '圓臉、沉穩' },
  tuxedo: { name: '賓士貓', personality: '喜歡搗蛋' },
  siamese: { name: '暹羅貓', personality: '敏捷、聰明' },
  persian: { name: '波斯貓', personality: '高貴、緩慢' },
  cow: { name: '奶牛貓', personality: '搞笑、活躍' },
  gray: { name: '灰貓', personality: '低調、善於偽裝' },
};

/**
 * One human faces 2..8 cats, so raw sums would always favour a full room.
 * The human side is scaled by the number of cats; the results screen shows the multiplier.
 * Not proportional: more cats also mean more to catch. Measured, see docs/BALANCE.md.
 */
const HUMAN_MULTIPLIER = [1, 2.2, 3.1, 3.9, 4.2, 4.5, 4.7, 4.9, 5] as const;
/** The shop is a third bigger with taller shelves, so the human sees and catches less there. */
const MAP_FACTOR: Record<MapId, number> = { living_room: 1, cat_cafe: 1.05, pet_store: 1.3 };
export function humanScoreMultiplier(catCount: number, map: MapId): number {
  const base = HUMAN_MULTIPLIER[Math.max(0, Math.min(HUMAN_MULTIPLIER.length - 1, catCount))] ?? 1;
  return Math.max(1, Math.round(base * MAP_FACTOR[map] * 10) / 10);
}
