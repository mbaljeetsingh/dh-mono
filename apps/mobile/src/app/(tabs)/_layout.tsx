/**
 * The four tabs, drawn by the platform: UIKit on iOS, Material on Android,
 * with the one player above them. It lives here, outside every screen, so
 * changing tab never stops playback (kp-mono's apps/mobile does the same).
 */
import { router } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { useEffect } from "react";
import { Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FloatingMiniPlayer, HAS_TAB_ACCESSORY, MiniPlayer } from "@/components/mini-player";
import { useColors } from "@/hooks/use-theme";
import { hasBeenWelcomed } from "@/hooks/use-welcome";

const TABS = [
  { name: "index", label: "Today", sf: "book.pages", md: "menu_book" },
  { name: "calendar", label: "Calendar", sf: "calendar", md: "calendar_month" },
  { name: "random", label: "Random", sf: "shuffle", md: "shuffle" },
  { name: "saved", label: "Saved", sf: "heart", md: "favorite" },
] as const;

/** Material's bottom navigation bar, which the floating player sits above. */
const TAB_BAR_HEIGHT = Platform.OS === "android" ? 80 : 49;

export default function TabLayout() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    // First launch only. From here, not the root layout: the navigator is mounted by now.
    if (!hasBeenWelcomed()) router.push("/welcome");
  }, []);
  return (
    <View className="flex-1">
      <NativeTabs
        tintColor={colors.primary}
        // Material hides unselected labels from a fourth tab on; iOS names every tab.
        labelVisibilityMode="labeled"
      >
        {TABS.map((tab) => (
          <NativeTabs.Trigger key={tab.name} name={tab.name}>
            <NativeTabs.Trigger.Label>{tab.label}</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon sf={tab.sf} md={tab.md} />
          </NativeTabs.Trigger>
        ))}
        {/* iOS 26's own slot above the tab bar, where Music keeps its transport. */}
        {HAS_TAB_ACCESSORY ? (
          <NativeTabs.BottomAccessory>
            <MiniPlayer />
          </NativeTabs.BottomAccessory>
        ) : null}
      </NativeTabs>
      {/* Where there is no slot, a card drawn over the foot of the screen instead. */}
      {HAS_TAB_ACCESSORY ? null : (
        <FloatingMiniPlayer bottom={insets.bottom + TAB_BAR_HEIGHT + 8} />
      )}
    </View>
  );
}
