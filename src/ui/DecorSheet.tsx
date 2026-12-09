import { StyleSheet, View } from 'react-native';

import { content, type DecorBonus } from '../content';
import {
  activeSeason,
  affordableDecorCount,
  hasDecoration,
  isPetActive,
  isSeasonAvailable,
  petCooldownMs,
} from '../core';
import { shop } from '../purchases';
import { gameStore, useGame } from '../store';
import { report } from './feedback';
import { Amount, Button, Panel, PillButton, Sheet, Txt } from './kit';
import { strings } from './strings';
import { colors, radius, space } from './theme';
import { closeSheet, openSheet } from './uiStore';
import { useNow } from './useNow';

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

/** Opens the street decorations, seasons & pets sheet. Badges affordable decor or pets ready to pet. */
export function DecorButton() {
  const game = useGame((s) => s.game);
  const now = useNow(5000);
  const affordable = affordableDecorCount(game, content);
  const petsReady = content.economy.pets.filter(
    (p) => isPetActive(game, content, p.id) && petCooldownMs(game, content, p.id, now) === 0,
  ).length;
  const badge = affordable + petsReady;
  return (
    <PillButton
      label={strings.decor.button}
      badge={badge}
      accessibilityLabel={strings.a11y.decorButton(badge)}
      onPress={() => openSheet({ kind: 'decor' })}
    />
  );
}

/** Street seasons, adoptable pets, and permanent street decorations. */
export function DecorSheet() {
  const game = useGame((s) => s.game);
  const now = useNow(1000);
  const currentSeason = activeSeason(game, content);
  const decorList = content.economy.decorations;

  return (
    <Sheet
      title={strings.decor.title}
      subtitle={strings.decor.subtitle(game.decor.length, decorList.length)}
      onClose={closeSheet}
    >
      {/* Street Seasons */}
      <Txt variant="heading">{strings.decor.sectionSeasons}</Txt>
      <Txt variant="small" soft>
        {strings.decor.seasonsHint}
      </Txt>
      <View style={styles.seasonsGrid}>
        {content.economy.seasons.map((s) => {
          const available = isSeasonAvailable(game, content, s.id);
          const selected = currentSeason === s.id;
          const canBuy = !available && game.wallet.coins >= s.coins;
          return (
            <Panel key={s.id} style={[styles.seasonCard, selected && styles.rowOwned]}>
              <Txt variant="label">{s.name}</Txt>
              {!available && s.ribbons > 0 && (
                <Txt variant="small" soft>
                  {strings.decor.seasonRibbonHint(s.ribbons)}
                </Txt>
              )}
              {selected ? (
                <Txt variant="small" style={styles.placed}>
                  {strings.decor.seasonActive}
                </Txt>
              ) : available ? (
                <Button
                  small
                  kind="secondary"
                  label={strings.decor.seasonUse}
                  onPress={() => report(gameStore.getState().selectSeason(s.id), 'success')}
                />
              ) : (
                <Button
                  small
                  kind={canBuy ? 'primary' : 'secondary'}
                  label={strings.decor.buy}
                  trailing={<Amount kind="coins" value={s.coins} size={16} textStyle={canBuy ? styles.onDark : undefined} />}
                  disabled={!canBuy}
                  haptic={false}
                  onPress={() => report(gameStore.getState().unlockSeason(s.id), 'success')}
                />
              )}
            </Panel>
          );
        })}
      </View>

      {/* Cozy Street Pets */}
      <Txt variant="heading">{strings.decor.sectionPets}</Txt>
      <Txt variant="small" soft>
        {strings.decor.petsHint}
      </Txt>
      {content.economy.pets.map((pet) => {
        const active = isPetActive(game, content, pet.id);
        const cooldown = active ? petCooldownMs(game, content, pet.id, now) : 0;
        const locked = !pet.clubOnly && game.level < pet.minLevel;
        const canAdopt = !active && !pet.clubOnly && !locked && game.wallet.coins >= pet.cost;
        return (
          <Panel key={pet.id} style={[styles.row, active && styles.rowOwned]}>
            <View style={styles.grow}>
              <View style={styles.titleRow}>
                <Txt variant="label">{pet.name}</Txt>
                {pet.clubOnly && (
                  <View style={styles.clubPill}>
                    <Txt variant="small" style={styles.pillOnDark}>
                      {strings.pets.clubBadge}
                    </Txt>
                  </View>
                )}
              </View>
              <Txt variant="small" soft>
                {strings.pets.desc[pet.id]}
              </Txt>
              {locked && (
                <Txt variant="small" soft>
                  {strings.decor.unlocksAt(pet.minLevel)}
                </Txt>
              )}
            </View>
            {active ? (
              cooldown === 0 ? (
                <Button
                  small
                  label={strings.pets.petNow}
                  haptic={false}
                  onPress={() => report(gameStore.getState().petCompanion(pet.id), 'success')}
                />
              ) : (
                <Txt variant="small" soft style={styles.tabular}>
                  {strings.pets.readyIn(strings.remaining(cooldown))}
                </Txt>
              )
            ) : pet.clubOnly ? (
              <Button
                small
                kind="secondary"
                label={strings.gemShop.club.title}
                disabled={!shop.available}
                onPress={() => openSheet({ kind: 'gemShop' })}
              />
            ) : (
              <Button
                small
                kind={canAdopt ? 'primary' : 'secondary'}
                label={strings.pets.adopt}
                trailing={
                  <Amount kind="coins" value={pet.cost} size={16} textStyle={canAdopt ? styles.onDark : undefined} />
                }
                disabled={!canAdopt}
                haptic={false}
                onPress={() => report(gameStore.getState().adoptPet(pet.id), 'success')}
              />
            )}
          </Panel>
        );
      })}

      {/* Permanent Street Decorations */}
      <Txt variant="heading">{strings.decor.sectionDecor}</Txt>
      <Txt variant="small" soft>
        {strings.decor.hint}
      </Txt>
      {decorList.map((decor) => {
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
  tabular: { fontVariant: ['tabular-nums'] },
  seasonsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  seasonCard: { width: '48%', flexGrow: 1, gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  rowOwned: { borderColor: colors.ring, backgroundColor: colors.panel },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  clubPill: {
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  pillOnDark: { color: colors.inkOnDark, fontSize: 11, fontWeight: '700' },
  placed: { color: colors.good, fontWeight: '700' },
  onDark: { color: colors.inkOnDark },
});
