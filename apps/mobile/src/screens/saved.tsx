/**
 * Saved (blueprint screen 15): the Hukamnamas and lines kept on this phone,
 * each with an optional note. Saved items stay on this phone; there is no
 * account in v1. "Moments" and downloads from the mockup come later.
 */
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { Icon } from "@/components/icon";
import { Segmented } from "@/components/segmented";
import { useSaved } from "@/hooks/use-saved";
import { useColors } from "@/hooks/use-theme";
import { shortDate } from "@/utils/format-date";
import { NOTE_MAX, type SavedItem } from "@/utils/saved";

type Filter = "day" | "line";

const FILTERS = [
  { value: "day", label: "Hukamnamas" },
  { value: "line", label: "Lines" },
] as const satisfies readonly { value: Filter; label: string }[];

export function Saved() {
  const saved = useSaved();
  const [filter, setFilter] = useState<Filter>("day");
  const items = saved.items.filter((i) => i.kind === filter);

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-4 px-4 pb-28 pt-2"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Text className="text-2xl font-bold text-foreground" accessibilityRole="header">
        Saved
      </Text>
      <Segmented options={FILTERS} value={filter} onChange={setFilter} />
      {items.length === 0 ? (
        <Text className="px-4 pt-8 text-center text-base text-muted-foreground">
          {filter === "day"
            ? "Tap the heart on a Hukamnama to keep it here."
            : "Open a line and tap Save to keep it here."}
        </Text>
      ) : (
        <View className="gap-3">
          {items.map((item) => (
            <SavedRow
              key={item.key}
              item={item}
              onRemove={() => saved.remove(item.key)}
              onNote={(note) => saved.setNote(item.key, note)}
            />
          ))}
        </View>
      )}
      <Text className="px-2 text-center text-xs text-subtle-foreground">
        Saved items stay on this phone.
      </Text>
    </ScrollView>
  );
}

function SavedRow({
  item,
  onRemove,
  onNote,
}: {
  item: SavedItem;
  onRemove: () => void;
  onNote: (note: string) => void;
}) {
  const router = useRouter();
  const colors = useColors();
  const [editing, setEditing] = useState(false);
  // Uncontrolled, as in the line sheet: a controlled field drops fast keystrokes.
  const text = useRef(item.note ?? "");

  const open = () => {
    if (!item.date) return; // a Vaak has no day to open again
    if (item.kind === "day") router.push({ pathname: "/day/[date]", params: { date: item.date } });
    else
      router.push({
        pathname: "/line/[verse]",
        params: { verse: String(item.verse), day: item.date },
      });
  };

  const where = [
    item.date ? shortDate(item.date) : "Vaak",
    `Ang ${item.ang}`,
    item.raag.replace(/^Raag /, ""),
  ].join(" · ");

  return (
    <View className="gap-2 rounded-xl border border-border bg-card p-4">
      <View className="flex-row gap-3">
        <Pressable onPress={open} className="flex-1 gap-1" accessibilityRole="button">
          <Text className="font-gurmukhi-bold text-lg leading-7 text-verse">{item.gurmukhi}</Text>
          {item.english ? (
            <Text className="text-sm text-verse-translation">{item.english}</Text>
          ) : null}
          <Text className="text-xs text-subtle-foreground">{where}</Text>
        </Pressable>
        <Pressable accessibilityLabel="Remove from Saved" hitSlop={8} onPress={onRemove}>
          <Icon sf="heart.fill" md="favorite" size={20} color={colors.primary} />
        </Pressable>
      </View>
      {editing ? (
        <TextInput
          autoFocus
          defaultValue={item.note ?? ""}
          onChangeText={(t) => (text.current = t)}
          onEndEditing={() => {
            onNote(text.current);
            setEditing(false);
          }}
          placeholder="A short note"
          placeholderTextColor={colors.subtleForeground}
          maxLength={NOTE_MAX}
          returnKeyType="done"
          className="rounded-lg border border-border px-3 py-2 text-sm text-foreground"
        />
      ) : (
        <Pressable onPress={() => setEditing(true)} hitSlop={6}>
          <Text className={item.note ? "text-sm text-foreground" : "text-sm text-primary"}>
            {item.note ? `Note: “${item.note}”` : "Add a note"}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
