import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';

import { customerArt } from '../art';
import { content } from '../content';
import {
  canFillOrder,
  currentForecast,
  encounterReady,
  type GameState,
  type Order,
  orderCoins,
  pantrySpace,
  shopForGood,
  viewEncounter,
  viewRush,
  viewShop,
} from '../core';
import { shop } from '../purchases';
import { gameStore, useGame } from '../store';
import { Bouncy } from './Bouncy';
import { report } from './feedback';
import { setRewardOrigin } from './fx/RewardFx';
import { GoodIcon } from './GoodIcon';
import { Amount, Button, Panel, ProgressBar, Txt } from './kit';
import { GearIcon } from './kit/GearIcon';
import { goToShopForGood } from './navigation';
import { strings } from './strings';
import { colors, radius, space, TAP } from './theme';
import { targetIds, tutorialDone } from './tutorial/steps';
import { Target } from './tutorial/targets';
import { openSheet, toast } from './uiStore';
import { visibleFeatures } from './unlocks';
import { useNow } from './useNow';

/** Pick a single helpful one-line tip for new players so they never wonder what to tap next. */
function nextStepHint(game: GameState, now: number): string | null {
  if (!tutorialDone(game, content)) {
    const starter = Object.values(content.shops).find((s) => s.startsOwned && game.shops[s.id]);
    const second = Object.values(content.shops)
      .filter((s) => !s.startsOwned)
      .sort((a, b) => content.unlockLevel.shops[a.id] - content.unlockLevel.shops[b.id])[0];
    if (!starter || !second) return null;

    const canBuySecond =
      game.level >= content.unlockLevel.shops[second.id] && game.wallet.coins >= second.levels[0].cost;
    if (canBuySecond) return strings.guide.buySecond(second.name);

    const hasFillable = game.orders.slots.some((slot) => 'order' in slot && canFillOrder(game, slot.order));
    if (hasFillable) return strings.guide.fill;

    const view = viewShop(game, content, starter.id, now);
    if (view.readyCount > 0 && pantrySpace(game, content) > 0) {
      return strings.guide.collect(starter.name);
    }
    if (view.batches.length < view.queueSize) {
      return strings.guide.bake(starter.name);
    }
    return strings.guide.waiting;
  }

  // Once the 2nd shop is open, gently introduce tapping neighbours if they haven't tried it yet.
  if (game.album.customers.length === 0) {
    return strings.guide.meetNeighbours;
  }
  return null;
}

/** The order board: slim header, progressive status strips, and every open order (fillable & special first). */
export function OrderBoard() {
  const game = useGame((s) => s.game);
  const slots = game.orders.slots;
  const now = useNow(1000);
  const visible = visibleFeatures(game, content);

  // Refresh when any timed special order expires.
  const hasExpiredSpecial = slots.some((s) => 'order' in s && !!s.order.special && s.order.special.expiresAt <= now);
  useEffect(() => {
    if (hasExpiredSpecial) gameStore.getState().refreshOrders();
  }, [hasExpiredSpecial, now]);

  // Sort visually: fillable orders first, then special orders, then normal orders, then waiting slots.
  const ordered = useMemo(() => {
    const rank = (slot: (typeof slots)[number]) => {
      if (!('order' in slot)) return 3;
      if (canFillOrder(game, slot.order)) return 0;
      if (slot.order.special) return 1;
      return 2;
    };
    return slots
      .map((slot, index) => ({ slot, index }))
      .sort((a, b) => rank(a.slot) - rank(b.slot) || a.index - b.index);
  }, [slots, game]);

  const guide = nextStepHint(game, now);

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.list}>
      <View style={styles.head}>
        <Txt variant="heading" accessibilityRole="header">
          {strings.orders}
        </Txt>
        <View style={styles.grow} />
        <Bouncy
          accessibilityRole="button"
          accessibilityLabel={strings.a11y.settingsButton}
          onPress={() => openSheet({ kind: 'settings' })}
          style={styles.gear}
          hitSlop={6}
        >
          <GearIcon size={22} />
        </Bouncy>
      </View>

      {guide && (
        <View style={styles.guide}>
          <Txt variant="small" style={styles.guideText}>
            {guide}
          </Txt>
        </View>
      )}

      {visible.forecast && <ForecastStrip now={now} />}
      {visible.rush && <RushBar now={now} />}
      {encounterReady(game, content) && <EncounterBanner />}

      {ordered.map(({ slot, index }) =>
        'order' in slot ? (
          <OrderCard key={`o${slot.order.id}`} order={slot.order} now={now} />
        ) : (
          <WaitingSlot key={`w${index}`} slotIndex={index} refillAt={slot.refillAt} />
        ),
      )}
      <Txt variant="small" soft style={styles.hint}>
        {strings.ordersHint}
      </Txt>
    </ScrollView>
  );
}

