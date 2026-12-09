import type { Content } from '../content/schema';
import { effectiveNow } from './clock';
import type { ActionResult, GameState, SeasonId, SeasonsState } from './types';
import { spend } from './wallet';

export const NO_SEASONS: SeasonsState = { active: 'summer', unlocked: ['summer'] };

/** True when the player can equip `season` right now (unlocked, earned via Fair Ribbons, or Market Club). */
export function isSeasonAvailable(state: GameState, content: Content, seasonId: SeasonId): boolean {
  const cfg = content.economy.seasons.find((s) => s.id === seasonId);
  if (!cfg) return false;
  if (cfg.coins === 0 && cfg.ribbons === 0) return true;
  if (state.club.active) return true;
  if (state.seasons.unlocked.includes(seasonId)) return true;
  return cfg.ribbons > 0 && state.fair.ribbons >= cfg.ribbons;
}

/** The active season theme currently displayed on the street (falls back to summer if club expired). */
export function activeSeason(state: GameState, content: Content): SeasonId {
  return isSeasonAvailable(state, content, state.seasons.active) ? state.seasons.active : 'summer';
}

/** Buys permanent access to a season theme for coins and switches to it immediately. */
export function unlockSeason(state: GameState, content: Content, seasonId: SeasonId, now: number): ActionResult {
  const cfg = content.economy.seasons.find((s) => s.id === seasonId);
  if (!cfg) return { ok: false, reason: 'unknown_season' };
  if (state.seasons.unlocked.includes(seasonId)) return { ok: false, reason: 'already_owned' };
  const t = effectiveNow(state, now);
  const wallet = spend(state.wallet, 'coins', cfg.coins, 'season_unlock', t);
  if (!wallet) return { ok: false, reason: 'not_enough_coins' };
  return {
    ok: true,
    state: {
      ...state,
      clock: t,
      wallet,
      seasons: {
        active: seasonId,
        unlocked: [...state.seasons.unlocked, seasonId],
      },
    },
    events: [
      { type: 'seasonUnlocked', season: seasonId },
      { type: 'seasonSelected', season: seasonId },
    ],
  };
}

/** Switches the street's displayed season to any season currently available to the player. */
export function selectSeason(state: GameState, content: Content, seasonId: SeasonId, now: number): ActionResult {
  if (!content.economy.seasons.some((s) => s.id === seasonId)) return { ok: false, reason: 'unknown_season' };
  if (!isSeasonAvailable(state, content, seasonId)) return { ok: false, reason: 'season_locked' };
  if (state.seasons.active === seasonId) return { ok: true, state, events: [] };
  const t = effectiveNow(state, now);
  return {
    ok: true,
    state: {
      ...state,
      clock: t,
      seasons: { ...state.seasons, active: seasonId },
    },
    events: [{ type: 'seasonSelected', season: seasonId }],
  };
}
