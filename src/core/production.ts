import type { Content, ShopLevel } from '../content/schema';
import { batchSpeedMultiplier } from './bonuses';
import { effectiveNow } from './clock';
import { recordDaily } from './daily';
import { demandMap } from './demand';
import { isFairFeaturedShop, recordFairPoints } from './fair';
import { goodStars, isGoldenGood, masterySpeedMultiplier } from './mastery';
import { recipeAvailable } from './orders';
import { pantrySpace } from './pantry';
import type { ActionResult, Batch, GameEvent, GameState, ShopState } from './types';
import { earn } from './wallet';

export function batchEndsAt(batch: Batch): number {
  return batch.startAt + batch.durationMs;
}

export function isBatchReady(batch: Batch, now: number): boolean {
  return batchEndsAt(batch) <= now;
}

export function shopLevelConfig(content: Content, shopId: string, shop: ShopState): ShopLevel {
  const levels = content.shops[shopId].levels;
  return levels[Math.min(Math.max(shop.level, 1), levels.length) - 1];
}

/** How many batches the shop's queue holds: its level's slots plus gem slots and Market Club bonus. */
export function shopQueueSize(content: Content, shopId: string, shop: ShopState, clubActive = false): number {
  return (
    shopLevelConfig(content, shopId, shop).queueSize +
    (shop.extraSlots ?? 0) +
    (clubActive ? content.economy.club.extraQueueSlots : 0)
  );
}

/** How long a batch takes at a shop level. `speed` is every other multiplier together, 1 with none. */
export function recipeDurationMs(content: Content, recipeId: string, level: ShopLevel, speed = 1): number {
  return Math.round(content.recipes[recipeId].durationSec * 1000 * level.durationMultiplier * speed);
}

/** The landmark, rush and mastery multipliers for a new batch of this recipe. */
export function recipeSpeedMultiplier(
  state: GameState,
  content: Content,
  recipeId: string,
  now: number = state.clock,
): number {
  return (
    batchSpeedMultiplier(state, content, now) * masterySpeedMultiplier(state, content, content.recipes[recipeId].output)
  );
}

/** True when the pantry holds every input the recipe needs. */
export function hasInputs(state: GameState, content: Content, recipeId: string): boolean {
  return content.recipes[recipeId].inputs.every((i) => (state.pantry[i.good] ?? 0) >= i.qty);
}

/**
 * Starts a batch: takes the inputs from the pantry now, and queues the batch
 * behind any batch already in the shop.
 */
export function startBatch(
  state: GameState,
  content: Content,
  shopId: string,
  recipeId: string,
  now: number,
): ActionResult {
  if (!content.shops[shopId]) return { ok: false, reason: 'unknown_shop' };
  const shop = state.shops[shopId];
  if (!shop) return { ok: false, reason: 'shop_not_owned' };
  const recipe = content.recipes[recipeId];
  if (!recipe) return { ok: false, reason: 'unknown_recipe' };
  if (recipe.shop !== shopId) return { ok: false, reason: 'wrong_shop' };
  if (!recipeAvailable(state, content, recipeId)) return { ok: false, reason: 'recipe_locked' };
  const level = shopLevelConfig(content, shopId, shop);
  if (shop.queue.length >= shopQueueSize(content, shopId, shop, state.club.active))
    return { ok: false, reason: 'queue_full' };
  if (!hasInputs(state, content, recipeId)) return { ok: false, reason: 'missing_inputs' };

  const t = effectiveNow(state, now);
  const pantry = { ...state.pantry };
  for (const input of recipe.inputs) {
    pantry[input.good] -= input.qty;
    if (pantry[input.good] === 0) delete pantry[input.good];
  }
  const last = shop.queue[shop.queue.length - 1];
  const batch: Batch = {
    id: state.nextBatchId,
    recipe: recipeId,
    startAt: last ? Math.max(t, batchEndsAt(last)) : t,
    durationMs: recipeDurationMs(content, recipeId, level, recipeSpeedMultiplier(state, content, recipeId, t)),
  };
  const next: GameState = {
    ...state,
    clock: t,
    nextBatchId: state.nextBatchId + 1,
    pantry,
    shops: { ...state.shops, [shopId]: { ...shop, queue: [...shop.queue, batch] } },
  };
  return {
    ok: true,
    state: recordDaily(next, 'start_batches', 1),
    events: [{ type: 'batchStarted', shop: shopId, recipe: recipeId, batchId: batch.id, endsAt: batchEndsAt(batch) }],
  };
}

