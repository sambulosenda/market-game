import type { Content } from '../content/schema';
import { effectiveNow } from './clock';
import type { ActionResult, FriendshipState, GameEvent, GameState } from './types';
import { earn } from './wallet';

export const NO_FRIENDSHIP: FriendshipState = { hearts: {}, claimedLevel: {} };

/** Computes a townsperson's friendship level (0..maxLevel) from total hearts. */
export function friendshipLevel(state: GameState, content: Content, look: number): number {
  const hearts = state.friendship.hearts[String(look)] ?? 0;
  let level = 0;
  for (const threshold of content.economy.friendship.heartsPerLevel) {
    if (hearts >= threshold) level += 1;
  }
  return level;
}

/** True once a townsperson has reached Bestie friendship level (boosted street tips + heart halo). */
export function isBestie(state: GameState, content: Content, look: number): boolean {
  return friendshipLevel(state, content, look) >= content.economy.friendship.bestieLevel;
}

/** Multiplier applied to tips from `look` when they are a Bestie. */
export function friendshipTipMultiplier(state: GameState, content: Content, look?: number): number {
  if (look === undefined) return 1;
  return isBestie(state, content, look) ? 1 + content.economy.friendship.bestieTipBonusPercent / 100 : 1;
}

/**
 * Adds friendship hearts for a townsperson (`1..customerLooks`).
 * Returns the updated state plus a `friendshipLevelUp` event if a new tier was reached.
 */
export function addFriendship(
  state: GameState,
  content: Content,
  look: number | undefined,
  amount: number,
): { state: GameState; event: GameEvent | null } {
  if (look === undefined || look < 1 || look > content.economy.collections.customerLooks || amount <= 0) {
    return { state, event: null };
  }
  const key = String(look);
  const before = friendshipLevel(state, content, look);
  const next: GameState = {
    ...state,
    friendship: {
      ...state.friendship,
      hearts: { ...state.friendship.hearts, [key]: (state.friendship.hearts[key] ?? 0) + amount },
    },
  };
  const after = friendshipLevel(next, content, look);
  return {
    state: next,
    event: after > before ? { type: 'friendshipLevelUp', look, level: after } : null,
  };
}

/** Unclaimed gem total waiting for a specific townsperson's friendship milestones. */
export function unclaimedFriendshipGems(state: GameState, content: Content, look: number): number {
  const level = friendshipLevel(state, content, look);
  const claimed = state.friendship.claimedLevel[String(look)] ?? 0;
  let gems = 0;
  for (let lv = claimed + 1; lv <= level; lv++) {
    gems += content.economy.friendship.gemsPerLevel[lv - 1] ?? 0;
  }
  return gems;
}

/** How many townspeople currently have unclaimed friendship milestone gem rewards. */
export function friendshipRewardsWaiting(state: GameState, content: Content): number {
  let count = 0;
  for (let look = 1; look <= content.economy.collections.customerLooks; look++) {
    if (unclaimedFriendshipGems(state, content, look) > 0) count += 1;
  }
  return count;
}

export type FriendshipView = {
  look: number;
  hearts: number;
  level: number;
  maxLevel: number;
  nextAt: number | null;
  bestie: boolean;
  unclaimedGems: number;
};

export function viewFriendship(state: GameState, content: Content, look: number): FriendshipView {
  const thresholds = content.economy.friendship.heartsPerLevel;
  const hearts = state.friendship.hearts[String(look)] ?? 0;
  const level = friendshipLevel(state, content, look);
  return {
    look,
    hearts,
    level,
    maxLevel: thresholds.length,
    nextAt: thresholds[level] ?? null,
    bestie: level >= content.economy.friendship.bestieLevel,
    unclaimedGems: unclaimedFriendshipGems(state, content, look),
  };
}

/** Claims all reached friendship milestone gem rewards for `look`. */
export function claimFriendshipReward(
  state: GameState,
  content: Content,
  look: number,
  now: number,
): ActionResult {
  const gems = unclaimedFriendshipGems(state, content, look);
  if (gems <= 0) return { ok: false, reason: 'reward_not_ready' };
  const level = friendshipLevel(state, content, look);
  const t = effectiveNow(state, now);
  return {
    ok: true,
    state: {
      ...state,
      clock: t,
      wallet: earn(state.wallet, 'gems', gems, 'friendship_reward', t),
      friendship: {
        ...state.friendship,
        claimedLevel: { ...state.friendship.claimedLevel, [String(look)]: level },
      },
    },
    events: [{ type: 'friendshipRewardClaimed', look, level, gems }],
  };
}
