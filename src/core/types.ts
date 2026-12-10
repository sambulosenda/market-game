/**
 * The whole game state is one plain, JSON-serialisable object. Everything in
 * src/core is pure TypeScript with no React or native imports: functions take
 * the current state plus a timestamp (milliseconds since the epoch) and return
 * a new state, so they can be unit tested and simulated.
 */
import type { GoodQty, Level } from '../content/schema';

export const SAVE_VERSION = 12;

/** One batch in a shop's queue. Timers are timestamps, never tickers. */
export type Batch = {
  id: number;
  recipe: string;
  /** When this batch starts baking: the later of "queued" and "the batch ahead ends". */
  startAt: number;
  durationMs: number;
};

export type ShopState = {
  /** 1-based level, indexing the shop's `levels` in content. */
  level: number;
  /**
   * Batches in order. They run one after another, and a finished batch keeps
   * its slot until it is collected.
   */
  queue: Batch[];
  /** Queue slots bought with gems, on top of the level's. Missing means none. */
  extraSlots?: number;
};

export type Currency = 'coins' | 'gems';

export type TransactionReason =
  | 'order'
  | 'level_up'
  | 'buy_shop'
  | 'upgrade_shop'
  | 'upgrade_pantry'
  | 'restore_landmark'
  | 'daily_goal'
  | 'daily_calendar'
  | 'tip'
  | 'skip_timer'
  | 'queue_slot'
  | 'collection_set'
  | 'purchase'
  | 'sell_good'
  | 'craving'
  | 'decor_buy'
  | 'fair_milestone'
  | 'club_gift'
  | 'skip_order_wait'
  | 'instant_rush'
  | 'postcard'
  | 'friendship_reward'
  | 'cart_gift'
  | 'cart_deal'
  | 'fresh_bonus'
  | 'season_unlock'
  | 'pet_adopt'
  | 'pet_gift'
  | 'encounter';

/** One change to the wallet. `amount` is negative for spending. */
export type Transaction = {
  at: number;
  currency: Currency;
  amount: number;
  reason: TransactionReason;
  /** The balance of that currency after the change. */
  balance: number;
};

export type Wallet = {
  coins: number;
  gems: number;
  /** The most recent transactions, oldest first. Capped, so the save stays small. */
  log: Transaction[];
};

export type SpecialOrder = {
  /** Timestamp when this special order expires and is replaced. */
  expiresAt: number;
  /** Bonus gems granted when filled before `expiresAt`. */
  gems: number;
};

export type Order = {
  id: number;
  items: GoodQty[];
  /** Coins paid before landmark, special and rush bonuses, fixed when the order is made. */
  coins: number;
  xp: number;
  /** Present on timed VIP/special orders. */
  special?: SpecialOrder;
};

export type RushState = {
  /** Progress toward activating Market Rush (0 to `economy.rush.chargeNeeded`). */
  charge: number;
  /** Timestamp when active Market Rush ends, or 0 when inactive. */
  activeUntil: number;
  /** Consecutive orders filled within the streak window. */
  streak: number;
  /** Timestamp when the current streak lapses. */
  streakExpiresAt: number;
};

export type FairState = {
  /** Local week index (`Math.floor(localDay / 7)`), or -1 before first setup. */
  week: number;
  /** Points earned during the current weekly Market Fair. */
  points: number;
  /** Indices of milestones claimed this week. */
  claimed: number[];
  /** Total weekly Fair Ribbons earned across all weeks. */
  ribbons: number;
};

export type ClubState = {
  /** True while the RevenueCat Market Club entitlement is active. */
  active: boolean;
  /** Local day the daily Club gem gift was last claimed, or null. */
  lastGiftDay: number | null;
};

export type PostcardsState = {
  /** Milestone postcards unlocked by growing the street. */
  received: string[];
  /** Postcards whose keepsake gems have been claimed. */
  claimed: string[];
};

export type FriendshipState = {
  /** Hearts earned per townsperson look (`"1"`..`"8"`). */
  hearts: Record<string, number>;
  /** Highest friendship level reward claimed per townsperson look (`"1"`..`"8"`). */
  claimedLevel: Record<string, number>;
};

export type CartState = {
  /** Local day the daily Market Cart was generated for, or -1 before first setup. */
  day: number;
  /** Whether today's free daily mystery gift has been claimed. */
  claimedFree: boolean;
  /** Indices of daily deals bought today. */
  boughtDeals: number[];
};

