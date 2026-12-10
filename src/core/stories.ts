import { effectiveNow } from './clock';
import type { ActionResult, GameEvent, GameState, PostcardsState } from './types';
import { earn } from './wallet';

export const NO_POSTCARDS: PostcardsState = { received: [], claimed: [] };

export type PostcardId =
  | 'dairy_opened'
  | 'flowers_opened'
  | 'preserves_opened'
  | 'cafe_opened'
  | 'fountain_restored'
  | 'clocktower_restored'
  | 'bandstand_restored'
  | 'first_decor'
  | 'chocolatier_opened'
  | 'greenhouse_restored'
  | 'gelato_opened'
  | 'bookshop_opened'
  | 'harbour_arch_restored';

export type PostcardDef = {
  id: PostcardId;
  /** Which townsperson (1..8) wrote the postcard. */
  look: number;
  /** Small gem keepsake tucked into the postcard. */
  gems: number;
};

/**
 * Milestone postcards sent by Market Street's townspeople as the street grows.
 * Each arrives once, offers a gem keepsake, and lives forever in the Album.
 */
export const POSTCARDS: PostcardDef[] = [
  { id: 'dairy_opened', look: 2, gems: 2 },
  { id: 'fountain_restored', look: 5, gems: 3 },
  { id: 'flowers_opened', look: 7, gems: 2 },
  { id: 'first_decor', look: 4, gems: 2 },
  { id: 'preserves_opened', look: 3, gems: 2 },
  { id: 'clocktower_restored', look: 6, gems: 3 },
  { id: 'cafe_opened', look: 1, gems: 3 },
  { id: 'bandstand_restored', look: 8, gems: 5 },
  { id: 'chocolatier_opened', look: 4, gems: 4 },
  { id: 'greenhouse_restored', look: 7, gems: 5 },
  { id: 'gelato_opened', look: 1, gems: 4 },
  { id: 'bookshop_opened', look: 2, gems: 5 },
  { id: 'harbour_arch_restored', look: 5, gems: 8 },
];

export function findPostcard(id: string): PostcardDef | undefined {
  return POSTCARDS.find((p) => p.id === id);
}

/** Records a milestone postcard as received (once), returning updated state and event. */
export function unlockPostcard(state: GameState, id: PostcardId): { state: GameState; event: GameEvent | null } {
  if (state.postcards.received.includes(id)) return { state, event: null };
  const def = findPostcard(id);
  if (!def) return { state, event: null };
  return {
    state: {
      ...state,
      postcards: {
        ...state.postcards,
        received: [...state.postcards.received, id],
      },
    },
    event: { type: 'postcardReceived', postcard: id, gems: def.gems },
  };
}

/** Claims the keepsake gems from a received postcard once. */
export function claimPostcard(state: GameState, id: string, now: number): ActionResult {
  const def = findPostcard(id);
  if (!def || !state.postcards.received.includes(id)) return { ok: false, reason: 'unknown_set' };
  if (state.postcards.claimed.includes(id)) return { ok: false, reason: 'already_claimed' };
  const t = effectiveNow(state, now);
  return {
    ok: true,
    state: {
      ...state,
      clock: t,
      wallet: def.gems > 0 ? earn(state.wallet, 'gems', def.gems, 'postcard', t) : state.wallet,
      postcards: {
        ...state.postcards,
        claimed: [...state.postcards.claimed, id],
      },
    },
    events: [{ type: 'postcardClaimed', postcard: id, gems: def.gems }],
  };
}

export function postcardForShop(shopId: string): PostcardId | null {
  switch (shopId) {
    case 'dairy':
      return 'dairy_opened';
    case 'flowers':
      return 'flowers_opened';
    case 'preserves':
      return 'preserves_opened';
    case 'cafe':
      return 'cafe_opened';
    case 'chocolatier':
      return 'chocolatier_opened';
    case 'gelato':
      return 'gelato_opened';
    case 'bookshop':
      return 'bookshop_opened';
    default:
      return null;
  }
}

export function postcardForLandmark(landmarkId: string): PostcardId | null {
  switch (landmarkId) {
    case 'fountain':
      return 'fountain_restored';
    case 'clocktower':
      return 'clocktower_restored';
    case 'bandstand':
      return 'bandstand_restored';
    case 'greenhouse':
      return 'greenhouse_restored';
    case 'harbour_arch':
      return 'harbour_arch_restored';
    default:
      return null;
  }
}
