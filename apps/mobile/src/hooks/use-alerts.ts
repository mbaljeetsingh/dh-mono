/**
 * Push alerts on this phone: the person's choices (MMKV), the notification permission, the
 * Expo push token, and the server's copy, kept in step by `syncAlerts` (utils/alerts.ts).
 *
 * The system prompt appears only when the person turns alerts on (blueprint screen 3: the
 * choice first, then the prompt), never at launch.
 */
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";
import { useMMKVString } from "react-native-mmkv";

import { apiOrigin, todayDate } from "@/hooks/use-day";
import {
  alertRoute,
  parseAlertPrefs,
  syncAlerts,
  type AlertPrefs,
  type SyncResult,
} from "@/utils/alerts";
import { mmkv } from "@/utils/storage";

const PREFS_KEY = "dh:alerts";
const TOKEN_KEY = "dh:push-token";
/** The last registration the server accepted (origin and body), so nothing is sent twice. */
const SENT_KEY = "dh:alerts-sent";

// An alert that arrives while the app is open still shows as a banner.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export function useAlertPrefs(): [AlertPrefs, (patch: Partial<AlertPrefs>) => void] {
  const [raw, setRaw] = useMMKVString(PREFS_KEY, mmkv);
  const prefs = parseAlertPrefs(raw);
  return [prefs, (patch) => setRaw(JSON.stringify({ ...prefs, ...patch }))];
}

export type EnableResult = "on" | "denied" | "no-token";

/** Apple may never answer a request for a push address, and the switch mustn't wait for ever. */
const TOKEN_WAIT_MS = 15_000;

/**
 * Turns alerts on at once, so the switch moves when tapped, then asks for permission (the
 * system prompt, the first time) and gets this phone's push token; without both, off again.
 * "no-token" is a phone that can't receive pushes (a simulator without push support) or one
 * offline when Expo was asked.
 */
export async function enableAlerts(): Promise<EnableResult> {
  writePrefs({ enabled: true });
  const result = await preparePush().catch((): EnableResult => "no-token");
  if (result !== "on") writePrefs({ enabled: false });
  return result;
}

async function preparePush(): Promise<EnableResult> {
  const current = await Notifications.getPermissionsAsync();
  const granted = current.granted ? true : (await Notifications.requestPermissionsAsync()).granted;
  if (!granted) return "denied";
  if (Platform.OS === "android") {
    // Expo sends to the "default" channel when a message names none.
    await Notifications.setNotificationChannelAsync("default", {
      name: "Hukamnama",
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const token = await Promise.race([
    pushToken(),
    new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), TOKEN_WAIT_MS)),
  ]);
  return token ? "on" : "no-token";
}

/** This phone's Expo push token, for `devicePushToken` if the phone has just reported one. */
async function pushToken(
  devicePushToken?: Notifications.DevicePushToken,
): Promise<string | undefined> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId, devicePushToken });
    mmkv.set(TOKEN_KEY, data);
    return data;
  } catch (error) {
    console.warn(`alerts: no push token: ${String(error)}`);
    return mmkv.getString(TOKEN_KEY);
  }
}

function writePrefs(patch: Partial<AlertPrefs>) {
  const prefs = parseAlertPrefs(mmkv.getString(PREFS_KEY));
  mmkv.set(PREFS_KEY, JSON.stringify({ ...prefs, ...patch }));
}

/** Sends the current choices to the server if they changed since it last accepted them. */
export async function syncNow(): Promise<SyncResult> {
  const token = mmkv.getString(TOKEN_KEY);
  if (!token) return "unchanged";
  return syncAlerts({
    fetch: (...args) => fetch(...args),
    origin: apiOrigin(),
    prefs: parseAlertPrefs(mmkv.getString(PREFS_KEY)),
    device: {
      token,
      platform: Platform.OS === "android" ? "android" : "ios",
      // "At my time" is worked out in the phone's zone, so a trip abroad has to reach the server.
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
    sent: mmkv.getString(SENT_KEY),
    saveSent: (sent) => (sent ? mmkv.set(SENT_KEY, sent) : mmkv.remove(SENT_KEY)),
  });
}

/**
 * Once, in the root layout: syncs at launch (the time zone or token may have changed while
 * the app was closed) and whenever the choices change; follows a new token; and opens the
 * day an alert is about when it is tapped.
 */
export function useAlertsRuntime() {
  const [raw] = useMMKVString(PREFS_KEY, mmkv);

  useEffect(() => {
    syncNow().catch((error) => console.warn(`alerts: sync failed: ${String(error)}`));
  }, [raw]);

  useEffect(() => {
    // The token reported is used as it is. Asking the phone for it here would fire this listener
    // again, without end (Expo's docs warn of it; a simulator gets no token, so never shows it).
    const tokens = Notifications.addPushTokenListener((devicePushToken) => {
      void pushToken(devicePushToken).then(() => syncNow().catch(() => {}));
    });
    const open = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const date = response.notification.request.content.data?.date;
      router.navigate(alertRoute(date, todayDate()));
    };
    // An alert tapped while the app was closed launched it: that one comes back here.
    open(Notifications.getLastNotificationResponse());
    const taps = Notifications.addNotificationResponseReceivedListener(open);
    return () => {
      tokens.remove();
      taps.remove();
    };
  }, []);
}
