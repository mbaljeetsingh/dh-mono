/**
 * Whether this phone has been through the first-run screens (blueprint screens 1–3). Read
 * synchronously from MMKV, so the welcome opens before Today is ever seen.
 */
import { mmkv } from "@/utils/storage";

const WELCOMED_KEY = "dh:welcomed";

export const hasBeenWelcomed = () => mmkv.getBoolean(WELCOMED_KEY) === true;
export const markWelcomed = () => mmkv.set(WELCOMED_KEY, true);
