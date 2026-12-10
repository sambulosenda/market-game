import type { Content } from '../content/schema';
import { createInitialState, type GameState, type ShopState } from '../core';

/**
 * Pure state builders for the __DEV__ Playtest Toolkit in Settings.
 * Keeps every preset valid against the save schema and content config.
 */

export function devDistrict2Preset(content: Content, now: number): GameState {
  const base = createInitialState(content, now);
  const level = Math.min(26, content.levels.length);
  const xp = content.levels[level - 1].xp;

  const shops: Record<string, ShopState> = {};
  for (const shop of Object.values(content.shops)) {
    if (content.unlockLevel.shops[shop.id] < 26) {
      shops[shop.id] = { level: Math.min(2, shop.levels.length), queue: [] };
    }
  }

  const landmarks: Record<string, { stage: number }> = {};
  for (const lm of Object.values(content.landmarks)) {
    if (content.unlockLevel.landmarks[lm.id] < 26) {
      landmarks[lm.id] = { stage: lm.stages.length };
    }
  }

  return {
    ...base,
    level,
    xp,
    pantryLevel: Math.min(5, content.economy.pantry.levels.length),
    shops,
    landmarks,
    wallet: { coins: 80_000, gems: 120, log: [] },
    orders: { slots: [], nextId: 1 },
    album: { customers: [1, 2, 3, 4], claimed: [] },
    decor: ['flower_boxes', 'market_bunting', 'street_lamps'],
  };
}

export function devFullShowcasePreset(content: Content, now: number): GameState {
  const base = createInitialState(content, now);
  const level = content.levels.length;
  const xp = content.levels[level - 1].xp;

  const shops: Record<string, ShopState> = {};
  for (const shop of Object.values(content.shops)) {
    shops[shop.id] = { level: shop.levels.length, queue: [] };
  }

  const landmarks: Record<string, { stage: number }> = {};
  for (const lm of Object.values(content.landmarks)) {
    landmarks[lm.id] = { stage: lm.stages.length };
  }

  const pantry: Record<string, number> = {};
  const made: Record<string, number> = {};
  for (const good of Object.values(content.goods)) {
    pantry[good.id] = 2;
    made[good.id] = 12;
  }
  // Give a couple of goods 5-star Golden Mastery so the golden perks are visible immediately.
  const topStars = content.economy.mastery.starsAt[content.economy.mastery.starsAt.length - 1] ?? 700;
  if (made.loaf !== undefined) made.loaf = topStars;
  if (made.cocoa_nibs !== undefined) made.cocoa_nibs = topStars;

  return {
    ...base,
    level,
    xp,
    pantry,
    made,
    pantryLevel: content.economy.pantry.levels.length,
    shops,
    landmarks,
    wallet: { coins: 250_000, gems: 300, log: [] },
    orders: { slots: [], nextId: 1 },
    album: {
      customers: Array.from({ length: content.economy.collections.customerLooks }, (_, i) => i + 1),
      claimed: [],
    },
    decor: content.economy.decorations.map((d) => d.id),
    seasons: { active: 'summer', unlocked: ['summer', 'spring', 'autumn', 'winter'] },
    pets: { owned: ['cat', 'pup'], lastPetAt: {}, totalPets: 2 },
    fair: { ...base.fair, ribbons: 3, points: 24 },
  };
}

export function devFinishAllBaking(state: GameState, now: number): GameState {
  const shops: Record<string, ShopState> = {};
  for (const [id, shop] of Object.entries(state.shops)) {
    shops[id] = {
      ...shop,
      queue: shop.queue.map((b) => ({
        ...b,
        startAt: Math.min(b.startAt, now - b.durationMs - 1000),
      })),
    };
  }
  return { ...state, clock: Math.max(state.clock, now), shops };
}

export function devGrantCurrency(state: GameState, coins: number, gems: number): GameState {
  return {
    ...state,
    wallet: {
      ...state.wallet,
      coins: state.wallet.coins + coins,
      gems: state.wallet.gems + gems,
    },
  };
}
