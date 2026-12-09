import { describe, expect, it } from 'vitest';

import {
  buyDecoration,
  buyShop,
  canClaimClubGift,
  claimClubGift,
  claimFairMilestone,
  claimPostcard,
  createInitialState,
  fillOrder,
  instantRush,
  isRushActive,
  refreshFair,
  restoreLandmark,
  rushChargeNeeded,
  setClubActive,
  shopQueueSize,
  skipOrder,
  skipOrderCooldown,
  startBatch,
  viewFair,
  type ActionResult,
  type GameState,
  type Order,
} from '../index';
import { HOUR, MIN, SEC, T0, testContent } from './fixtures';

const DAY = 24 * HOUR;

function ok(r: ActionResult): Extract<ActionResult, { ok: true }> {
  if (!r.ok) throw new Error(`expected ok, got ${r.reason}`);
  return r;
}

const fresh = (over: Partial<GameState> = {}): GameState => ({
  ...createInitialState(testContent, T0, 1),
  ...over,
});

const orders = (s: GameState): Order[] => s.orders.slots.flatMap((slot) => ('order' in slot ? [slot.order] : []));

describe('Market Club membership perks', () => {
  it('activates entitlement, grants daily gem gift once per local day, and boosts queues, rush, and Fair', () => {
    let s = fresh({ level: 2, pantry: { loaf: 10 } });
    expect(canClaimClubGift(s, T0, 0)).toBe(false);
    expect(claimClubGift(s, testContent, T0, 0)).toEqual({ ok: false, reason: 'club_not_active' });
    expect(shopQueueSize(testContent, 'bakery', s.shops.bakery, s.club.active)).toBe(2);
    expect(rushChargeNeeded(s, testContent)).toBe(4);

    // Activate Club via RevenueCat entitlement.
    const joined = ok(setClubActive(s, true, T0));
    expect(joined.events).toEqual([{ type: 'clubChanged', active: true }]);
    s = joined.state;

    // +1 extra queue slot in every shop & faster Rush charge (3 instead of 4).
    expect(shopQueueSize(testContent, 'bakery', s.shops.bakery, s.club.active)).toBe(3);
    expect(rushChargeNeeded(s, testContent)).toBe(3);
    s = ok(startBatch(s, testContent, 'bakery', 'loaf', T0)).state;
    s = ok(startBatch(s, testContent, 'bakery', 'loaf', T0)).state;
    expect(startBatch(s, testContent, 'bakery', 'loaf', T0).ok).toBe(true);

    // Daily Club gem gift (+5 gems once per local day).
    expect(canClaimClubGift(s, T0, 0)).toBe(true);
    const gifted = ok(claimClubGift(s, testContent, T0, 0));
    expect(gifted.state.wallet.gems).toBe(s.wallet.gems + 5);
    expect(gifted.events).toEqual([{ type: 'clubGiftClaimed', gems: 5 }]);
    expect(claimClubGift(gifted.state, testContent, T0 + HOUR, 0)).toEqual({ ok: false, reason: 'already_claimed' });
    expect(canClaimClubGift(gifted.state, T0 + DAY, 0)).toBe(true);

    // Weekly Fair (at T0 + 2h, outside Fair Festival): +50% Fair points (order 2 -> 3 pts) and 2x Fair milestone gems.
    const tFair = T0 + 2 * HOUR;
    let faired = refreshFair(gifted.state, testContent, tFair, 0);
    faired = ok(fillOrder(faired, testContent, orders(faired)[0].id, tFair + SEC)).state;
    expect(faired.fair.points).toBe(3);
    faired = ok(fillOrder(faired, testContent, orders(faired)[0].id, tFair + 2 * SEC)).state;
    expect(faired.fair.points).toBe(6);
    expect(viewFair(faired, testContent, tFair + 2 * SEC, 0).milestones[0].gems).toBe(2);
    const claimed = ok(claimFairMilestone(faired, testContent, 0, tFair + 3 * SEC));
    expect(claimed.events[0]).toMatchObject({ type: 'fairMilestoneClaimed', gems: 2 });
  });
});

describe('new gem sinks: instantRush and skipOrderCooldown', () => {
  it('spends gems to start Market Rush immediately', () => {
    const s = fresh({ wallet: { coins: 20, gems: 2, log: [] } });
    expect(instantRush(s, testContent, T0)).toEqual({ ok: false, reason: 'not_enough_gems' });

    const rich = fresh({ wallet: { coins: 20, gems: 5, log: [] } });
    const rushed = ok(instantRush(rich, testContent, T0));
    expect(rushed.state.wallet.gems).toBe(2);
    expect(isRushActive(rushed.state, T0 + SEC)).toBe(true);
    expect(rushed.events).toEqual([{ type: 'rushStarted', endsAt: T0 + 3 * MIN, gems: 3 }]);
    expect(instantRush(rushed.state, testContent, T0 + SEC)).toEqual({ ok: false, reason: 'rush_already_active' });
  });

  it('spends 1 gem to refill a waiting skipped order slot immediately', () => {
    const s = fresh();
    expect(skipOrderCooldown(s, testContent, 0, T0)).toEqual({ ok: false, reason: 'slot_not_waiting' });

    const skipped = ok(skipOrder(s, testContent, orders(s)[0].id, T0)).state;
    expect('refillAt' in skipped.orders.slots[0]).toBe(true);

    const refilled = ok(skipOrderCooldown(skipped, testContent, 0, T0 + SEC));
    expect(refilled.state.wallet.gems).toBe(s.wallet.gems - 1);
    expect('order' in refilled.state.orders.slots[0]).toBe(true);
    expect(refilled.events).toEqual([{ type: 'orderCooldownSkipped', slotIndex: 0, gems: 1 }]);
  });
});

describe('milestone townsperson postcards', () => {
  it('unlocks postcards on major milestones and pays keepsake gems once when claimed', () => {
    const s = fresh({
      level: 3,
      wallet: { coins: 500, gems: 5, log: [] },
      pantry: { loaf: 10, butter: 5 },
    });

    // Opening dairy unlocks dairy_opened postcard.
    const dairy = ok(buyShop(s, testContent, 'dairy', T0));
    expect(dairy.state.postcards.received).toContain('dairy_opened');
    expect(dairy.events).toContainEqual({ type: 'postcardReceived', postcard: 'dairy_opened', gems: 2 });

    // Claiming keepsake grants +2 gems once.
    const claimed = ok(claimPostcard(dairy.state, 'dairy_opened', T0 + SEC));
    expect(claimed.state.wallet.gems).toBe(7);
    expect(claimed.events).toEqual([{ type: 'postcardClaimed', postcard: 'dairy_opened', gems: 2 }]);
    expect(claimPostcard(claimed.state, 'dairy_opened', T0 + SEC)).toEqual({ ok: false, reason: 'already_claimed' });

    // Completing fountain unlocks fountain_restored postcard.
    let f = claimed.state;
    f = ok(restoreLandmark(f, testContent, 'fountain', T0 + 2 * SEC)).state;
    f = ok(restoreLandmark(f, testContent, 'fountain', T0 + 3 * SEC)).state;
    const fDone = ok(restoreLandmark(f, testContent, 'fountain', T0 + 4 * SEC));
    expect(fDone.state.postcards.received).toContain('fountain_restored');

    // First decoration unlocks first_decor postcard.
    const decorated = ok(buyDecoration(fDone.state, testContent, 'flower_boxes', T0 + 5 * SEC));
    expect(decorated.state.postcards.received).toContain('first_decor');
  });
});
