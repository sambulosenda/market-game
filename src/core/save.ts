import { z } from 'zod';

import { type Content, DAILY_GOAL_KINDS } from '../content/schema';
import { NO_CART } from './cart';
import { NO_CLUB } from './club';
import { NO_ALBUM } from './collections';
import { NO_DAILY } from './daily';
import { NO_ENCOUNTER } from './encounters';
import { NO_FAIR } from './fair';
import { NO_FRIENDSHIP } from './friendship';
import { NO_PETS } from './pets';
import { NO_RUSH } from './rush';
import { NO_SEASONS } from './seasons';
import { NO_POSTCARDS } from './stories';
import { reconcile } from './state';
import { type GameState, SAVE_VERSION } from './types';

/**
 * One versioned save. Each change to the save format bumps SAVE_VERSION and
 * adds a migration from the previous version, so any old save can be brought
 * forward one step at a time.
 */
export type Migration = {
  /** The version this migration upgrades from. It produces `from + 1`. */
  from: number;
  migrate: (save: Record<string, unknown>, content: Content) => Record<string, unknown>;
};

export const MIGRATIONS: Migration[] = [
  {
    // Version 2 added the wallet, XP and levels, orders, landmarks and pantry levels.
    from: 1,
    migrate: (save, content) => ({
      ...save,
      pantryLevel: 1,
      wallet: { coins: content.economy.startingCoins, gems: content.economy.startingGems, log: [] },
      xp: 0,
      level: 1,
      orders: { slots: [], nextId: 1 },
      landmarks: {},
      rng: typeof save.createdAt === 'number' ? save.createdAt >>> 0 : 1,
    }),
  },
  {
    // Version 3 added daily goals and the login calendar.
    from: 2,
    migrate: (save) => ({ ...save, daily: NO_DAILY }),
  },
  {
    // Version 4 added the count of goods made, for shop mastery.
    from: 3,
    migrate: (save) => ({ ...save, made: {} }),
  },
  {
    // Version 5 added the collections album.
    from: 4,
    migrate: (save) => ({ ...save, album: NO_ALBUM }),
  },
  {
    // Version 6 added the record of once-only purchases.
    from: 5,
    migrate: (save) => ({ ...save, purchased: [] }),
  },
  {
    // Version 7 added Market Rush & order streaks (and optional special orders).
    from: 6,
    migrate: (save) => ({ ...save, rush: NO_RUSH }),
  },
  {
    // Version 8 added street decorations and the weekly Market Fair.
    from: 7,
    migrate: (save) => ({ ...save, decor: [], fair: NO_FAIR }),
  },
  {
    // Version 9 added Market Club subscriptions and townsperson milestone postcards.
    from: 8,
    migrate: (save) => ({ ...save, club: NO_CLUB, postcards: NO_POSTCARDS }),
  },
  {
    // Version 10 added Townsperson Friendships and Daily Market Cart.
    from: 9,
    migrate: (save) => ({ ...save, friendship: NO_FRIENDSHIP, cart: NO_CART }),
  },
  {
    // Version 11 added Seasonal Street Themes and Cozy Street Pets.
    from: 10,
    migrate: (save) => ({ ...save, seasons: NO_SEASONS, pets: NO_PETS }),
  },
  {
    // Version 12 added Daily Cozy Townsperson Mini-Stories.
    from: 11,
    migrate: (save) => ({ ...save, encounter: NO_ENCOUNTER }),
  },
];

const batchSchema = z.object({
  id: z.number().int(),
  recipe: z.string(),
  startAt: z.number(),
  durationMs: z.number().nonnegative(),
});

const orderSchema = z.object({
  id: z.number().int(),
  items: z.array(z.object({ good: z.string(), qty: z.number().int().positive() })).min(1),
  coins: z.number().int().nonnegative(),
  xp: z.number().int().nonnegative(),
  special: z.object({ expiresAt: z.number(), gems: z.number().int().nonnegative() }).optional(),
});

