import { z } from 'zod';

/**
 * Schema for the game's content config. Every balance number lives in the
 * JSON files under ./data, never in code. `loadContent` validates them and
 * also checks cross-references (a recipe pointing at a good that does not
 * exist, two things on the same lot, and so on).
 */

const id = z.string().regex(/^[a-z][a-z0-9_]*$/, 'ids are lower_snake_case, starting with a letter');

/** The longest timer allowed anywhere in v1 (PRD pacing rules): 4 hours. */
export const MAX_DURATION_SEC = 4 * 60 * 60;
/** Shops have 3 levels and landmarks are restored in 3 stages. */
export const MAX_SHOP_LEVEL = 3;
export const LANDMARK_STAGES = 3;
/** An order asks for 1 to 3 kinds of goods. */
export const MAX_ORDER_KINDS = 3;

const goodQty = z.strictObject({
  good: id,
  qty: z.number().int().positive(),
});

export const goodSchema = z.strictObject({
  id,
  name: z.string().min(1),
  /** Base coins an order pays for one of this good, before multipliers. */
  value: z.number().int().positive(),
  /** XP an order pays for one of this good. */
  xp: z.number().int().nonnegative(),
  /** How often orders ask for this good, relative to others. */
  orderWeight: z.number().positive().default(1),
  /** The most of this good one order asks for, for goods that take long to make. Without it, only the level's limit applies. */
  maxOrderQty: z.number().int().positive().optional(),
});

export const recipeSchema = z.strictObject({
  id,
  shop: id,
  output: id,
  inputs: z.array(goodQty),
  durationSec: z.number().int().positive().max(MAX_DURATION_SEC),
  /** The shop level that adds this recipe. */
  shopLevel: z.number().int().min(1).max(MAX_SHOP_LEVEL).default(1),
});

export const shopLevelSchema = z.strictObject({
  /** Coins to reach this level. For level 1 this is the price of the shop. */
  cost: z.number().int().nonnegative(),
  /** How many batches can be queued or waiting to be collected. */
  queueSize: z.number().int().min(1).max(5),
  /** Multiplies every recipe's duration at this level, so 0.9 is 10% faster. */
  durationMultiplier: z.number().positive().max(1),
});

export const shopSchema = z.strictObject({
  id,
  name: z.string().min(1),
  /** Which of the street's lots (0-based, left to right) the shop stands on. */
  lot: z.number().int().min(0),
  startsOwned: z.boolean(),
  levels: z.array(shopLevelSchema).min(1).max(MAX_SHOP_LEVEL),
});

export const landmarkBonusSchema = z.discriminatedUnion('type', [
  /** Orders pay this many percent more coins. */
  z.strictObject({ type: z.literal('order_coins'), percent: z.number().positive().max(100) }),
  /** All batches finish this many percent faster. */
  z.strictObject({ type: z.literal('batch_speed'), percent: z.number().positive().max(90) }),
  /** Extra order slots on the board. */
  z.strictObject({ type: z.literal('order_slots'), slots: z.number().int().positive() }),
]);

export const landmarkSchema = z.strictObject({
  id,
  name: z.string().min(1),
  lot: z.number().int().min(0),
  /** What each restoration stage costs, in order. */
  stages: z
    .array(z.strictObject({ coins: z.number().int().nonnegative(), goods: z.array(goodQty) }))
    .length(LANDMARK_STAGES),
  /** Applies for good once the last stage is restored. */
  bonus: landmarkBonusSchema,
});

export const levelSchema = z.strictObject({
  /** Total XP needed to reach this level. Level 1 is 0. */
  xp: z.number().int().nonnegative(),
  /** Open order slots at this level, before landmark bonuses. */
  orderSlots: z.number().int().min(1).max(6),
  /** Gems given on reaching this level. */
  gems: z.number().int().nonnegative(),
  /** Everything that becomes available at this level. */
  unlocks: z.strictObject({ shops: z.array(id), recipes: z.array(id), landmarks: z.array(id) }),
});

const byLevel = <T extends z.ZodRawShape>(shape: T) =>
  z.array(z.strictObject({ minLevel: z.number().int().min(1), ...shape })).min(1);

/** What a daily goal can count. */
export const DAILY_GOAL_KINDS = ['fill_orders', 'collect_goods', 'earn_coins', 'start_batches'] as const;

