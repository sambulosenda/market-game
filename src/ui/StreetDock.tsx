import { ScrollView, StyleSheet, View } from 'react-native';

import { content } from '../content';
import {
  canAffordShop,
  canRestoreLandmark,
  canUpgradeShop,
  landmarkStage,
  totalReadyCount,
  viewShop,
} from '../core';
import { gameStore, useGame } from '../store';
import { Bouncy } from './Bouncy';
import { report } from './feedback';
import { Txt } from './kit';
import { lotContent } from './lotActions';
import { goToLandmark, goToShop } from './navigation';
import { strings } from './strings';
import { colors, radius, space } from './theme';
import { useNow } from './useNow';

/**
 * Compact street quick-jump bar right below the canvas:
 * - Shows a one-tap "Collect all" button whenever any shop has ready goods.
 * - Lists every unlocked shop and landmark in street order with live badges
 *   (ready count, affordable buy/upgrade/restore arrow, or idle dot).
 */
export function StreetDock() {
  const game = useGame((s) => s.game);
  const now = useNow(1000);
  const totalReady = totalReadyCount(game, content, now);

  const lots = Array.from({ length: content.street.lotCount }, (_, lot) => {
    const here = lotContent(lot);
    if (!here) return null;
    if (here.kind === 'shop') {
      const shop = content.shops[here.id];
      const owned = !!game.shops[here.id];
      const unlocked = game.level >= content.unlockLevel.shops[here.id];
      if (!owned && !unlocked) return null;
      const view = owned ? viewShop(game, content, here.id, now) : null;
      const ready = view?.readyCount ?? 0;
      const idle = owned && (view?.batches.length ?? 0) === 0;
      const actionable = owned ? canUpgradeShop(game, content, here.id) : canAffordShop(game, content, here.id);
      const a11y = owned
        ? strings.a11y.shopLot(shop.name, ready)
        : strings.a11y.shopForSale(shop.name, shop.levels[0].cost);
      return {
        key: `s:${here.id}`,
        name: shop.name,
        ready,
        actionable,
        idle,
        owned,
        a11y,
        onPress: () => goToShop(here.id),
      };
    }
    const landmark = content.landmarks[here.id];
    if (game.level < content.unlockLevel.landmarks[here.id]) return null;
    const done = landmarkStage(game, here.id);
    const total = landmark.stages.length;
    const actionable = canRestoreLandmark(game, content, here.id);
    return {
      key: `l:${here.id}`,
      name: landmark.name,
      ready: 0,
      actionable,
      idle: false,
      owned: done >= total,
      a11y: strings.a11y.landmark(landmark.name, done, total),
      onPress: () => goToLandmark(here.id),
    };
  }).filter((item): item is NonNullable<typeof item> => item !== null);

  // Skip the dock on Level 1 when there is only one visible lot and nothing ready to bulk-collect.
  if (totalReady === 0 && lots.length <= 1) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.scroll}
      contentContainerStyle={styles.row}
      accessibilityRole="menu"
      accessibilityLabel={strings.a11y.streetDock}
    >
      {totalReady > 0 && (
        <Bouncy
          accessibilityRole="button"
          accessibilityLabel={strings.a11y.collectAllButton(totalReady)}
          haptic={false}
          onPress={() => report(gameStore.getState().collectAll(), 'success')}
          style={[styles.chip, styles.collectAll]}
        >
          <Txt variant="small" style={styles.onDark}>
            {strings.collectAll(totalReady)}
          </Txt>
        </Bouncy>
      )}
      {lots.map((item) => (
        <Bouncy
          key={item.key}
          accessibilityRole="button"
          accessibilityLabel={item.a11y}
          onPress={item.onPress}
          style={[
            styles.chip,
            item.ready > 0 && styles.chipReady,
            item.actionable && item.ready === 0 && styles.chipAction,
          ]}
        >
          {item.idle && !item.actionable && <View style={styles.idleDot} />}
          <Txt variant="small" style={styles.label}>
            {item.name}
          </Txt>
          {item.ready > 0 && (
            <View style={styles.badge}>
              <Txt variant="small" style={styles.badgeText}>
                {item.ready}
              </Txt>
            </View>
          )}
          {item.actionable && (
            <View style={[styles.badge, styles.actionBadge]}>
              <Txt variant="small" style={styles.badgeText}>
                ↑
              </Txt>
            </View>
          )}
        </Bouncy>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 0,
    backgroundColor: colors.panel,
    borderTopWidth: 1.5,
    borderBottomWidth: 2,
    borderColor: colors.panelEdge,
  },
  row: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 2,
    gap: space.sm,
    alignItems: 'center',
  },
  chip: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: space.md - 2,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.panelEdge,
  },
  collectAll: {
    backgroundColor: colors.primary,
    borderColor: colors.primaryEdge,
  },
  chipReady: {
    borderColor: colors.ring,
    backgroundColor: colors.panel,
  },
  chipAction: {
    borderColor: colors.cardEdge,
  },
  label: { color: colors.ink, fontWeight: '700' },
  onDark: { color: colors.inkOnDark, fontWeight: '700' },
  idleDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.accent,
  },
  badge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBadge: {
    backgroundColor: colors.good,
  },
  badgeText: {
    color: colors.inkOnDark,
    fontSize: 11,
    fontWeight: '800',
    lineHeight: 13,
  },
});
