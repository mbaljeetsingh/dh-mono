/**
 * The lines (recitation: each verse once, at its first reading) or chapters
 * (Katha) with their times, in a sheet opened from the button beside the
 * transport: for jumping, kept out of the way of listening.
 */
import { formatTime } from "@dh/core";
import type { Day } from "@dh/core";
import { palettes } from "@dh/tokens/colors";
import { ListOrdered, X } from "lucide-react-native";
import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { player, usePlayer } from "@/audio/player";

const c = palettes.dark;

type Stop = { start: number; verse?: number; label?: string };

export function StopListButton({ day, katha }: { day: Day; katha: boolean }) {
  const [open, setOpen] = useState(false);
  const trusted = usePlayer((s) => s.trusted);
  // `?? []` outside the selector: a new array from inside it on every read loops forever.
  const stops: readonly Stop[] =
    usePlayer((s) => (katha ? s.track?.audio.chapters : s.track?.audio.lines)) ?? [];
  if (!trusted || !stops.length) return <View className="size-11" />;
  return (
    <>
      <Pressable
        accessibilityLabel={katha ? "Chapters" : "Lines"}
        onPress={() => setOpen(true)}
        hitSlop={10}
        className="size-11 items-center justify-center"
      >
        <ListOrdered size={22} color={c.foreground} />
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <StopSheet day={day} katha={katha} stops={stops} onClose={() => setOpen(false)} />
      </Modal>
    </>
  );
}

function StopSheet({
  day,
  katha,
  stops,
  onClose,
}: {
  day: Day;
  katha: boolean;
  stops: readonly Stop[];
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const verse = usePlayer((s) => s.verse);
  const chapter = usePlayer((s) => s.chapter);
  const items = katha
    ? stops
    : stops.filter((s, i) => stops.findIndex((o) => o.verse === s.verse) === i);

  return (
    <View className="flex-1 justify-end" style={{ backgroundColor: "rgba(0,0,0,0.45)" }}>
      <Pressable className="flex-1" accessibilityLabel="Close" onPress={onClose} />
      <View
        className="max-h-[70%] rounded-t-3xl pt-3"
        style={{ backgroundColor: c.card, paddingBottom: insets.bottom + 8 }}
      >
        <View className="flex-row items-center justify-between px-5 pb-2">
          <Text style={{ color: c.foreground }} className="text-base font-semibold">
            {katha ? "Jump to a chapter" : "Jump to a line"}
          </Text>
          <Pressable accessibilityLabel="Close" onPress={onClose} hitSlop={10}>
            <X size={22} color={c.mutedForeground} />
          </Pressable>
        </View>
        <ScrollView contentContainerClassName="px-3 pb-4">
          {items.map((s, i) => {
            const on = katha ? stops.indexOf(s) === chapter : s.verse === verse;
            const text = s.verse !== undefined ? day.verses[s.verse]?.gurmukhi : s.label;
            return (
              <Pressable
                key={i}
                onPress={() => {
                  player.seek(s.start);
                  onClose();
                }}
                accessibilityState={{ selected: on }}
                accessibilityLanguage={s.verse !== undefined ? "pa" : undefined}
                className="flex-row items-center gap-3 rounded-lg px-2 py-2.5"
                style={on ? { backgroundColor: c.verseActiveFrom } : undefined}
              >
                <Text
                  style={{ color: c.mutedForeground }}
                  className="w-14 text-right text-xs tabular-nums"
                >
                  {formatTime(s.start)}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{ color: on ? c.foreground : c.verseTranslation }}
                  className={
                    s.verse !== undefined ? "flex-1 font-gurmukhi-bold text-base" : "flex-1 text-sm"
                  }
                >
                  {text}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}
