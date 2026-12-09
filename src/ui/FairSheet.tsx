import { StyleSheet, View } from 'react-native';

import { content } from '../content';
import { fairWaiting, viewFair } from '../core';
import { shop } from '../purchases';
import { gameStore, useGame } from '../store';
import { Bouncy } from './Bouncy';
import { report } from './feedback';
import { Amount, Button, Panel, PillButton, ProgressBar, Sheet, Txt, Well } from './kit';
import { goToShop } from './navigation';
import { strings } from './strings';
import { colors, space } from './theme';
import { closeSheet, openSheet } from './uiStore';
import { useNow } from './useNow';

const timezoneOffsetMin = (at: number) => new Date(at).getTimezoneOffset();

function formatDaysLeft(ms: number): string {
  const hours = Math.max(1, Math.ceil(ms / 3_600_000));
  if (hours >= 24) {
    const d = Math.floor(hours / 24);
    const h = hours % 24;
    return h === 0 ? `${d}d` : `${d}d ${h}h`;
  }
  return strings.remaining(ms);
}

/** Opens the weekly Market Fair sheet. A badge counts claimable milestones. */
export function FairButton() {
  const waiting = useGame((s) => fairWaiting(s.game, content));
  return (
    <PillButton
      label={strings.fair.button}
      badge={waiting}
      accessibilityLabel={strings.a11y.fairButton(waiting)}
      onPress={() => openSheet({ kind: 'fair' })}
    />
  );
}

/** The recurring weekly Market Fair: rotating street themes, points, and Fair Ribbons. */
export function FairSheet() {
  const game = useGame((s) => s.game);
  const now = useNow(1000);
  const fair = viewFair(game, content, now, timezoneOffsetMin(now));
  const shopName = content.shops[fair.theme.shop]?.name ?? fair.theme.shop;
  const pts = content.economy.fair.points;

  return (
    <Sheet
      title={fair.theme.name}
      subtitle={`${strings.fair.endsIn(formatDaysLeft(fair.remainingMs))} · ${strings.fair.ribbons(fair.ribbons)}`}
      onClose={closeSheet}
    >
      <Well style={styles.summary}>
        <View style={styles.summaryRow}>
          <View style={styles.grow}>
            <Txt variant="label">{strings.fair.featured(shopName)}</Txt>
            <Txt variant="small" soft>
              {strings.fair.howToEarn(pts.order, pts.specialOrder, pts.craving, pts.themedGood, shopName)}
            </Txt>
          </View>
          <Button small kind="secondary" label={shopName} onPress={() => goToShop(fair.theme.shop)} />
        </View>
        <ProgressBar progress={Math.min(1, fair.points / fair.maxPoints)} color={colors.accent} height={10} />
        <Txt variant="small" soft style={styles.tabular}>
          {strings.fair.points(fair.points, fair.maxPoints)}
        </Txt>
      </Well>

      {game.club.active ? (
        <Well style={styles.clubActive}>
          <Txt variant="small" style={styles.ribbon}>
            {strings.gemShop.club.fairActive}
          </Txt>
        </Well>
      ) : shop.available ? (
        <Bouncy
          accessibilityRole="button"
          onPress={() => openSheet({ kind: 'gemShop' })}
          style={styles.clubUpsell}
        >
          <Txt variant="small" style={styles.clubUpsellText}>
            {strings.gemShop.club.fairUpsell} ›
          </Txt>
        </Bouncy>
      ) : null}

      {fair.milestones.map((m) => (
        <Panel key={m.index} style={[styles.milestone, m.reached && !m.claimed && styles.milestoneReady]}>
          <View style={styles.grow}>
            <Txt variant="label">{strings.fair.milestone(m.points)}</Txt>
            <View style={styles.rewards}>
              {m.coins > 0 && <Amount kind="coins" value={m.coins} size={18} />}
              {m.gems > 0 && <Amount kind="gems" value={m.gems} size={18} />}
              {m.isFinal && (
                <Txt variant="small" style={styles.ribbon}>
                  {strings.fair.ribbonBonus}
                </Txt>
              )}
            </View>
          </View>
          {m.claimed ? (
            <Txt variant="label" style={styles.claimed}>
              {strings.fair.claimed}
            </Txt>
          ) : (
            <Button
              small
              label={strings.fair.claim}
              disabled={!m.reached}
              haptic={false}
              onPress={() => report(gameStore.getState().claimFairMilestone(m.index), 'success')}
            />
          )}
        </Panel>
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, gap: 3 },
  tabular: { fontVariant: ['tabular-nums'] },
  summary: { padding: space.md, gap: space.sm },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  clubActive: { padding: space.sm, alignItems: 'center' },
  clubUpsell: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
  },
  clubUpsellText: { color: colors.inkOnDark, fontWeight: '700' },
  milestone: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  milestoneReady: { borderColor: colors.ring, backgroundColor: colors.panel },
  rewards: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  ribbon: { color: colors.good, fontWeight: '700' },
  claimed: { color: colors.good },
});
