/**
 * Every URL the system opens the app with passes through here first: a hukamnama.app link
 * (`/` or `/YYYY-MM-DD`, with `?line=`, `?t=`, `audio=katha`) becomes the screen the web
 * shows for it. The site's paths aren't the app's routes, so without this a day's link
 * would land on "not found".
 */
import { appPathFor } from "@/utils/deep-link";

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    return appPathFor(path);
  } catch {
    // A throw here can crash the app at launch; opening on "not found" is the lesser harm.
    return path;
  }
}
