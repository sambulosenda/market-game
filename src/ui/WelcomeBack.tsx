import { StyleSheet, View } from 'react-native';

import { content } from '../content';
import { totalReadyCount } from '../core';
import { gameStore, useGame } from '../store';
import { report } from './feedback';
import { GoodIcon } from './GoodIcon';
import { Button, Popup, Txt } from './kit';
import { strings } from './strings';
import { space } from './theme';
import { useNow } from './useNow';

const close = () => gameStore.getState().dismissWelcomeBack();

/** Lists what finished while the player was away, with one-tap Collect All. */
export function WelcomeBack() {
  const summary = useGame((s) => s.welcomeBack);
  const game = useGame((s) => s.game);
  const now = useNow(1000);
  if (!summary) return null;
  const ready = totalReadyCount(game, content, now);
  return (
    <Popup
      title={strings.welcomeBackTitle}
      onClose={close}
      footer={
        ready > 0 ? (
          <>
            <Button
              label={strings.collectAll(ready)}
              haptic={false}
              onPress={() => {
                report(gameStore.getState().collectAll(), 'success');
                close();
              }}
            />
            <Button kind="secondary" label={strings.ok} onPress={close} />
          </>
        ) : (
          <Button label={strings.ok} onPress={close} />
        )
      }
    >
      <Txt soft style={styles.centre}>
        {strings.welcomeBackBody}
      </Txt>
      {Object.entries(summary.finished).map(([good, n]) => (
        <View key={good} style={styles.row}>
          <GoodIcon good={good} size={32} />
          <Txt variant="label">{strings.goodTimes(content.goods[good]?.name ?? good, n)}</Txt>
        </View>
      ))}
    </Popup>
  );
}

const styles = StyleSheet.create({
  centre: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
