import { describe, expect, it } from 'vitest';

import {
  activateRush,
  affordableDecorCount,
  buyDecoration,
  claimFairMilestone,
  collect,
  cravingCoins,
  createInitialState,
  fairWaiting,
  fillOrder,
  refreshFair,
  serveCustomer,
  startBatch,
  tipCoins,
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

describe('street decorations', () => {
  it('enforces level, cost, and uniqueness, then applies permanent active-play bonuses', () => {
    // At level 1 with 20 coins, only flower_boxes (minLevel 1, cost 20) is affordable.
    expect(affordableDecorCount(fresh(), testContent)).toBe(1);
    expect(buyDecoration(fresh(), testContent, 'market_bunting', T0)).toEqual({ ok: false, reason: 'level_too_low' });
    expect(buyDecoration(fresh({ wallet: { coins: 10, gems: 0, log: [] } }), testContent, 'flower_boxes', T0)).toEqual({
      ok: false,
      reason: 'not_enough_coins',
    });
    expect(buyDecoration(fresh(), testContent, 'missing', T0)).toEqual({ ok: false, reason: 'unknown_decor' });

    const bought = ok(buyDecoration(fresh(), testContent, 'flower_boxes', T0));
    expect(bought.state.decor).toEqual(['flower_boxes']);
    expect(bought.state.wallet.coins).toBe(0);
    expect(bought.events).toEqual([
      { type: 'decorBought', decor: 'flower_boxes', coins: 20 },
      { type: 'postcardReceived', postcard: 'first_decor', gems: 2 },
    ]);
    expect(buyDecoration(bought.state, testContent, 'flower_boxes', T0)).toEqual({
      ok: false,
      reason: 'already_owned',
    });

    // flower_boxes gives +50% tip coins: base (1 + 0.5*2 = 2) -> 3.
    const lv2 = { ...bought.state, level: 2 };
    expect(tipCoins(fresh({ level: 2 }), testContent)).toBe(2);
    expect(tipCoins(lv2, testContent)).toBe(3);

    // market_bunting gives +25% craving coins.
    const withBunting = { ...lv2, decor: [...lv2.decor, 'market_bunting'] };
    expect(cravingCoins(testContent, 'loaf', withBunting)).toBe(Math.round(6 * 1.8 * 1.25));

    // street_lamps extends Market Rush duration by +50% (180s -> 270s).
    const rushReady: GameState = {
      ...lv2,
      decor: ['street_lamps'],
      rush: { charge: 4, activeUntil: 0, streak: 0, streakExpiresAt: 0 },
    };
    const rushed = ok(activateRush(rushReady, testContent, T0));
    expect(rushed.events).toEqual([{ type: 'rushStarted', endsAt: T0 + 270 * SEC }]);
  });
});

describe('weekly Market Fair', () => {
  it('earns points from orders, cravings, and featured-shop goods, claims milestones, and rotates weekly keeping ribbons', () => {
    let s = refreshFair(fresh({ level: 2, pantry: { loaf: 10 }, decor: ['golden_arch'] }), testContent, T0, 0);
    const v0 = viewFair(s, testContent, T0, 0);
    const featuredShop = v0.theme.shop;

    // Fill 1 normal order (+2 pts + 2 Fair Festival forecast bonus at T0) and serve 1 craving (+3 pts) => 7 pts.
    s = ok(fillOrder(s, testContent, orders(s)[0].id, T0 + SEC)).state;
    s = ok(serveCustomer(s, testContent, 'loaf', T0 + 2 * SEC, 1)).state;
    expect(s.fair.points).toBe(7);
    expect(fairWaiting(s, testContent)).toBe(1);

    // Collecting from the featured shop grants themedGood (+1 pt each).
    if (featuredShop === 'bakery') {
      s = ok(startBatch(s, testContent, 'bakery', 'loaf', T0 + 3 * SEC)).state;
      s = ok(collect(s, testContent, 'bakery', T0 + 5 * MIN)).state;
      expect(s.fair.points).toBe(8);
    }

    // Claim tier 1 (4 pts): 10*level coins + 1 gem.
    const tier1 = ok(claimFairMilestone(s, testContent, 0, T0 + 6 * MIN));
    expect(tier1.events).toEqual([{ type: 'fairMilestoneClaimed', index: 0, coins: 10 * s.level, gems: 1, ribbon: false }]);
    expect(claimFairMilestone(tier1.state, testContent, 0, T0 + 6 * MIN)).toEqual({
      ok: false,
      reason: 'already_claimed',
    });
    expect(claimFairMilestone(tier1.state, testContent, 2, T0 + 6 * MIN)).toEqual({
      ok: false,
      reason: 'milestone_not_done',
    });

    // Reaching final tier (12 pts) grants ribbon + golden_arch bonus (+2 gems => 4 + 2 = 6 gems).
    const finalReady: GameState = { ...tier1.state, fair: { ...tier1.state.fair, points: 12 } };
    const finalClaim = ok(claimFairMilestone(finalReady, testContent, 2, T0 + 7 * MIN));
    expect(finalClaim.state.fair.ribbons).toBe(1);
    expect(finalClaim.events).toEqual([
      { type: 'fairMilestoneClaimed', index: 2, coins: 30 * finalReady.level, gems: 6, ribbon: true },
    ]);

    // Next week rotates theme, resets points & claimed, and keeps total ribbons.
    const nextWeek = refreshFair(finalClaim.state, testContent, T0 + 7 * DAY, 0);
    expect(nextWeek.fair.week).toBe(finalClaim.state.fair.week + 1);
    expect(nextWeek.fair.points).toBe(0);
    expect(nextWeek.fair.claimed).toEqual([]);
    expect(nextWeek.fair.ribbons).toBe(1);
    expect(viewFair(nextWeek, testContent, T0 + 7 * DAY, 0).theme.id).not.toBe(v0.theme.id);
  });
});
