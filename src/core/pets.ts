import type { Content } from '../content/schema';
import { effectiveNow } from './clock';
import { chargeRush } from './rush';
import type { ActionResult, GameState, PetId, PetsState } from './types';
import { earn, spend } from './wallet';

export const NO_PETS: PetsState = { owned: [], lastPetAt: {}, totalPets: 0 };

/** True when `petId` is currently living on the street (adopted or Club companion). */
export function isPetActive(state: GameState, content: Content, petId: PetId): boolean {
  const cfg = content.economy.pets.find((p) => p.id === petId);
  if (!cfg) return false;
  if (cfg.clubOnly) return state.club.active;
  return state.pets.owned.includes(petId);
}

/** All pets currently living on the street. */
export function activePets(state: GameState, content: Content): PetId[] {
  return content.economy.pets.filter((p) => isPetActive(state, content, p.id)).map((p) => p.id);
}

/** Remaining ms before `petId` can be petted for another gift, or 0 when ready now. */
export function petCooldownMs(state: GameState, content: Content, petId: PetId, now: number): number {
  const cfg = content.economy.pets.find((p) => p.id === petId);
  if (!cfg) return 0;
  const t = effectiveNow(state, now);
  const last = state.pets.lastPetAt[petId];
  if (last === undefined) return 0;
  return Math.max(0, last + cfg.cooldownSec * 1000 - t);
}

/** Adopts a non-Club street pet for coins once its level is reached. */
export function adoptPet(state: GameState, content: Content, petId: PetId, now: number): ActionResult {
  const cfg = content.economy.pets.find((p) => p.id === petId);
  if (!cfg) return { ok: false, reason: 'unknown_pet' };
  if (cfg.clubOnly) return { ok: false, reason: state.club.active ? 'already_owned' : 'club_not_active' };
  if (state.pets.owned.includes(petId)) return { ok: false, reason: 'already_owned' };
  if (state.level < cfg.minLevel) return { ok: false, reason: 'level_too_low' };

  const t = effectiveNow(state, now);
  const wallet = spend(state.wallet, 'coins', cfg.cost, 'pet_adopt', t);
  if (!wallet) return { ok: false, reason: 'not_enough_coins' };
  return {
    ok: true,
    state: {
      ...state,
      clock: t,
      wallet,
      pets: { ...state.pets, owned: [...state.pets.owned, petId] },
    },
    events: [{ type: 'petAdopted', pet: petId, coins: cfg.cost }],
  };
}

/** Pets a street companion when off cooldown to receive its cozy gift (coins, gems, and/or Rush charge). */
export function petCompanion(state: GameState, content: Content, petId: PetId, now: number): ActionResult {
  const cfg = content.economy.pets.find((p) => p.id === petId);
  if (!cfg) return { ok: false, reason: 'unknown_pet' };
  if (!isPetActive(state, content, petId)) return { ok: false, reason: 'pet_not_owned' };
  const t = effectiveNow(state, now);
  if (petCooldownMs(state, content, petId, t) > 0) return { ok: false, reason: 'pet_on_cooldown' };

  let wallet = state.wallet;
  if (cfg.rewardCoins > 0) wallet = earn(wallet, 'coins', cfg.rewardCoins, 'pet_gift', t);
  if (cfg.rewardGems > 0) wallet = earn(wallet, 'gems', cfg.rewardGems, 'pet_gift', t);

  let next: GameState = {
    ...state,
    clock: t,
    wallet,
    pets: {
      ...state.pets,
      lastPetAt: { ...state.pets.lastPetAt, [petId]: t },
      totalPets: state.pets.totalPets + 1,
    },
  };
  if (cfg.rushCharge > 0) next = chargeRush(next, content, t, cfg.rushCharge, false);

  return {
    ok: true,
    state: next,
    events: [
      {
        type: 'petPetted',
        pet: petId,
        coins: cfg.rewardCoins,
        gems: cfg.rewardGems,
        rushCharge: cfg.rushCharge,
      },
    ],
  };
}
