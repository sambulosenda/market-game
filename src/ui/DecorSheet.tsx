import { StyleSheet, View } from 'react-native';

import { content, type DecorBonus } from '../content';
import { affordableDecorCount, hasDecoration } from '../core';
import { gameStore, useGame } from '../store';
import { report } from './feedback';
import { Amount, Button, Panel, PillButton, Sheet, Txt } from './kit';
import { strings } from './strings';
import { colors, space } from './theme';
import { closeSheet, openSheet } from './uiStore';

function decorBonusText(bonus: DecorBonus): string {
  switch (bonus.type) {
    case 'tip_coins':
      return strings.decor.bonus.tip_coins(bonus.percent);
    case 'craving_coins':
      return strings.decor.bonus.craving_coins(bonus.percent);
    case 'rush_duration':
      return strings.decor.bonus.rush_duration(bonus.percent);
    case 'rush_coins':
      return strings.decor.bonus.rush_coins(bonus.percent);
    case 'rush_speed':
      return strings.decor.bonus.rush_speed(bonus.percent);
    case 'fair_gems':
      return strings.decor.bonus.fair_gems(bonus.gems);
  }
}

/** Opens the street decorations sheet. A badge counts unlocked decorations the player can buy now. */
export function DecorButton() {
  const affordable = useGame((s) => affordableDecorCount(s.game, content));
  return (
    <PillButton
      label={strings.decor.button}
      badge={affordable}
      accessibilityLabel={strings.a11y.decorButton(affordable)}
      onPress={() => openSheet({ kind: 'decor' })}
    />
  );
}

/** Street decorations: permanent visual upgrades and active-play bonuses bought with coins. */
export function DecorSheet() {
  const game = useGame((s) => s.game);
  const list = content.economy.decorations;
  return (
    <Sheet
      title={strings.decor.title}
      subtitle={strings.decor.subtitle(game.decor.length, list.length)}
      onClose={closeSheet}
    >
      <Txt variant="small" soft>
        {strings.decor.hint}
      </Txt>
      {list.map((decor) => {
        const owned = hasDecoration(game, decor.id);
        const locked = game.level < decor.minLevel;
        const canBuy = !owned && !locked && game.wallet.coins >= decor.cost;
        return (
          <Panel key={decor.id} style={[styles.row, owned && styles.rowOwned]}>
            <View style={styles.grow}>
              <Txt variant="label">{decor.name}</Txt>
              <Txt variant="small" soft>
                {decorBonusText(decor.bonus)}
              </Txt>
              {locked && (
                <Txt variant="small" soft>
                  {strings.decor.unlocksAt(decor.minLevel)}
                </Txt>
              )}
            </View>
            {owned ? (
              <Txt variant="label" style={styles.placed}>
                {strings.decor.placed}
              </Txt>
            ) : (
              <Button
                small
                kind={canBuy ? 'primary' : 'secondary'}
                label={strings.decor.buy}
                accessibilityLabel={`${strings.decor.buy} ${decor.name}, ${strings.a11y.cost(decor.cost)}`}
                trailing={
                  <Amount kind="coins" value={decor.cost} size={18} textStyle={canBuy ? styles.onDark : undefined} />
                }
                disabled={!canBuy}
                haptic={false}
                onPress={() => report(gameStore.getState().buyDecoration(decor.id), 'success')}
              />
            )}
          </Panel>
        );
      })}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  rowOwned: { borderColor: colors.ring, backgroundColor: colors.panel },
  placed: { color: colors.good },
  onDark: { color: colors.inkOnDark },
});
