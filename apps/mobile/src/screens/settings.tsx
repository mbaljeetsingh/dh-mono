/**
 * Settings (blueprint screen 16). Layout (Lines or Page) comes first, as on the web, where
 * it moved out of the page's header; then the reading toggles,
 * visraam, text size and appearance. Reset, in the header as on the web, puts the
 * reading choices back. Everything is kept on this phone; there is no account in v1.
 */
import { SOCIALS } from "@dh/core";
import { Stack } from "expo-router";
import { RotateCcw } from "lucide-react-native";
import { useRef, useState } from "react";
import { Linking, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useMMKVString } from "react-native-mmkv";
import Svg, { Path } from "react-native-svg";

import { DEV_AUDIO_BASE_KEY } from "@/audio/player";

import { VerseWords } from "@/components/gurbani";
import { Segmented } from "@/components/segmented";
import { PROBLEM, Row, Section, SizeButton, TOGGLES, WHEN } from "@/components/settings-rows";
import { Switch } from "@/components/ui/switch";
import { enableAlerts, syncNow, useAlertPrefs, useNotificationsBlocked } from "@/hooks/use-alerts";
import { DEV_API_ORIGIN_KEY, useToday } from "@/hooks/use-day";
import { useReadingSettings } from "@/hooks/use-reading-settings";
import { PAGE_MODES, usePageMode } from "@/hooks/use-page-mode";
import { useColors, useThemeChoice, type ThemeChoice } from "@/hooks/use-theme";
import { formatTime, shiftTime, TIME_STEP_MIN } from "@/utils/alerts";
import {
  clampTextSize,
  DEFAULT_READING,
  isDefaultReading,
  TEXT_SIZE,
} from "@/utils/reading-settings";
import { mmkv } from "@/utils/storage";
import { rahaoVerses } from "@/utils/verse-roles";

const APPEARANCE = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Follow phone" },
] as const satisfies readonly { value: ThemeChoice; label: string }[];

