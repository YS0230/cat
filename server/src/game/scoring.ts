import { FINAL_RUSH, PEACE, SCORE, TEAM_SCORE_BEAT_MS, humanScoreMultiplier } from '@shared/constants/index.ts';
import type { GameResults, MapId, PlayerResult, TeamScores } from '@shared/types/index.ts';
import type { Match } from './match.ts';
import type { Player } from './player.ts';

/**
 * Adds points and announces them. The human hears about the cats later, on a beat: points
 * arriving together with a visible prank would tie that player to that cat.
 */
export function award(m: Match, p: Player, delta: number, reason: string): void {
  if (p.gone || m.phase !== 'PLAYING') return;
  if (m.finalRush) delta *= FINAL_RUSH.FACTOR;
  give(m, p, delta, reason);
}

function give(m: Match, p: Player, delta: number, reason: string): void {
  p.score += delta;
  const payload = { playerId: p.playerId, score: p.score, delta, reason };
  m.toCats('SCORE_UPDATED', payload);
  if (p.role === 'human') m.toHuman('SCORE_UPDATED', payload);
}

export function tickPeace(m: Match): void {
  if (!m.human || m.now - m.quietSince < PEACE.MS) return;
  m.quietSince = m.now;
  award(m, m.human, PEACE.SCORE, '家裡很平靜');
}

/** Only for matches that ran their full time. Paid as it is, not doubled. */
export function awardSurvival(m: Match, now: number, playingMs: number): void {
  for (const cat of m.cats()) {
    if (cat.stats.timesCaught === 0) give(m, cat, SCORE.SURVIVE, '全程沒被抓到');
    else if (!cat.caught && now - cat.lifeSince >= playingMs / 3) give(m, cat, SCORE.SURVIVE / 2, '堅持到最後');
  }
}

export function teamScores(players: readonly Player[], map: MapId): TeamScores {
  let cat = 0, human = 0, cats = 0;
  for (const p of players) if (p.role === 'cat') { cat += p.score; cats++; } else human += p.score;
  const factor = humanScoreMultiplier(cats, map);
  return { cat, human: Math.round(human * factor), factor };
}

/** The running score for one player. */
export function teamsFor(m: Match, p: Player): TeamScores {
  const teams = teamScores([...m.players.values()], m.map.id);
  if (p.role === 'cat' || m.phase === 'RESULTS') return teams;
  return { ...teams, cat: [...m.shown.scores.values()].reduce((a, b) => a + b, 0) };
}

/** Lets the human in on the cats' scores, all at once and by seat: nothing here says which cat on screen a seat is. */
export function tickShownScores(m: Match): void {
  const beat = Math.floor(m.now / TEAM_SCORE_BEAT_MS), { shown } = m;
  if (shown.beat === beat) return;
  shown.beat = beat;
  for (const p of m.players.values()) {
    if (p.role !== 'cat' || (shown.scores.get(p.playerId) ?? 0) === p.score) continue;
    shown.scores.set(p.playerId, p.score);
    m.toHuman('SCORE_UPDATED', { playerId: p.playerId, score: p.score, delta: 0, reason: '' });
  }
}

export function buildResults(players: readonly Player[], map: MapId): GameResults {
  const rows: PlayerResult[] = players.map((p) => ({
    id: p.playerId, name: p.name, role: p.role, skin: p.lobbySkin, score: p.score, ...p.stats,
  }));
  const { cat: catTeamScore, human: humanTeamScore } = teamScores(players, map);
  const mvp = rows.reduce<PlayerResult | null>((best, r) => (!best || r.score > best.score ? r : best), null);
  return {
    winner: catTeamScore === humanTeamScore ? 'draw' : catTeamScore > humanTeamScore ? 'cat' : 'human',
    catTeamScore, humanTeamScore, mvpId: mvp?.id ?? '', players: rows.sort((a, b) => b.score - a.score),
  };
}
