import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { customerArt } from '../art';
import { content } from '../content';
import { type EncounterChoice, shopForGood, viewEncounter, viewFriendship } from '../core';
import { gameStore, useGame } from '../store';
import { report } from './feedback';
import { GoodIcon } from './GoodIcon';
import { Amount, Button, Panel, Sheet, Txt, Well } from './kit';
import { goToShopForGood } from './navigation';
import { strings } from './strings';
import { colors, radius, space } from './theme';
import { closeSheet } from './uiStore';

type ResolvedSummary = {
  choice: EncounterChoice;
  coins: number;
  gems: number;
  hearts: number;
  rushCharge: number;
  reply: string;
};

/**
 * Daily cozy townsperson mini-story encounter: one warm 2-choice visit per day
 * from a named Market Street neighbour, building friendship and street personality.
 */
export function EncounterSheet() {
  const game = useGame((s) => s.game);
  const view = viewEncounter(game, content);
  const [summary, setSummary] = useState<ResolvedSummary | null>(null);

  if (!view) return null;

  const portrait = customerArt(view.look, 'stand');
  const who = strings.customerName(view.look);
  const bio = strings.customerBio(view.look);
  const goodName = content.goods[view.good]?.name ?? view.good;
  const shopId = shopForGood(content, view.good);
  const shopName = shopId ? content.shops[shopId]?.name : undefined;
  const friend = viewFriendship(game, content, view.look);
  const friendTitle = strings.friendship.titles[friend.level] ?? strings.friendship.titles[0];
  const story = strings.encounter.stories[view.storyId] ?? strings.encounter.stories.clara_oven;

  const pick = (choice: EncounterChoice) => {
    const failed = report(gameStore.getState().resolveEncounter(choice), 'success');
    if (failed !== null) return;
    setSummary({
      choice,
      coins: choice === 'help' ? view.helpCoins : view.cheerCoins,
      gems: choice === 'help' ? view.helpGems : 0,
      hearts: choice === 'help' ? view.helpHearts : view.cheerHearts,
      rushCharge: choice === 'help' ? view.helpRushCharge : 0,
      reply: choice === 'help' ? story.helpReply : story.cheerReply,
    });
  };

  return (
    <Sheet title={who} subtitle={strings.encounter.subtitle} onClose={closeSheet}>
      <View style={styles.hero}>
        {portrait && <Image source={portrait.source} style={styles.portrait} resizeMode="contain" accessible={false} />}
        <View style={styles.heroCopy}>
          <Txt variant="heading">{story.title}</Txt>
          <Txt variant="small" soft>
            {bio}
          </Txt>
          <View style={styles.friendPill}>
            <Txt variant="small" style={styles.friendText}>
              {strings.friendship.level(friend.level, friendTitle)}
            </Txt>
          </View>
        </View>
      </View>

      {summary ? (
        <Panel style={styles.replyCard}>
          <Txt variant="heading">{strings.encounter.doneHeading(who)}</Txt>
          <Txt style={styles.quote}>“{summary.reply}”</Txt>
          <View style={styles.rewardRow}>
            <Amount kind="coins" value={summary.coins} size={18} />
            {summary.gems > 0 && <Amount kind="gems" value={summary.gems} size={18} />}
            <View style={styles.heartChip}>
              <Txt variant="small" style={styles.heartChipText}>
                {strings.encounter.heartsBadge(summary.hearts)}
              </Txt>
            </View>
            {summary.rushCharge > 0 && (
              <View style={styles.rushChip}>
                <Txt variant="small" style={styles.rushChipText}>
                  {strings.encounter.rushBadge(summary.rushCharge)}
                </Txt>
              </View>
            )}
          </View>
          <Txt variant="small" soft>
            {strings.encounter.doneTomorrow}
          </Txt>
          <Button label={strings.ok} onPress={closeSheet} />
        </Panel>
      ) : (
        <>
          <Well style={styles.storyWell}>
            <Txt style={styles.quote}>“{story.body(goodName)}”</Txt>
          </Well>

          <Panel style={[styles.choiceCard, view.canHelp && styles.choiceReady]}>
            <View style={styles.choiceTop}>
              <GoodIcon good={view.good} size={42} />
              <View style={styles.choiceMeta}>
                <Txt variant="label">{strings.encounter.helpTitle(goodName)}</Txt>
                <Txt variant="small" style={{ color: view.canHelp ? colors.good : colors.bad }}>
                  {strings.have(view.ownedQty, 1)}
                </Txt>
                <View style={styles.rewardRow}>
                  <Amount kind="coins" value={view.helpCoins} size={16} />
                  {view.helpGems > 0 && <Amount kind="gems" value={view.helpGems} size={16} />}
                  <View style={styles.heartChip}>
                    <Txt variant="small" style={styles.heartChipText}>
                      {strings.encounter.heartsBadge(view.helpHearts)}
                    </Txt>
                  </View>
                  {view.helpRushCharge > 0 && (
                    <View style={styles.rushChip}>
                      <Txt variant="small" style={styles.rushChipText}>
                        {strings.encounter.rushBadge(view.helpRushCharge)}
                      </Txt>
                    </View>
                  )}
                </View>
              </View>
            </View>
            {view.canHelp ? (
              <Button label={strings.encounter.helpAction(goodName)} haptic={false} onPress={() => pick('help')} />
            ) : shopName ? (
              <Button
                kind="secondary"
                label={strings.encounter.makeAt(shopName)}
                onPress={() => goToShopForGood(view.good)}
              />
            ) : (
              <Button label={strings.encounter.helpAction(goodName)} disabled onPress={() => {}} />
            )}
          </Panel>

          <Panel style={styles.choiceCard}>
            <View style={styles.choiceMeta}>
              <Txt variant="label">{strings.encounter.cheerTitle}</Txt>
              <Txt variant="small" soft>
                {strings.encounter.cheerSubtitle}
              </Txt>
              <View style={styles.rewardRow}>
                <Amount kind="coins" value={view.cheerCoins} size={16} />
                <View style={styles.heartChip}>
                  <Txt variant="small" style={styles.heartChipText}>
                    {strings.encounter.heartsBadge(view.cheerHearts)}
                  </Txt>
                </View>
              </View>
            </View>
            <Button kind="secondary" label={strings.encounter.cheerAction} haptic={false} onPress={() => pick('cheer')} />
          </Panel>
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  portrait: { width: 64, height: 82 },
  heroCopy: { flex: 1, gap: 4 },
  friendPill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.secondary,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.cardEdge,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    marginTop: 2,
  },
  friendText: { color: colors.ink, fontSize: 12 },
  storyWell: { padding: space.md },
  quote: { lineHeight: 22 },
  choiceCard: { gap: space.sm, padding: space.md },
  choiceReady: { borderColor: colors.ring, backgroundColor: colors.panel },
  choiceTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  choiceMeta: { flex: 1, gap: 4 },
  rewardRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm, marginTop: 2 },
  heartChip: {
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
  heartChipText: { color: colors.inkOnDark, fontSize: 12 },
  rushChip: {
    backgroundColor: colors.secondary,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.cardEdge,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
  rushChipText: { color: colors.ink, fontSize: 12 },
  replyCard: { gap: space.md, padding: space.md, borderColor: colors.ring, backgroundColor: colors.panel },
});