const saveSchema = z.object({
  version: z.literal(SAVE_VERSION),
  createdAt: z.number(),
  clock: z.number(),
  nextBatchId: z.number().int().positive(),
  pantry: z.record(z.string(), z.number().int().nonnegative()),
  pantryLevel: z.number().int().min(1),
  shops: z.record(
    z.string(),
    z.object({
      level: z.number().int().min(1),
      queue: z.array(batchSchema),
      extraSlots: z.number().int().nonnegative().optional(),
    }),
  ),
  wallet: z.object({
    coins: z.number().int().nonnegative(),
    gems: z.number().int().nonnegative(),
    log: z.array(
      z.object({
        at: z.number(),
        currency: z.enum(['coins', 'gems']),
        amount: z.number().int(),
        reason: z.enum([
          'order',
          'level_up',
          'buy_shop',
          'upgrade_shop',
          'upgrade_pantry',
          'restore_landmark',
          'daily_goal',
          'daily_calendar',
          'tip',
          'skip_timer',
          'queue_slot',
          'collection_set',
          'purchase',
          'sell_good',
          'craving',
          'decor_buy',
          'fair_milestone',
          'club_gift',
          'skip_order_wait',
          'instant_rush',
          'postcard',
          'friendship_reward',
          'cart_gift',
          'cart_deal',
          'fresh_bonus',
          'season_unlock',
          'pet_adopt',
          'pet_gift',
          'encounter',
        ]),
        balance: z.number().int(),
      }),
    ),
  }),
  xp: z.number().int().nonnegative(),
  level: z.number().int().min(1),
  orders: z.object({
    slots: z.array(z.union([z.object({ order: orderSchema }), z.object({ refillAt: z.number() })])),
    nextId: z.number().int().positive(),
  }),
  landmarks: z.record(z.string(), z.object({ stage: z.number().int().nonnegative() })),
  daily: z.object({
    day: z.number().int(),
    goals: z.array(
      z.object({
        kind: z.enum(DAILY_GOAL_KINDS),
        target: z.number().int().positive(),
        progress: z.number().int().nonnegative(),
        coins: z.number().int().nonnegative(),
        claimed: z.boolean(),
      }),
    ),
    bonusClaimed: z.boolean(),
    calendar: z.object({ claimed: z.number().int().nonnegative(), lastDay: z.number().int().nullable() }),
  }),
  made: z.record(z.string(), z.number().int().nonnegative()),
  purchased: z.array(z.string()),
  album: z.object({ customers: z.array(z.number().int().positive()), claimed: z.array(z.string()) }),
  rush: z.object({
    charge: z.number().int().nonnegative(),
    activeUntil: z.number().nonnegative(),
    streak: z.number().int().nonnegative(),
    streakExpiresAt: z.number().nonnegative(),
  }),
  decor: z.array(z.string()),
  fair: z.object({
    week: z.number().int(),
    points: z.number().int().nonnegative(),
    claimed: z.array(z.number().int().nonnegative()),
    ribbons: z.number().int().nonnegative(),
  }),
  club: z.object({
    active: z.boolean(),
    lastGiftDay: z.number().int().nullable(),
  }),
  postcards: z.object({
    received: z.array(z.string()),
    claimed: z.array(z.string()),
  }),
  friendship: z.object({
    hearts: z.record(z.string(), z.number().int().nonnegative()),
    claimedLevel: z.record(z.string(), z.number().int().nonnegative()),
  }),
  cart: z.object({
    day: z.number().int(),
    claimedFree: z.boolean(),
    boughtDeals: z.array(z.number().int().nonnegative()),
  }),
  seasons: z.object({
    active: z.enum(['summer', 'spring', 'autumn', 'winter']),
    unlocked: z.array(z.enum(['summer', 'spring', 'autumn', 'winter'])),
  }),
  pets: z.object({
    owned: z.array(z.enum(['cat', 'pup', 'bird'])),
    lastPetAt: z.record(z.string(), z.number().nonnegative()),
    totalPets: z.number().int().nonnegative(),
  }),
  encounter: z.object({
    day: z.number().int(),
    storyIndex: z.number().int().nonnegative(),
    good: z.string(),
    resolved: z.enum(['help', 'cheer']).nullable(),
  }),
  rng: z.number().int().nonnegative(),
});

export class SaveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SaveError';
  }
}

export function runMigrations(
  save: Record<string, unknown>,
  migrations: Migration[],
  target: number,
  content: Content,
): Record<string, unknown> {
  let current = save;
  let version = current.version;
  if (typeof version !== 'number' || !Number.isInteger(version)) throw new SaveError('Save has no version number');
  if (version > target) throw new SaveError(`Save is version ${version}, newer than this build (${target})`);
  while (version < target) {
    const step = migrations.find((m) => m.from === version);
    if (!step) throw new SaveError(`No migration from save version ${version}`);
    current = { ...step.migrate(current, content), version: version + 1 };
    version += 1;
  }
  return current;
}

export function serializeSave(state: GameState): string {
  return JSON.stringify(state);
}

/**
 * Parses, migrates and validates a save, then reconciles it with the current
 * content. Throws SaveError if the save cannot be used.
 */
export function deserializeSave(raw: string, content: Content, migrations: Migration[] = MIGRATIONS): GameState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new SaveError('Save is not valid JSON');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed))
    throw new SaveError('Save is not an object');
  const migrated = runMigrations(parsed as Record<string, unknown>, migrations, SAVE_VERSION, content);
  const result = saveSchema.safeParse(migrated);
  if (!result.success) throw new SaveError(`Save does not match version ${SAVE_VERSION}: ${result.error.message}`);
  return reconcile(result.data, content);
}
