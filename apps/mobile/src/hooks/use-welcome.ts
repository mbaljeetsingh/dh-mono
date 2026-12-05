/**
 * Whether this phone has been through the first-run screens (blueprint screens 1–3).
 *
 * Only the flag counts. Guessing an earlier install from other saved state greeted nobody on
 * Android: a build from before the first-run screens runs its own code on the first launch
 * (an update applies from the second), writes the day, and the update then took the phone for
 * an old one. The few phones that had the app before these screens see them once.
 */
import { mmkv } from "@/utils/storage";

const WELCOMED_KEY = "dh:welcomed";

export const hasBeenWelcomed = () => mmkv.getBoolean(WELCOMED_KEY) === true;
export const markWelcomed = () => mmkv.set(WELCOMED_KEY, true);
