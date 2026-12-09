import { StyleSheet, View } from 'react-native';

import { content } from '../content';
import { shopForGood } from '../core';
import { Bouncy } from './Bouncy';
import { GoodIcon } from './GoodIcon';
import { Txt } from './kit';
import { strings } from './strings';
import { colors, radius } from './theme';

/** A good with how many the player has against how many are needed. Green when there are enough. */
export function GoodNeed({
  good,
  owned,
  needed,
  size = 28,
  onPress,
}: {
  good: string;
  owned: number;
  needed: number;
  size?: number;
  onPress?: () => void;
}) {
  const name = content.goods[good]?.name ?? good;
  const enough = owned >= needed;
  const shopId = shopForGood(content, good);
  const shopName = shopId ? content.shops[shopId]?.name : undefined;
  const label =
    onPress && shopName
      ? `${strings.a11y.need(name, owned, needed)}. ${strings.a11y.goToShopFor(name, shopName)}`
      : strings.a11y.need(name, owned, needed);

  const inner = (
    <>
      <GoodIcon good={good} size={size} />
      <Txt variant="label" style={[styles.count, { color: enough ? colors.good : colors.bad }]}>
        {strings.have(Math.min(owned, 999), needed)}
      </Txt>
      {onPress && !enough && (
        <Txt variant="small" soft>
          ›
        </Txt>
      )}
    </>
  );

  if (onPress) {
    return (
      <Bouncy
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={[styles.chip, !enough && styles.chipAction]}
      >
        {inner}
      </Bouncy>
    );
  }

  return (
    <View style={styles.chip} accessible accessibilityLabel={label}>
      {inner}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.panel,
    borderRadius: radius.sm,
    paddingLeft: 4,
    paddingRight: 8,
    paddingVertical: 2,
  },
  chipAction: {
    borderWidth: 1,
    borderColor: colors.cardEdge,
  },
  count: { fontVariant: ['tabular-nums'] },
});
