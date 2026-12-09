import { StyleSheet, View } from 'react-native';

import { content } from '../content';
import { levelProgress, xpForNextLevel } from '../core';
import { useGame } from '../store';
import { Amount, ProgressBar, Sheet, Txt, Well } from './kit';
import { levelUpLines } from './levelUp';
import { strings } from './strings';
import { colors, space } from './theme';
import { closeSheet } from './uiStore';

/** Shows current XP progress, street stats, and what unlocks at the next player level. */
export function LevelPreviewSheet() {
  const game = useGame((s) => s.game);
  const progress = levelProgress(game, content);
  const nextXp = xpForNextLevel(game, content);
  const nextLevel = content.levels[game.level];
  const nextUnlocks = nextLevel
    ? levelUpLines(
        { level: game.level + 1, gems: nextLevel.gems, unlocks: nextLevel.unlocks },
        content,
      )
    : [];

  return (
    <Sheet
      title={strings.levelPreview.title(game.level)}
      subtitle={
        nextXp === null ? strings.levelPreview.maxLevel : strings.levelPreview.xpProgress(game.xp, nextXp)
      }
      onClose={closeSheet}
    >
      <ProgressBar progress={progress} color={colors.accent} height={12} />

      <Well style={styles.box}>
        <Txt variant="small" soft>
          {strings.levelPreview.streetStats(
            game.decor.length,
            content.economy.decorations.length,
            game.fair.ribbons,
          )}
        </Txt>
      </Well>

      {nextLevel && (
        <Well style={styles.box}>
          <View style={styles.head}>
            <Txt variant="heading">{strings.levelPreview.nextUp(game.level + 1)}</Txt>
            {nextLevel.gems > 0 && <Amount kind="gems" value={nextLevel.gems} prefix="+" size={18} />}
          </View>
          {nextUnlocks.length > 0 ? (
            nextUnlocks.map((line) => (
              <Txt key={line.key} variant="label">
                · {line.text}
              </Txt>
            ))
          ) : (
            <Txt soft>{strings.levelUpNothing}</Txt>
          )}
        </Well>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  box: { padding: space.md, gap: space.xs },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
});
