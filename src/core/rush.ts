import type { Content } from '../content/schema';
import { effectiveNow } from './clock';
import { decorRushCoinPercent, decorRushDurationMultiplier, decorRushSpeedPercent } from './decor';
import { currentForecast } from './forecast';
import type { ActionResult, GameState, RushState } from './types';
import { spend } from './wallet';

export const NO_RUSH: RushState = { charge: 0, activeUntil: 0, streak: 0, streakExpiresAt: 0 };

/** Orders/cravings needed to charge Market Rush (Market Club members charge faster). */
export function rushChargeNeeded(state: GameState, content: Content): number {
  const discount = state.club.active ? content.economy.club.rushChargeDiscount : 0;
  return Math.max(1, content.economy.rush.chargeNeeded - discount);
}

/** True while Market Rush is currently active at `now`. */
export function isRushActive(state: GameState, now: number): boolean {
  return state.rush.activeUntil > effectiveNow(state, now);
}

/** Active streak count at `now`, or 0 once the streak window has lapsed. */
export function activeStreak(state: GameState, now: number): number {
  const t = effectiveNow(state, now);
  return state.rush.streakExpiresAt > t ? state.rush.streak : 0;
}

export type RushView = {
  charge: number;
  chargeNeeded: number;
  ready: boolean;
  active: boolean;
  /** Remaining ms while active, or 0. */
  remainingMs: number;
  streak: number;
  streakRemainingMs: number;
  speedPercent: number;
  coinPercent: number;
};

/** Read-only summary of Market Rush and Order Streak for the UI. */
export function viewRush(state: GameState, content: Content, now: number): RushView {
  const t = effectiveNow(state, now);
  const cfg = content.economy.rush;
  const chargeNeeded = rushChargeNeeded(state, content);
  const active = state.rush.activeUntil > t;
  const charge = Math.min(state.rush.charge, chargeNeeded);
  const streak = state.rush.streakExpiresAt > t ? state.rush.streak : 0;
  const rushHour = currentForecast(content, t).kind === 'rush_hour';
  const extraSpeed = rushHour ? content.economy.forecast.rushExtraSpeedPercent : 0;
  const extraCoins = rushHour ? content.economy.forecast.rushExtraCoinPercent : 0;
  return {
    charge,
    chargeNeeded,
    ready: !active && charge >= chargeNeeded,
    active,
    remainingMs: active ? state.rush.activeUntil - t : 0,
    streak,
    streakRemainingMs: streak > 0 ? state.rush.streakExpiresAt - t : 0,
    speedPercent: Math.min(75, cfg.speedPercent + decorRushSpeedPercent(state, content) + extraSpeed),
    coinPercent: cfg.coinPercent + decorRushCoinPercent(state, content) + extraCoins,
  };
}

/**
 * Adds charge toward Market Rush (when not already active). If `extendStreak`
 * is true (an order was filled), also advances the streak counter and window.
 */
export function chargeRush(
  state: GameState,
  content: Content,
  now: number,
  amount = 1,
  extendStreak = false,
): GameState {
  const t = effectiveNow(state, now);
  const cfg = content.economy.rush;
  const needed = rushChargeNeeded(state, content);
  const active = state.rush.activeUntil > t;
  const charge = active ? state.rush.charge : Math.min(needed, state.rush.charge + amount);
  const streak = extendStreak ? (state.rush.streakExpiresAt > t ? state.rush.streak + 1 : 1) : state.rush.streak;
  const streakExpiresAt = extendStreak ? t + cfg.streakWindowSec * 1000 : state.rush.streakExpiresAt;
  return {
    ...state,
    rush: { ...state.rush, charge, streak, streakExpiresAt },
  };
}

/** Activates Market Rush once fully charged. */
export function activateRush(state: GameState, content: Content, now: number): ActionResult {
  const t = effectiveNow(state, now);
  const cfg = content.economy.rush;
  if (state.rush.activeUntil > t) return { ok: false, reason: 'rush_already_active' };
  if (state.rush.charge < rushChargeNeeded(state, content)) return { ok: false, reason: 'rush_not_ready' };
  const durationMs = Math.round(cfg.durationSec * 1000 * decorRushDurationMultiplier(state, content));
  const endsAt = t + durationMs;
  return {
    ok: true,
    state: {
      ...state,
      clock: t,
      rush: { ...state.rush, charge: 0, activeUntil: endsAt },
    },
    events: [{ type: 'rushStarted', endsAt }],
  };
}

/** Spends gems to trigger Market Rush immediately without waiting for the charge meter. */
export function instantRush(state: GameState, content: Content, now: number): ActionResult {
  const t = effectiveNow(state, now);
  const cfg = content.economy.rush;
  if (state.rush.activeUntil > t) return { ok: false, reason: 'rush_already_active' };
  const cost = content.economy.gems.instantRushGems;
  const wallet = spend(state.wallet, 'gems', cost, 'instant_rush', t);
  if (!wallet) return { ok: false, reason: 'not_enough_gems' };
  const durationMs = Math.round(cfg.durationSec * 1000 * decorRushDurationMultiplier(state, content));
  const endsAt = t + durationMs;
  return {
    ok: true,
    state: {
      ...state,
      clock: t,
      wallet,
      rush: { ...state.rush, charge: 0, activeUntil: endsAt },
    },
    events: [{ type: 'rushStarted', endsAt, gems: cost }],
  };
}