export const decorBonusSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('tip_coins'), percent: z.number().positive().max(100) }),
  z.strictObject({ type: z.literal('craving_coins'), percent: z.number().positive().max(100) }),
  z.strictObject({ type: z.literal('rush_duration'), percent: z.number().positive().max(100) }),
  z.strictObject({ type: z.literal('rush_coins'), percent: z.number().positive().max(100) }),
  z.strictObject({ type: z.literal('rush_speed'), percent: z.number().positive().max(50) }),
  z.strictObject({ type: z.literal('fair_gems'), gems: z.number().int().positive() }),
]);

export const decorationSchema = z.strictObject({
  id,
  name: z.string().min(1),
  minLevel: z.number().int().min(1),
  cost: z.number().int().positive(),
  bonus: decorBonusSchema,
});

export const economySchema = z.strictObject({
  startingCoins: z.number().int().nonnegative(),
  startingGems: z.number().int().nonnegative(),
  pantry: z.strictObject({
    /** Capacity at each pantry level, and the coins to reach it. Level 1 is free. */
    levels: z
      .array(z.strictObject({ capacity: z.number().int().positive(), cost: z.number().int().nonnegative() }))
      .min(1),
    /** Direct pantry sell price = good value times this (always less than orders). */
    sellMultiplier: z.number().positive().max(1).default(0.5),
  }),
  orders: z.strictObject({
    /** How long a skipped order's slot stays empty. */
    skipCooldownSec: z.number().int().nonnegative(),
    /** Coins paid = the goods' total value times this. */
    coinMultiplier: z.number().positive(),
    /** Extra share of coins for each kind of good beyond the first, so 0.15 is +15%. */
    extraKindBonus: z.number().nonnegative(),
    /** Relative odds of an order asking for 1, 2 or 3 kinds of goods, from a player level up. */
    kinds: byLevel({ weights: z.array(z.number().nonnegative()).length(MAX_ORDER_KINDS) }),
    /** The most of one good an order asks for, from a player level up. */
    maxQty: byLevel({ max: z.number().int().positive() }),
    /** Timed special (VIP) orders: higher coins plus a gem bonus if filled before they leave. */
    special: z.strictObject({
      minLevel: z.number().int().min(1),
      chance: z.number().min(0).max(1),
      durationSec: z.number().int().positive(),
      coinBonusPercent: z.number().nonnegative().max(200),
      gems: z.number().int().nonnegative(),
    }),
  }),
  /** Local notifications: none between the quiet hours (local time), a cap per day, and a gap between two. */
  notifications: z.strictObject({
    quietStartHour: z.number().int().min(0).max(23),
    quietEndHour: z.number().int().min(0).max(23),
    maxPerDay: z.number().int().min(0).max(2),
    minGapMinutes: z.number().int().nonnegative(),
  }),
  /**
   * Shop mastery. A good earns a star each time the number of it ever made reaches the next
   * entry of `starsAt`, and each star makes that good this many percent quicker to make.
   */
  mastery: z
    .strictObject({
      starsAt: z.array(z.number().int().positive()).min(1).max(5),
      speedPercentPerStar: z.number().min(0).max(10),
      /** Bonus order coin percent once a good reaches max mastery stars (Golden Mastery). */
      goldenOrderCoinPercent: z.number().min(0).max(100).default(20),
      /** Bonus weekly Fair points when collecting a Golden Mastery good. */
      goldenFairPoints: z.number().int().nonnegative().default(1),
    })
    .refine((m) => m.starsAt.every((n, i) => i === 0 || n > m.starsAt[i - 1]), {
      message: 'starsAt must go up',
      path: ['starsAt'],
    }),
  /** The album: gems for finding every good of a shop, and for meeting every customer who walks the street. */
  collections: z.strictObject({
    goodsSetGems: z.number().int().nonnegative(),
    /** How many different customers there are. It must match the customer art. */
    customerLooks: z.number().int().min(1),
    customerSetGems: z.number().int().nonnegative(),
  }),
  /**
   * What each app store product gives. The ids must match the products set up in the stores, and the
   * prices live there, not here. A `once` product can be bought one time and is given back on restore.
   */
  products: z
    .array(
      z.strictObject({
        id: z.string().min(1),
        gems: z.number().int().nonnegative(),
        coins: z.number().int().nonnegative(),
        once: z.boolean(),
        kind: z.enum(['bundle', 'pack', 'subscription']).default('pack'),
        /** Optional merchandising badge (e.g. 'popular', 'best_value', 'starter'). */
        badge: z.enum(['starter', 'popular', 'best_value', 'annual']).optional(),
        /** For subscriptions: billing cadence shown on the paywall. */
        period: z.enum(['monthly', 'annual']).optional(),
      }),
    )
    .refine((list) => new Set(list.map((p) => p.id)).size === list.length, { message: 'product ids must be unique' }),
  /** Market Club VIP membership perks (backed by a RevenueCat entitlement). */
  club: z.strictObject({
    entitlementId: z.string().min(1),
    extraQueueSlots: z.number().int().nonnegative(),
    dailyGems: z.number().int().nonnegative(),
    rushChargeDiscount: z.number().int().nonnegative(),
    fairPointBonusPercent: z.number().nonnegative().max(200),
    fairGemMultiplier: z.number().int().min(1).max(5),
  }),
  /** Townsperson friendship levels, heart thresholds, and gem milestone rewards. */
  friendship: z.strictObject({
    heartsPerLevel: z.array(z.number().int().positive()).min(1).max(5),
    points: z.strictObject({
      tip: z.number().int().positive(),
      craving: z.number().int().positive(),
      specialOrder: z.number().int().positive(),
    }),
    gemsPerLevel: z.array(z.number().int().nonnegative()).min(1).max(5),
    bestieLevel: z.number().int().min(1).max(5),
    bestieTipBonusPercent: z.number().nonnegative().max(200),
  }),
  /** Daily Market Cart (traveling merchant) rotating deals and free daily mystery box. */
  cart: z.strictObject({
    freeCoinsPerLevel: z.number().int().nonnegative(),
    freeGems: z.number().int().nonnegative(),
    goodCoinMultiplier: z.number().positive(),
    gemBundleQty: z.number().int().positive(),
    gemBundleCost: z.number().int().positive(),
    tradeGoodsQty: z.number().int().positive(),
    tradeGems: z.number().int().positive(),
  }),
  /** Fresh-from-the-oven bonus when collecting a batch right after it finishes. */
  freshBaked: z.strictObject({
    windowSec: z.number().int().positive(),
    bonusCoins: z.number().int().nonnegative(),
  }),
  /** Switchable seasonal street themes (free via Fair Ribbons or coins, or all unlocked with Market Club). */
  seasons: z
    .array(
      z.strictObject({
        id: z.enum(['summer', 'spring', 'autumn', 'winter']),
        name: z.string().min(1),
        coins: z.number().int().nonnegative(),
        ribbons: z.number().int().nonnegative(),
      }),
    )
    .min(1),
  /** Rotating 2-hour Market Forecast surges. */
  forecast: z.strictObject({
    windowHours: z.number().int().positive(),
    cravingBonusPercent: z.number().nonnegative().max(100),
    tipMultiplier: z.number().min(1).max(5),
    extraFriendshipHearts: z.number().int().nonnegative(),
    extraFairPoints: z.number().int().nonnegative(),
    rushExtraSpeedPercent: z.number().nonnegative().max(30),
    rushExtraCoinPercent: z.number().nonnegative().max(50),
  }),
  /** Adoptable cozy street companions with pettable cooldown gifts. */
  pets: z
    .array(
      z.strictObject({
        id: z.enum(['cat', 'pup', 'bird']),
        name: z.string().min(1),
        minLevel: z.number().int().min(1),
        cost: z.number().int().nonnegative(),
        clubOnly: z.boolean().default(false),
        cooldownSec: z.number().int().positive(),
        rewardCoins: z.number().int().nonnegative(),
        rewardGems: z.number().int().nonnegative(),
        rushCharge: z.number().int().nonnegative(),
      }),
    )
    .min(1),
  /** Daily cozy townsperson mini-story encounters (1 per day, 2 choices). */
  encounter: z
    .strictObject({
      minLevel: z.number().int().min(1),
      helpCoinMultiplier: z.number().positive(),
      helpHearts: z.number().int().positive(),
      helpGems: z.number().int().nonnegative(),
      helpRushCharge: z.number().int().nonnegative(),
      cheerCoinsPerLevel: z.number().int().nonnegative(),
      cheerHearts: z.number().int().positive(),
    })
    .default({
      minLevel: 2,
      helpCoinMultiplier: 2.5,
      helpHearts: 6,
      helpGems: 2,
      helpRushCharge: 2,
      cheerCoinsPerLevel: 15,
      cheerHearts: 2,
    }),
  gems: z.strictObject({
    /** Finishing a baking batch costs one gem for each of these minutes left, rounded up. */
    skipMinutesPerGem: z.number().positive(),
    /** The gems each extra queue slot costs, in order. Its length is how many a shop can have. */
    extraQueueSlotCosts: z.array(z.number().int().positive()).max(3),
    /** Gems to skip a waiting order cooldown immediately. */
    skipOrderCooldownGems: z.number().int().positive().default(1),
    /** Gems to trigger Market Rush immediately when not yet charged. */
    instantRushGems: z.number().int().positive().default(3),
  }),
  /** A walking customer's tip = `base` + `perLevel` times the player's level, rounded down. Craving sales pay `cravingMultiplier` × value. */
  tips: z.strictObject({
    base: z.number().nonnegative(),
    perLevel: z.number().nonnegative(),
    cravingMultiplier: z.number().positive().default(1.8),
  }),
  /** Market Rush: filling orders and cravings charges a player-triggered speed & coin boost. */
  rush: z.strictObject({
    chargeNeeded: z.number().int().positive(),
    streakWindowSec: z.number().int().positive(),
    durationSec: z.number().int().positive(),
    speedPercent: z.number().min(0).max(75),
    coinPercent: z.number().min(0).max(100),
  }),
  /** Cosmetic + active-play street upgrades bought with coins. */
  decorations: z
    .array(decorationSchema)
    .refine((list) => new Set(list.map((d) => d.id)).size === list.length, { message: 'decoration ids must be unique' }),
  /** Recurring weekly Market Fair with rotating themes and milestone rewards. */
  fair: z.strictObject({
    themes: z.array(z.strictObject({ id, name: z.string().min(1), shop: id })).min(1),
    points: z.strictObject({
      order: z.number().int().positive(),
      specialOrder: z.number().int().positive(),
      craving: z.number().int().positive(),
      themedGood: z.number().int().positive(),
    }),
    milestones: z
      .array(
        z.strictObject({
          points: z.number().int().positive(),
          coinsPerLevel: z.number().int().nonnegative(),
          gems: z.number().int().nonnegative(),
        }),
      )
      .min(1),
  }),
  daily: z.strictObject({
    /** The goals a day's three are drawn from, each with its target from a player level up. */
    goals: z
      .array(
        z.strictObject({
          kind: z.enum(DAILY_GOAL_KINDS),
          targets: byLevel({ target: z.number().int().positive() }),
        }),
      )
      .min(3),
    /** Coins for claiming one goal = this times the player's level. */
    goalCoinsPerLevel: z.number().int().nonnegative(),
    /** Gems for claiming all of a day's goals. */
    allGoalsGems: z.number().int().nonnegative(),
    /** The login calendar's gifts, in order. Coins = `coinsPerLevel` times the player's level. */
    calendar: z
      .array(z.strictObject({ coinsPerLevel: z.number().int().nonnegative(), gems: z.number().int().nonnegative() }))
      .length(7),
  }),
});

