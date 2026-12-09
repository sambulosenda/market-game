import type { Content, Decoration } from '../content/schema';
import { effectiveNow } from './clock';
import { unlockPostcard } from './stories';
import type { ActionResult, GameEvent, GameState } from './types';
import { spend } from './wallet';

/** Every decoration the player currently owns, resolved from content. */
export function ownedDecorations(state: GameState, content: Content): Decoration[] {
  const owned = new Set(state.decor);
  return content.economy.decorations.filter((d) => owned.has(d.id));
}

export function hasDecoration(state: GameState, id: string): boolean {
  return state.decor.includes(id);
}

/** Multiplier applied to walking customer tips from owned decorations. */
export function decorTipMultiplier(state: GameState, content: Content): number {
  let percent = 0;
  for (const d of ownedDecorations(state, content)) {
    if (d.bonus.type === 'tip_coins') percent += d.bonus.percent;
  }
  return 1 + percent / 100;
}

/** Multiplier applied to walking customer craving payouts from owned decorations. */
export function decorCravingMultiplier(state: GameState, content: Content): number {
  let percent = 0;
  for (const d of ownedDecorations(state, content)) {
    if (d.bonus.type === 'craving_coins') percent += d.bonus.percent;
  }
  return 1 + percent / 100;
}

/** Multiplier applied to Market Rush duration from owned decorations. */
export function decorRushDurationMultiplier(state: GameState, content: Content): number {
  let percent = 0;
  for (const d of ownedDecorations(state, content)) {
    if (d.bonus.type === 'rush_duration') percent += d.bonus.percent;
  }
  return 1 + percent / 100;
}

/** Extra coin percentage added during Market Rush from owned decorations. */
export function decorRushCoinPercent(state: GameState, content: Content): number {
  let percent = 0;
  for (const d of ownedDecorations(state, content)) {
    if (d.bonus.type === 'rush_coins') percent += d.bonus.percent;
  }
  return percent;
}

/** Extra speed percentage added during Market Rush from owned decorations. */
export function decorRushSpeedPercent(state: GameState, content: Content): number {
  let percent = 0;
  for (const d of ownedDecorations(state, content)) {
    if (d.bonus.type === 'rush_speed') percent += d.bonus.percent;
  }
  return percent;
}

/** Bonus gems added to the final weekly Market Fair milestone from owned decorations. */
export function decorFairBonusGems(state: GameState, content: Content): number {
  let gems = 0;
  for (const d of ownedDecorations(state, content)) {
    if (d.bonus.type === 'fair_gems') gems += d.bonus.gems;
  }
  return gems;
}

/** How many unlocked decorations the player can buy right now. */
export function affordableDecorCount(state: GameState, content: Content): number {
  const owned = new Set(state.decor);
  return content.economy.decorations.filter(
    (d) => !owned.has(d.id) && state.level >= d.minLevel && state.wallet.coins >= d.cost,
  ).length;
}

/** Buys a street decoration for coins. It stays on the street and applies its bonus for good. */
export function buyDecoration(state: GameState, content: Content, decorId: string, now: number): ActionResult {
  const decor = content.economy.decorations.find((d) => d.id === decorId);
  if (!decor) return { ok: false, reason: 'unknown_decor' };
  if (state.decor.includes(decorId)) return { ok: false, reason: 'already_owned' };
  if (state.level < decor.minLevel) return { ok: false, reason: 'level_too_low' };
  const t = effectiveNow(state, now);
  const wallet = spend(state.wallet, 'coins', decor.cost, 'decor_buy', t);
  if (!wallet) return { ok: false, reason: 'not_enough_coins' };
  let next: GameState = {
    ...state,
    clock: t,
    wallet,
    decor: [...state.decor, decorId],
  };
  const events: GameEvent[] = [{ type: 'decorBought', decor: decorId, coins: decor.cost }];
  if (state.decor.length === 0) {
    const unlocked = unlockPostcard(next, 'first_decor');
    next = unlocked.state;
    if (unlocked.event) events.push(unlocked.event);
  }
  return { ok: true, state: next, events };
}
