import { Image, StyleSheet, View } from 'react-native';
import { useStore } from 'zustand';

import { customerArt } from '../art';
import { findPostcard } from '../core';
import { gameStore, useGame } from '../store';
import { report } from './feedback';
import { Button, Popup, Txt, Well } from './kit';
import { strings } from './strings';
import { space } from './theme';
import { dismissPostcard, uiStore } from './uiStore';

/** Shows milestone townsperson postcards one at a time (after any level-up popup). */
export function PostcardPopup() {
  const levelUpShowing = useStore(uiStore, (s) => s.levelUps.length > 0);
  const id = useStore(uiStore, (s) => s.postcards[0] ?? null);
  const claimed = useGame((s) => (id ? s.game.postcards.claimed.includes(id) : false));
  if (levelUpShowing || !id) return null;

  const def = findPostcard(id);
  const note = strings.postcards.notes[id];
  if (!def || !note) return null;

  const portrait = customerArt(def.look, 'stand');
  const sender = strings.customerName(def.look);
  const gems = claimed ? 0 : def.gems;

  const keep = () => {
    if (!claimed) report(gameStore.getState().claimPostcard(id), 'success');
    dismissPostcard();
  };

  return (
    <Popup
      title={strings.postcards.badge}
      onClose={keep}
      footer={<Button label={strings.postcards.keep(gems)} haptic={false} onPress={keep} />}
    >
      <Well style={styles.card}>
        <View style={styles.senderRow}>
          {portrait && (
            <Image
              source={portrait.source}
              style={[styles.avatar, { width: (56 * portrait.w) / portrait.h }]}
              resizeMode="contain"
              accessible={false}
            />
          )}
          <View style={styles.grow}>
            <Txt variant="heading">{note.title}</Txt>
            <Txt variant="small" soft>
              {strings.postcards.from(sender)}
            </Txt>
          </View>
        </View>
        <Txt style={styles.body}>{note.body}</Txt>
      </Well>
    </Popup>
  );
}

const styles = StyleSheet.create({
  card: { padding: space.md, gap: space.sm },
  senderRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: { height: 56 },
  grow: { flex: 1, gap: 2 },
  body: { lineHeight: 21 },
});
