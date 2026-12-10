import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { analytics } from '../analytics';
import { content } from '../content';
import { notifier } from '../notify';
import { shop } from '../purchases';
import { scrollToLot } from '../scene/anchors';
import { deleteAllData, gameStore, settingsStore, useGame, useSettings } from '../store';
import { devDistrict2Preset, devFinishAllBaking, devFullShowcasePreset, devGrantCurrency } from '../store/devPresets';
import type { SettingKey } from '../store/settings';
import { haptics } from './haptics';
import { Button, Popup, Sheet, ToggleRow, Txt, Well } from './kit';
import { strings } from './strings';
import { colors, space } from './theme';
import { closeSheet, toast } from './uiStore';

/** The pages the store listings point to as well. */
const SITE = 'https://sambulosenda.github.io/market-game';
const links = [
  { label: strings.settings.privacy, url: `${SITE}/privacy/` },
  { label: strings.settings.terms, url: `${SITE}/terms/` },
  { label: strings.settings.support, url: `${SITE}/support/` },
];

const toggles: SettingKey[] = ['music', 'sound', 'haptics', 'notifications', 'reduceMotion'];

/** The settings: each switch applies at once and is saved. Deleting data asks first. */
export function SettingsSheet() {
  const settings = useSettings((s) => s);
  const clubActive = useGame((s) => s.game.club.active);
  const [confirming, setConfirming] = useState(false);
  // Read on each render: deleting the data replaces it.
  const playerId = analytics.playerId();

  const change = (key: SettingKey, value: boolean) => {
    settingsStore.getState().set(key, value);
    // After the change, so turning haptics on is felt and turning them off is not.
    haptics.light();
    // The system asks the player once. If the answer is no, the switch goes back off.
    if (key === 'notifications' && value) {
      void notifier.requestPermission().then((allowed) => {
        if (allowed) return;
        settingsStore.getState().set('notifications', false);
        toast(strings.notifications.blocked);
      });
    }
  };

  return (
    <>
      <Sheet title={strings.settings.title} onClose={closeSheet}>
        <Well style={styles.group}>
          {toggles.map((key) => (
            <ToggleRow
              key={key}
              label={strings.settings[key]}
              hint={strings.settings.hints[key]}
              value={settings[key]}
              onChange={(value) => change(key, value)}
            />
          ))}
        </Well>
        {shop.available && (
          <Button
            small
            kind="secondary"
            label={strings.gemShop.restore}
            onPress={() =>
              void shop
                .restore()
                .then((restored) =>
                  toast(
                    restored === null
                      ? strings.gemShop.restoreFailed
                      : restored.length > 0
                        ? strings.gemShop.restored
                        : strings.gemShop.nothingToRestore,
                  ),
                )
            }
          />
        )}
        <View style={styles.links}>
          {links.map((link) => (
            <Button
              key={link.url}
              small
              kind="secondary"
              style={styles.link}
              label={link.label}
              accessibilityRole="link"
              onPress={() => void Linking.openURL(link.url).catch(() => toast(strings.settings.linkFailed))}
            />
          ))}
        </View>
        {__DEV__ && (
          <View style={styles.dev}>
            <Txt variant="heading">{strings.settings.devTitle}</Txt>
            <Txt variant="small" soft>
              {strings.settings.devHint}
            </Txt>
            <Button
              small
              label={strings.settings.devDistrict2}
              onPress={() => {
                gameStore.getState().applyDevState((_, now) => devDistrict2Preset(content, now));
                closeSheet();
                scrollToLot(content.shops.chocolatier?.lot ?? 8);
                toast(strings.settings.devApplied(strings.settings.devDistrict2));
              }}
            />
            <Button
              small
              label={strings.settings.devShowcase}
              onPress={() => {
                gameStore.getState().applyDevState((_, now) => devFullShowcasePreset(content, now));
                closeSheet();
                scrollToLot(content.shops.chocolatier?.lot ?? 8);
                toast(strings.settings.devApplied(strings.settings.devShowcase));
              }}
            />
            <View style={styles.links}>
              <Button
                small
                kind="secondary"
                style={styles.link}
                label={strings.settings.devFinishBaking}
                onPress={() => {
                  gameStore.getState().applyDevState((s, now) => devFinishAllBaking(s, now));
                  toast(strings.settings.devApplied(strings.settings.devFinishBaking));
                }}
              />
              <Button
                small
                kind="secondary"
                style={styles.link}
                label={strings.settings.devCurrency}
                onPress={() => {
                  gameStore.getState().applyDevState((s) => devGrantCurrency(s, 50_000, 200));
                  toast(strings.settings.devApplied(strings.settings.devCurrency));
                }}
              />
            </View>
            <Button
              small
              kind="secondary"
              label={clubActive ? strings.settings.devClubOff : strings.settings.devClubOn}
              onPress={() => {
                gameStore.getState().setClubActive(!clubActive);
                toast(strings.settings.devApplied(clubActive ? strings.settings.devClubOff : strings.settings.devClubOn));
              }}
            />
          </View>
        )}
        <View style={styles.danger}>
          <Txt variant="small" soft>
            {strings.settings.deleteHint}
          </Txt>
          <Button kind="secondary" label={strings.settings.deleteData} onPress={() => setConfirming(true)} />
          {playerId && (
            // Selectable, so a long press copies it into an email to support.
            <Txt variant="small" soft selectable>
              {strings.settings.playerId(playerId)}
            </Txt>
          )}
        </View>
      </Sheet>
      {confirming && (
        <Popup
          title={strings.settings.deleteTitle}
          onClose={() => setConfirming(false)}
          footer={
            <>
              <Button label={strings.settings.deleteKeep} onPress={() => setConfirming(false)} />
              <Button
                kind="secondary"
                label={strings.settings.deleteConfirm}
                haptic={false}
                onPress={() => {
                  deleteAllData();
                  // The new game reports under a new anonymous id.
                  analytics.reset();
                  haptics.warning();
                  setConfirming(false);
                  closeSheet();
                }}
              />
            </>
          }
        >
          <Txt style={styles.centre}>{strings.settings.deleteBody}</Txt>
        </Popup>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  group: { paddingHorizontal: space.md, paddingVertical: space.xs },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  link: { flexGrow: 1 },
  dev: { gap: space.sm, borderTopWidth: 1, borderColor: colors.panelEdge, paddingTop: space.md },
  danger: { gap: space.sm, borderTopWidth: 1, borderColor: colors.panelEdge, paddingTop: space.md },
  centre: { textAlign: 'center' },
});
