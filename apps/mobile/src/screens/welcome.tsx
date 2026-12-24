/**
 * First run (blueprint screens 1–3), shown once over Today: welcome, how to read, and the
 * daily alert. Each choice is the one Settings keeps, so nothing here is new state; Skip
 * and every Continue leave the defaults standing. The notification prompt comes only after
 * the person picks "Turn on alerts", never at launch.
 */
import { leadVerse } from "@dh/core";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { BackHandler, Image, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { VerseWords } from "@/components/gurbani";
import { ScreenTitle } from "@/components/screen-title";
import { Segmented } from "@/components/segmented";
import { enableAlerts, syncNow, useAlertPrefs } from "@/hooks/use-alerts";
import { useToday } from "@/hooks/use-day";
import { useReadingSettings } from "@/hooks/use-reading-settings";
import { markWelcomed } from "@/hooks/use-welcome";
import {
  AT_TIME_NOTE,
  PROBLEM,
  Row,
  Section,
  SizeButton,
  TOGGLES,
  WHEN,
} from "@/components/settings-rows";
import { formatTime, shiftTime, TIME_STEP_MIN } from "@/utils/alerts";
import { clampTextSize, TEXT_SIZE } from "@/utils/reading-settings";

// The first-run reading choices are the translations and size; the rest stay in Settings.
const FIRST_RUN_TOGGLES = TOGGLES.filter((t) =>
  ["englishTranslation", "punjabiTranslation", "englishTransliteration"].includes(t.key),
);

export function Welcome() {
  const [step, setStep] = useState(0);
  const insets = useSafeAreaInsets();
  const finish = () => {
    markWelcomed();
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };
  const next = () => (step < 2 ? setStep(step + 1) : finish());

  useEffect(() => {
    // Android's back: a step back, or on the first step the same as Skip, so the welcome is
    // never closed without being marked seen (it would come back every launch).
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (step > 0) setStep(step - 1);
      else finish();
      return true;
    });
    return () => sub.remove();
  });

  return (
    <View
      className="flex-1 bg-background"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom + 12 }}
    >
      <View className="h-11 flex-row items-center justify-between px-4">
        <View className="flex-row gap-1.5" accessibilityLabel={`Step ${step + 1} of 3`}>
          {[0, 1, 2].map((i) => (
            <View
              key={i}
              className={`h-1.5 w-6 rounded-full ${i <= step ? "bg-primary" : "bg-muted"}`}
            />
          ))}
        </View>
        {step < 2 ? (
          <Pressable accessibilityRole="button" onPress={finish} hitSlop={8}>
            <Text className="text-base text-muted-foreground">Skip</Text>
          </Pressable>
        ) : null}
      </View>
      {step === 0 ? <Hello /> : step === 1 ? <Reading /> : <Alerts onDone={finish} />}
      {step < 2 ? (
        <View className="px-4">
          <Pressable
            accessibilityRole="button"
            onPress={next}
            className="h-12 items-center justify-center rounded-xl bg-primary active:opacity-80"
          >
            <Text className="text-base font-semibold text-primary-foreground">Continue</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function Hello() {
  return (
    <View className="flex-1 items-center justify-center gap-5 px-8">
      <Image
        source={require("../../assets/images/icon.png")}
        className="size-32 rounded-[29px]"
        accessibilityIgnoresInvertColors
      />
      {/* ScreenTitle's way, a size up: the font's own line, and margins that give the extra back. */}
      <Text className="-my-[9px] font-display text-[30px] leading-[50px] text-foreground">
        Hukamnama
      </Text>
      <Text className="text-center text-base leading-6 text-muted-foreground">
        The daily Hukamnama from Sri Darbar Sahib, Amritsar, read as it sits on the Ang, with its
        own recitation and Katha. Every line lights as it is read.
      </Text>
    </View>
  );
}

function Reading() {
  const [settings, update] = useReadingSettings();
  const day = useToday();
  const verse = day.verses[leadVerse(day.verses)]!;
  const translation = settings.englishTranslation ? verse.translations?.en?.text : undefined;
  return (
    <ScrollView className="flex-1" contentContainerClassName="gap-5 px-4 pb-6 pt-4">
      <View className="px-2">
        <ScreenTitle>How would you like to read?</ScreenTitle>
      </View>
      <View className="items-center gap-2 rounded-xl bg-card px-4 py-4">
        <Text
          className="text-center font-gurmukhi-heavy text-verse"
          style={{ fontSize: settings.textSize, lineHeight: Math.round(settings.textSize * 1.5) }}
          accessibilityLanguage="pa"
        >
          <VerseWords verse={verse} visraam={settings.visraam} larivaar={settings.larivaar} />
        </Text>
        {typeof translation === "string" ? (
          <Text className="text-center text-sm text-muted-foreground">{translation}</Text>
        ) : null}
      </View>
      <Section title="Reading">
        {FIRST_RUN_TOGGLES.map((t) => (
          <Row
            key={t.key}
            label={t.label}
            detail={t.detail}
            checked={settings[t.key] === true}
            onChange={(checked) => update({ [t.key]: checked })}
          />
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
      <Text className="px-2 text-xs text-subtle-foreground">
        Everything here, and more, is in Settings later.
      </Text>
    </ScrollView>
  );
}

function Alerts({ onDone }: { onDone: () => void }) {
  const [prefs, update] = useAlertPrefs();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const turnOn = async () => {
    if (prefs.enabled) return onDone();
    setBusy(true);
    setProblem(null);
    const result = await enableAlerts();
    setBusy(false);
    if (result !== "on") return setProblem(PROBLEM[result]);
    update({ enabled: true });
    void syncNow().catch(() => {});
    onDone();
  };

  return (
    <>
      <ScrollView className="flex-1" contentContainerClassName="gap-5 px-4 pb-6 pt-4">
        <View className="px-2">
          <ScreenTitle>A note each morning?</ScreenTitle>
        </View>
        <Text className="px-2 text-base leading-6 text-muted-foreground">
          The Hukamnama is published at Sri Darbar Sahib early each morning, India time. We can tell
          you the moment it's out, or at a time that suits you. On Sangrand and Gurpurabs, the note
          says so.
        </Text>
        <Section title="When">
          <View className="px-3 py-3">
            <Segmented options={WHEN} value={prefs.mode} onChange={(mode) => update({ mode })} />
          </View>
          {prefs.mode === "at_time" ? (
            <View className="flex-row items-center gap-3 border-t border-border px-4 py-2.5">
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
          {prefs.mode === "at_time" ? (
            <Text className="border-t border-border px-4 py-2 text-xs text-subtle-foreground">
              {AT_TIME_NOTE}
            </Text>
          ) : null}
        </Section>
        {problem ? (
          <Pressable onPress={() => void Linking.openSettings()} accessibilityRole="button">
            <Text className="px-2 text-sm text-destructive">{problem}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
      <View className="gap-2 px-4">
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => void turnOn()}
          className={`h-12 items-center justify-center rounded-xl bg-primary active:opacity-80 ${busy ? "opacity-60" : ""}`}
        >
          <Text className="text-base font-semibold text-primary-foreground">
            {prefs.enabled ? "Done" : busy ? "Turning on…" : "Turn on alerts"}
          </Text>
        </Pressable>
        {prefs.enabled ? null : (
          <Pressable
            accessibilityRole="button"
            onPress={onDone}
            className="h-12 items-center justify-center rounded-xl active:bg-muted"
          >
            <Text className="text-base text-muted-foreground">Not now</Text>
          </Pressable>
        )}
      </View>
    </>
  );
}
