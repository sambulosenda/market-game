import { Image, StyleSheet, View } from 'react-native';

import { customerArt } from '../art';
import { content } from '../content';
import {
  type CollectionSetView,
  collectionsWaiting,
  friendshipRewardsWaiting,
  POSTCARDS,
  viewCollections,
  viewFriendship,
} from '../core';
import { gameStore, useGame } from '../store';
import { report } from './feedback';
import { GoodIcon } from './GoodIcon';
import { Amount, Button, Panel, PillButton, ProgressBar, Sheet, Txt } from './kit';
import { strings } from './strings';
import { colors, radius, space } from './theme';
import { closeSheet, openSheet } from './uiStore';

/** Opens the album. A badge counts finished sets, unclaimed postcards, and friendship rewards waiting. */
export function AlbumButton() {
  const waiting = useGame((s) => {
    const unclaimedPostcards = s.game.postcards.received.filter((id) => !s.game.postcards.claimed.includes(id)).length;
    return collectionsWaiting(s.game, content) + unclaimedPostcards + friendshipRewardsWaiting(s.game, content);
  });
  return (
    <PillButton
      label={strings.album.button}
      badge={waiting}
      accessibilityLabel={strings.a11y.albumButton(waiting)}
      onPress={() => openSheet({ kind: 'album' })}
    />
  );
}

/** The album: every good by shop and every customer, with what has been found and each set's reward. */
export function AlbumSheet() {
  const game = useGame((s) => s.game);
  const sets = viewCollections(game, content);
  const found = sets.reduce((n, s) => n + s.found, 0);
  const total = sets.reduce((n, s) => n + s.items.length, 0);
  return (
    <Sheet title={strings.album.title} subtitle={strings.album.found(found, total)} onClose={closeSheet}>
      <Txt variant="small" soft>
        {strings.album.hint}
      </Txt>
      {sets.map((set) => (
        <SetPanel key={set.id} set={set} />
      ))}
      <PostcardsPanel />
    </Sheet>
  );
}

function PostcardsPanel() {
  const game = useGame((s) => s.game);
  const received = POSTCARDS.filter((p) => game.postcards.received.includes(p.id));
  return (
    <Panel style={styles.set}>
      <View style={styles.head}>
        <View style={styles.grow}>
          <Txt variant="label" accessibilityRole="header">
            {strings.postcards.sectionTitle}
          </Txt>
          <Txt variant="small" soft style={styles.tabular}>
            {strings.have(received.length, POSTCARDS.length)}
          </Txt>
        </View>
      </View>
      {received.length === 0 ? (
        <Txt variant="small" soft>
          {strings.postcards.locked}
        </Txt>
      ) : (
        <View style={styles.postcardsList}>
          {received.map((p) => {
            const note = strings.postcards.notes[p.id];
            const portrait = customerArt(p.look, 'stand');
            const sender = strings.customerName(p.look);
            const claimed = game.postcards.claimed.includes(p.id);
            return (
              <View key={p.id} style={styles.postcardRow}>
                {portrait && (
                  <Image
                    source={portrait.source}
                    style={[styles.postcardAvatar, { width: (44 * portrait.w) / portrait.h }]}
                    resizeMode="contain"
                    accessible={false}
                  />
                )}
                <View style={styles.grow}>
                  <Txt variant="label">{note?.title ?? p.id}</Txt>
                  <Txt variant="small" soft>
                    {strings.postcards.from(sender)}
                  </Txt>
                  {note && <Txt variant="small">{note.body}</Txt>}
                </View>
                {!claimed && p.gems > 0 && (
                  <Button
                    small
                    label={strings.postcards.claim}
                    trailing={<Amount kind="gems" value={p.gems} size={16} textStyle={styles.onDark} />}
                    haptic={false}
                    onPress={() => report(gameStore.getState().claimPostcard(p.id), 'success')}
                  />
                )}
              </View>
            );
          })}
        </View>
      )}
    </Panel>
  );
}

