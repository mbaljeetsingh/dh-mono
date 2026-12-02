/**
 * The four tabs, drawn by the platform: UIKit on iOS, Material on Android.
 * The one player will sit above them later, in NativeTabs.BottomAccessory
 * (kp-mono's apps/mobile does the same).
 */
import { NativeTabs } from "expo-router/native-tabs";

import { useColors } from "@/hooks/use-theme";

const TABS = [
  { name: "index", label: "Today", sf: "book.pages", md: "menu_book" },
  { name: "calendar", label: "Calendar", sf: "calendar", md: "calendar_month" },
  { name: "vaak", label: "Vaak", sf: "text.book.closed", md: "auto_stories" },
  { name: "saved", label: "Saved", sf: "heart", md: "favorite" },
] as const;

export default function TabLayout() {
  const colors = useColors();
  return (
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
    </NativeTabs>
  );
}
