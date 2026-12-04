/**
 * Whether this phone has been through the first-run screens (blueprint screens 1–3).
 *
 * Phones that had the app before the first-run screens existed have no flag, but they do
 * have state of their own (a fetched day, saved choices); they are counted as welcomed so an
 * update doesn't greet them as new. Read once, at import, before this launch writes anything.
 */
import { mmkv } from "@/utils/storage";

const WELCOMED_KEY = "dh:welcomed";
const EARLIER_INSTALL = /^dh:(today|day|reading|alerts|push-token|saved|theme|page-mode)/;

if (!mmkv.getBoolean(WELCOMED_KEY) && mmkv.getAllKeys().some((k) => EARLIER_INSTALL.test(k)))
  mmkv.set(WELCOMED_KEY, true);

export const hasBeenWelcomed = () => mmkv.getBoolean(WELCOMED_KEY) === true;
export const markWelcomed = () => mmkv.set(WELCOMED_KEY, true);
