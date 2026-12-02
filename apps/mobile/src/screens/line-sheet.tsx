/**
 * The line sheet (blueprint screen 5): every translation and transliteration
 * of one line, each with its source named.
 *
 * Where the line falls in the recitation and Katha joins this sheet with the
 * player, once audio is in.
 */
import type { Verse } from "@dh/core";
import { ScrollView, Text, View } from "react-native";

import { VerseWords } from "@/components/gurbani";
import { useReadingSettings } from "@/hooks/use-reading-settings";
import { sourceName } from "@/utils/sources";

/** Transliterations carry no source key in the Day: BaniDB makes them all. */
const TRANSLITERATION_SOURCE = "BaniDB";

export function LineSheet({ verse }: { verse: Verse }) {
  const [settings] = useReadingSettings();
  const { en, pa, hi, es } = verse.translations;
  const tr = verse.transliterations;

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
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-5 px-5 pb-10 pt-8">
      <View className="items-center gap-1">
        <Text className="text-center font-gurmukhi-bold text-2xl leading-9 text-primary">
          <VerseWords verse={verse} visraam={settings.visraam} larivaar={settings.larivaar} />
        </Text>
        {tr.en ? (
          <Text className="text-center text-sm italic text-muted-foreground">{tr.en}</Text>
        ) : null}
      </View>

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
