import type { Content, Recipe } from '../content/schema';
import { landmarkStage } from './landmarks';
import { viewShop } from './production';
import type { GameState } from './types';

export type GoodDemand = {
  /** Total needed across open orders. */
  orders: number;
  /** Total needed by unlocked landmarks' current stage. */
  landmarks: number;
  /** Total needed across orders and landmarks. */
  total: number;
  /** How many are currently owned in the pantry. */
  owned: number;
  /** How many are currently baking or waiting in a shop queue. */
  queued: number;
  /** Still needed after subtracting owned + queued (`>= 0`). */
  short: number;
};

/** Finds the recipe that outputs `goodId`, or undefined. */
export function recipeForGood(content: Content, goodId: string): Recipe | undefined {
  return Object.values(content.recipes).find((r) => r.output === goodId);
}

/** Finds the shop id that makes `goodId`, or undefined. */
export function shopForGood(content: Content, goodId: string): string | undefined {
  return recipeForGood(content, goodId)?.shop;
}

/**
 * Summarises demand for every good wanted by current open orders or unlocked
 * landmarks' next restoration stage, accounting for pantry stock and queued batches.
 */
export function demandMap(state: GameState, content: Content): Record<string, GoodDemand> {
  const orders: Record<string, number> = {};
  for (const slot of state.orders.slots) {
    if (!('order' in slot)) continue;
    for (const item of slot.order.items) orders[item.good] = (orders[item.good] ?? 0) + item.qty;
  }

  const landmarks: Record<string, number> = {};
  for (const landmark of Object.values(content.landmarks)) {
    if (state.level < content.unlockLevel.landmarks[landmark.id]) continue;
    const stage = landmark.stages[landmarkStage(state, landmark.id)];
    if (!stage) continue;
    for (const item of stage.goods) landmarks[item.good] = (landmarks[item.good] ?? 0) + item.qty;
  }

  const queued: Record<string, number> = {};
  for (const shop of Object.values(state.shops)) {
    for (const batch of shop.queue) {
      const good = content.recipes[batch.recipe]?.output;
      if (good) queued[good] = (queued[good] ?? 0) + 1;
    }
  }

  const goods = new Set([...Object.keys(orders), ...Object.keys(landmarks)]);
  const out: Record<string, GoodDemand> = {};
  for (const good of goods) {
    const o = orders[good] ?? 0;
    const l = landmarks[good] ?? 0;
    const total = o + l;
    const owned = state.pantry[good] ?? 0;
    const q = queued[good] ?? 0;
    out[good] = {
      orders: o,
      landmarks: l,
      total,
      owned,
      queued: q,
      short: Math.max(0, total - owned - q),
    };
  }
  return out;
}

/** True when an unowned shop is unlocked and the player has enough coins to open it. */
export function canAffordShop(state: GameState, content: Content, shopId: string): boolean {
  const shop = content.shops[shopId];
  if (!shop || state.shops[shopId]) return false;
  return state.level >= content.unlockLevel.shops[shopId] && state.wallet.coins >= shop.levels[0].cost;
}

/** True when an owned shop has a next level and the player has enough coins to upgrade it. */
export function canUpgradeShop(state: GameState, content: Content, shopId: string): boolean {
  const owned = state.shops[shopId];
  const next = owned && content.shops[shopId]?.levels[owned.level];
  return !!next && state.wallet.coins >= next.cost;
}

/** True when an unlocked landmark's next stage can be restored right now. */
export function canRestoreLandmark(state: GameState, content: Content, landmarkId: string): boolean {
  const config = content.landmarks[landmarkId];
  if (!config || state.level < content.unlockLevel.landmarks[landmarkId]) return false;
  const stage = config.stages[landmarkStage(state, landmarkId)];
  if (!stage) return false;
  return (
    state.wallet.coins >= stage.coins && stage.goods.every((g) => (state.pantry[g.good] ?? 0) >= g.qty)
  );
}

/** Total ready batches waiting to be collected across all owned shops. */
export function totalReadyCount(state: GameState, content: Content, now: number): number {
  let count = 0;
  for (const shopId of Object.keys(state.shops)) {
    count += viewShop(state, content, shopId, now).readyCount;
  }
  return count;
}
