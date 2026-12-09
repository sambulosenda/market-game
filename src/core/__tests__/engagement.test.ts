import { describe, expect, it } from 'vitest';

import {
  activateRush,
  batchSpeedMultiplier,
  canAffordShop,
  cancelBatch,
  canRestoreLandmark,
  canUpgradeShop,
  collectAll,
  cravingCoins,
  createInitialState,
  demandMap,
  fillOrder,
  isRushActive,
  orderCoins,
  refreshOrders,
  sellGood,
  sellGoodPrice,
  serveCustomer,
  shopForGood,
  startBatch,
  totalReadyCount,
  viewRush,
  type ActionResult,
  type GameState,
  type Order,
} from '../index';
import { HOUR, MIN, SEC, T0, testContent } from './fixtures';

function ok(r: ActionResult): Extract<ActionResult, { ok: true }> {
  if (!r.ok) throw new Error(`expected ok, got ${r.reason}`);
  return r;
}

const fresh = (over: Partial<GameState> = {}, seed = 1): GameState => ({
  ...createInitialState(testContent, T0, seed),
  ...over,
});

const orders = (s: GameState): Order[] => s.orders.slots.flatMap((slot) => ('order' in slot ? [slot.order] : []));

describe('cancelBatch', () => {
  it('cancels a waiting batch, refunds its inputs, and shifts batches behind it forward', () => {
    let s = fresh({
      pantry: { butter: 4 },
      shops: { bakery: { level: 2, queue: [] } },
    });
    s = ok(startBatch(s, testContent, 'bakery', 'loaf', T0)).state; // baking 0..30s (id 1)
    s = ok(startBatch(s, testContent, 'bakery', 'croissant', T0)).state; // waiting 30s..180s (id 2, took 2 butter)
    s = ok(startBatch(s, testContent, 'bakery', 'loaf', T0)).state; // waiting 180s..210s (id 3)
    expect(s.pantry.butter).toBe(2);

    const cancelled = ok(cancelBatch(s, testContent, 'bakery', 2, T0 + 10 * SEC));
    expect(cancelled.state.pantry.butter).toBe(4);
    expect(cancelled.state.shops.bakery.queue.map((b) => b.id)).toEqual([1, 3]);
    // Batch 3 now starts right after batch 1 ends at T0 + 30s.
    expect(cancelled.state.shops.bakery.queue[1].startAt).toBe(T0 + 30 * SEC);
    expect(cancelled.events).toEqual([{ type: 'batchCancelled', shop: 'bakery', recipe: 'croissant', batchId: 2 }]);
  });

  it('refuses to cancel a batch that is already baking or ready', () => {
    const s = ok(startBatch(fresh(), testContent, 'bakery', 'loaf', T0)).state;
    expect(cancelBatch(s, testContent, 'bakery', 1, T0)).toEqual({ ok: false, reason: 'batch_already_started' });
    expect(cancelBatch(s, testContent, 'bakery', 99, T0)).toEqual({ ok: false, reason: 'unknown_batch' });
  });
});

describe('collectAll', () => {
  it('collects ready goods across multiple shops and respects pantry capacity', () => {
    let s = fresh({
      level: 2,
      shops: { bakery: { level: 1, queue: [] }, dairy: { level: 1, queue: [] } },
    });
    s = ok(startBatch(s, testContent, 'bakery', 'loaf', T0)).state;
    s = ok(startBatch(s, testContent, 'dairy', 'butter', T0)).state;

    expect(totalReadyCount(s, testContent, T0 + HOUR)).toBe(2);
    const res = ok(collectAll(s, testContent, T0 + HOUR));
    expect(res.state.pantry).toEqual({ loaf: 1, butter: 1 });
    expect(res.events).toEqual([
      { type: 'batchCollected', shop: 'bakery', good: 'loaf', qty: 1 },
      { type: 'batchCollected', shop: 'dairy', good: 'butter', qty: 1 },
    ]);
    expect(collectAll(res.state, testContent, T0 + HOUR)).toEqual({ ok: false, reason: 'nothing_ready' });
  });

  it('reports pantry_full when ready goods exist but pantry has no space', () => {
    const s = ok(startBatch(fresh({ pantry: { loaf: 10 } }), testContent, 'bakery', 'loaf', T0)).state;
    expect(collectAll(s, testContent, T0 + HOUR)).toEqual({ ok: false, reason: 'pantry_full' });
  });
});

