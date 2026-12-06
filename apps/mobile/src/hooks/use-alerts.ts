/**
 * Push alerts on this phone: the person's choices (MMKV), the notification permission, the
 * Expo push token, and the server's copy, kept in step by `syncAlerts` (utils/alerts.ts).
 *
 * The system prompt appears only when the person turns alerts on (blueprint screen 3: the
 * choice first, then the prompt), never at launch.
 */
import { amritsarDate } from "@dh/core";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { AppState, Platform } from "react-native";
import { useMMKVString } from "react-native-mmkv";

import { apiOrigin, backToToday, refreshDay, todayDate } from "@/hooks/use-day";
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
  const [raw] = useMMKVString(PREFS_KEY, mmkv);
  return [parseAlertPrefs(raw), writePrefs];
}

/** Onto the choices as they are now: turning alerts on can finish long after the tap. */
function writePrefs(patch: Partial<AlertPrefs>) {
  const prefs = parseAlertPrefs(mmkv.getString(PREFS_KEY));
  mmkv.set(PREFS_KEY, JSON.stringify({ ...prefs, ...patch }));
}

/**
 * Whether the phone itself blocks this app's notifications (turned off in its Settings after
 * alerts were turned on). The server keeps the phone, so turning them back on there is enough;
 * this is only so the switch doesn't say "on" while nothing shows. Asked again on coming back
 * to the front, which is how the person returns from the phone's Settings.
 */
export function useNotificationsBlocked(): boolean {
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    let live = true;
    const check = () =>
      void Notifications.getPermissionsAsync()
        .then((p) => live && setBlocked(!p.granted))
        .catch(() => {});
    check();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") check();
    });
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return blocked;
}

export type EnableResult = "on" | "denied" | "no-token";

/** Apple, Google, Expo or our server may never answer, and nothing here may wait for ever. */
const WAIT_MS = 15_000;

/**
 * What alerts need before they can be turned on: permission (the system prompt, the first
 * time) and this phone's push token. "no-token" is a phone that can't receive pushes (a
 * simulator without push support), one offline, or no answer in time.
 */
export async function enableAlerts(): Promise<EnableResult> {
  try {
    if (Platform.OS === "android") {
      // Before asking: Android 13 shows no permission prompt, and answers "denied", while the
      // app has no notification channel yet. Expo sends to "default" when a message names none.
      await Notifications.setNotificationChannelAsync("default", {
        name: "Hukamnama",
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    const current = await Notifications.getPermissionsAsync();
    const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted;
    if (!granted) return "denied";
    const token = await Promise.race([
      pushToken(),
      new Promise<string | undefined>((resolve) =>
        setTimeout(() => resolve(mmkv.getString(TOKEN_KEY)), WAIT_MS),
      ),
    ]);
    return token ? "on" : "no-token";
  } catch (error) {
    console.warn(`alerts: couldn't turn on: ${String(error)}`);
    return "no-token";
  }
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

let lastSync: Promise<unknown> = Promise.resolve();

/**
 * Sends the current choices to the server if they changed since it last accepted them. One at
 * a time: turned off while "on" was still being sent, the phone would stay registered.
 */
export function syncNow(): Promise<SyncResult> {
  const next = lastSync.catch(() => {}).then(sync);
  lastSync = next;
  return next;
}

async function sync(): Promise<SyncResult> {
  const token = mmkv.getString(TOKEN_KEY);
  if (!token) return "unchanged";
  return syncAlerts({
    fetch: (url, init) => {
      // Android sets no time limit of its own, and a stalled request would hold up every later one.
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), WAIT_MS);
      return fetch(url, { ...init, signal: abort.signal }).finally(() => clearTimeout(timer));
    },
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
      // The tap opens the day it's about with what the server has now; nothing playing is touched.
      refreshDay(date);
      const route = alertRoute(date, todayDate(), amritsarDate(new Date()));
      // Today may be turned to another day by a swipe; the alert is about the newest.
      if (route === "/") backToToday();
      router.navigate(route);
      // Otherwise the phone hands back the same tap at every later launch, reopening an old day.
      Notifications.clearLastNotificationResponse();
    };
    // An alert tapped while the app was closed launched it: that one comes back here.
    open(Notifications.getLastNotificationResponse());
    const taps = Notifications.addNotificationResponseReceivedListener(open);
    // An alert that arrives with the app open means the day changed on the server (a new day,
    // or its Katha): fetch it now, so it's there before anyone taps.
    const arrivals = Notifications.addNotificationReceivedListener((notification) =>
      refreshDay(notification.request.content.data?.date),
    );
    return () => {
      tokens.remove();
      taps.remove();
      arrivals.remove();
    };
  }, []);
}