/** Live compact invitation when today's visiting neighbour has a mini-story to share. */
function EncounterBanner() {
  const game = useGame((s) => s.game);
  const view = viewEncounter(game, content);
  if (!view || view.resolved !== null) return null;
  const portrait = customerArt(view.look, 'stand');
  const who = strings.customerName(view.look);
  return (
    <Bouncy
      accessibilityRole="button"
      accessibilityLabel={strings.encounter.banner(who)}
      onPress={() => openSheet({ kind: 'encounter' })}
      style={styles.encounter}
    >
      {portrait && <Image source={portrait.source} style={styles.encounterAvatar} resizeMode="contain" accessible={false} />}
      <Txt variant="small" style={styles.encounterText} numberOfLines={1}>
        {strings.encounter.banner(who)}
      </Txt>
      <View style={styles.encounterPill}>
        <Txt variant="small" style={styles.pillOnDark}>
          {strings.encounter.visit}
        </Txt>
      </View>
    </Bouncy>
  );
}

/** Compact single-line 2-hour Market Forecast surge pill. Tap for full details. */
function ForecastStrip({ now }: { now: number }) {
  const f = currentForecast(content, now);
  const cfg = content.economy.forecast;
  const info =
    f.kind === 'sweet_tooth'
      ? {
          title: strings.forecast.sweet_tooth.title,
          short: strings.forecast.sweet_tooth.short(cfg.cravingBonusPercent),
          desc: strings.forecast.sweet_tooth.desc(cfg.cravingBonusPercent),
        }
      : f.kind === 'busy_cobblestones'
        ? {
            title: strings.forecast.busy_cobblestones.title,
            short: strings.forecast.busy_cobblestones.short(cfg.tipMultiplier, cfg.extraFriendshipHearts),
            desc: strings.forecast.busy_cobblestones.desc(cfg.tipMultiplier, cfg.extraFriendshipHearts),
          }
        : f.kind === 'fair_festival'
          ? {
              title: strings.forecast.fair_festival.title,
              short: strings.forecast.fair_festival.short(cfg.extraFairPoints),
              desc: strings.forecast.fair_festival.desc(cfg.extraFairPoints),
            }
          : {
              title: strings.forecast.rush_hour.title,
              short: strings.forecast.rush_hour.short(cfg.rushExtraSpeedPercent, cfg.rushExtraCoinPercent),
              desc: strings.forecast.rush_hour.desc(cfg.rushExtraSpeedPercent, cfg.rushExtraCoinPercent),
            };
  const timeLeft = strings.remaining(f.remainingMs);
  return (
    <Bouncy
      accessibilityRole="button"
      accessibilityLabel={strings.a11y.forecastBanner(info.title, info.desc, timeLeft)}
      onPress={() => toast(`${info.title}: ${info.desc}`)}
      style={styles.forecast}
    >
      <Txt variant="small" style={styles.forecastTitle} numberOfLines={1}>
        {info.title}
      </Txt>
      <Txt variant="small" soft style={styles.forecastShort} numberOfLines={1}>
        · {info.short}
      </Txt>
      <Txt variant="small" soft style={styles.tabular}>
        {timeLeft}
      </Txt>
    </Bouncy>
  );
}