export function Settings() {
  const [settings, update] = useReadingSettings();
  const [theme, setTheme] = useThemeChoice();
  const [mode, setMode] = usePageMode();
  const colors = useColors();
  const day = useToday();
  // What Reset puts back: layout, the reading toggles, visraam and text size, as on the
  // web. The theme (its own choice under Appearance) and Alerts are left as they are.
  const isDefault = isDefaultReading(settings) && mode === "lines";
  const reset = () => {
    update(DEFAULT_READING);
    setMode("lines");
  };
  // The preview is today's Rahao line, so the choices show on what will be read.
  const previewIndex = [...rahaoVerses(day.verses)].sort((a, b) => a - b)[0] ?? 0;
  const preview = day.verses[previewIndex]!;

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-6 px-4 pb-12 pt-2"
    >
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: isDefault }}
              disabled={isDefault}
              onPress={reset}
              hitSlop={8}
              className={`flex-row items-center gap-1 px-1 ${isDefault ? "opacity-40" : ""}`}
            >
              <RotateCcw size={16} color={colors.mutedForeground} />
              <Text className="text-base text-muted-foreground">Reset</Text>
            </Pressable>
          ),
        }}
      />
      <Section title="Layout">
        <View className="gap-2 px-3 py-3">
          <Segmented options={PAGE_MODES} value={mode} onChange={setMode} />
          <Text className="px-1 text-xs text-subtle-foreground">
            Lines: each line with its translation. Page: the shabad as it sits on the Ang.
          </Text>
        </View>
      </Section>

      <Section title="Reading">
        {TOGGLES.map((toggle) => (
          <Pressable
            key={toggle.key}
            accessibilityRole="switch"
            accessibilityState={{ checked: settings[toggle.key] === true }}
            onPress={() => update({ [toggle.key]: !settings[toggle.key] })}
            className="min-h-12 flex-row items-center gap-3 border-b border-border px-4 py-2.5 active:bg-muted"
          >
            <View className="flex-1">
              <Text className="text-base text-foreground">{toggle.label}</Text>
              {toggle.detail ? (
                <Text className="text-xs text-subtle-foreground">{toggle.detail}</Text>
              ) : null}
            </View>
            <Switch
              checked={settings[toggle.key] === true}
              onCheckedChange={(checked) => update({ [toggle.key]: checked })}
            />
          </Pressable>
        ))}
        <View className="flex-row items-center gap-3 px-4 py-2.5">
          <Text className="flex-1 text-base text-foreground">Text size</Text>
          <SizeButton
            label="Smaller text"
            glyph="A−"
            disabled={settings.textSize <= TEXT_SIZE.min}
            onPress={() => update({ textSize: clampTextSize(settings.textSize - TEXT_SIZE.step) })}
          />
          <Text className="w-8 text-center text-base font-semibold tabular-nums text-foreground">
            {settings.textSize}
          </Text>
          <SizeButton
            label="Larger text"
            glyph="A+"
            disabled={settings.textSize >= TEXT_SIZE.max}
            onPress={() => update({ textSize: clampTextSize(settings.textSize + TEXT_SIZE.step) })}
          />
        </View>
      </Section>

      <View className="items-center rounded-xl bg-card px-4 py-4">
        <Text
          className="text-center font-gurmukhi-heavy text-verse"
          style={{ fontSize: settings.textSize, lineHeight: Math.round(settings.textSize * 1.5) }}
        >
          <VerseWords verse={preview} visraam={settings.visraam} larivaar={settings.larivaar} />
        </Text>
      </View>

      <AlertsSection />

      <Section title="Appearance">
        <View className="px-3 py-3">
          <Segmented options={APPEARANCE} value={theme} onChange={setTheme} />
        </View>
      </Section>

      <Section title="Follow">
        <View className="flex-row gap-2 px-2 py-1.5">
          {SOCIALS.map((s) => (
            <Pressable
              key={s.name}
              accessibilityRole="link"
              accessibilityLabel={s.name}
              onPress={() => void Linking.openURL(s.url)}
              className="size-11 items-center justify-center rounded-full active:bg-muted"
            >
              <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                <Path
                  d={s.icon}
                  stroke={colors.mutedForeground}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </Pressable>
          ))}
        </View>
      </Section>

      {__DEV__ ? <DeveloperSection /> : null}

      <Text className="px-2 text-xs leading-5 text-subtle-foreground">
        The Hukamnama is from Sri Darbar Sahib, Amritsar, through BaniDB. Translations name their
        source wherever they appear. Your settings stay on this phone.
      </Text>
    </ScrollView>
  );
}

/** Outside the component: a tap still counts after Settings is closed and opened again. */
let latestTap = 0;