describe('sellGood', () => {
  it('sells surplus goods from the pantry for coins at the configured multiplier', () => {
    expect(sellGoodPrice(testContent, 'loaf')).toBe(3);
    expect(sellGoodPrice(testContent, 'butter')).toBe(10);

    const s = fresh({ pantry: { loaf: 3 } });
    const res = ok(sellGood(s, testContent, 'loaf', 2, T0 + SEC));
    expect(res.state.pantry).toEqual({ loaf: 1 });
    expect(res.state.wallet.coins).toBe(26);
    expect(res.state.wallet.log.at(-1)).toMatchObject({ reason: 'sell_good', amount: 6 });
    expect(res.events).toEqual([{ type: 'goodSold', good: 'loaf', qty: 2, coins: 6 }]);

    expect(sellGood(res.state, testContent, 'loaf', 2, T0 + SEC)).toEqual({ ok: false, reason: 'missing_goods' });
    expect(sellGood(res.state, testContent, 'loaf', 0, T0 + SEC)).toEqual({ ok: false, reason: 'invalid_qty' });
    expect(sellGood(res.state, testContent, 'unknown', 1, T0 + SEC)).toEqual({ ok: false, reason: 'unknown_good' });
  });
});

describe('Market Rush and order streaks', () => {
  it('charges on filled orders, tracks streak within window, and activates for speed and coin boosts', () => {
    let s = fresh({ pantry: { loaf: 20 } });
    expect(activateRush(s, testContent, T0)).toEqual({ ok: false, reason: 'rush_not_ready' });

    // Fill 4 orders within the streak window to charge Market Rush.
    for (let i = 0; i < 4; i++) {
      const order = orders(s)[0];
      s = ok(fillOrder(s, testContent, order.id, T0 + (i + 1) * 10 * SEC)).state;
    }

    const rushAt = T0 + 45 * SEC;
    const v = viewRush(s, testContent, rushAt);
    expect(v.ready).toBe(true);
    expect(v.charge).toBe(4);
    expect(v.streak).toBe(4);

    // Streak lapses after streakWindowSec (300s).
    expect(viewRush(s, testContent, T0 + 10 * MIN).streak).toBe(0);

    const started = ok(activateRush(s, testContent, rushAt));
    expect(started.events).toEqual([{ type: 'rushStarted', endsAt: rushAt + 3 * MIN }]);
    expect(isRushActive(started.state, rushAt + MIN)).toBe(true);
    expect(activateRush(started.state, testContent, rushAt + MIN)).toEqual({
      ok: false,
      reason: 'rush_already_active',
    });

    // Active Rush speeds up new batches by 25% and boosts order coins by 15%.
    expect(batchSpeedMultiplier(started.state, testContent, rushAt + MIN)).toBeCloseTo(0.75);
    const batch = ok(startBatch(started.state, testContent, 'bakery', 'loaf', rushAt + MIN)).state.shops.bakery
      .queue[0];
    expect(batch.durationMs).toBe(45 * SEC);

    const nextOrder = orders(started.state)[0];
    expect(orderCoins(started.state, testContent, nextOrder, rushAt + MIN)).toBe(Math.round(nextOrder.coins * 1.15));

    // After Rush expires, multipliers return to normal.
    expect(isRushActive(started.state, rushAt + 3 * MIN)).toBe(false);
    expect(batchSpeedMultiplier(started.state, testContent, rushAt + 3 * MIN)).toBe(1);
  });
});