export type SeasonId = 'summer' | 'spring' | 'autumn' | 'winter';
export type PetId = 'cat' | 'pup' | 'bird';

export type SeasonsState = {
  /** Currently displayed street season theme. */
  active: SeasonId;
  /** Permanently unlocked season themes (Summer is always unlocked). */
  unlocked: SeasonId[];
};

export type PetsState = {
  /** Pets adopted with coins (Pip is available automatically while Market Club is active). */
  owned: PetId[];
  /** Timestamp when each pet was last petted for a gift. */
  lastPetAt: Record<string, number>;
  /** Total number of times the player has petted street companions. */
  totalPets: number;
};

export type EncounterChoice = 'help' | 'cheer';

export type EncounterState = {
  /** Local day this daily story encounter belongs to, or -1 before first setup. */
  day: number;
  /** Which of the 8 daily townsperson stories (0..7) is active today. */
  storyIndex: number;
  /** Good id the townsperson would love if the player chooses to help. */
  good: string;
  /** Choice made today, or null while awaiting the player's response. */
  resolved: EncounterChoice | null;
};

/** A slot on the order board holds an order, or is empty until `refillAt`. */
export type OrderSlot = { order: Order } | { refillAt: number };

export type DailyGoalKind = 'fill_orders' | 'collect_goods' | 'earn_coins' | 'start_batches';

export type DailyGoal = {
  kind: DailyGoalKind;
  target: number;
  /** Never more than `target`. */
  progress: number;
  /** Coins paid when claimed, fixed when the goal is set. */
  coins: number;
  claimed: boolean;
};

export type Daily = {
  /** The local day the goals are for (see `localDay`), or -1 before the first day is set up. */
  day: number;
  goals: DailyGoal[];
  /** Whether the gem bonus for claiming every goal has been paid today. */
  bonusClaimed: boolean;
  /** The login calendar: gifts taken so far, and the local day of the last one. */
  calendar: { claimed: number; lastDay: number | null };
};

export type GameState = {
  version: typeof SAVE_VERSION;
  createdAt: number;
  /**
   * The latest time the game has seen. Used as "now" whenever the device
   * clock reads earlier, so moving the clock backwards grants no progress.
   * It is also when the player was last in the game, for the welcome-back
   * summary.
   */
  clock: number;
  nextBatchId: number;
  /** Goods the player owns, by good id. */
  pantry: Record<string, number>;
  /** 1-based, indexing `economy.pantry.levels`. */
  pantryLevel: number;
  /** Shops the player owns, by shop id. */
  shops: Record<string, ShopState>;
  wallet: Wallet;
  /** Total XP ever earned. */
  xp: number;
  /** 1-based player level, indexing `levels` in content. */
  level: number;
  orders: { slots: OrderSlot[]; nextId: number };
  /** Restoration stages finished, by landmark id. Missing means none. */
  landmarks: Record<string, { stage: number }>;
  daily: Daily;
  /** How many of each good the player has ever collected, by good id. Mastery stars come from this. */
  made: Record<string, number>;
  /** The once-only products from the app store that have been given to the player. */
  purchased: string[];
  /** The collections album: customers met and set rewards paid. Goods found come from `made`. */
  album: { customers: number[]; claimed: string[] };
  /** Order streak and player-activated Market Rush boost. */
  rush: RushState;
  /** Street decorations owned by id. */
  decor: string[];
  /** Recurring weekly Market Fair progress and earned ribbons. */
  fair: FairState;
  /** Market Club VIP subscription entitlement state. */
  club: ClubState;
  /** Townsperson milestone postcards received and claimed. */
  postcards: PostcardsState;
  /** Townsperson friendship hearts and claimed milestone levels. */
  friendship: FriendshipState;
  /** Daily Market Cart (traveling merchant) offers and free mystery box. */
  cart: CartState;
  /** Switchable seasonal street themes. */
  seasons: SeasonsState;
  /** Cozy adoptable street pets and petting cooldowns. */
  pets: PetsState;
  /** Daily cozy townsperson mini-story encounter. */
  encounter: EncounterState;
  /** State of the random number generator, so order generation can be replayed. */
  rng: number;
};

