import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { content } from '../content';
import {
  affordableDecorCount,
  canClaimClubGift,
  cartWaiting,
  collectionsWaiting,
  dailyWaiting,
  fairWaiting,
  friendshipRewardsWaiting,
  isPetActive,
  localDay,
  petCooldownMs,
} from '../core';
import { shop } from '../purchases';
import { gameStore, useGame } from '../store';
import { Bouncy } from './Bouncy';
import { Txt } from './kit';
import { strings } from './strings';
import { colors, radius, space, TAP } from './theme';
import { openSheet } from './uiStore';
import { visibleFeatures } from './unlocks';
import { useNow } from './useNow';

const timezoneOffsetMin = (at: number) => new Date(at).getTimezoneOffset();

type NavItem = {
  key: string;
  label: string;
  badge: number;
  accent?: boolean;
  accessibilityLabel: string;
  onPress: () => void;
};

/**
 * Fixed bottom menu bar so every unlocked destination is always one tap away
 * with nothing clipped off-screen or competing with the order cards.
 */
export function BottomNav() {
  const game = useGame((s) => s.game);
  const now = useNow(15_000);
  const offset = timezoneOffsetMin(now);
  const visible = visibleFeatures(game, content);

  // Refresh daily goals at local midnight even if the app stays open across it.
  const newDay = localDay(now, offset) > game.daily.day;
  useEffect(() => {
    if (newDay) gameStore.getState().refreshOrders();
  }, [newDay]);

  const goalsBadge = dailyWaiting(game, now, offset);
  const cartBadge = cartWaiting(game);
  const fairBadge = fairWaiting(game, content);
  const decorBadge =
    affordableDecorCount(game, content) +
    content.economy.pets.filter((p) => isPetActive(game, content, p.id) && petCooldownMs(game, content, p.id, now) === 0)
      .length;
  const unclaimedPostcards = game.postcards.received.filter((id) => !game.postcards.claimed.includes(id)).length;
  const albumBadge =
    collectionsWaiting(game, content) + unclaimedPostcards + friendshipRewardsWaiting(game, content);
  const clubBadge = canClaimClubGift(game, now, offset) ? 1 : 0;

  const items: NavItem[] = [];

  if (visible.goals) {
    items.push({
      key: 'goals',
      label: strings.daily.button,
      badge: goalsBadge,
      accessibilityLabel: strings.a11y.dailyButton(goalsBadge),
      onPress: () => openSheet({ kind: 'daily' }),
    });
  }
  if (visible.cart) {
    items.push({
      key: 'cart',
      label: strings.cart.button,
      badge: cartBadge,
      accessibilityLabel: strings.a11y.cartButton(cartBadge),
      onPress: () => openSheet({ kind: 'cart' }),
    });
  }
  if (visible.fair) {
    items.push({
      key: 'fair',
      label: strings.fair.button,
      badge: fairBadge,
      accessibilityLabel: strings.a11y.fairButton(fairBadge),
      onPress: () => openSheet({ kind: 'fair' }),
    });
  }
  if (visible.decor) {
    items.push({
      key: 'decor',
      label: strings.decor.button,
      badge: decorBadge,
      accessibilityLabel: strings.a11y.decorButton(decorBadge),
      onPress: () => openSheet({ kind: 'decor' }),
    });
  }
  if (visible.album) {
    items.push({
      key: 'album',
      label: strings.album.button,
      badge: albumBadge,
      accessibilityLabel: strings.a11y.albumButton(albumBadge),
      onPress: () => openSheet({ kind: 'album' }),
    });
  }
  if (visible.club && shop.available) {
    items.push({
      key: 'club',
      label: strings.gemShop.button,
      badge: clubBadge,
      accent: true,
      accessibilityLabel: strings.a11y.shopButton(clubBadge),
      onPress: () => openSheet({ kind: 'gemShop' }),
    });
  }

  return (
    <View style={styles.bar} accessibilityRole="tablist" accessibilityLabel={strings.a11y.bottomNav}>
      {items.map((item) => (
        <Bouncy
          key={item.key}
          accessibilityRole="button"
          accessibilityLabel={item.accessibilityLabel}
          onPress={item.onPress}
          style={[styles.tab, item.accent && styles.tabAccent]}
        >
          <Txt variant="small" style={[styles.label, item.accent && styles.labelAccent]} numberOfLines={1}>
            {item.label}
          </Txt>
          {item.badge > 0 && (
            <View style={styles.badge}>
              <Txt variant="small" style={styles.badgeText}>
                {item.badge > 9 ? '9+' : item.badge}
              </Txt>
            </View>
          )}
        </Bouncy>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space.sm + 2,
    paddingTop: space.xs + 2,
    paddingBottom: space.xs + 2,
    backgroundColor: colors.panel,
    borderTopWidth: 2,
    borderColor: colors.panelEdge,
  },
  tab: {
    flex: 1,
    minHeight: TAP,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderBottomWidth: 3,
    borderColor: colors.panelEdge,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  tabAccent: {
    backgroundColor: colors.secondary,
    borderColor: colors.cardEdge,
  },
  label: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '700',
  },
  labelAccent: {
    color: colors.primary,
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -4,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    paddingHorizontal: 4,
    backgroundColor: colors.primary,
    borderWidth: 1.5,
    borderColor: colors.panel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: colors.inkOnDark,
    fontSize: 10,
    fontWeight: '800',
    lineHeight: 12,
    fontVariant: ['tabular-nums'],
  },
});
