/**
 * Settings (blueprint screen 16). Layout (Lines or Page) comes first, as on the web, where
 * it moved out of the page's header; then the old app's six toggles, with the same names,
 * visraam, text size and appearance. Everything is kept
 * on this phone; there is no account in v1.
 */
import { useRef } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useMMKVString } from "react-native-mmkv";

import { DEV_AUDIO_BASE_KEY } from "@/audio/player";

import { VerseWords } from "@/components/gurbani";
import { Segmented } from "@/components/segmented";
import { Switch } from "@/components/ui/switch";
import { DEV_API_ORIGIN_KEY, useToday } from "@/hooks/use-day";
import { useReadingSettings } from "@/hooks/use-reading-settings";
import { PAGE_MODES, usePageMode } from "@/hooks/use-page-mode";
import { useColors, useThemeChoice, type ThemeChoice } from "@/hooks/use-theme";
import { clampTextSize, TEXT_SIZE, type ReadingSettings } from "@/utils/reading-settings";
import { mmkv } from "@/utils/storage";
import { rahaoVerses } from "@/utils/verse-roles";

type Toggle = { key: keyof ReadingSettings; label: string; detail?: string };

const TOGGLES: Toggle[] = [
  { key: "englishTranslation", label: "English translation" },
  { key: "punjabiTranslation", label: "Punjabi translation", detail: "Prof. Sahib Singh" },
  { key: "hindiTransliteration", label: "Hindi transliteration" },
  { key: "englishTransliteration", label: "English transliteration" },
  { key: "shabadInfo", label: "Shabad info", detail: "Ang, Raag, Guru" },
  { key: "larivaar", label: "Larivaar", detail: "Words joined, as in the Saroop" },
  { key: "visraam", label: "Visraam marks", detail: "Pause colours inside the line" },
];

const APPEARANCE = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Follow phone" },
] as const satisfies readonly { value: ThemeChoice; label: string }[];

export function Settings() {
  const [settings, update] = useReadingSettings();
  const [theme, setTheme] = useThemeChoice();
  const [mode, setMode] = usePageMode();
  const day = useToday();
  // The preview is today's Rahao line, so the choices show on what will be read.
  const previewIndex = [...rahaoVerses(day.verses)].sort((a, b) => a - b)[0] ?? 0;
  const preview = day.verses[previewIndex]!;

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-6 px-4 pb-12 pt-2"
    >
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

      <Section title="Appearance">
        <View className="px-3 py-3">
          <Segmented options={APPEARANCE} value={theme} onChange={setTheme} />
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
        placeholder="https://dailyhukamnama.localhost (empty: hukamnama.app)"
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

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="gap-2">
      <Text className="px-2 text-xs font-semibold uppercase tracking-wider text-subtle-foreground">
        {title}
      </Text>
      <View className="overflow-hidden rounded-xl bg-card">{children}</View>
    </View>
  );
}

function SizeButton({
  label,
  glyph,
  disabled,
  onPress,
}: {
  label: string;
  glyph: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      className={`h-9 w-11 items-center justify-center rounded-lg bg-muted active:bg-accent ${disabled ? "opacity-40" : ""}`}
    >
      <Text className="text-sm font-semibold text-foreground">{glyph}</Text>
    </Pressable>
  );
}