export const goodsFileSchema = z.strictObject({ goods: z.array(goodSchema).min(1) });
export const recipesFileSchema = z.strictObject({ recipes: z.array(recipeSchema).min(1) });
export const shopsFileSchema = z.strictObject({ shops: z.array(shopSchema).min(1) });
export const landmarksFileSchema = z.strictObject({ landmarks: z.array(landmarkSchema) });
export const levelsFileSchema = z.strictObject({ levels: z.array(levelSchema).min(1) });
export const streetFileSchema = z.strictObject({ lotCount: z.number().int().min(1) });

export type GoodQty = z.infer<typeof goodQty>;
export type Good = z.infer<typeof goodSchema>;
export type Recipe = z.infer<typeof recipeSchema>;
export type ShopLevel = z.infer<typeof shopLevelSchema>;
export type Shop = z.infer<typeof shopSchema>;
export type Landmark = z.infer<typeof landmarkSchema>;
export type LandmarkBonus = z.infer<typeof landmarkBonusSchema>;
export type DecorBonus = z.infer<typeof decorBonusSchema>;
export type Decoration = z.infer<typeof decorationSchema>;
export type Level = z.infer<typeof levelSchema>;
export type Economy = z.infer<typeof economySchema>;

export type Content = {
  goods: Record<string, Good>;
  recipes: Record<string, Recipe>;
  shops: Record<string, Shop>;
  landmarks: Record<string, Landmark>;
  /** Index 0 is level 1. */
  levels: Level[];
  economy: Economy;
  street: { lotCount: number };
  /** The player level that unlocks each shop, recipe and landmark, worked out from `levels`. */
  unlockLevel: { shops: Record<string, number>; recipes: Record<string, number>; landmarks: Record<string, number> };
};
