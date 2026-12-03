/**
 * The line sheet (blueprint screen 5): every translation and transliteration
 * of one line, each with its source named, and what can be done with the
 * line: play it where it is first read or where the Katha explains it, save it
 * with a note, share it.
 */
import { firstStartOf, type Day } from "@dh/core";
import { useRef } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { player, trackFor, usePlayer } from "@/audio/player";
import { VerseWords } from "@/components/gurbani";
import { Icon } from "@/components/icon";
import { useReadingSettings } from "@/hooks/use-reading-settings";
import { useSaved } from "@/hooks/use-saved";
import { openShareMenu } from "@/hooks/use-share";
import { useColors } from "@/hooks/use-theme";
import { lineKey, NOTE_MAX } from "@/utils/saved";
import { sourceName } from "@/utils/sources";
import { clock } from "@/utils/timeline";

/** Transliterations carry no source key in the Day: BaniDB makes them all. */
const TRANSLITERATION_SOURCE = "BaniDB";

export function LineSheet({ day, index, vaak }: { day: Day; index: number; vaak: boolean }) {
  const verse = day.verses[index]!;
  const [settings] = useReadingSettings();
  const colors = useColors();
  const saved = useSaved();
  const isSaved = saved.isLineSaved(day, index);
  const item = saved.items.find((i) => i.key === lineKey(day, index));
  const { en, pa, hi, es } = verse.translations;
  const tr = verse.transliterations;

  // "Play from here" goes off once the check has found that the file at the
  // URL has moved on (or couldn't be checked): the time would land somewhere
  // else in a different recording. Before this day's recitation is loaded the
  // check hasn't run, so the button is on, and the check that runs as it
  // starts decides whether lines light.
  // The same for the Katha's first chapter on this line ("Katha · 23:08").
  const recitation = day.audio.recitation;
  const start = recitation?.lines ? firstStartOf(recitation.lines, index) : null;
  const kathaStart = day.audio.katha?.chapters?.find((ch) => ch.verse === index)?.start ?? null;
  const playable = usePlayer((s) => {
    if (start === null) return false;
    if (s.track?.day.date !== day.date || s.track.kind !== "recitation") return true;
    return s.lastModified === undefined || s.trusted;
  });
  const kathaPlayable = usePlayer((s) => {
    if (kathaStart === null) return false;
    if (s.track?.day.date !== day.date || s.track.kind !== "katha") return true;
    return s.lastModified === undefined || s.trusted;
  });

  const translations = [
    en && { label: "English", source: en.source, text: en.text },
    pa && { label: "ਪੰਜਾਬੀ ਟੀਕਾ", source: pa.source, text: pa.text, gurmukhi: true },
    hi && { label: "हिन्दी", source: hi.source, text: hi.text },
    es && { label: "Español", source: es.source, text: es.text },
  ].filter((row) => !!row);

  const transliterations = [
    tr.en && { label: "English", text: tr.en },
    tr.hi && { label: "देवनागरी", text: tr.hi },
    tr.ur && { label: "اردو", text: tr.ur },
    tr.ipa && { label: "IPA", text: tr.ipa },
  ].filter((row) => !!row);

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 px-5 pb-10 pt-8"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <View className="items-center gap-1">
        <Text className="text-center font-gurmukhi-bold text-2xl leading-9 text-primary">
          <VerseWords verse={verse} visraam={settings.visraam} larivaar={settings.larivaar} />
        </Text>
        {tr.en ? (
          <Text className="text-center text-sm italic text-muted-foreground">{tr.en}</Text>
        ) : null}
      </View>

      <View className="flex-row flex-wrap justify-center gap-2">
        {/* Where this line is read, and where the Katha takes it up. */}
        {start !== null && !vaak ? (
          <Action
            label={`Hukamnama ${clock(start)}`}
            sf="play.fill"
            md="play_arrow"
            disabled={!playable}
            onPress={() => {
              const track = trackFor(day, "recitation");
              if (track) player.open(track, { startAt: start });
            }}
          />
        ) : null}
        {kathaStart !== null && !vaak ? (
          <Action
            label={`Katha ${clock(kathaStart)}`}
            sf="play.fill"
            md="play_arrow"
            disabled={!kathaPlayable}
            onPress={() => {
              const track = trackFor(day, "katha");
              if (track) player.open(track, { startAt: kathaStart });
            }}
          />
        ) : null}
        <Action
          label={isSaved ? "Saved" : "Save"}
          sf={isSaved ? "heart.fill" : "heart"}
          md="favorite"
          tint={isSaved ? colors.primary : undefined}
          onPress={() => saved.toggleLine(day, index, vaak)}
        />
        <Action
          label="Share"
          sf="square.and.arrow.up"
          md="share"
          onPress={() => openShareMenu(day, { verse: index, vaak })}
        />
      </View>

      {item ? <NoteField itemKey={item.key} note={item.note} onSave={saved.setNote} /> : null}

      <Section title="Translations">
        {translations.map((row) => (
          <Row key={row.label} label={`${row.label} · ${sourceName(row.source)}`}>
            <Text
              className={
                row.gurmukhi
                  ? "font-gurmukhi text-base leading-6 text-muted-foreground"
                  : "text-base leading-6 text-foreground"
              }
            >
              {row.text}
            </Text>
          </Row>
        ))}
      </Section>

      <Section title="Transliterations">
        {transliterations.map((row) => (
          <Row key={row.label} label={`${row.label} · ${TRANSLITERATION_SOURCE}`}>
            <Text className="text-base leading-6 text-foreground">{row.text}</Text>
          </Row>
        ))}
      </Section>
    </ScrollView>
  );
}

function Action({
  label,
  sf,
  md,
  tint,
  disabled,
  onPress,
}: {
  label: string;
  sf: Parameters<typeof Icon>[0]["sf"];
  md: string;
  tint?: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      className="h-10 flex-row items-center gap-2 rounded-full bg-muted px-4 active:bg-secondary"
      style={disabled ? { opacity: 0.45 } : undefined}
    >
      <Icon sf={sf} md={md} size={15} color={tint ?? colors.foreground} />
      <Text className="text-sm font-semibold text-foreground">{label}</Text>
    </Pressable>
  );
}

/** The saved line's note, written in place and kept when the field loses focus. */
function NoteField({
  itemKey,
  note,
  onSave,
}: {
  itemKey: string;
  note: string | undefined;
  onSave: (key: string, note: string) => void;
}) {
  const colors = useColors();
  // Uncontrolled: a controlled field drops keystrokes typed quickly while
  // each one round-trips through React.
  const text = useRef(note ?? "");
  return (
    <TextInput
      defaultValue={note ?? ""}
      onChangeText={(t) => (text.current = t)}
      onEndEditing={() => onSave(itemKey, text.current)}
      placeholder="Add a note (for whom, or why)"
      placeholderTextColor={colors.subtleForeground}
      maxLength={NOTE_MAX}
      returnKeyType="done"
      className="rounded-xl border border-border bg-card px-4 py-3 text-base text-foreground"
    />
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="gap-2">
      <Text className="text-xs font-semibold uppercase tracking-wider text-subtle-foreground">
        {title}
      </Text>
      {/* The 1px gaps over the border colour are the separators between rows. */}
      <View className="gap-px overflow-hidden rounded-xl bg-border">{children}</View>
    </View>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View className="gap-1 bg-card px-4 py-3">
      <Text className="text-xs text-subtle-foreground">{label}</Text>
      {children}
    </View>
  );
}
