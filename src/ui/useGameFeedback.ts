import { useEffect } from 'react';

import { audio, cueForEvents } from '../audio';
import { content } from '../content';
import { onGameEvents } from '../store';
import { haptics } from './haptics';
import { strings } from './strings';
import { closeSheet, queueLevelUp, queuePostcard, toast } from './uiStore';

/** Turns game events into interface news: level-ups queue their pop-up, a new mastery star is announced, a bought shop closes its sheet. */
export function useGameFeedback() {
  useEffect(
    () =>
      onGameEvents((events) => {
        const cue = cueForEvents(events);
        if (cue) audio.play(cue);
        for (const event of events) {
          if (event.type === 'levelUp') {
            queueLevelUp({
              level: event.level,
              gems: event.gems,
              unlocks: event.unlocks,
            });
            haptics.success();
          }
          if (event.type === 'masteryStarEarned') {
            const percent = event.stars * content.economy.mastery.speedPercentPerStar;
            toast(strings.mastery.earned(content.goods[event.good].name, event.stars, percent));
            haptics.success();
          }
          if ((event.type === 'customerTipped' || event.type === 'customerServed') && event.newLook !== undefined) {
            toast(strings.album.newCustomer(strings.customerName(event.newLook)));
          }
          if (event.type === 'decorBought') {
            const decor = content.economy.decorations.find((d) => d.id === event.decor);
            if (decor) toast(strings.decor.placedToast(decor.name));
          }
          if (event.type === 'fairMilestoneClaimed' && event.ribbon) {
            toast(strings.fair.ribbonWon);
            haptics.success();
          }
          if (event.type === 'postcardReceived') {
            queuePostcard(event.postcard);
          }
          if (event.type === 'freshBaked') {
            toast(strings.freshBaked(event.coins));
          }
          if (event.type === 'friendshipLevelUp') {
            toast(strings.friendship.levelUp(strings.customerName(event.look), event.level));
            haptics.success();
          }
          if (event.type === 'cartGiftClaimed') {
            toast(strings.cart.giftOpened(event.coins, event.gems));
            haptics.success();
          }
          if (event.type === 'petAdopted') {
            const pet = content.economy.pets.find((p) => p.id === event.pet);
            if (pet) toast(strings.pets.adopted(pet.name));
            haptics.success();
          }
          if (event.type === 'petPetted') {
            const pet = content.economy.pets.find((p) => p.id === event.pet);
            if (pet) toast(strings.pets.petted(pet.name, event.coins, event.gems, event.rushCharge));
            haptics.success();
          }
          if (event.type === 'rushStarted') {
            const { speedPercent, coinPercent } = content.economy.rush;
            toast(strings.rush.started(speedPercent, coinPercent));
            haptics.success();
          }
          // The new shop appears on the street; show it.
          if (event.type === 'shopBought') closeSheet();
        }
      }),
    [],
  );
}
