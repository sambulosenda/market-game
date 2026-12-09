import type { Content } from '../content/schema';
import { effectiveNow } from './clock';
import { localDay } from './daily';
import type { ActionResult, ClubState, GameState } from './types';
import { earn } from './wallet';

export const NO_CLUB: ClubState = { active: false, lastGiftDay: null };

export function isClubActive(state: GameState): boolean {
  return state.club.active;
}

/** True when the player is an active Market Club member and has not taken today's gem allowance yet. */
export function canClaimClubGift(state: GameState, now: number, timezoneOffsetMin: number): boolean {
  if (!state.club.active) return false;
  return state.club.lastGiftDay !== localDay(effectiveNow(state, now), timezoneOffsetMin);
}

/** Updates the active Market Club entitlement status from RevenueCat. */
export function setClubActive(state: GameState, active: boolean, now: number): ActionResult {
  if (state.club.active === active) return { ok: true, state, events: [] };
  const t = effectiveNow(state, now);
  return {
    ok: true,
    state: {
      ...state,
      clock: t,
      club: { ...state.club, active },
    },
    events: [{ type: 'clubChanged', active }],
  };
}

/** Claims the Market Club daily gem gift once per local day. */
export function claimClubGift(
  state: GameState,
  content: Content,
  now: number,
  timezoneOffsetMin: number,
): ActionResult {
  if (!state.club.active) return { ok: false, reason: 'club_not_active' };
  const t = effectiveNow(state, now);
  const day = localDay(t, timezoneOffsetMin);
  if (state.club.lastGiftDay === day) return { ok: false, reason: 'already_claimed' };
  const gems = content.economy.club.dailyGems;
  return {
    ok: true,
    state: {
      ...state,
      clock: t,
      wallet: earn(state.wallet, 'gems', gems, 'club_gift', t),
      club: { ...state.club, lastGiftDay: day },
    },
    events: [{ type: 'clubGiftClaimed', gems }],
  };
}
