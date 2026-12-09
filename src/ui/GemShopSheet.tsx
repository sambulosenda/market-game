import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { content } from '../content';
import { canBuyProduct, canClaimClubGift, findProduct } from '../core';
import { shop } from '../purchases';
import type { Listing } from '../purchases/shop';
import { gameStore, useGame } from '../store';
import { report } from './feedback';
import { haptics } from './haptics';
import { Amount, Button, Panel, PillButton, Sheet, Txt, Well } from './kit';
import { strings } from './strings';
import { colors, radius, space } from './theme';
import { closeSheet, openSheet, toast } from './uiStore';
import { useNow } from './useNow';

const SITE = 'https://sambulosenda.github.io/market-game';
const timezoneOffsetMin = (at: number) => new Date(at).getTimezoneOffset();

/** Opens the Market Shop & Club sheet. Badges when a Club member's daily gem gift is ready. */
export function ShopPillButton() {
  const game = useGame((s) => s.game);
  const now = useNow(60_000);
  if (!shop.available) return null;
  const giftReady = canClaimClubGift(game, now, timezoneOffsetMin(now)) ? 1 : 0;
  return (
    <PillButton
      label={strings.gemShop.button}
      badge={giftReady}
      accessibilityLabel={strings.a11y.shopButton(giftReady)}
      onPress={() => openSheet({ kind: 'gemShop' })}
    />
  );
}

/** The Market Shop: Market Club subscription paywall, one-time bundles, gem packs, and restore. */
export function GemShopSheet() {
  const game = useGame((s) => s.game);
  const now = useNow(60_000);
  // undefined while loading; null if the store could not be reached.
  const [listings, setListings] = useState<Listing[] | null | undefined>(undefined);
  const [buying, setBuying] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void shop.load().then((found) => {
      if (live) setListings(found);
    });
    return () => {
      live = false;
    };
  }, []);

  const buy = async (id: string) => {
    setBuying(id);
    const result = await shop.buy(id);
    setBuying(null);
    if (result === 'bought') {
      haptics.success();
      const isSub = findProduct(content, id)?.kind === 'subscription';
      toast(isSub ? strings.gemShop.club.joined : strings.gemShop.thanks);
    } else if (result === 'failed') {
      haptics.warning();
      toast(strings.gemShop.failed);
    }
  };

  const restore = async () => {
    const restored = await shop.restore();
    toast(
      restored === null
        ? strings.gemShop.restoreFailed
        : restored.length > 0
          ? strings.gemShop.restored
          : strings.gemShop.nothingToRestore,
    );
  };

  const clubCfg = content.economy.club;
  const clubPerks = strings.gemShop.club.perks(
    clubCfg.extraQueueSlots,
    clubCfg.dailyGems,
    clubCfg.fairGemMultiplier,
    clubCfg.fairPointBonusPercent,
  );
  const clubGiftReady = canClaimClubGift(game, now, timezoneOffsetMin(now));

  const subListings = (listings ?? []).filter((l) => findProduct(content, l.id)?.kind === 'subscription');
  const bundleListings = (listings ?? []).filter((l) => findProduct(content, l.id)?.kind === 'bundle');
  const packListings = (listings ?? []).filter((l) => findProduct(content, l.id)?.kind === 'pack');

  return (
    <Sheet title={strings.gemShop.title} subtitle={strings.gemShop.subtitle} onClose={closeSheet}>
      {/* Market Club hero card */}
      <Panel style={[styles.clubCard, game.club.active && styles.clubCardActive]}>
        <View style={styles.clubHead}>
          <Txt variant="heading">{game.club.active ? strings.gemShop.club.activeTitle : strings.gemShop.club.title}</Txt>
          {!game.club.active && (
            <View style={styles.badgePill}>
              <Txt variant="small" style={styles.pillOnDark}>
                {strings.gemShop.badges.annual}
              </Txt>
            </View>
          )}
        </View>
        <Txt variant="small" soft>
          {strings.gemShop.club.tagline}
        </Txt>
        <View style={styles.perks}>
          {clubPerks.map((perk) => (
            <Txt key={perk} variant="small">
              ✓ {perk}
            </Txt>
          ))}
        </View>
        {game.club.active ? (
          <Button
            label={
              clubGiftReady
                ? strings.gemShop.club.claimDaily(clubCfg.dailyGems)
                : strings.gemShop.club.claimedToday
            }
            disabled={!clubGiftReady}
            haptic={false}
            onPress={() => report(gameStore.getState().claimClubGift(), 'success')}
          />
        ) : subListings.length > 0 ? (
          <View style={styles.subRow}>
            {subListings.map((listing) => {
              const product = findProduct(content, listing.id);
              const isAnnual = product?.period === 'annual';
              const label = isAnnual ? strings.gemShop.club.annual : strings.gemShop.club.monthly;
              return (
                <Button
                  key={listing.id}
                  small
                  kind={isAnnual ? 'primary' : 'secondary'}
                  style={styles.subBtn}
                  label={`${label} · ${listing.price}`}
                  disabled={buying !== null}
                  haptic={false}
                  onPress={() => void buy(listing.id)}
                />
              );
            })}
          </View>
        ) : null}
      </Panel>

      {listings === undefined && <Txt soft>{strings.gemShop.loading}</Txt>}
      {(listings === null || listings?.length === 0) && <Txt soft>{strings.gemShop.unreachable}</Txt>}

      {bundleListings.length > 0 && (
        <>
          <Txt variant="heading">{strings.gemShop.sectionBundles}</Txt>
          {bundleListings.map((listing) => (
            <ProductRow key={listing.id} listing={listing} buying={buying} onBuy={buy} />
          ))}
        </>
      )}

      {packListings.length > 0 && (
        <>
          <Txt variant="heading">{strings.gemShop.sectionPacks}</Txt>
          {packListings.map((listing) => (
            <ProductRow key={listing.id} listing={listing} buying={buying} onBuy={buy} />
          ))}
        </>
      )}

      <Well style={styles.footerWell}>
        <Txt variant="small" soft>
          {strings.gemShop.note}
        </Txt>
        <Txt variant="small" soft>
          {strings.gemShop.club.legal}
        </Txt>
        <View style={styles.footerActions}>
          <Button small kind="secondary" label={strings.gemShop.restore} onPress={() => void restore()} />
          <Button
            small
            kind="secondary"
            label={strings.settings.terms}
            accessibilityRole="link"
            onPress={() => void Linking.openURL(`${SITE}/terms/`).catch(() => toast(strings.settings.linkFailed))}
          />
          <Button
            small
            kind="secondary"
            label={strings.settings.privacy}
            accessibilityRole="link"
            onPress={() => void Linking.openURL(`${SITE}/privacy/`).catch(() => toast(strings.settings.linkFailed))}
          />
        </View>
      </Well>
    </Sheet>
  );
}

