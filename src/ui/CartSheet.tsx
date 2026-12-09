import { StyleSheet, View } from 'react-native';

import { content } from '../content';
import { cartDeals, cartFreeGift, cartWaiting, msUntilNextDay } from '../core';
import { shop } from '../purchases';
import { gameStore, useGame } from '../store';
import { report } from './feedback';
import { GoodIcon } from './GoodIcon';
import { Amount, Button, Panel, PillButton, Sheet, Txt } from './kit';
import { strings } from './strings';
import { colors, space } from './theme';
import { closeSheet, openSheet } from './uiStore';
import { useNow } from './useNow';

const timezoneOffsetMin = (at: number) => new Date(at).getTimezoneOffset();

/** Opens the Daily Market Cart sheet. Badges while today's free gift is unclaimed. */
export function CartButton() {
  const waiting = useGame((s) => cartWaiting(s.game));
  return (
    <PillButton
      label={strings.cart.button}
      badge={waiting}
      accessibilityLabel={strings.a11y.cartButton(waiting)}
      onPress={() => openSheet({ kind: 'cart' })}
    />
  );
}

/** Daily Market Cart: one free daily mystery gift + 3 rotating deals (coins, gems, and surplus trade). */
export function CartSheet() {
  const game = useGame((s) => s.game);
  const now = useNow(1000);
  const offset = timezoneOffsetMin(now);
  const free = cartFreeGift(game, content);
  const deals = cartDeals(game, content);

  return (
    <Sheet
      title={strings.cart.title}
      subtitle={strings.cart.newIn(strings.remaining(msUntilNextDay(now, offset)))}
      onClose={closeSheet}
    >
      <Panel style={[styles.row, !game.cart.claimedFree && styles.highlight]}>
        <View style={styles.grow}>
          <Txt variant="label">{strings.cart.freeTitle}</Txt>
          <View style={styles.rewards}>
            {free.coins > 0 && <Amount kind="coins" value={free.coins} size={18} />}
            {free.gems > 0 && <Amount kind="gems" value={free.gems} size={18} />}
          </View>
          {game.club.active && (
            <Txt variant="small" style={styles.goodText}>
              {strings.cart.freeClubNote}
            </Txt>
          )}
        </View>
        {game.cart.claimedFree ? (
          <Txt variant="label" style={styles.goodText}>
            {strings.cart.claimed}
          </Txt>
        ) : (
          <Button
            small
            label={strings.cart.claimFree}
            haptic={false}
            onPress={() => report(gameStore.getState().claimCartFreeGift(), 'success')}
          />
        )}
      </Panel>

      <Txt variant="heading">{strings.cart.dealsHeading}</Txt>
      {deals.map((deal) => {
        const goodName = content.goods[deal.good]?.name ?? deal.good;
        const owned = game.pantry[deal.good] ?? 0;

        if (deal.kind === 'buy_with_coins') {
          const canBuy = !deal.bought && game.wallet.coins >= deal.coins;
          return (
            <Panel key={deal.index} style={styles.row}>
              <GoodIcon good={deal.good} size={40} />
              <View style={styles.grow}>
                <Txt variant="label">{strings.cart.buyGood(deal.qty, goodName)}</Txt>
                <Txt variant="small" soft>
                  {strings.a11y.pantryItem(goodName, owned)}
                </Txt>
              </View>
              {deal.bought ? (
                <Txt variant="label" style={styles.goodText}>
                  {strings.cart.done}
                </Txt>
              ) : (
                <Button
                  small
                  kind={canBuy ? 'primary' : 'secondary'}
                  label={strings.cart.buy}
                  trailing={<Amount kind="coins" value={deal.coins} size={16} textStyle={canBuy ? styles.onDark : undefined} />}
                  disabled={!canBuy}
                  haptic={false}
                  onPress={() => report(gameStore.getState().buyCartDeal(deal.index), 'success')}
                />
              )}
            </Panel>
          );
        }

        if (deal.kind === 'buy_with_gems') {
          const shortGems = game.wallet.gems < deal.gems;
          return (
            <Panel key={deal.index} style={styles.row}>
              <GoodIcon good={deal.good} size={40} />
              <View style={styles.grow}>
                <Txt variant="label">{strings.cart.buyGood(deal.qty, goodName)}</Txt>
                <Txt variant="small" soft>
                  {strings.a11y.pantryItem(goodName, owned)}
                </Txt>
              </View>
              {deal.bought ? (
                <Txt variant="label" style={styles.goodText}>
                  {strings.cart.done}
                </Txt>
              ) : (
                <Button
                  small
                  kind="secondary"
                  label={shortGems && shop.available ? strings.gems.getGems : strings.cart.buy}
                  trailing={!shortGems ? <Amount kind="gems" value={deal.gems} size={16} /> : undefined}
                  disabled={shortGems && !shop.available}
                  haptic={false}
                  onPress={() => {
                    if (shortGems && shop.available) {
                      openSheet({ kind: 'gemShop' });
                      return;
                    }
                    report(gameStore.getState().buyCartDeal(deal.index), 'success');
                  }}
                />
              )}
            </Panel>
          );
        }

        const canTrade = !deal.bought && owned >= deal.qty;
        return (
          <Panel key={deal.index} style={[styles.row, canTrade && styles.highlight]}>
            <GoodIcon good={deal.good} size={40} />
            <View style={styles.grow}>
              <Txt variant="label">{strings.cart.tradeGood(deal.qty, goodName)}</Txt>
              <Txt variant="small" style={{ color: owned >= deal.qty ? colors.good : colors.bad }}>
                {strings.have(owned, deal.qty)}
              </Txt>
            </View>
            {deal.bought ? (
              <Txt variant="label" style={styles.goodText}>
                {strings.cart.done}
              </Txt>
            ) : (
              <Button
                small
                kind={canTrade ? 'primary' : 'secondary'}
                label={strings.cart.trade}
                trailing={
                  <Amount kind="gems" value={deal.gems} prefix="+" size={16} textStyle={canTrade ? styles.onDark : undefined} />
                }
                disabled={!canTrade}
                haptic={false}
                onPress={() => report(gameStore.getState().buyCartDeal(deal.index), 'success')}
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
  highlight: { borderColor: colors.ring, backgroundColor: colors.panel },
  rewards: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  goodText: { color: colors.good },
  onDark: { color: colors.inkOnDark },
});
