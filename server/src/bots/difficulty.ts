import type { BotDifficulty, Role } from '@shared/types/index.ts';

/**
 * 0..1. Drives reaction time, what is noticed, how sure a bot must be, and how often it slips. Rules and stats stay the same.
 * The sides differ because skill pays off more for the human: these pairs give both a fair chance in the balance simulation.
 */
export const BOT_SKILL: Record<BotDifficulty, Record<Role, number>> = {
  easy: { human: 0.4, cat: 0.15 },
  normal: { human: 0.47, cat: 0.5 },
  hard: { human: 0.8, cat: 0.9 },
};
