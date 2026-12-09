import { content } from '../content';
import { shopForGood } from '../core';
import { scrollToLot } from '../scene/anchors';
import { gameStore } from '../store';
import { haptics } from './haptics';
import { strings } from './strings';
import { openSheet, toast } from './uiStore';

/** Scrolls the street to `shopId` and opens its sheet. */
export function goToShop(shopId: string) {
  const shop = content.shops[shopId];
  if (!shop) return;
  haptics.select();
  scrollToLot(shop.lot);
  openSheet({ kind: 'shop', id: shopId });
}

/** Scrolls the street to `landmarkId` and opens its sheet if unlocked. */
export function goToLandmark(landmarkId: string) {
  const landmark = content.landmarks[landmarkId];
  if (!landmark) return;
  haptics.select();
  scrollToLot(landmark.lot);
  const unlocksAt = content.unlockLevel.landmarks[landmarkId];
  if (gameStore.getState().game.level >= unlocksAt) openSheet({ kind: 'landmark', id: landmarkId });
  else toast(strings.landmarkLocked(landmark.name, unlocksAt));
}

/** Scrolls the street to the shop that produces `goodId` and opens its sheet. */
export function goToShopForGood(goodId: string) {
  const shopId = shopForGood(content, goodId);
  if (!shopId) return;
  goToShop(shopId);
}
