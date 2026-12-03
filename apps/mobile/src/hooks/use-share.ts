/**
 * The Share menu: text and a link through the system share sheet, and for a whole day its
 * Status image, which align.yml draws each morning and the site serves at
 * /api/share/<date>/status. A single line has no image of its own, so its menu has none.
 */
import type { Day } from "@dh/core";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { ActionSheetIOS, Alert, Platform, Share } from "react-native";

import { apiOrigin } from "@/hooks/use-day";
import { dayShareText, lineShareText } from "@/utils/share-text";

const TEXT = "Share text and link";
const IMAGE = "Status image";

async function shareImage(day: Day) {
  try {
    const file = new File(Paths.cache, `hukamnama-${day.date}.png`);
    if (file.exists) file.delete();
    await File.downloadFileAsync(`${apiOrigin()}/api/share/${day.date}/status`, file);
    await Sharing.shareAsync(file.uri, { mimeType: "image/png" });
  } catch {
    // A 404 (a day the aligner hasn't drawn) or no connection.
    Alert.alert("No Status image for this day yet", "Share the text and link instead.");
  }
}

/** Opens the Share menu for a day, or for one line of it when `verse` is given. */
export function openShareMenu(
  day: Day,
  { verse, vaak = false }: { verse?: number; vaak?: boolean } = {},
) {
  const shareText = () =>
    void Share.share({
      message:
        verse === undefined ? dayShareText(day, { vaak }) : lineShareText(day, verse, { vaak }),
    });

  // A line, or the Vaak (not a dated Hukamnama), has no image: straight to the share sheet.
  if (verse !== undefined || vaak) return shareText();

  if (Platform.OS === "ios") {
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [TEXT, IMAGE, "Cancel"], cancelButtonIndex: 2 },
      (i) => {
        if (i === 0) shareText();
        if (i === 1) void shareImage(day);
      },
    );
  } else {
    Alert.alert("Share the Hukamnama", undefined, [
      { text: TEXT, onPress: shareText },
      { text: IMAGE, onPress: () => void shareImage(day) },
      { text: "Cancel", style: "cancel" },
    ]);
  }
}