/**
 * Moves finished batches into the pantry, oldest first, as many as fit.
 * Batches that do not fit stay in the queue, holding their slots.
 */
export function collect(state: GameState, content: Content, shopId: string, now: number): ActionResult {
  if (!content.shops[shopId]) return { ok: false, reason: 'unknown_shop' };
  const shop = state.shops[shopId];
  if (!shop) return { ok: false, reason: 'shop_not_owned' };
  const t = effectiveNow(state, now);
  const ready = shop.queue.filter((b) => isBatchReady(b, t));
  if (!ready.length) return { ok: false, reason: 'nothing_ready' };
  const taken = ready.slice(0, pantrySpace(state, content));
  if (!taken.length) return { ok: false, reason: 'pantry_full' };

  const pantry = { ...state.pantry };
  const collected: Record<string, number> = {};
  for (const batch of taken) {
    const good = content.recipes[batch.recipe].output;
    pantry[good] = (pantry[good] ?? 0) + 1;
    collected[good] = (collected[good] ?? 0) + 1;
  }
  const events: GameEvent[] = Object.entries(collected).map(([good, qty]) => ({
    type: 'batchCollected',
    shop: shopId,
    good,
    qty,
  }));
  // Each good collected counts towards its mastery stars.
  const made = { ...state.made };
  for (const [good, qty] of Object.entries(collected)) made[good] = (made[good] ?? 0) + qty;
  const after: GameState = { ...state, made };
  for (const good of Object.keys(collected)) {
    const stars = goodStars(after, content, good);
    if (stars > goodStars(state, content, good)) events.push({ type: 'masteryStarEarned', good, stars });
  }
  const queue = shop.queue.filter((b) => !taken.includes(b));
  const freshWindowMs = content.economy.freshBaked.windowSec * 1000;
  const freshCount = taken.filter((b) => t - batchEndsAt(b) <= freshWindowMs).length;
  const freshCoins = freshCount * content.economy.freshBaked.bonusCoins;
  const wallet = freshCoins > 0 ? earn(state.wallet, 'coins', freshCoins, 'fresh_bonus', t) : state.wallet;
  if (freshCoins > 0) events.push({ type: 'freshBaked', shop: shopId, count: freshCount, coins: freshCoins });

  const collectedState: GameState = {
    ...after,
    clock: t,
    wallet,
    pantry,
    shops: { ...state.shops, [shopId]: { ...shop, queue } },
  };
  let goldenFairPts = 0;
  for (const [good, qty] of Object.entries(collected)) {
    if (isGoldenGood(after, content, good)) goldenFairPts += qty * content.economy.mastery.goldenFairPoints;
  }
  const featuredFairPts = isFairFeaturedShop(state, content, shopId)
    ? taken.length * content.economy.fair.points.themedGood
    : 0;
  const faired =
    featuredFairPts + goldenFairPts > 0
      ? recordFairPoints(collectedState, featuredFairPts + goldenFairPts, content)
      : collectedState;
  return {
    ok: true,
    state: recordDaily(faired, 'collect_goods', taken.length),
    events,
  };
}

/**
 * Cancels a batch that has not started baking yet, returns its ingredients to
 * the pantry, and slides any waiting batches behind it forward in the queue.
 */
export function cancelBatch(
  state: GameState,
  content: Content,
  shopId: string,
  batchId: number,
  now: number,
): ActionResult {
  if (!content.shops[shopId]) return { ok: false, reason: 'unknown_shop' };
  const shop = state.shops[shopId];
  if (!shop) return { ok: false, reason: 'shop_not_owned' };
  const index = shop.queue.findIndex((b) => b.id === batchId);
  if (index < 0) return { ok: false, reason: 'unknown_batch' };
  const t = effectiveNow(state, now);
  const target = shop.queue[index];
  if (target.startAt <= t) return { ok: false, reason: 'batch_already_started' };

  const recipe = content.recipes[target.recipe];
  const pantry = { ...state.pantry };
  if (recipe) {
    for (const input of recipe.inputs) {
      pantry[input.good] = (pantry[input.good] ?? 0) + input.qty;
    }
  }

  const remaining = shop.queue.filter((b) => b.id !== batchId);
  const queue: Batch[] = [];
  for (let i = 0; i < remaining.length; i++) {
    const batch = remaining[i];
    if (i < index) {
      queue.push(batch);
    } else {
      const prev = queue[queue.length - 1];
      const startAt = prev ? Math.max(t, batchEndsAt(prev)) : t;
      queue.push({ ...batch, startAt });
    }
  }

  return {
    ok: true,
    state: {
      ...state,
      clock: t,
      pantry,
      shops: { ...state.shops, [shopId]: { ...shop, queue } },
    },
    events: [{ type: 'batchCancelled', shop: shopId, recipe: target.recipe, batchId }],
  };
}

