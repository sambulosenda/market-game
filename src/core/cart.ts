import type { Content } from '../content/schema';
import { effectiveNow } from './clock';
import { localDay } from './daily';
import { orderableGoods } from './orders';
import { pantrySpace } from './pantry';
import { nextRandom } from './rng';
import type { ActionResult, CartState, GameState } from './types';
import { earn, spend } from './wallet';

export const NO_CART: CartState = { day: -1, claimedFree: false, boughtDeals: [] };

/**
 * Resets the Daily Market Cart whenever the local day changes.
 * Returns the same state object when already on today's cart.
 */
export function refreshCart(state: GameState, now: number, timezoneOffsetMin: number): GameState {
  const t = effectiveNow(state, now);
  const day = localDay(t, timezoneOffsetMin);
  if (state.cart.day === day) return state;
  return {
    ...state,
    clock: t,
    cart: { day, claimedFree: false, boughtDeals: [] },
  };
}

export type CartDeal =
  | { index: number; kind: 'buy_with_coins'; good: string; qty: number; coins: number; bought: boolean }
  | { index: number; kind: 'buy_with_gems'; good: string; qty: number; gems: number; bought: boolean }
  | { index: number; kind: 'trade_for_gems'; good: string; qty: number; gems: number; bought: boolean };

/** Deterministically generates today's 3 Market Cart deals from currently orderable goods. */
export function cartDeals(state: GameState, content: Content): CartDeal[] {
  const pool = orderableGoods(state, content);
  if (pool.length === 0) return [];
  const cfg = content.economy.cart;
  const sortedByValue = [...pool].sort((a, b) => content.goods[b].value - content.goods[a].value);

  // Deterministic seed from local day so the cart stays consistent all day.
  let seed = ((Math.max(1, state.cart.day) * 2654435761) >>> 0) || 1;
  const pick = (list: string[]) => {
    const r = nextRandom(seed);
    seed = r.seed;
    return list[Math.floor(r.value * list.length)];
  };

  const coinGood = pick(pool);
  // Prefer higher-value goods for the gem bargain deal.
  const highPool = sortedByValue.slice(0, Math.max(1, Math.ceil(sortedByValue.length / 2)));
  const gemGood = pick(highPool);
  const tradeGood = pick(pool);

  const coinPrice = Math.max(1, Math.round(content.goods[coinGood].value * cfg.goodCoinMultiplier * 2));

  return [
    {
      index: 0,
      kind: 'buy_with_coins',
      good: coinGood,
      qty: 2,
      coins: coinPrice,
      bought: state.cart.boughtDeals.includes(0),
    },
    {
      index: 1,
      kind: 'buy_with_gems',
      good: gemGood,
      qty: cfg.gemBundleQty,
      gems: cfg.gemBundleCost,
      bought: state.cart.boughtDeals.includes(1),
    },
    {
      index: 2,
      kind: 'trade_for_gems',
      good: tradeGood,
      qty: cfg.tradeGoodsQty,
      gems: cfg.tradeGems,
      bought: state.cart.boughtDeals.includes(2),
    },
  ];
}

/** Coins and gems inside today's free Market Cart mystery gift (Market Club gets +1 extra gem). */
export function cartFreeGift(state: GameState, content: Content): { coins: number; gems: number } {
  const cfg = content.economy.cart;
  return {
    coins: cfg.freeCoinsPerLevel * state.level,
    gems: cfg.freeGems + (state.club.active ? 1 : 0),
  };
}

/** 1 when today's free Market Cart gift is waiting to be claimed, else 0. */
export function cartWaiting(state: GameState): number {
  return state.cart.day >= 0 && !state.cart.claimedFree ? 1 : 0;
}

/** Claims today's free daily mystery gift from the Market Cart. */
export function claimCartFreeGift(state: GameState, content: Content, now: number): ActionResult {
  if (state.cart.claimedFree) return { ok: false, reason: 'already_claimed' };
  const t = effectiveNow(state, now);
  const { coins, gems } = cartFreeGift(state, content);
  let wallet = state.wallet;
  if (coins > 0) wallet = earn(wallet, 'coins', coins, 'cart_gift', t);
  if (gems > 0) wallet = earn(wallet, 'gems', gems, 'cart_gift', t);
  return {
    ok: true,
    state: {
      ...state,
      clock: t,
      wallet,
      cart: { ...state.cart, claimedFree: true },
    },
    events: [{ type: 'cartGiftClaimed', coins, gems }],
  };
}

/** Executes one of today's 3 Market Cart deals. */
export function buyCartDeal(state: GameState, content: Content, dealIndex: number, now: number): ActionResult {
  const deals = cartDeals(state, content);
  const deal = deals[dealIndex];
  if (!deal) return { ok: false, reason: 'unknown_deal' };
  if (deal.bought) return { ok: false, reason: 'already_claimed' };

  const t = effectiveNow(state, now);
  const pantry = { ...state.pantry };
  let wallet = state.wallet;

  if (deal.kind === 'buy_with_coins') {
    if (pantrySpace(state, content) < deal.qty) return { ok: false, reason: 'pantry_full' };
    const nextWallet = spend(wallet, 'coins', deal.coins, 'cart_deal', t);
    if (!nextWallet) return { ok: false, reason: 'not_enough_coins' };
    wallet = nextWallet;
    pantry[deal.good] = (pantry[deal.good] ?? 0) + deal.qty;
  } else if (deal.kind === 'buy_with_gems') {
    if (pantrySpace(state, content) < deal.qty) return { ok: false, reason: 'pantry_full' };
    const nextWallet = spend(wallet, 'gems', deal.gems, 'cart_deal', t);
    if (!nextWallet) return { ok: false, reason: 'not_enough_gems' };
    wallet = nextWallet;
    pantry[deal.good] = (pantry[deal.good] ?? 0) + deal.qty;
  } else {
    const owned = pantry[deal.good] ?? 0;
    if (owned < deal.qty) return { ok: false, reason: 'missing_goods' };
    if (owned === deal.qty) delete pantry[deal.good];
    else pantry[deal.good] = owned - deal.qty;
    wallet = earn(wallet, 'gems', deal.gems, 'cart_deal', t);
  }

  return {
    ok: true,
    state: {
      ...state,
      clock: t,
      pantry,
      wallet,
      cart: { ...state.cart, boughtDeals: [...state.cart.boughtDeals, dealIndex] },
    },
    events: [{ type: 'cartDealBought', dealIndex, good: deal.good }],
  };
}
