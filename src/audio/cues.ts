import type { GameEvent } from '../core';

export type SoundCue =
  | 'pop'
  | 'collect'
  | 'coin'
  | 'fresh'
  | 'pet'
  | 'postcard'
  | 'build'
  | 'rush'
  | 'sparkle'
  | 'fanfare'
  | 'cancel';

/**
 * Priority order when one action emits several events (for example, filling
 * an order that also levels the player up plays the fanfare, not just a coin).
 */
const PRIORITY: Record<SoundCue, number> = {
  cancel: 1,
  pop: 2,
  collect: 3,
  coin: 4,
  fresh: 5,
  pet: 6,
  postcard: 7,
  build: 8,
  rush: 9,
  sparkle: 10,
  fanfare: 11,
};

function cueForEvent(event: GameEvent): SoundCue | null {
  switch (event.type) {
    case 'levelUp':
    case 'masteryStarEarned':
    case 'collectionSetClaimed':
    case 'fairMilestoneClaimed':
    case 'purchaseGranted':
      return 'fanfare';
    case 'friendshipLevelUp':
    case 'friendshipRewardClaimed':
      return 'sparkle';
    case 'rushStarted':
      return 'rush';
    case 'shopBought':
    case 'shopUpgraded':
    case 'pantryUpgraded':
    case 'landmarkStageRestored':
    case 'decorBought':
    case 'seasonUnlocked':
    case 'petAdopted':
    case 'queueSlotBought':
      return 'build';
    case 'postcardClaimed':
      return 'postcard';
    case 'encounterResolved':
      return event.choice === 'help' ? 'sparkle' : 'postcard';
    case 'petPetted':
      return 'pet';
    case 'freshBaked':
      return 'fresh';
    case 'orderFilled':
    case 'customerServed':
    case 'customerTipped':
    case 'goodSold':
    case 'dailyGoalClaimed':
    case 'calendarGiftClaimed':
    case 'clubGiftClaimed':
    case 'cartGiftClaimed':
    case 'cartDealBought':
    case 'orderCooldownSkipped':
    case 'timerSkipped':
      return 'coin';
    case 'seasonSelected':
      return 'pop';
    case 'clubChanged':
      return event.active ? 'fanfare' : null;
    case 'postcardReceived':
      return 'postcard';
    case 'batchCollected':
      return 'collect';
    case 'batchStarted':
      return 'pop';
    case 'batchCancelled':
    case 'orderSkipped':
      return 'cancel';
  }
}

/** Picks the single most fitting sound cue for a batch of game events, or null. */
export function cueForEvents(events: GameEvent[]): SoundCue | null {
  let best: SoundCue | null = null;
  for (const event of events) {
    const cue = cueForEvent(event);
    if (cue && (!best || PRIORITY[cue] > PRIORITY[best])) best = cue;
  }
  return best;
}
