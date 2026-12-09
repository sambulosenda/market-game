import type { Content } from '../content/schema';
import { effectiveNow } from './clock';
import { meetCustomer } from './collections';
import { decorCravingMultiplier, decorTipMultiplier } from './decor';
import { recordFairPoints } from './fair';
import { addFriendship, friendshipTipMultiplier } from './friendship';
import { chargeRush } from './rush';
import type { ActionResult, GameEvent, GameState } from './types';
import { earn } from './wallet';

/** What a customer on the street tips when tapped: scales with level, street decor, and Bestie friendship. */
export function tipCoins(state: GameState, content: Content, look?: number): number {
  const { base, perLevel } = content.economy.tips;
  return Math.floor(
    (base + perLevel * state.level) *
      decorTipMultiplier(state, content) *
      friendshipTipMultiplier(state, content, look),
  );
}

/** What a customer on the street pays for a good they are craving right now. */
export function cravingCoins(content: Content, goodId: string, state?: GameState): number {
  const good = content.goods[goodId];
  if (!good) return 0;
  const decorMult = state ? decorCravingMultiplier(state, content) : 1;
  return Math.max(1, Math.round(good.value * content.economy.tips.cravingMultiplier * decorMult));
}

/**
 * Takes a tip from a customer. The street decides who can be tipped and how
 * often. `look` is which customer it was; the first tip from each look adds
 * them to the album.
 */
export function tipCustomer(state: GameState, content: Content, now: number, look?: number): ActionResult {
  const t = effectiveNow(state, now);
  const coins = tipCoins(state, content, look);
  const met = look === undefined ? state : meetCustomer(state, content, look);
  const friended = addFriendship(met, content, look, content.economy.friendship.points.tip);
  const events: GameEvent[] = [{ type: 'customerTipped', coins, ...(met !== state ? { newLook: look } : {}) }];
  if (friended.event) events.push(friended.event);
  return {
    ok: true,
    state: { ...friended.state, clock: t, wallet: earn(state.wallet, 'coins', coins, 'tip', t) },
    events,
  };
}

/**
 * Fulfills a walking customer's craving from the pantry for a generous coin
 * payout plus Market Rush charge and friendship hearts. Also adds new customers to the album.
 */
export function serveCustomer(
  state: GameState,
  content: Content,
  goodId: string,
  now: number,
  look?: number,
): ActionResult {
  if (!content.goods[goodId]) return { ok: false, reason: 'unknown_good' };
  const owned = state.pantry[goodId] ?? 0;
  if (owned < 1) return { ok: false, reason: 'missing_goods' };

  const t = effectiveNow(state, now);
  const coins = cravingCoins(content, goodId, state);
  const pantry = { ...state.pantry };
  if (owned === 1) delete pantry[goodId];
  else pantry[goodId] = owned - 1;

  const met = look === undefined ? state : meetCustomer(state, content, look);
  const friended = addFriendship(met, content, look, content.economy.friendship.points.craving);
  const paid: GameState = {
    ...friended.state,
    clock: t,
    pantry,
    wallet: earn(state.wallet, 'coins', coins, 'craving', t),
  };
  const charged = recordFairPoints(chargeRush(paid, content, t, 1, false), content.economy.fair.points.craving, content);
  const events: GameEvent[] = [
    { type: 'customerServed', good: goodId, coins, ...(met !== state ? { newLook: look } : {}) },
  ];
  if (friended.event) events.push(friended.event);
  return {
    ok: true,
    state: charged,
    events,
  };
}
