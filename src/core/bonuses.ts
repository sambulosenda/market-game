import type { Content, LandmarkBonus } from '../content/schema';
import { decorRushCoinPercent, decorRushSpeedPercent } from './decor';
import { currentForecast } from './forecast';
import { isRushActive } from './rush';
import type { GameState } from './types';

/** The bonuses of every fully restored landmark. They apply for good. */
export function activeBonuses(state: GameState, content: Content): LandmarkBonus[] {
  return Object.values(content.landmarks)
    .filter((l) => (state.landmarks[l.id]?.stage ?? 0) >= l.stages.length)
    .map((l) => l.bonus);
}

/** Orders pay their coins times this (restored landmarks plus active Market Rush & Rush Hour forecast). */
export function orderCoinMultiplier(state: GameState, content: Content, now: number = state.clock): number {
  let percent = 0;
  for (const b of activeBonuses(state, content)) if (b.type === 'order_coins') percent += b.percent;
  if (isRushActive(state, now)) {
    const forecastExtra =
      currentForecast(content, now).kind === 'rush_hour' ? content.economy.forecast.rushExtraCoinPercent : 0;
    percent += content.economy.rush.coinPercent + decorRushCoinPercent(state, content) + forecastExtra;
  }
  return 1 + percent / 100;
}

/** New batches take their duration times this (restored landmarks plus active Market Rush & Rush Hour forecast). */
export function batchSpeedMultiplier(state: GameState, content: Content, now: number = state.clock): number {
  let multiplier = 1;
  for (const b of activeBonuses(state, content)) if (b.type === 'batch_speed') multiplier *= 1 - b.percent / 100;
  if (isRushActive(state, now)) {
    const forecastExtra =
      currentForecast(content, now).kind === 'rush_hour' ? content.economy.forecast.rushExtraSpeedPercent : 0;
    const rushSpeed = Math.min(
      75,
      content.economy.rush.speedPercent + decorRushSpeedPercent(state, content) + forecastExtra,
    );
    multiplier *= 1 - rushSpeed / 100;
  }
  return multiplier;
}

export function extraOrderSlots(state: GameState, content: Content): number {
  let slots = 0;
  for (const b of activeBonuses(state, content)) if (b.type === 'order_slots') slots += b.slots;
  return slots;
}