/** Blueprint screen 3's choices: when the daily alert comes, and whether Katha gets one. */
function AlertsSection() {
  const [prefs, update] = useAlertPrefs();
  const [problem, setProblem] = useState<string | null>(null);
  const blocked = useNotificationsBlocked();
  const note =
    problem ??
    (prefs.enabled && blocked
      ? "Notifications are off for Hukamnama in the phone's Settings, so no alert will show. Tap to open Settings."
      : null);

  // The switch moves when tapped; the choice is saved once the phone can receive alerts. Only
  // the latest tap counts.
  const [turningOn, setTurningOn] = useState(false);

  const toggle = async (on: boolean) => {
    const tap = ++latestTap;
    setProblem(null);
    setTurningOn(on);
    if (!on) return update({ enabled: false });
    const result = await enableAlerts();
    if (tap !== latestTap) return;
    setTurningOn(false);
    if (result !== "on") return setProblem(PROBLEM[result]);
    update({ enabled: true });
    await syncNow().catch(() => {
      if (tap === latestTap)
        setProblem("Couldn't reach hukamnama.app. It will try again next time the app opens.");
    });
  };

  return (
    <Section title="Alerts">
      <Row
        label="Daily Hukamnama"
        detail={
          prefs.enabled
            ? prefs.mode === "published"
              ? "As soon as it's published at Darbar Sahib"
              : `Every day at ${formatTime(prefs.time)}, your time`
            : turningOn
              ? "Turning on…"
              : "Off"
        }
        checked={prefs.enabled || turningOn}
        onChange={(on) => void toggle(on)}
      />
      {prefs.enabled ? (
        <>
          <View className="border-b border-border px-3 py-3">
            <Segmented options={WHEN} value={prefs.mode} onChange={(mode) => update({ mode })} />
          </View>
          {prefs.mode === "at_time" ? (
            <View className="flex-row items-center gap-3 border-b border-border px-4 py-2.5">
              <Text className="flex-1 text-base text-foreground">Time</Text>
              <SizeButton
                label={`${TIME_STEP_MIN} minutes earlier`}
                glyph="−"
                disabled={false}
                onPress={() => update({ time: shiftTime(prefs.time, -TIME_STEP_MIN) })}
              />
              <Text className="w-20 text-center text-base font-semibold tabular-nums text-foreground">
                {formatTime(prefs.time)}
              </Text>
              <SizeButton
                label={`${TIME_STEP_MIN} minutes later`}
                glyph="+"
                disabled={false}
                onPress={() => update({ time: shiftTime(prefs.time, TIME_STEP_MIN) })}
              />
            </View>
          ) : null}
          <Row
            label="Sangrand and Gurpurab"
            detail="Name the day in the morning alert"
            checked={prefs.calendarDays}
            onChange={(calendarDays) => update({ calendarDays })}
          />
          <Row
            label="Katha is ready"
            detail="Usually a few hours after the Hukamnama"
            checked={prefs.kathaReady}
            onChange={(kathaReady) => update({ kathaReady })}
          />
        </>
      ) : null}
      {note ? (
        <Pressable
          onPress={() => void Linking.openSettings()}
          className="px-4 py-3"
          accessibilityRole="button"
        >
          <Text className="text-sm text-destructive">{note}</Text>
        </Pressable>
      ) : null}
    </Section>
  );
}

/**
 * Dev builds only. Day server: where days come from (`pnpm dev` in apps/web, reached from
 * the simulator at its portless URL or http://localhost:<port>); empty falls back to
 * EXPO_PUBLIC_API_ORIGIN, then the fixtures. Audio server: local copies of the audio
 * (apps/mobile/scripts/serve-audio.ts), for testing read-along after SGPC has put a file
 * up again. Lines still light only if that server's Last-Modified matches the timings.
 */
function DeveloperSection() {
  return (
    <Section title="Developer">
      <DevField
        storageKey={DEV_API_ORIGIN_KEY}
        label="Day server"
        placeholder="https://hukamnama.localhost (empty: hukamnama.app)"
        note="Used for the next day opened."
      />
      <DevField
        storageKey={DEV_AUDIO_BASE_KEY}
        label="Audio server"
        placeholder="http://localhost:8790 (empty: SGPC)"
        note="Used the next time something starts playing."
      />
    </Section>
  );
}

function DevField({
  storageKey,
  label,
  placeholder,
  note,
}: {
  storageKey: string;
  label: string;
  placeholder: string;
  note: string;
}) {
  const colors = useColors();
  const [value, setValue] = useMMKVString(storageKey, mmkv);
  // Uncontrolled: a controlled field drops keystrokes typed quickly (it cut
  // "http://localhost:8790" to "http://loc" on the simulator).
  const text = useRef(value ?? "");
  return (
    <View className="gap-2 px-4 py-3">
      <Text className="text-base text-foreground">{label}</Text>
      <TextInput
        defaultValue={value ?? ""}
        onChangeText={(t) => (text.current = t)}
        onEndEditing={() => setValue(text.current.trim() || undefined)}
        placeholder={placeholder}
        placeholderTextColor={colors.subtleForeground}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        className="rounded-lg border border-border px-3 py-2 text-sm text-foreground"
      />
      <Text className="text-xs text-subtle-foreground">{note}</Text>
    </View>
  );
}
