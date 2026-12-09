import { describe, expect, it } from 'vitest';

import {
  buyCartDeal,
  cartDeals,
  cartFreeGift,
  cartWaiting,
  claimCartFreeGift,
  claimFriendshipReward,
  collect,
  createInitialState,
  friendshipLevel,
  friendshipRewardsWaiting,
  isBestie,
  queueNeeded,
  refreshCart,
  serveCustomer,
  startBatch,
  tipCoins,
  tipCustomer,
  viewFriendship,
  type ActionResult,
  type GameState,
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

describe('Townsperson Friendships', () => {
  it('earns hearts from tips and cravings, unlocks Bestie tip bonus, and claims gem milestone rewards', () => {
    let s = fresh({ level: 2, pantry: { loaf: 10 } });
    // Serve 1 craving for Clara (look 1) -> +3 hearts -> reaches Lv 1 (threshold 3).
    const served = ok(serveCustomer(s, testContent, 'loaf', T0 + SEC, 1));
    expect(served.events).toContainEqual({ type: 'friendshipLevelUp', look: 1, level: 1 });
    expect(friendshipLevel(served.state, testContent, 1)).toBe(1);
    expect(friendshipRewardsWaiting(served.state, testContent)).toBe(1);
    expect(viewFriendship(served.state, testContent, 1).unclaimedGems).toBe(1);

    // Push Clara to Bestie (Lv 3 = 16 hearts): 13 more hearts via tips/cravings.
    s = served.state;
    for (let i = 0; i < 5; i++) s = ok(serveCustomer(s, testContent, 'loaf', T0 + (i + 2) * SEC, 1)).state;
    expect(friendshipLevel(s, testContent, 1)).toBe(3);
    expect(isBestie(s, testContent, 1)).toBe(true);

    // Bestie gets +50% tips: base at lv 2 is 2 -> 3 coins!
    expect(tipCoins(s, testContent, 2)).toBe(2);
    expect(tipCoins(s, testContent, 1)).toBe(3);
    expect(ok(tipCustomer(s, testContent, T0 + 10 * SEC, 1)).events[0]).toMatchObject({ coins: 3 });

    // Claiming all unclaimed friendship rewards (Lv 1: 1 + Lv 2: 2 + Lv 3: 3 = 6 gems).
    const claimed = ok(claimFriendshipReward(s, testContent, 1, T0 + 20 * SEC));
    expect(claimed.events).toEqual([{ type: 'friendshipRewardClaimed', look: 1, level: 3, gems: 6 }]);
    expect(claimed.state.wallet.gems).toBe(s.wallet.gems + 6);
    expect(claimFriendshipReward(claimed.state, testContent, 1, T0 + 20 * SEC)).toEqual({
      ok: false,
      reason: 'reward_not_ready',
    });
  });
});

describe('Daily Market Cart', () => {
  it('rotates daily, gives a free mystery gift (+1 gem with Club), and executes coin, gem, and trade deals', () => {
    let s = refreshCart(
      fresh({ level: 2, pantry: { loaf: 5 }, wallet: { coins: 100, gems: 5, log: [] } }),
      T0,
      0,
    );
    expect(cartWaiting(s)).toBe(1);
    expect(cartFreeGift(s, testContent)).toEqual({ coins: 20, gems: 1 });
    expect(cartFreeGift({ ...s, club: { active: true, lastGiftDay: null } }, testContent)).toEqual({
      coins: 20,
      gems: 2,
    });

    const free = ok(claimCartFreeGift(s, testContent, T0 + SEC));
    expect(free.events).toEqual([{ type: 'cartGiftClaimed', coins: 20, gems: 1 }]);
    expect(cartWaiting(free.state)).toBe(0);
    expect(claimCartFreeGift(free.state, testContent, T0 + 2 * SEC)).toEqual({ ok: false, reason: 'already_claimed' });

    const deals = cartDeals(free.state, testContent);
    expect(deals).toHaveLength(3);
    expect(deals.map((d) => d.kind)).toEqual(['buy_with_coins', 'buy_with_gems', 'trade_for_gems']);

    // Deal 0: buy with coins.
    const d0 = ok(buyCartDeal(free.state, testContent, 0, T0 + 3 * SEC));
    expect(d0.state.pantry.loaf).toBe(7);
    expect(buyCartDeal(d0.state, testContent, 0, T0 + 4 * SEC)).toEqual({ ok: false, reason: 'already_claimed' });

    // Deal 1: buy with gems.
    const d1 = ok(buyCartDeal(d0.state, testContent, 1, T0 + 5 * SEC));
    expect(d1.state.pantry.loaf).toBe(9);
    expect(d1.state.wallet.gems).toBe(free.state.wallet.gems - 2);

    // Deal 2: trade 3 goods from pantry for +2 gems.
    const d2 = ok(buyCartDeal(d1.state, testContent, 2, T0 + 6 * SEC));
    expect(d2.state.pantry.loaf).toBe(6);
    expect(d2.state.wallet.gems).toBe(d1.state.wallet.gems + 2);

    // Next local day resets cart offers & free gift.
    const tomorrow = refreshCart(d2.state, T0 + DAY, 0);
    expect(tomorrow.cart.claimedFree).toBe(false);
    expect(tomorrow.cart.boughtDeals).toEqual([]);
  });
});

describe('Smart Queue and Fresh-Baked bonus', () => {
  it('queues exactly what open orders need from the shop in one action', () => {
    const s = fresh({
      orders: { nextId: 2, slots: [{ order: { id: 1, items: [{ good: 'loaf', qty: 2 }], coins: 18, xp: 4 } }] },
    });
    const queued = ok(queueNeeded(s, testContent, 'bakery', T0));
    expect(queued.state.shops.bakery.queue).toHaveLength(2);
    expect(queued.events).toHaveLength(2);
    expect(queueNeeded(queued.state, testContent, 'bakery', T0)).toEqual({ ok: false, reason: 'queue_full' });

    // When demand is already satisfied by pantry, reports nothing_needed.
    const stocked = fresh({
      pantry: { loaf: 5 },
      orders: { nextId: 2, slots: [{ order: { id: 1, items: [{ good: 'loaf', qty: 2 }], coins: 18, xp: 4 } }] },
    });
    expect(queueNeeded(stocked, testContent, 'bakery', T0)).toEqual({ ok: false, reason: 'nothing_needed' });
  });

  it('awards Fresh-Baked bonus coins when collected within the fresh window', () => {
    const s = ok(startBatch(fresh(), testContent, 'bakery', 'loaf', T0)).state;
    // Collected 5s after finishing (within 20s window) -> Fresh-Baked bonus!
    const freshCollect = ok(collect(s, testContent, 'bakery', T0 + MIN + 5 * SEC));
    expect(freshCollect.events).toContainEqual({ type: 'freshBaked', shop: 'bakery', count: 1, coins: 2 });
    expect(freshCollect.state.wallet.coins).toBe(s.wallet.coins + 2);

    // Collected 1 hour later -> no Fresh-Baked bonus.
    const lateCollect = ok(collect(s, testContent, 'bakery', T0 + HOUR));
    expect(lateCollect.events.some((e) => e.type === 'freshBaked')).toBe(false);
  });
});
