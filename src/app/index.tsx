import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useStore } from 'zustand';

import { Street } from '@/scene/Street';
import { CelebrationFx } from '@/ui/fx/CelebrationFx';
import { CollectFx } from '@/ui/fx/CollectFx';
import { RewardFx } from '@/ui/fx/RewardFx';
import { StreetPopFx } from '@/ui/fx/StreetPopFx';
import { Hud } from '@/ui/Hud';
import { Toasts } from '@/ui/kit';
import { AlbumSheet } from '@/ui/AlbumSheet';
import { BottomNav } from '@/ui/BottomNav';
import { CartSheet } from '@/ui/CartSheet';
import { DailySheet } from '@/ui/DailySheet';
import { DecorSheet } from '@/ui/DecorSheet';
import { EncounterSheet } from '@/ui/EncounterSheet';
import { FairSheet } from '@/ui/FairSheet';
import { GemShopSheet } from '@/ui/GemShopSheet';
import { LandmarkSheet } from '@/ui/LandmarkSheet';
import { LevelPreviewSheet } from '@/ui/LevelPreviewSheet';
import { LevelUpPopup } from '@/ui/LevelUpPopup';
import { OrderBoard } from '@/ui/OrderBoard';
import { PantrySheet } from '@/ui/PantrySheet';
import { PostcardPopup } from '@/ui/PostcardPopup';
import { SettingsSheet } from '@/ui/SettingsSheet';
import { ShopSheet } from '@/ui/ShopSheet';
import { StreetDock } from '@/ui/StreetDock';
import { colors } from '@/ui/theme';
import { TutorialPointer } from '@/ui/tutorial/TutorialPointer';
import { uiStore } from '@/ui/uiStore';
import { useAppLifecycle } from '@/ui/useAppLifecycle';
import { useGameFeedback } from '@/ui/useGameFeedback';
import { WelcomeBack } from '@/ui/WelcomeBack';

/**
 * The one screen of the game: the street with the order board under it.
 * Sheets, effects and pop-ups are layers above, in that order.
 */
export default function StreetScreen() {
  useAppLifecycle();
  useGameFeedback();
  const sheet = useStore(uiStore, (s) => s.sheet);
  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
        <Hud />
        <Street />
        <StreetDock />
        <OrderBoard />
        <BottomNav />
      </SafeAreaView>
      {sheet?.kind === 'shop' && <ShopSheet key={sheet.id} shopId={sheet.id} />}
      {sheet?.kind === 'landmark' && <LandmarkSheet key={sheet.id} landmarkId={sheet.id} />}
      {sheet?.kind === 'pantry' && <PantrySheet />}
      {sheet?.kind === 'settings' && <SettingsSheet />}
      {sheet?.kind === 'daily' && <DailySheet />}
      {sheet?.kind === 'album' && <AlbumSheet />}
      {sheet?.kind === 'decor' && <DecorSheet />}
      {sheet?.kind === 'fair' && <FairSheet />}
      {sheet?.kind === 'cart' && <CartSheet />}
      {sheet?.kind === 'levelPreview' && <LevelPreviewSheet />}
      {sheet?.kind === 'gemShop' && <GemShopSheet />}
      {sheet?.kind === 'encounter' && <EncounterSheet />}
      <TutorialPointer />
      <CollectFx />
      <RewardFx />
      <StreetPopFx />
      <CelebrationFx />
      <LevelUpPopup />
      <PostcardPopup />
      <WelcomeBack />
      <Toasts />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.panel },
  safe: { flex: 1 },
});