describe('Special (VIP) orders', () => {
  it('appear from minLevel up, pay bonus coins + gems, and expire when time runs out', () => {
    let found: { state: GameState; special: Order } | null = null;
    for (let seed = 1; seed <= 100 && !found; seed++) {
      const s = refreshOrders(
        {
          ...createInitialState(testContent, T0, seed),
          level: 2,
          shops: { bakery: { level: 1, queue: [] }, dairy: { level: 1, queue: [] } },
          orders: { slots: [], nextId: 1 },
        },
        testContent,
        T0,
      );
      const specials = orders(s).filter((o) => !!o.special);
      // At most 1 special order on the board at once.
      expect(specials.length).toBeLessThanOrEqual(1);
      if (specials.length === 1) found = { state: s, special: specials[0] };
    }
    expect(found).not.toBeNull();
    const { state, special } = found!;

    // Bonus coins (+20%) and +1 gem when filled before expiry.
    const stocked: GameState = { ...state, pantry: { loaf: 10, butter: 10, croissant: 10 } };
    expect(orderCoins(stocked, testContent, special, T0 + MIN)).toBe(Math.round(special.coins * 1.2));
    const filled = ok(fillOrder(stocked, testContent, special.id, T0 + MIN));
    expect(filled.state.wallet.gems).toBe(stocked.wallet.gems + 1);
    expect(filled.events[0]).toMatchObject({ type: 'orderFilled', orderId: special.id, special: true, gems: 1 });

    // Expires and gets replaced after durationSec (15 min).
    const afterExpiry = refreshOrders(state, testContent, special.special!.expiresAt);
    expect(orders(afterExpiry).some((o) => o.id === special.id)).toBe(false);
  });
});

describe('customer cravings', () => {
  it('serves a craving from the pantry for extra coins, Rush charge, and album discovery', () => {
    expect(cravingCoins(testContent, 'loaf')).toBe(11); // round(6 * 1.8)
    const s = fresh({ pantry: { loaf: 2 } });
    const res = ok(serveCustomer(s, testContent, 'loaf', T0 + SEC, 2));
    expect(res.state.pantry).toEqual({ loaf: 1 });
    expect(res.state.wallet.coins).toBe(31);
    expect(res.state.rush.charge).toBe(1);
    expect(res.state.album.customers).toEqual([2]);
    expect(res.events).toEqual([
      { type: 'customerServed', good: 'loaf', coins: 11, newLook: 2 },
      { type: 'friendshipLevelUp', look: 2, level: 1 },
    ]);

    expect(serveCustomer(fresh(), testContent, 'loaf', T0 + SEC, 2)).toEqual({
      ok: false,
      reason: 'missing_goods',
    });
  });
});

describe('demand and affordability helpers', () => {
  it('computes good demand across orders and unlocked landmarks and checks affordability', () => {
    expect(shopForGood(testContent, 'butter')).toBe('dairy');
    expect(shopForGood(testContent, 'loaf')).toBe('bakery');

    let s = fresh({
      level: 2,
      pantry: { loaf: 1 },
      wallet: { coins: 100, gems: 0, log: [] },
    });
    // Force a known order of 2 loaves + fountain stage 1 wants 1 loaf => total 3, owned 1, queued 1 => short 1.
    s = {
      ...s,
      orders: { nextId: 2, slots: [{ order: { id: 1, items: [{ good: 'loaf', qty: 2 }], coins: 18, xp: 4 } }] },
    };
    s = ok(startBatch(s, testContent, 'bakery', 'loaf', T0)).state;

    const d = demandMap(s, testContent);
    expect(d.loaf).toEqual({ orders: 2, landmarks: 1, total: 3, owned: 1, queued: 1, short: 1 });
    expect(canAffordShop(s, testContent, 'dairy')).toBe(true);
    expect(canUpgradeShop(s, testContent, 'bakery')).toBe(true);
    expect(canRestoreLandmark(s, testContent, 'fountain')).toBe(true);
  });
});