/** Order streak & Market Rush meter: charge by filling orders, trigger when ready for speed + coin boost. */
function RushBar({ now }: { now: number }) {
  const game = useGame((s) => s.game);
  const rush = viewRush(game, content, now);

  if (rush.active) {
    return (
      <View style={[styles.rushBox, styles.rushActive]}>
        <View style={styles.rushTop}>
          <Txt variant="label" style={styles.onDark}>
            {strings.rush.active(strings.remaining(rush.remainingMs))}
          </Txt>
          {rush.streak >= 2 && (
            <View style={styles.streakBadgeActive}>
              <Txt variant="small" style={styles.streakTextDark}>
                {strings.rush.streak(rush.streak)}
              </Txt>
            </View>
          )}
        </View>
        <Txt variant="small" style={styles.onDarkSoft}>
          {strings.rush.hint(rush.speedPercent, rush.coinPercent)}
        </Txt>
      </View>
    );
  }

  if (rush.ready) {
    return (
      <Bouncy
        accessibilityRole="button"
        accessibilityLabel={strings.a11y.rushActivate}
        haptic={false}
        onPress={() => report(gameStore.getState().activateRush(), 'success')}
        style={[styles.rushBox, styles.rushReady]}
      >
        <View style={styles.rushTop}>
          <Txt variant="label" style={styles.onDark}>
            {strings.rush.start}
          </Txt>
          {rush.streak >= 2 && (
            <View style={styles.streakBadgeActive}>
              <Txt variant="small" style={styles.streakTextDark}>
                {strings.rush.streak(rush.streak)}
              </Txt>
            </View>
          )}
        </View>
        <Txt variant="small" style={styles.onDarkSoft}>
          {strings.rush.hint(rush.speedPercent, rush.coinPercent)}
        </Txt>
      </Bouncy>
    );
  }

  const instantCost = content.economy.gems.instantRushGems;
  const triggerInstantRush = () => {
    if (game.wallet.gems < instantCost && shop.available) {
      openSheet({ kind: 'gemShop' });
      return;
    }
    report(gameStore.getState().instantRush(), 'success');
  };

  return (
    <View style={styles.rushBox}>
      <View style={styles.rushTop}>
        <Txt variant="small" style={styles.rushTitle}>
          {strings.rush.title}
        </Txt>
        {rush.streak >= 2 && (
          <View style={styles.streakBadge}>
            <Txt variant="small" style={styles.streakText}>
              {strings.rush.streak(rush.streak)}
            </Txt>
          </View>
        )}
        <View style={styles.grow} />
        <Txt variant="small" soft style={styles.tabular}>
          {strings.rush.charge(rush.charge, rush.chargeNeeded)}
        </Txt>
        <Bouncy
          accessibilityRole="button"
          accessibilityLabel={`${strings.gems.instantRush}, ${strings.a11y.amount.gems(instantCost)}`}
          onPress={triggerInstantRush}
          style={styles.rushGemPill}
        >
          <Txt variant="small" style={styles.rushGemText}>
            {strings.gems.instantRush}
          </Txt>
          <Amount kind="gems" value={instantCost} size={14} textStyle={styles.rushGemText} />
        </Bouncy>
      </View>
      <ProgressBar progress={rush.charge / rush.chargeNeeded} color={colors.accent} height={6} />
    </View>
  );
}

