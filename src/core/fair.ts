import type { Content } from '../content/schema';
import { effectiveNow } from './clock';
import { localDay } from './daily';
import { decorFairBonusGems } from './decor';
import type { ActionResult, FairState, GameState } from './types';
import { earn } from './wallet';

const DAY_MS = 24 * 60 * 60 * 1000;

export const NO_FAIR: FairState = { week: -1, points: 0, claimed: [], ribbons: 0 };

/** The player's local week number (7-day cycles starting from local day 0). */
export function localWeek(now: number, timezoneOffsetMin: number): number {
  return Math.floor(localDay(now, timezoneOffsetMin) / 7);
}

/** Milliseconds until the next weekly Market Fair rotation. */
export function msUntilNextWeek(now: number, timezoneOffsetMin: number): number {
  const day = localDay(now, timezoneOffsetMin);
  const nextWeekDay = (Math.floor(day / 7) + 1) * 7;
  const nextWeekUtc = nextWeekDay * DAY_MS + timezoneOffsetMin * 60_000;
  return Math.max(0, nextWeekUtc - now);
}

/** The active theme for a given week index. */
export function fairThemeForWeek(content: Content, week: number) {
  const themes = content.economy.fair.themes;
  const idx = ((week % themes.length) + themes.length) % themes.length;
  return themes[idx];
}

/**
 * Starts a fresh weekly Market Fair when the week changes (preserving total
 * earned ribbons). Returns the same state object when already on this week.
 */
export function refreshFair(state: GameState, content: Content, now: number, timezoneOffsetMin: number): GameState {
  const t = effectiveNow(state, now);
  const week = localWeek(t, timezoneOffsetMin);
  if (state.fair.week === week) return state;
  return {
    ...state,
    clock: t,
    fair: {
      week,
      points: 0,
      claimed: [],
      ribbons: state.fair.ribbons,
    },
  };
}

/** Adds Fair points to the current week's total (Market Club boosts points earned). */
export function recordFairPoints(state: GameState, amount: number, content?: Content): GameState {
  if (amount <= 0 || state.fair.week < 0) return state;
  const bonus =
    state.club.active && content ? 1 + content.economy.club.fairPointBonusPercent / 100 : 1;
  const gained = Math.ceil(amount * bonus);
  return {
    ...state,
    fair: { ...state.fair, points: state.fair.points + gained },
  };
}

/** True when `shopId` is the featured shop for the current week's Fair. */
export function isFairFeaturedShop(state: GameState, content: Content, shopId: string): boolean {
  if (state.fair.week < 0) return false;
  return fairThemeForWeek(content, state.fair.week).shop === shopId;
}

export type FairMilestoneView = {
  index: number;
  points: number;
  coins: number;
  gems: number;
  isFinal: boolean;
  reached: boolean;
  claimed: boolean;
};

export type FairView = {
  theme: Content['economy']['fair']['themes'][number];
  points: number;
  maxPoints: number;
  ribbons: number;
  remainingMs: number;
  milestones: FairMilestoneView[];
};

export function viewFair(state: GameState, content: Content, now: number, timezoneOffsetMin: number): FairView {
  const t = effectiveNow(state, now);
  const week = state.fair.week >= 0 ? state.fair.week : localWeek(t, timezoneOffsetMin);
  const theme = fairThemeForWeek(content, week);
  const bonusGems = decorFairBonusGems(state, content);
  const clubGemMult = state.club.active ? content.economy.club.fairGemMultiplier : 1;
  const list = content.economy.fair.milestones;
  const milestones: FairMilestoneView[] = list.map((m, index) => {
    const isFinal = index === list.length - 1;
    return {
      index,
      points: m.points,
      coins: m.coinsPerLevel * state.level,
      gems: m.gems * clubGemMult + (isFinal ? bonusGems : 0),
      isFinal,
      reached: state.fair.points >= m.points,
      claimed: state.fair.claimed.includes(index),
    };
  });
  return {
    theme,
    points: state.fair.points,
    maxPoints: list[list.length - 1].points,
    ribbons: state.fair.ribbons,
    remainingMs: msUntilNextWeek(t, timezoneOffsetMin),
    milestones,
  };
}

/** How many Market Fair milestones are currently ready to be claimed. */
export function fairWaiting(state: GameState, content: Content): number {
  if (state.fair.week < 0) return 0;
  return content.economy.fair.milestones.filter(
    (m, index) => state.fair.points >= m.points && !state.fair.claimed.includes(index),
  ).length;
}

/** Claims a reached Market Fair milestone for coins, gems, and (on the final tier) a Fair Ribbon. */
export function claimFairMilestone(
  state: GameState,
  content: Content,
  index: number,
  now: number,
): ActionResult {
  const list = content.economy.fair.milestones;
  const milestone = list[index];
  if (!milestone) return { ok: false, reason: 'unknown_milestone' };
  if (state.fair.claimed.includes(index)) return { ok: false, reason: 'already_claimed' };
  if (state.fair.points < milestone.points) return { ok: false, reason: 'milestone_not_done' };

  const t = effectiveNow(state, now);
  const isFinal = index === list.length - 1;
  const clubGemMult = state.club.active ? content.economy.club.fairGemMultiplier : 1;
  const coins = milestone.coinsPerLevel * state.level;
  const gems = milestone.gems * clubGemMult + (isFinal ? decorFairBonusGems(state, content) : 0);
  let wallet = state.wallet;
  if (coins > 0) wallet = earn(wallet, 'coins', coins, 'fair_milestone', t);
  if (gems > 0) wallet = earn(wallet, 'gems', gems, 'fair_milestone', t);

  return {
    ok: true,
    state: {
      ...state,
      clock: t,
      wallet,
      fair: {
        ...state.fair,
        claimed: [...state.fair.claimed, index],
        ribbons: state.fair.ribbons + (isFinal ? 1 : 0),
      },
    },
    events: [{ type: 'fairMilestoneClaimed', index, coins, gems, ribbon: isFinal }],
  };
}
