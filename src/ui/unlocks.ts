import type { Content } from '../content';
import type { GameState } from '../core';

/**
 * Progressive UI disclosure: keep Level 1 focused on the core loop
 * (bake -> collect -> fill -> open Dairy), then introduce extra features
 * smoothly over Levels 2 and 3. Existing players who already interacted
 * with a feature never lose access to it.
 */
export type FeatureVisibility = {
  goals: boolean;
  club: boolean;
  rush: boolean;
  cart: boolean;
  album: boolean;
  forecast: boolean;
  fair: boolean;
  decor: boolean;
};

export function visibleFeatures(game: GameState, content: Content): FeatureVisibility {
  const ownsExtraShop = Object.keys(game.shops).some((id) => !content.shops[id]?.startsOwned);
  const lv2 = game.level >= 2 || ownsExtraShop;
  const lv3 = game.level >= 3;

  return {
    goals: true,
    club: true,
    rush: lv2 || game.rush.charge > 0 || game.rush.activeUntil > 0,
    cart: lv2 || game.cart.claimedFree || game.cart.boughtDeals.length > 0,
    album: lv2 || game.album.customers.length > 0 || game.postcards.received.length > 0,
    forecast: lv3,
    fair: lv3 || game.fair.points > 0 || game.fair.ribbons > 0,
    decor: lv3 || game.decor.length > 0 || game.pets.owned.length > 0,
  };
}