function SetPanel({ set }: { set: CollectionSetView }) {
  const name = set.shop ? content.shops[set.shop].name : strings.album.customers;
  return (
    <Panel style={styles.set}>
      <View style={styles.head}>
        <View style={styles.grow}>
          <Txt variant="label" accessibilityRole="header">
            {name}
          </Txt>
          <Txt variant="small" soft style={styles.tabular}>
            {strings.have(set.found, set.items.length)}
          </Txt>
        </View>
        {set.claimed ? (
          <Txt variant="label" style={styles.claimed}>
            {strings.album.claimed}
          </Txt>
        ) : (
          <Button
            small
            label={strings.album.claim}
            accessibilityLabel={`${strings.album.claim}, ${strings.a11y.amount.gems(set.gems)}`}
            trailing={
              <Amount kind="gems" value={set.gems} size={18} textStyle={set.complete ? styles.onDark : undefined} />
            }
            disabled={!set.complete}
            haptic={false}
            onPress={() => report(gameStore.getState().claimCollectionSet(set.id), 'success')}
          />
        )}
      </View>
      <View style={styles.grid}>
        {set.items.map((item) =>
          set.kind === 'goods' ? (
            <View
              key={item.id}
              style={styles.item}
              accessible
              accessibilityLabel={strings.a11y.albumItem(content.goods[item.id].name, item.found)}
            >
              <GoodIcon good={item.id} size={40} style={item.found ? undefined : styles.missing} />
              <Txt variant="small" soft={!item.found} numberOfLines={2} style={styles.centre}>
                {item.found ? content.goods[item.id].name : strings.album.unknown}
              </Txt>
            </View>
          ) : (
            <Customer key={item.id} look={Number(item.id)} found={item.found} />
          ),
        )}
      </View>
    </Panel>
  );
}

const CUSTOMER_HEIGHT = 64;

function Customer({ look, found }: { look: number; found: boolean }) {
  const game = useGame((s) => s.game);
  const art = customerArt(look, 'stand');
  const name = strings.customerName(look);
  const bio = strings.customerBio(look);
  const friend = viewFriendship(game, content, look);
  const title = strings.friendship.titles[friend.level] ?? strings.friendship.titles[0];

  return (
    <View
      style={styles.customerItem}
      accessible
      accessibilityLabel={strings.a11y.albumItem(found ? `${name}. ${bio}` : strings.album.customer(look), found)}
    >
      {art && (
        <Image
          source={art.source}
          style={[{ height: CUSTOMER_HEIGHT, width: (CUSTOMER_HEIGHT * art.w) / art.h }, !found && styles.missing]}
          resizeMode="contain"
          accessible={false}
        />
      )}
      <Txt variant="label" soft={!found} numberOfLines={1} style={styles.centre}>
        {found ? name : strings.album.unknown}
      </Txt>
      {found && (
        <>
          <Txt variant="small" style={styles.friendLevel}>
            {strings.friendship.level(friend.level, title)}
          </Txt>
          {friend.nextAt !== null ? (
            <View style={styles.heartBar}>
              <ProgressBar progress={Math.min(1, friend.hearts / friend.nextAt)} color={colors.primary} height={5} />
              <Txt variant="small" soft style={[styles.centre, styles.tabular]}>
                {strings.friendship.hearts(friend.hearts, friend.nextAt)}
              </Txt>
            </View>
          ) : (
            <Txt variant="small" style={styles.bestieText}>
              {strings.friendship.maxed}
            </Txt>
          )}
          {friend.bestie && (
            <Txt variant="small" style={styles.bestieText}>
              {strings.friendship.bestiePerk(content.economy.friendship.bestieTipBonusPercent)}
            </Txt>
          )}
          {friend.unclaimedGems > 0 && (
            <Button
              small
              label={strings.friendship.claim}
              trailing={<Amount kind="gems" value={friend.unclaimedGems} size={15} textStyle={styles.onDark} />}
              haptic={false}
              onPress={() => report(gameStore.getState().claimFriendshipReward(look), 'success')}
            />
          )}
          <Txt variant="small" soft numberOfLines={2} style={styles.centre}>
            {bio}
          </Txt>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  centre: { textAlign: 'center' },
  tabular: { fontVariant: ['tabular-nums'] },
  onDark: { color: colors.inkOnDark },
  claimed: { color: colors.good },
  set: { gap: space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md },
  item: { width: '25%', alignItems: 'center', gap: 2, paddingHorizontal: 2, borderRadius: radius.sm },
  customerItem: { width: '50%', alignItems: 'center', gap: 4, paddingHorizontal: space.xs, borderRadius: radius.sm },
  friendLevel: { color: colors.ink, fontWeight: '700', fontSize: 12 },
  heartBar: { width: '88%', gap: 2 },
  bestieText: { color: colors.good, fontWeight: '700', fontSize: 11 },
  postcardsList: { gap: space.md },
  postcardRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  postcardAvatar: { height: 44 },
  // Not found yet: a dark shape, so there is something to look forward to.
  missing: { tintColor: colors.disabledEdge, opacity: 0.7 },
});