function ProductRow({
  listing,
  buying,
  onBuy,
}: {
  listing: Listing;
  buying: string | null;
  onBuy: (id: string) => Promise<void>;
}) {
  const game = useGame((s) => s.game);
  const product = findProduct(content, listing.id);
  if (!product) return null;
  const owned = !canBuyProduct(game, content, listing.id);
  const name = strings.gemShop.products[listing.id] ?? (product.once ? strings.gemShop.bundle : strings.gemShop.pack);
  const badgeText = product.badge ? strings.gemShop.badges[product.badge] : null;
  const featured = product.badge === 'starter' || product.badge === 'popular';

  return (
    <Panel style={[styles.row, featured && !owned && styles.rowFeatured]}>
      <View style={styles.grow}>
        <View style={styles.titleRow}>
          <Txt variant="label">{name}</Txt>
          {badgeText && !owned && (
            <View style={styles.badgePill}>
              <Txt variant="small" style={styles.pillOnDark}>
                {badgeText}
              </Txt>
            </View>
          )}
        </View>
        <View style={styles.amounts}>
          {product.gems > 0 && <Amount kind="gems" value={product.gems} />}
          {product.coins > 0 && <Amount kind="coins" value={product.coins} />}
        </View>
        {product.once && (
          <Txt variant="small" soft>
            {strings.gemShop.once}
          </Txt>
        )}
      </View>
      <Button
        small
        kind={featured && !owned ? 'primary' : 'secondary'}
        label={owned ? strings.gemShop.owned : listing.price}
        accessibilityLabel={
          owned
            ? strings.gemShop.owned
            : strings.a11y.buyProduct(name, product.gems, product.coins, listing.price)
        }
        disabled={owned || buying !== null}
        haptic={false}
        onPress={() => void onBuy(listing.id)}
      />
    </Panel>
  );
}

const styles = StyleSheet.create({
  clubCard: { gap: space.sm, borderColor: colors.primary, backgroundColor: colors.panel },
  clubCardActive: { borderColor: colors.ring },
  clubHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  perks: { gap: 4 },
  subRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.xs },
  subBtn: { flex: 1, minWidth: 130 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  rowFeatured: { borderColor: colors.primary, backgroundColor: colors.panel },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, flexWrap: 'wrap' },
  badgePill: {
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  pillOnDark: { color: colors.inkOnDark, fontSize: 11, fontWeight: '700' },
  grow: { flex: 1, gap: space.xs },
  amounts: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  footerWell: { padding: space.md, gap: space.sm },
  footerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
