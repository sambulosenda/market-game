import type { Content } from '../content/schema';
import { effectiveNow } from './clock';
import type { ActionResult, GameState } from './types';
import { earn, spend } from './wallet';

/** How many goods the pantry holds, of every kind together. */
export function pantryCount(state: GameState): number {
  let n = 0;
  for (const qty of Object.values(state.pantry)) n += qty;
  return n;
}

export function pantryCapacity(state: GameState, content: Content): number {
  const levels = content.economy.pantry.levels;
  return levels[Math.min(Math.max(state.pantryLevel, 1), levels.length) - 1].capacity;
}

export function pantrySpace(state: GameState, content: Content): number {
  return Math.max(0, pantryCapacity(state, content) - pantryCount(state));
}

/** The coins the next pantry level costs, or null at the top level. */
export function pantryUpgradeCost(state: GameState, content: Content): number | null {
  return content.economy.pantry.levels[state.pantryLevel]?.cost ?? null;
}

export function upgradePantry(state: GameState, content: Content, now: number): ActionResult {
  const next = content.economy.pantry.levels[state.pantryLevel];
  if (!next) return { ok: false, reason: 'max_level' };
  const t = effectiveNow(state, now);
  const wallet = spend(state.wallet, 'coins', next.cost, 'upgrade_pantry', t);
  if (!wallet) return { ok: false, reason: 'not_enough_coins' };
  const level = state.pantryLevel + 1;
  return {
    ok: true,
    state: { ...state, clock: t, wallet, pantryLevel: level },
    events: [{ type: 'pantryUpgraded', level, capacity: next.capacity }],
  };
}

/** Coins paid when selling one surplus good straight from the pantry. */
export function sellGoodPrice(content: Content, goodId: string): number {
  const good = content.goods[goodId];
  if (!good) return 0;
  return Math.max(1, Math.round(good.value * content.economy.pantry.sellMultiplier));
}

/** Sells surplus goods directly from the pantry for coins, freeing space. */
export function sellGood(state: GameState, content: Content, goodId: string, qty: number, now: number): ActionResult {
  if (!content.goods[goodId]) return { ok: false, reason: 'unknown_good' };
  if (!Number.isInteger(qty) || qty <= 0) return { ok: false, reason: 'invalid_qty' };
  const owned = state.pantry[goodId] ?? 0;
  if (owned < qty) return { ok: false, reason: 'missing_goods' };

  const t = effectiveNow(state, now);
  const coins = sellGoodPrice(content, goodId) * qty;
  const pantry = { ...state.pantry };
  if (owned === qty) delete pantry[goodId];
  else pantry[goodId] = owned - qty;

  return {
    ok: true,
    state: {
      ...state,
      clock: t,
      pantry,
      wallet: earn(state.wallet, 'coins', coins, 'sell_good', t),
    },
    events: [{ type: 'goodSold', good: goodId, qty, coins }],
  };
}
