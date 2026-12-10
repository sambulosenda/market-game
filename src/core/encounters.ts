import type { Content } from '../content/schema';
import { effectiveNow } from './clock';
import { meetCustomer } from './collections';
import { localDay } from './daily';
import { addFriendship } from './friendship';
import { orderableGoods } from './orders';
import { chargeRush } from './rush';
import type { ActionResult, EncounterChoice, EncounterState, GameEvent, GameState } from './types';
import { earn } from './wallet';

export const NO_ENCOUNTER: EncounterState = {
  day: -1,
  storyIndex: 0,
  good: '',
  resolved: null,
};

export type DailyStoryDef = {
  id: string;
  /** Townsperson look (`1..8`) visiting for this story. */
  look: number;
};

/** Eight handcrafted daily mini-stories, one per named Market Street neighbour. */
export const DAILY_STORIES: DailyStoryDef[] = [
  { id: 'clara_oven', look: 1 },
  { id: 'arthur_teapot', look: 2 },
  { id: 'mei_recipe', look: 3 },
  { id: 'barnaby_picnic', look: 4 },
  { id: 'nora_sunset', look: 5 },
  { id: 'theo_train', look: 6 },
  { id: 'poppy_choir', look: 7 },
  { id: 'gideon_apprentice', look: 8 },
];

export type EncounterView = {
  day: number;
  storyId: string;
  look: number;
  good: string;
  ownedQty: number;
  canHelp: boolean;
  helpCoins: number;
  helpHearts: number;
  helpGems: number;
  helpRushCharge: number;
  cheerCoins: number;
  cheerHearts: number;
  resolved: EncounterChoice | null;
};

/** Refreshes the daily townsperson mini-story when a new local day begins (from minLevel up). */
export function refreshEncounter(
  state: GameState,
  content: Content,
  now: number,
  timezoneOffsetMin: number,
): GameState {
  if (state.level < content.economy.encounter.minLevel) return state;
  const day = localDay(effectiveNow(state, now), timezoneOffsetMin);
  if (state.encounter.day === day && state.encounter.good !== '' && content.goods[state.encounter.good]) {
    return state;
  }
  const goods = orderableGoods(state, content);
  const pool = goods.length > 0 ? goods : Object.keys(content.goods).sort();
  if (pool.length === 0) return state;
  const storyIndex = ((day % DAILY_STORIES.length) + DAILY_STORIES.length) % DAILY_STORIES.length;
  const goodIndex = (((day * 5 + storyIndex * 3) % pool.length) + pool.length) % pool.length;
  return {
    ...state,
    encounter: {
      day,
      storyIndex,
      good: pool[goodIndex],
      resolved: null,
    },
  };
}

/** True while today's daily townsperson story is waiting to be answered. */
export function encounterReady(state: GameState, content: Content): boolean {
  return (
    state.level >= content.economy.encounter.minLevel &&
    state.encounter.day >= 0 &&
    state.encounter.good !== '' &&
    !!content.goods[state.encounter.good] &&
    state.encounter.resolved === null
  );
}

/** Read-only summary of today's story encounter for the UI, or null if not yet unlocked/initialized. */
export function viewEncounter(state: GameState, content: Content): EncounterView | null {
  if (state.level < content.economy.encounter.minLevel) return null;
  if (state.encounter.day < 0 || !content.goods[state.encounter.good]) return null;
  const story = DAILY_STORIES[state.encounter.storyIndex % DAILY_STORIES.length] ?? DAILY_STORIES[0];
  const looks = Math.max(1, content.economy.collections.customerLooks);
  const look = 1 + ((story.look - 1) % looks);
  const good = content.goods[state.encounter.good];
  const cfg = content.economy.encounter;
  const ownedQty = state.pantry[good.id] ?? 0;
  return {
    day: state.encounter.day,
    storyId: story.id,
    look,
    good: good.id,
    ownedQty,
    canHelp: ownedQty >= 1,
    helpCoins: Math.max(10, Math.round(good.value * cfg.helpCoinMultiplier)),
    helpHearts: cfg.helpHearts,
    helpGems: cfg.helpGems,
    helpRushCharge: cfg.helpRushCharge,
    cheerCoins: Math.max(10, cfg.cheerCoinsPerLevel * state.level),
    cheerHearts: cfg.cheerHearts,
    resolved: state.encounter.resolved,
  };
}

/**
 * Resolves today's daily townsperson encounter with one of two choices:
 * - `'help'`: shares 1× requested good from pantry for generous coins, gems, hearts, and Rush charge.
 * - `'cheer'`: free warm encouragement for cozy coins and Friendship hearts.
 */
export function resolveEncounter(
  state: GameState,
  content: Content,
  choice: EncounterChoice,
  now: number,
): ActionResult {
  const view = viewEncounter(state, content);
  if (!view) return { ok: false, reason: 'encounter_unavailable' };
  if (view.resolved !== null) return { ok: false, reason: 'encounter_already_done' };

  const t = effectiveNow(state, now);
  let pantry = state.pantry;
  if (choice === 'help') {
    const owned = state.pantry[view.good] ?? 0;
    if (owned < 1) return { ok: false, reason: 'missing_goods' };
    pantry = { ...state.pantry };
    if (owned === 1) delete pantry[view.good];
    else pantry[view.good] = owned - 1;
  }

  const coins = choice === 'help' ? view.helpCoins : view.cheerCoins;
  const gems = choice === 'help' ? view.helpGems : 0;
  const hearts = choice === 'help' ? view.helpHearts : view.cheerHearts;

  let wallet = coins > 0 ? earn(state.wallet, 'coins', coins, 'encounter', t) : state.wallet;
  if (gems > 0) wallet = earn(wallet, 'gems', gems, 'encounter', t);

  let next: GameState = meetCustomer(
    {
      ...state,
      clock: t,
      pantry,
      wallet,
      encounter: {
        ...state.encounter,
        resolved: choice,
      },
    },
    content,
    view.look,
  );

  if (choice === 'help' && view.helpRushCharge > 0) {
    next = chargeRush(next, content, t, view.helpRushCharge, false);
  }

  const friend = addFriendship(next, content, view.look, hearts);
  next = friend.state;

  const events: GameEvent[] = [
    {
      type: 'encounterResolved',
      storyId: view.storyId,
      look: view.look,
      choice,
      coins,
      gems,
      hearts,
    },
  ];
  if (friend.event) events.push(friend.event);

  return { ok: true, state: next, events };
}
