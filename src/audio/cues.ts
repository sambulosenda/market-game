import type { GameEvent } from '../core';

export type SoundCue = 'pop' | 'collect' | 'coin' | 'build' | 'rush' | 'fanfare' | 'cancel';

/**
 * Priority order when one action emits several events (for example, filling
 * an order that also levels the player up plays the fanfare, not just a coin).
 */
const PRIORITY: Record<SoundCue, number> = {
  cancel: 1,
  pop: 2,
  collect: 3,
  coin: 4,
  build: 5,
  rush: 6,
  fanfare: 7,
};

function cueForEvent(event: GameEvent): SoundCue | null {
  switch (event.type) {
    case 'levelUp':
    case 'masteryStarEarned':
    case 'collectionSetClaimed':
    case 'fairMilestoneClaimed':
    case 'postcardClaimed':
    case 'friendshipLevelUp':
    case 'friendshipRewardClaimed':
    case 'purchaseGranted':
      return 'fanfare';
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
    case 'orderFilled':
    case 'customerServed':
    case 'customerTipped':
    case 'goodSold':
    case 'dailyGoalClaimed':
    case 'calendarGiftClaimed':
    case 'clubGiftClaimed':
    case 'cartGiftClaimed':
    case 'cartDealBought':
    case 'freshBaked':
    case 'petPetted':
    case 'orderCooldownSkipped':
    case 'timerSkipped':
      return 'coin';
    case 'seasonSelected':
      return 'pop';
    case 'clubChanged':
      return event.active ? 'fanfare' : null;
    case 'encounterResolved':
      return event.choice === 'help' ? 'fanfare' : 'coin';
    case 'postcardReceived':
      return null;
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
