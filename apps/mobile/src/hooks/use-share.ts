/** Share: the phone's own share sheet, sending what the website sends. */
import { dayImage, shareContent, SITE, type Day, type DaySearch } from "@dh/core";
import { requireOptionalNativeModule } from "expo";
import { File, Paths } from "expo-file-system";
import { Platform, Share } from "react-native";

import { apiOrigin } from "./use-day";

/** One line or moment of a day as text; `search` is what the link opens at. */
export function share(day: Day, search?: DaySearch, verse?: number) {
  void Share.share({ message: messageOf(day, search, verse) });
}

function messageOf(day: Day, search?: DaySearch, verse?: number): string {
  const { text, url } = shareContent(day, search, verse);
  return `${text}\n\n${url}`;
}

/** A slower download than this gives way to sharing the text and link. */
const WAIT_MS = 4000;

let sharing = false;

/** A whole day: its image with the text and link, or those alone when there is no image to be had. */
export async function shareDay(day: Day) {
  // A second tap while the image downloads would open a second sheet.
  if (sharing) return;
  sharing = true;
  try {
    // Builds from before expo-sharing get this code as an update, and importing it there crashes.
    const canShareFiles = requireOptionalNativeModule("ExpoSharing");
    const { path, filename } = dayImage(day.date);
    const uri = canShareFiles && (await fetchImage(path, filename, WAIT_MS));
    if (!uri) return share(day);
    const text = messageOf(day);
    if (Platform.OS === "ios") {
      // Not awaited: React Native doesn't always say when the sheet closes, and Share would stay off.
      Share.share({ url: uri, message: text }).catch(() => {});
      return;
    }
    // React Native can't share a file on Android. `text` is our patch (patches/expo-sharing); a
    // build from before it shares the image alone. The patch also drops the module's `publication`
    // config, without which Android would link Expo's prebuilt library and skip the change.
    const { shareAsync } = await import("expo-sharing");
    await shareAsync(uri, { mimeType: "image/png", text });
  } catch {
    // The sheet couldn't open: nothing to do.
  } finally {
    sharing = false;
  }
}

/** One of the website's images, on the phone; null if it can't be had in time. */
export async function fetchImage(
  path: string,
  filename: string,
  waitMs: number,
): Promise<string | null> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), waitMs);
  try {
    // Fetched each time: the image is drawn again when the day's text is corrected.
    const file = await File.downloadFileAsync(apiOrigin() + path, new File(Paths.cache, filename), {
      idempotent: true,
      signal: abort.signal,
    });
    return file.uri;
  } catch {
    // Not drawn yet, no connection, or a slow one.
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** A random shabad, which has no date and no page of its own to link to. */
export function shareShabad(day: Day, verse?: number) {
  const { title, text } = shareContent(day, {}, verse);
  const source = `Sri Guru Granth Sahib Ji · Ang ${day.shabad.ang}`;
  void Share.share({ message: `${text.replace(title, source)}\n\n${SITE}` });
}
