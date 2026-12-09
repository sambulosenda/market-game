import { describe, expect, it } from 'vitest';

import {
  activePets,
  activeSeason,
  adoptPet,
  batchSpeedMultiplier,
  collect,
  cravingCoins,
  createInitialState,
  currentForecast,
  fillOrder,
  isGoldenGood,
  isSeasonAvailable,
  orderCoins,
  petCompanion,
  petCooldownMs,
  refreshFair,
  selectSeason,
  startBatch,
  tipCoins,
  tipCustomer,
  unlockSeason,
  type ActionResult,
  type GameState,
  type Order,
} from '../index';
import { HOUR, MIN, SEC, T0, testContent } from './fixtures';

function ok(r: ActionResult): Extract<ActionResult, { ok: true }> {
  if (!r.ok) throw new Error(`expected ok, got ${r.reason}`);
  return r;
}

const fresh = (over: Partial<GameState> = {}): GameState => ({
  ...createInitialState(testContent, T0, 1),
  ...over,
});

const orders = (s: GameState): Order[] => s.orders.slots.flatMap((slot) => ('order' in slot ? [slot.order] : []));

describe('Seasonal street themes', () => {
  it('unlocks via coins, Fair Ribbons, or Market Club and switches cleanly', () => {
    const s = fresh({ wallet: { coins: 50, gems: 0, log: [] } });
    expect(activeSeason(s, testContent)).toBe('summer');
    expect(isSeasonAvailable(s, testContent, 'spring')).toBe(false);
    expect(selectSeason(s, testContent, 'spring', T0)).toEqual({ ok: false, reason: 'season_locked' });

    // Unlock spring with coins (30 coins in testContent).
    const unlocked = ok(unlockSeason(s, testContent, 'spring', T0));
    expect(unlocked.state.seasons.active).toBe('spring');
    expect(unlocked.state.wallet.coins).toBe(20);

    // Fair Ribbons unlock autumn (2 ribbons).
    const ribboned = fresh({ fair: { week: 1, points: 0, claimed: [], ribbons: 2 } });
    expect(isSeasonAvailable(ribboned, testContent, 'autumn')).toBe(true);
    expect(ok(selectSeason(ribboned, testContent, 'autumn', T0)).state.seasons.active).toBe('autumn');

    // Market Club unlocks all 4 seasons immediately while active.
    const club = fresh({ club: { active: true, lastGiftDay: null } });
    expect(isSeasonAvailable(club, testContent, 'winter')).toBe(true);
    const winterClub = ok(selectSeason(club, testContent, 'winter', T0)).state;
    expect(activeSeason(winterClub, testContent)).toBe('winter');
    // Falls back to summer if Club lapses.
    expect(activeSeason({ ...winterClub, club: { active: false, lastGiftDay: null } }, testContent)).toBe('summer');
  });
});

describe('2-hour Market Forecast surges', () => {
  it('rotates through all 4 surges every 2 hours and applies each active bonus', () => {
    // T0 lands on fair_festival, +2h sweet_tooth, +4h busy_cobblestones, +6h rush_hour.
    expect(currentForecast(testContent, T0).kind).toBe('fair_festival');
    expect(currentForecast(testContent, T0 + 2 * HOUR).kind).toBe('sweet_tooth');
    expect(currentForecast(testContent, T0 + 4 * HOUR).kind).toBe('busy_cobblestones');
    expect(currentForecast(testContent, T0 + 6 * HOUR).kind).toBe('rush_hour');

    // Sweet Tooth Hour boosts craving coins by +30%.
    expect(cravingCoins(testContent, 'loaf', fresh(), T0)).toBe(11);
    expect(cravingCoins(testContent, 'loaf', fresh(), T0 + 2 * HOUR)).toBe(Math.round(6 * 1.8 * 1.3));

    // Busy Cobblestones doubles street tips & adds +1 extra friendship heart.
    const s = fresh({ level: 2 });
    expect(tipCoins(s, testContent, 1, T0)).toBe(2);
    expect(tipCoins(s, testContent, 1, T0 + 4 * HOUR)).toBe(4);
    const tipped = ok(tipCustomer(s, testContent, T0 + 4 * HOUR, 1)).state;
    expect(tipped.friendship.hearts['1']).toBe(2); // 1 base + 1 forecast extra

    // Rush Hour boosts active Market Rush speed (+10%) and coins (+10%).
    const rushing = fresh({ rush: { charge: 0, activeUntil: T0 + 7 * HOUR, streak: 0, streakExpiresAt: 0 } });
    expect(batchSpeedMultiplier(rushing, testContent, T0 + 6 * HOUR)).toBeCloseTo(0.65); // 25% + 10% = 35% faster
    expect(orderCoins(rushing, testContent, orders(rushing)[0], T0 + 6 * HOUR)).toBe(
      Math.round(orders(rushing)[0].coins * 1.25),
    );
  });
});

