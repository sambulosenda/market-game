import type { Content } from '../content/schema';
import { NO_CART } from './cart';
import { NO_CLUB } from './club';
import { NO_ALBUM, reconcileAlbum } from './collections';
import { NO_DAILY } from './daily';
import { NO_ENCOUNTER } from './encounters';
import { NO_FAIR } from './fair';
import { NO_FRIENDSHIP } from './friendship';
import { refreshOrders } from './orders';
import { NO_PETS } from './pets';
import { NO_RUSH } from './rush';
import { NO_SEASONS } from './seasons';
import { NO_POSTCARDS, POSTCARDS } from './stories';
import { type GameState, type OrderSlot, SAVE_VERSION, type ShopState } from './types';

/**
 * A new game. `seed` starts the random number generator; it defaults to the
 * start time, and tests pass a fixed one.
 */
export function createInitialState(content: Content, now: number, seed: number = now): GameState {
  const shops: Record<string, ShopState> = {};
  for (const shop of Object.values(content.shops)) {
    if (shop.startsOwned) shops[shop.id] = { level: 1, queue: [] };
  }
  const state: GameState = {
    version: SAVE_VERSION,
    createdAt: now,
    clock: now,
    nextBatchId: 1,
    pantry: {},
    pantryLevel: 1,
    shops,
    wallet: { coins: content.economy.startingCoins, gems: content.economy.startingGems, log: [] },
    xp: 0,
    level: 1,
    orders: { slots: [], nextId: 1 },
    landmarks: {},
    daily: NO_DAILY,
    made: {},
    album: NO_ALBUM,
    rush: NO_RUSH,
    decor: [],
    fair: NO_FAIR,
    club: NO_CLUB,
    postcards: NO_POSTCARDS,
    friendship: NO_FRIENDSHIP,
    cart: NO_CART,
    seasons: NO_SEASONS,
    pets: NO_PETS,
    encounter: NO_ENCOUNTER,
    purchased: [],
    rng: seed >>> 0,
  };
  return refreshOrders(state, content, now);
}

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);

/**
 * Brings a loaded save in line with the current content, so a config change
 * shipped in an update never leaves a save pointing at things that no longer
 * exist: shops that now start owned are added, batches and orders for removed
 * recipes or goods are dropped, and levels are held inside the new tables.
 */
export function reconcile(state: GameState, content: Content): GameState {
  const shops: Record<string, ShopState> = {};
  for (const [id, shop] of Object.entries(state.shops)) {
    const config = content.shops[id];
    if (!config) continue;
    const extraSlots = clamp(shop.extraSlots ?? 0, 0, content.economy.gems.extraQueueSlotCosts.length);
    shops[id] = {
      level: clamp(shop.level, 1, config.levels.length),
      queue: shop.queue.filter((b) => content.recipes[b.recipe]?.shop === id),
      ...(extraSlots > 0 ? { extraSlots } : {}),
    };
  }
  for (const shop of Object.values(content.shops)) {
    if (shop.startsOwned && !shops[shop.id]) shops[shop.id] = { level: 1, queue: [] };
  }
  const pantry: Record<string, number> = {};
  for (const [good, qty] of Object.entries(state.pantry)) {
    if (content.goods[good] && qty > 0) pantry[good] = qty;
  }
  const made: Record<string, number> = {};
  for (const [good, count] of Object.entries(state.made)) {
    if (content.goods[good] && count > 0) made[good] = count;
  }
  const landmarks: GameState['landmarks'] = {};
  for (const [id, landmark] of Object.entries(state.landmarks)) {
    const config = content.landmarks[id];
    if (config) landmarks[id] = { stage: clamp(landmark.stage, 0, config.stages.length) };
  }
  // An order for a good that no longer exists becomes an empty slot, refilled at once.
  const slots = state.orders.slots.map(
    (slot): OrderSlot =>
      'order' in slot && !slot.order.items.every((i) => content.goods[i.good]) ? { refillAt: state.clock } : slot,
  );
  // The level follows from XP, so a changed XP table moves it.
  let level = 1;
  while (level < content.levels.length && state.xp >= content.levels[level].xp) level += 1;
  // A goal of a kind the config no longer has is dropped.
  const kinds = new Set(content.economy.daily.goals.map((g) => g.kind));
  const daily = { ...state.daily, goals: state.daily.goals.filter((g) => kinds.has(g.kind)) };
  return {
    ...state,
    shops,
    pantry,
    made,
    album: reconcileAlbum(state, content),
    rush: {
      ...state.rush,
      charge: clamp(state.rush.charge, 0, content.economy.rush.chargeNeeded),
    },
    decor: [...new Set(state.decor.filter((id) => content.economy.decorations.some((d) => d.id === id)))],
    fair: {
      ...state.fair,
      claimed: [...new Set(state.fair.claimed.filter((i) => i >= 0 && i < content.economy.fair.milestones.length))],
    },
    club: state.club,
    postcards: {
      received: [...new Set(state.postcards.received.filter((id) => POSTCARDS.some((p) => p.id === id)))],
      claimed: [...new Set(state.postcards.claimed.filter((id) => POSTCARDS.some((p) => p.id === id)))],
    },
    friendship: state.friendship,
    cart: state.cart,
    seasons: {
      active: state.seasons.active,
      unlocked: [...new Set(['summer', ...state.seasons.unlocked])] as GameState['seasons']['unlocked'],
    },
    pets: {
      ...state.pets,
      owned: [...new Set(state.pets.owned)],
    },
    // A product the content no longer has stays recorded, so it is never given twice if it returns.
    purchased: [...new Set(state.purchased)],
    daily,
    pantryLevel: clamp(state.pantryLevel, 1, content.economy.pantry.levels.length),
    landmarks,
    level,
    orders: { ...state.orders, slots },
  };
}
