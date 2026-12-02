/**
 * The Share menu: text and a link through the system share sheet now, the
 * Status image once packages/share-card is wired in (utils/share-image.ts).
 */
import type { Day } from "@dh/core";
import { ActionSheetIOS, Alert, Platform, Share } from "react-native";

import { dayShareText, lineShareText } from "@/utils/share-text";
import { statusImage, STATUS_IMAGE_READY } from "@/utils/share-image";

const TEXT = "Share text and link";
const IMAGE = STATUS_IMAGE_READY ? "Status image" : "Status image · coming soon";

async function shareImage(day: Day, verse?: number) {
  const uri = await statusImage(day, verse);
  if (!uri) {
    Alert.alert(
      "Status image is coming soon",
      "A framed image of the Hukamnama for your WhatsApp Status. For now, share the text and link.",
    );
    return;
  }
  await Share.share({ url: uri });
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

  if (Platform.OS === "ios") {
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [TEXT, IMAGE, "Cancel"], cancelButtonIndex: 2 },
      (i) => {
        if (i === 0) shareText();
        if (i === 1) void shareImage(day, verse);
      },
    );
  } else {
    Alert.alert(verse === undefined ? "Share the Hukamnama" : "Share this line", undefined, [
      { text: TEXT, onPress: shareText },
      { text: IMAGE, onPress: () => void shareImage(day, verse) },
      { text: "Cancel", style: "cancel" },
    ]);
  }
}
