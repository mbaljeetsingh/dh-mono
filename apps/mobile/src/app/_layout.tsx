import "../global.css";
// Applies the saved Appearance at import, before the first frame (or, if it differs from the
// phone's, once the splash has gone: hooks/use-theme.ts).
import "@/hooks/use-theme";
// Creates the one player at launch, so the lock screen and the mini player find it.
import "@/audio/player";

// By weight: the package's index would bundle all seven.
import { MuktaMahee_500Medium } from "@expo-google-fonts/mukta-mahee/500Medium";
import { MuktaMahee_700Bold } from "@expo-google-fonts/mukta-mahee/700Bold";
import { MuktaMahee_800ExtraBold } from "@expo-google-fonts/mukta-mahee/800ExtraBold";
import { useFonts } from "expo-font";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { useColorScheme } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { releaseSplash, SplashHandoff } from "@/components/splash-handoff";
import { useAlertsRuntime } from "@/hooks/use-alerts";
import { useColors } from "@/hooks/use-theme";
import { useTimingsWatch } from "@/hooks/use-timings-watch";

// Held until the fonts are in, so Gurbani is never drawn in the system face
// first and then swapped. They are bundled, so this is a few milliseconds.
// SplashHandoff hides it, once its own copy is on screen.
void SplashScreen.preventAutoHideAsync();

/*
 * One family per weight, named as global.css names them. iOS resolves a font
 * by its PostScript name and Android by its file name; registering each weight
 * under a name of our own is the one form both read the same.
 */
const FONTS = {
  // Titles. Cut to Latin (Google's file has 20 scripts in 2.1 MB, this has one in 45 KB), with
  // `pyftsubset GoogleSans_600SemiBold.ttf --unicodes=U+20-7E,U+A0-FF,U+2010-2015,U+2018-201F,U+2022,U+2026`
  "GoogleSans-SemiBold": require("../../assets/fonts/GoogleSans-SemiBold.ttf"),
  "MuktaMahee-Medium": MuktaMahee_500Medium,
  "MuktaMahee-Bold": MuktaMahee_700Bold,
  "MuktaMahee-ExtraBold": MuktaMahee_800ExtraBold,
};

// The tabs are always the bottom of the stack, however the app was opened (a deep
// link to a line sheet would otherwise have nothing to go back to).
export const unstable_settings = { anchor: "(tabs)" };

export default function RootLayout() {
  const scheme = useColorScheme();
  const colors = useColors();
  const [fontsReady, fontError] = useFonts(FONTS);
  useAlertsRuntime();
  useTimingsWatch();
  // A font that fails to load is not worth a blank app: show the system face.
  const ready = fontsReady || !!fontError;

  useEffect(() => {
    if (!ready) return;
    // SplashHandoff lets the native splash go once its copy is drawn (two frames); this is
    // the net, should it never get that far, so nobody is left on the splash.
    const net = setTimeout(releaseSplash, 2000);
    return () => clearTimeout(net);
  }, [ready]);

  if (!ready) return null;

  const navTheme = scheme === "dark" ? DarkTheme : DefaultTheme;

  return (
    // Gesture Handler needs a root view for the day swipe (hooks/use-day-swipe.ts).
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider
        value={{
          ...navTheme,
          colors: {
            ...navTheme.colors,
            primary: colors.primary,
            background: colors.background,
            card: colors.background,
            text: colors.foreground,
            border: colors.border,
          },
        }}
      >
        {/* `auto` follows Appearance, which the theme choice sets. */}
        <StatusBar style="auto" />
        <Stack
          screenOptions={{
            contentStyle: { backgroundColor: colors.background },
            headerTitleStyle: { fontFamily: "GoogleSans-SemiBold", fontSize: 18 },
          }}
        >
          {/* The title is what the back button on Settings reads. */}
          <Stack.Screen name="(tabs)" options={{ headerShown: false, title: "Today" }} />
          <Stack.Screen
            name="line/[verse]"
            dangerouslySingular={(_, params) => `${String(params.day)} ${String(params.verse)}`}
            options={{
              presentation: "formSheet",
              sheetAllowedDetents: [0.6, 1],
              sheetGrabberVisible: true,
              headerShown: false,
              contentStyle: { backgroundColor: colors.background },
            }}
          />
          <Stack.Screen
            name="welcome"
            dangerouslySingular
            options={{ presentation: "fullScreenModal", headerShown: false, gestureEnabled: false }}
          />
          <Stack.Screen
            name="settings"
            dangerouslySingular
            options={{ title: "Settings", presentation: "card" }}
          />
          {/* One screen per date: a second tap on a day while the first push is still
            animating would otherwise stack the same day twice (two Backs to leave). */}
          <Stack.Screen
            name="day/[date]"
            dangerouslySingular={(_, params) => String(params.date)}
            options={{ title: "", headerBackTitle: "Back" }}
          />
          {/* Always dark, whatever the app's theme (AGENTS.md). */}
          <Stack.Screen
            name="now-playing"
            dangerouslySingular
            options={{
              presentation: "fullScreenModal",
              headerShown: false,
              animation: "slide_from_bottom",
              statusBarStyle: "light",
              contentStyle: { backgroundColor: "#121720" },
            }}
          />
        </Stack>
        {/* Over everything, for its moment: the native splash, carried on. */}
        <SplashHandoff />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
