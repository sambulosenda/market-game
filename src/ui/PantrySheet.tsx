import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { content } from '../content';
import { demandMap, isGoldenGood, pantryCapacity, pantryCount, sellGoodPrice } from '../core';
import { gameStore, useGame } from '../store';
import { Bouncy } from './Bouncy';
import { report } from './feedback';
import { GoodIcon } from './GoodIcon';
import { Amount, Button, ProgressBar, Sheet, Txt, Well } from './kit';
import { strings } from './strings';
import { colors, radius, space } from './theme';
import { closeSheet, toast } from './uiStore';

/** Everything the player owns, how full the pantry is, surplus selling, and its upgrade. */
export function PantrySheet() {
  const game = useGame((s) => s.game);
  const [selected, setSelected] = useState<string | null>(null);
  const count = pantryCount(game);
  const capacity = pantryCapacity(game, content);
  const next = content.economy.pantry.levels[game.pantryLevel];
  // In the order goods are listed in the content, so the grid does not jump around.
  const goods = Object.keys(content.goods).filter((g) => (game.pantry[g] ?? 0) > 0);
  const demand = useMemo(() => demandMap(game, content), [game]);

  const activeGood = selected && (game.pantry[selected] ?? 0) > 0 ? selected : null;
  const activeName = activeGood ? content.goods[activeGood].name : '';
  const activePrice = activeGood ? sellGoodPrice(content, activeGood) : 0;
  const activeDemand = activeGood ? demand[activeGood] : undefined;

  return (
    <Sheet title={strings.pantry} subtitle={strings.pantryCount(count, capacity)} onClose={closeSheet}>
      <ProgressBar progress={count / capacity} color={count >= capacity ? colors.bad : colors.ring} height={10} />
      {count >= capacity && (
        <Txt variant="small" style={{ color: colors.bad }}>
          {strings.pantryFull}
        </Txt>
      )}

      {goods.length === 0 ? (
        <Txt soft>{strings.pantryEmpty}</Txt>
      ) : (
        <>
          <Txt variant="small" soft>
            {strings.pantrySellHint}
          </Txt>
          <View style={styles.grid}>
            {goods.map((good) => {
              const name = content.goods[good].name;
              const isSelected = activeGood === good;
              const wanted = (demand[good]?.total ?? 0) > 0;
              const golden = isGoldenGood(game, content, good);
              return (
                <Bouncy
                  key={good}
                  style={[styles.cell, golden && styles.cellGolden, isSelected && styles.cellSelected]}
                  accessibilityRole="button"
                  accessibilityLabel={strings.a11y.pantryItem(name, game.pantry[good])}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => setSelected(isSelected ? null : good)}
                >
                  {wanted && <View style={styles.wantedDot} />}
                  <GoodIcon good={good} size={44} />
                  <Txt variant="label" style={styles.tabular}>
                    {game.pantry[good]}
                  </Txt>
                  <Txt variant="small" soft numberOfLines={1}>
                    {name}
                  </Txt>
                </Bouncy>
              );
            })}
          </View>
        </>
      )}

      {activeGood && (
        <Well style={styles.sellBar}>
          <GoodIcon good={activeGood} size={36} />
          <View style={styles.upgradeText}>
            <Txt variant="label">
              {activeName} ({game.pantry[activeGood]})
            </Txt>
            {activeDemand && activeDemand.total > 0 && (
              <Txt variant="small" style={styles.warn}>
                {strings.pantryNeededWarning(activeDemand.total)}
              </Txt>
            )}
          </View>
          <Button
            small
            kind="secondary"
            label={strings.sellOne(activePrice)}
            trailing={<Amount kind="coins" value={activePrice} size={16} />}
            haptic={false}
            onPress={() => {
              const failed = report(gameStore.getState().sellGood(activeGood, 1), 'success');
              if (failed === null) toast(strings.soldGood(activeName, activePrice));
            }}
          />
        </Well>
      )}

      <Well style={styles.upgrade}>
        {next ? (
          <>
            <View style={styles.upgradeText}>
              <Txt variant="label">{strings.pantryUpgradeGain(next.capacity)}</Txt>
            </View>
            <Button
              small
              kind="secondary"
              label={strings.upgrade}
              accessibilityLabel={`${strings.upgrade}, ${strings.a11y.cost(next.cost)}`}
              trailing={<Amount kind="coins" value={next.cost} size={18} />}
              disabled={game.wallet.coins < next.cost}
              haptic={false}
              onPress={() => report(gameStore.getState().upgradePantry(), 'success')}
            />
          </>
        ) : (
          <Txt soft>{strings.pantryMaxLevel}</Txt>
        )}
      </Well>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  tabular: { fontVariant: ['tabular-nums'] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  cell: {
    width: '23%',
    flexGrow: 1,
    maxWidth: '32%',
    alignItems: 'center',
    paddingVertical: space.sm,
    paddingHorizontal: 2,
    borderRadius: radius.sm,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.panelEdge,
  },
  cellSelected: {
    borderColor: colors.primary,
    borderWidth: 2.5,
    backgroundColor: colors.panel,
  },
  cellGolden: {
    borderColor: colors.accent,
    borderWidth: 2,
  },
  wantedDot: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.good,
  },
  sellBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
  },
  warn: { color: colors.bad },
  upgrade: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
  },
  upgradeText: { flex: 1, gap: 2 },
});