export type GameEvent =
  | { type: 'batchStarted'; shop: string; recipe: string; batchId: number; endsAt: number }
  | { type: 'batchCancelled'; shop: string; recipe: string; batchId: number }
  | { type: 'batchCollected'; shop: string; good: string; qty: number }
  | { type: 'freshBaked'; shop: string; count: number; coins: number }
  | { type: 'masteryStarEarned'; good: string; stars: number }
  | { type: 'orderFilled'; orderId: number; coins: number; xp: number; gems?: number; special?: boolean }
  | { type: 'orderSkipped'; orderId: number; refillAt: number }
  | { type: 'levelUp'; level: number; gems: number; unlocks: Level['unlocks'] }
  | { type: 'shopBought'; shop: string }
  | { type: 'shopUpgraded'; shop: string; level: number }
  | { type: 'pantryUpgraded'; level: number; capacity: number }
  | { type: 'goodSold'; good: string; qty: number; coins: number }
  | { type: 'landmarkStageRestored'; landmark: string; stage: number; complete: boolean }
  | { type: 'dailyGoalClaimed'; kind: DailyGoalKind; coins: number; gems: number }
  | { type: 'calendarGiftClaimed'; day: number; coins: number; gems: number }
  /** `newLook` is set the first time a customer with that look tips or is served, when they join the album. */
  | { type: 'customerTipped'; coins: number; newLook?: number }
  | { type: 'customerServed'; good: string; coins: number; newLook?: number }
  | { type: 'rushStarted'; endsAt: number; gems?: number }
  | { type: 'decorBought'; decor: string; coins: number }
  | { type: 'fairMilestoneClaimed'; index: number; coins: number; gems: number; ribbon: boolean }
  | { type: 'clubChanged'; active: boolean }
  | { type: 'clubGiftClaimed'; gems: number }
  | { type: 'postcardReceived'; postcard: string; gems: number }
  | { type: 'postcardClaimed'; postcard: string; gems: number }
  | { type: 'friendshipLevelUp'; look: number; level: number }
  | { type: 'friendshipRewardClaimed'; look: number; level: number; gems: number }
  | { type: 'cartGiftClaimed'; coins: number; gems: number }
  | { type: 'cartDealBought'; dealIndex: number; good: string }
  | { type: 'seasonUnlocked'; season: SeasonId }
  | { type: 'seasonSelected'; season: SeasonId }
  | { type: 'petAdopted'; pet: PetId; coins: number }
  | { type: 'petPetted'; pet: PetId; coins: number; gems: number; rushCharge: number }
  | { type: 'encounterResolved'; storyId: string; look: number; choice: EncounterChoice; coins: number; gems: number; hearts: number }
  | { type: 'orderCooldownSkipped'; slotIndex: number; gems: number }
  | { type: 'collectionSetClaimed'; set: string; gems: number }
  | { type: 'purchaseGranted'; product: string; gems: number; coins: number }
  | { type: 'timerSkipped'; shop: string; batchId: number; gems: number }
  | { type: 'queueSlotBought'; shop: string; extraSlots: number; gems: number };

export type FailReason =
  | 'unknown_shop'
  | 'shop_not_owned'
  | 'unknown_recipe'
  | 'wrong_shop'
  | 'recipe_locked'
  | 'queue_full'
  | 'missing_inputs'
  | 'nothing_ready'
  | 'pantry_full'
  | 'already_owned'
  | 'level_too_low'
  | 'max_level'
  | 'not_enough_coins'
  | 'not_enough_gems'
  | 'nothing_baking'
  | 'unknown_order'
  | 'missing_goods'
  | 'unknown_landmark'
  | 'already_restored'
  | 'unknown_goal'
  | 'goal_not_done'
  | 'already_claimed'
  | 'unknown_set'
  | 'set_not_complete'
  | 'unknown_product'
  | 'unknown_batch'
  | 'batch_already_started'
  | 'unknown_good'
  | 'invalid_qty'
  | 'rush_not_ready'
  | 'rush_already_active'
  | 'unknown_decor'
  | 'unknown_milestone'
  | 'milestone_not_done'
  | 'club_not_active'
  | 'slot_not_waiting'
  | 'nothing_needed'
  | 'unknown_deal'
  | 'reward_not_ready'
  | 'unknown_season'
  | 'season_locked'
  | 'unknown_pet'
  | 'pet_not_owned'
  | 'pet_on_cooldown'
  | 'encounter_unavailable'
  | 'encounter_already_done';

export type ActionResult = { ok: true; state: GameState; events: GameEvent[] } | { ok: false; reason: FailReason };