function OrderCard({ order, now }: { order: Order; now: number }) {
  const game = useGame((s) => s.game);
  const card = useRef<React.ComponentRef<typeof View>>(null);
  const [confirmSkip, setConfirmSkip] = useState(false);
  const canFill = canFillOrder(game, order);
  const coins = orderCoins(game, content, order, now);
  const special = order.special && order.special.expiresAt > now ? order.special : null;
  const vipLook = 1 + (order.id % content.economy.collections.customerLooks);
  const vipPortrait = special ? customerArt(vipLook, 'stand') : undefined;
  const vipName = strings.customerName(vipLook);

  // Reset inline skip confirmation after 3 seconds so an idle tap stays safe.
  useEffect(() => {
    if (!confirmSkip) return;
    const timer = setTimeout(() => setConfirmSkip(false), 3000);
    return () => clearTimeout(timer);
  }, [confirmSkip]);

  const fill = () => {
    const run = () => report(gameStore.getState().fillOrder(order.id), 'success');
    const node = card.current;
    if (!node) return void run();
    // The reward bursts from the middle of this card.
    node.measureInWindow((x, y, w, h) => {
      setRewardOrigin({ x: x + w / 2, y: y + h / 2 });
      run();
    });
  };

  const onPressSkip = () => {
    if (!confirmSkip) {
      setConfirmSkip(true);
      return;
    }
    setConfirmSkip(false);
    report(gameStore.getState().skipOrder(order.id));
  };

  return (
    <View ref={card} collapsable={false}>
      <Panel style={[styles.card, canFill && styles.cardReady, special && !canFill && styles.cardSpecial]}>
        {(special || canFill) && (
          <View style={styles.cardHeader}>
            {special && (
              <View style={styles.specialPill}>
                {vipPortrait && (
                  <Image
                    source={vipPortrait.source}
                    style={styles.vipAvatar}
                    resizeMode="contain"
                    accessible={false}
                  />
                )}
                <Txt variant="small" style={styles.pillOnDark}>
                  {strings.specialOrderBy(vipName)} · {strings.remaining(special.expiresAt - now)}
                </Txt>
              </View>
            )}
            {canFill && (
              <View style={styles.readyPill}>
                <Txt variant="small" style={styles.pillOnDark}>
                  {strings.orderReady}
                </Txt>
              </View>
            )}
          </View>
        )}
        <View style={styles.cardBody}>
          <View style={styles.items}>
            {order.items.map((item) => {
              const owned = game.pantry[item.good] ?? 0;
              const name = content.goods[item.good]?.name ?? item.good;
              const shopId = shopForGood(content, item.good);
              const shopName = shopId ? content.shops[shopId]?.name : undefined;
              const missing = owned < item.qty;
              return (
                <Bouncy
                  key={item.good}
                  style={styles.item}
                  accessibilityRole="button"
                  accessibilityLabel={
                    shopName
                      ? `${strings.a11y.orderItem(name, item.qty, owned)}. ${strings.a11y.goToShopFor(name, shopName)}`
                      : strings.a11y.orderItem(name, item.qty, owned)
                  }
                  onPress={() => goToShopForGood(item.good)}
                >
                  <GoodIcon good={item.good} size={34} />
                  <View style={styles.itemText}>
                    <Txt variant="label" numberOfLines={1}>
                      {name}
                    </Txt>
                    <View style={styles.itemMeta}>
                      <Txt
                        variant="small"
                        style={[styles.tabular, { color: missing ? colors.bad : colors.good }]}
                      >
                        {strings.have(Math.min(owned, 999), item.qty)}
                      </Txt>
                      {missing && shopName && (
                        <Txt variant="small" style={styles.shopLink} numberOfLines={1}>
                          · {shopName} ›
                        </Txt>
                      )}
                    </View>
                  </View>
                </Bouncy>
              );
            })}
          </View>
          <View style={styles.side}>
            <View style={styles.reward}>
              <Amount kind="coins" value={coins} size={17} />
              <Amount kind="xp" value={order.xp} size={17} />
              {special && special.gems > 0 && <Amount kind="gems" value={special.gems} size={17} />}
            </View>
            <View style={styles.actions}>
              <Bouncy
                accessibilityRole="button"
                accessibilityLabel={confirmSkip ? strings.a11y.skipOrderConfirm : strings.a11y.skipOrder}
                onPress={onPressSkip}
                style={[styles.skipButton, confirmSkip && styles.skipConfirm]}
                hitSlop={4}
              >
                <Txt variant="small" style={[styles.skipText, confirmSkip && styles.skipConfirmText]}>
                  {confirmSkip ? strings.skipConfirm : strings.skip}
                </Txt>
              </Bouncy>
              <Target id={targetIds.fill(order.id)}>
                <Button
                  small
                  label={strings.fill}
                  accessibilityLabel={strings.a11y.fillOrder(coins, order.xp)}
                  disabled={!canFill}
                  haptic={false}
                  onPress={fill}
                />
              </Target>
            </View>
          </View>
        </View>
      </Panel>
    </View>
  );
}