/**
 * Collects finished batches across every owned shop (in street lot order) until
 * nothing is ready or the pantry runs out of room.
 */
export function collectAll(state: GameState, content: Content, now: number): ActionResult {
  const t = effectiveNow(state, now);
  const shopIds = Object.keys(state.shops).sort(
    (a, b) => (content.shops[a]?.lot ?? 0) - (content.shops[b]?.lot ?? 0),
  );
  let current = state;
  const events: GameEvent[] = [];
  let sawReady = false;
  let sawPantryFull = false;

  for (const shopId of shopIds) {
    const res = collect(current, content, shopId, t);
    if (res.ok) {
      sawReady = true;
      current = res.state;
      events.push(...res.events);
    } else if (res.reason === 'pantry_full') {
      sawReady = true;
      sawPantryFull = true;
    }
  }

  if (events.length > 0) return { ok: true, state: current, events };
  if (sawReady && sawPantryFull) return { ok: false, reason: 'pantry_full' };
  return { ok: false, reason: 'nothing_ready' };
}

/**
 * Smart Queue: fills open slots in `shopId` with unlocked recipes that open
 * orders or unlocked landmarks are currently short of (when inputs are on hand).
 */
export function queueNeeded(state: GameState, content: Content, shopId: string, now: number): ActionResult {
  if (!content.shops[shopId]) return { ok: false, reason: 'unknown_shop' };
  const shop = state.shops[shopId];
  if (!shop) return { ok: false, reason: 'shop_not_owned' };
  const maxSlots = shopQueueSize(content, shopId, shop, state.club.active);
  if (shop.queue.length >= maxSlots) return { ok: false, reason: 'queue_full' };

  const t = effectiveNow(state, now);
  const shopRecipes = Object.values(content.recipes).filter(
    (r) => r.shop === shopId && recipeAvailable(state, content, r.id),
  );
  let current = state;
  const events: GameEvent[] = [];
  let sawMissingInputs = false;

  while (current.shops[shopId].queue.length < maxSlots) {
    const demand = demandMap(current, content);
    const nextRecipe = shopRecipes.find((r) => (demand[r.output]?.short ?? 0) > 0 && hasInputs(current, content, r.id));
    if (!nextRecipe) {
      if (shopRecipes.some((r) => (demand[r.output]?.short ?? 0) > 0)) sawMissingInputs = true;
      break;
    }
    const res = startBatch(current, content, shopId, nextRecipe.id, t);
    if (!res.ok) break;
    current = res.state;
    events.push(...res.events);
  }

  if (events.length > 0) return { ok: true, state: current, events };
  return { ok: false, reason: sawMissingInputs ? 'missing_inputs' : 'nothing_needed' };
}

export type BatchStatus = 'ready' | 'baking' | 'waiting';

export type BatchView = {
  batch: Batch;
  status: BatchStatus;
  /** 0 to 1 while baking; 1 when ready; 0 while waiting. */
  progress: number;
  endsAt: number;
};

export type ShopView = {
  queueSize: number;
  batches: BatchView[];
  readyCount: number;
  /** The batch currently baking, if any. */
  active?: BatchView;
};

/** A read-only summary of a shop's queue at a moment, for the scene and UI. */
export function viewShop(state: GameState, content: Content, shopId: string, now: number): ShopView {
  const shop = state.shops[shopId];
  const t = effectiveNow(state, now);
  const queueSize = shopQueueSize(content, shopId, shop, state.club.active);
  const batches = shop.queue.map((batch): BatchView => {
    const endsAt = batchEndsAt(batch);
    if (endsAt <= t) return { batch, status: 'ready', progress: 1, endsAt };
    if (batch.startAt <= t)
      return { batch, status: 'baking', progress: (t - batch.startAt) / batch.durationMs, endsAt };
    return { batch, status: 'waiting', progress: 0, endsAt };
  });
  return {
    queueSize,
    batches,
    readyCount: batches.filter((b) => b.status === 'ready').length,
    active: batches.find((b) => b.status === 'baking'),
  };
}