describe('Cozy street pets', () => {
  it('adopts pets, grants Market Club Pip automatically, and awards pet gifts on cooldown', () => {
    const s = fresh({ wallet: { coins: 20, gems: 0, log: [] } });
    expect(activePets(s, testContent)).toEqual([]);
    expect(adoptPet(s, testContent, 'bird', T0)).toEqual({ ok: false, reason: 'club_not_active' });

    const adopted = ok(adoptPet(s, testContent, 'cat', T0));
    expect(adopted.state.pets.owned).toEqual(['cat']);
    expect(adopted.state.wallet.coins).toBe(0);
    expect(activePets(adopted.state, testContent)).toEqual(['cat']);

    // Petting Marmalade gives +15 coins & +1 Rush charge, then enforces 60s cooldown.
    const petted = ok(petCompanion(adopted.state, testContent, 'cat', T0 + SEC));
    expect(petted.events).toEqual([{ type: 'petPetted', pet: 'cat', coins: 15, gems: 0, rushCharge: 1 }]);
    expect(petted.state.wallet.coins).toBe(15);
    expect(petted.state.rush.charge).toBe(1);
    expect(petCooldownMs(petted.state, testContent, 'cat', T0 + 30 * SEC)).toBe(31 * SEC);
    expect(petCompanion(petted.state, testContent, 'cat', T0 + 30 * SEC)).toEqual({
      ok: false,
      reason: 'pet_on_cooldown',
    });
    expect(petCompanion(petted.state, testContent, 'cat', T0 + 61 * SEC).ok).toBe(true);

    // Market Club unlocks Pip automatically.
    const club = fresh({ club: { active: true, lastGiftDay: null } });
    expect(activePets(club, testContent)).toEqual(['bird']);
    const pipPet = ok(petCompanion(club, testContent, 'bird', T0 + SEC));
    expect(pipPet.events).toEqual([{ type: 'petPetted', pet: 'bird', coins: 20, gems: 1, rushCharge: 1 }]);
  });
});

describe('5-Star Golden Mastery perks', () => {
  it('boosts order coins by +20% and grants +1 Fair point per collect once max stars are reached', () => {
    // In testContent, max stars = 3 (at 10 made).
    const golden = fresh({
      made: { loaf: 10 },
      pantry: { loaf: 5 },
    });
    expect(isGoldenGood(golden, testContent, 'loaf')).toBe(true);
    const o = orders(golden)[0];
    expect(orderCoins(golden, testContent, o, T0)).toBe(Math.round(o.coins * 1.2));

    // Collecting a golden good grants +1 extra Fair point (on top of featured-shop points).
    let faired = refreshFair(golden, testContent, T0, 0);
    const beforePts = faired.fair.points;
    faired = ok(startBatch(faired, testContent, 'bakery', 'loaf', T0)).state;
    faired = ok(collect(faired, testContent, 'bakery', T0 + 2 * MIN)).state;
    // Featured shop may or may not be bakery depending on week, but goldenFairPoints (+1) is always added.
    expect(faired.fair.points).toBeGreaterThanOrEqual(beforePts + 1);

    // Filling the order also pays the golden coin bonus.
    const filled = ok(fillOrder(golden, testContent, o.id, T0));
    expect(filled.state.wallet.coins).toBe(golden.wallet.coins + Math.round(o.coins * 1.2));
  });
});