/** A slot left empty by a skipped order, counting down to the next one (with optional 1-gem instant refresh). */
function WaitingSlot({ slotIndex, refillAt }: { slotIndex: number; refillAt: number }) {
  const gems = useGame((s) => s.game.wallet.gems);
  const now = useNow(1000);
  const due = now >= refillAt;
  const skipCost = content.economy.gems.skipOrderCooldownGems;
  useEffect(() => {
    if (due) gameStore.getState().refreshOrders();
  }, [due, now]);
  const skipNow = () => {
    if (gems < skipCost && shop.available) {
      openSheet({ kind: 'gemShop' });
      return;
    }
    report(gameStore.getState().skipOrderCooldown(slotIndex), 'success');
  };
  return (
    <View style={styles.waiting}>
      <Txt soft style={styles.grow}>
        {strings.nextOrderIn(strings.remaining(refillAt - now))}
      </Txt>
      <Button
        small
        kind="secondary"
        label={strings.gems.refreshOrder}
        trailing={<Amount kind="gems" value={skipCost} size={16} />}
        haptic={false}
        onPress={skipNow}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.page },
  list: { paddingHorizontal: space.md, paddingTop: space.xs + 2, paddingBottom: space.lg, gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  grow: { flex: 1 },
  gear: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.well,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guide: {
    backgroundColor: colors.secondary,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.cardEdge,
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 2,
  },
  guideText: { color: colors.ink, fontWeight: '600' },
  card: { padding: space.sm + 2, gap: space.xs },
  cardReady: { borderColor: colors.ring, backgroundColor: colors.panel },
  cardSpecial: { borderColor: colors.primary },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  specialPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
  vipAvatar: { width: 16, height: 18 },
  readyPill: {
    backgroundColor: colors.good,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
  pillOnDark: { color: colors.inkOnDark, fontSize: 11, fontWeight: '700' },
  cardBody: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  items: { flex: 1, gap: space.xs + 2 },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  itemText: { flex: 1 },
  itemMeta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  shopLink: { color: colors.primary, fontWeight: '600' },
  tabular: { fontVariant: ['tabular-nums'] },
  side: { alignItems: 'flex-end', gap: space.xs + 2 },
  reward: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: space.sm },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 },
  skipButton: {
    minHeight: TAP,
    paddingHorizontal: space.sm + 2,
    borderRadius: radius.pill,
    backgroundColor: colors.well,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipConfirm: {
    backgroundColor: colors.panel,
    borderWidth: 1.5,
    borderColor: colors.bad,
  },
  skipText: { color: colors.inkSoft, fontWeight: '600' },
  skipConfirmText: { color: colors.bad, fontWeight: '700' },
  rushBox: {
    backgroundColor: colors.panel,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.panelEdge,
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 2,
    gap: space.xs,
  },
  forecast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.secondary,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.cardEdge,
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 1,
  },
  forecastTitle: { fontWeight: '700', color: colors.ink },
  forecastShort: { flex: 1 },
  encounter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.panel,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.cardEdge,
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 1,
  },
  encounterAvatar: { width: 22, height: 28 },
  encounterText: { flex: 1, color: colors.ink, fontWeight: '700' },
  encounterPill: {
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm + 2,
    paddingVertical: 3,
  },
  rushReady: {
    backgroundColor: colors.primary,
    borderColor: colors.primaryEdge,
    borderBottomWidth: 3,
  },
  rushActive: {
    backgroundColor: colors.good,
    borderColor: colors.good,
  },
  rushTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  rushTitle: { fontWeight: '700', color: colors.ink },
  onDark: { color: colors.inkOnDark },
  onDarkSoft: { color: colors.inkOnDark, opacity: 0.92 },
  streakBadge: {
    backgroundColor: colors.secondary,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 1,
    borderWidth: 1,
    borderColor: colors.cardEdge,
  },
  streakText: { color: colors.ink, fontSize: 11, fontWeight: '700' },
  streakBadgeActive: {
    backgroundColor: colors.panel,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 1,
  },
  streakTextDark: { color: colors.ink, fontSize: 11, fontWeight: '700' },
  rushGemPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.secondary,
    borderWidth: 1,
    borderColor: colors.cardEdge,
  },
  rushGemText: { fontSize: 12, fontWeight: '700', color: colors.ink },
  waiting: {
    minHeight: 58,
    flexDirection: 'row',
    borderRadius: radius.md,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.panelEdge,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 2,
  },
  hint: { textAlign: 'center', marginTop: space.xs },
});
