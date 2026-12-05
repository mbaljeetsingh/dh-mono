/**
 * Downloads for screens: what a recording's ↓ shows, what tapping it does, and the
 * questions asked before anything is deleted.
 */
import { recordingFor, type Day } from "@dh/core";
import { Alert } from "react-native";
import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";

import { downloadsStore, isLocal } from "@/audio/downloads";
import { playerStore } from "@/audio/player";
import { dayUsage, formatBytes, viewOf, type DownloadView } from "@/utils/downloads";
import type { TrackKind } from "@/utils/player-store";
import { dayKey, isSaved, parseSaved, SAVED_KEY, toggleDay } from "@/utils/saved";
import { mmkv } from "@/utils/storage";

/**
 * Days saved by tapping ↓ in this session: the page says so once ("Saved, so it stays on
 * this phone"), since the heart filled without being tapped.
 */
export const savedByDownload = new Set<string>();

export const KIND_LABEL: Record<TrackKind, string> = { recitation: "Hukamnama", katha: "Katha" };

/** What a recording's download control shows; an earlier upload of the file shows ↓. */
export function useDownloadView(day: Day, kind: TrackKind): DownloadView {
  const audio = recordingFor(day, kind);
  return useStore(
    downloadsStore,
    useShallow((s) => viewOf(s, day.date, kind, audio)),
  );
}

export const downloads = {
  /**
   * ↓ tapped. Recordings are kept only for saved days (un-saving deletes them), so a day not
   * yet saved is saved first: the heart fills and the day joins Saved.
   */
  start(day: Day, kind: TrackKind) {
    const items = parseSaved(mmkv.getString(SAVED_KEY));
    const savingNow = !isSaved(items, dayKey(day));
    if (savingNow) {
      mmkv.set(SAVED_KEY, JSON.stringify(toggleDay(items, day, new Date())));
      savedByDownload.add(day.date);
    }
    const audio = recordingFor(day, kind);
    void downloadsStore.getState().download(day.date, kind, audio.url, audio.lastModified);
    if (!savingNow) return;
    // Saved only for this download: if nothing comes of it (SGPC hasn't the file), the
    // day goes back to not saved, rather than staying in Saved with nothing kept.
    const key = `${day.date}/${kind}`;
    const unsubscribe = downloadsStore.subscribe((s) => {
      if (s.kept[key]) return unsubscribe();
      if (s.unfinished[key]) return;
      unsubscribe();
      if (!savedByDownload.has(day.date) || dayUsage(s, day.date).any) return;
      savedByDownload.delete(day.date);
      const now = parseSaved(mmkv.getString(SAVED_KEY));
      if (isSaved(now, dayKey(day)))
        mmkv.set(SAVED_KEY, JSON.stringify(toggleDay(now, day, new Date())));
    });
  },
  stop: (date: string, kind: TrackKind) => void downloadsStore.getState().stop(date, kind),
  resume: (date: string, kind: TrackKind) => void downloadsStore.getState().resume(date, kind),
};

/**
 * Delete a kept recording. If it's the one playing, the player moves to SGPC's copy at the
 * same moment first, so nothing plays from a file that's gone (Android would stop dead).
 */
function removeRecording(date: string, kind: TrackKind) {
  const s = playerStore.getState();
  if (s.track && s.track.day.date === date && s.track.kind === kind && isLocal(s.track.url)) {
    s.open({ ...s.track, url: s.track.audio.url }, { startAt: s.position, play: s.playing });
    // A moment for the player to let go of the file.
    setTimeout(() => downloadsStore.getState().remove(date, kind), 500);
    return;
  }
  downloadsStore.getState().remove(date, kind);
}

/** ✓ tapped: ask, then delete that one recording. The day stays saved. */
export function confirmRemoveRecording(date: string, kind: TrackKind) {
  const label = KIND_LABEL[kind];
  Alert.alert(
    `Remove ${label} from this phone?`,
    "The day stays in Saved. You can download it again.",
    [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => removeRecording(date, kind) },
    ],
  );
}

/**
 * ↻ tapped on a download that stopped part-way: carry on, or throw away what came. Without
 * the choice a part-download could only be resumed, and sat on the phone until the day was
 * un-saved. Only the part file goes: a copy of an earlier upload, if one is kept, stays. A day
 * saved for this download in this session goes back to not saved (`downloads.start`).
 */
export function chooseStopped(date: string, kind: TrackKind, fraction: number | null) {
  const label = KIND_LABEL[kind];
  const at = fraction !== null ? ` at ${Math.round(fraction * 100)}%` : "";
  Alert.alert(`${label} download stopped${at}`, undefined, [
    { text: "Resume download", onPress: () => downloads.resume(date, kind) },
    {
      text: "Delete download",
      style: "destructive",
      onPress: () => downloadsStore.getState().discard(date, kind),
    },
    { text: "Cancel", style: "cancel" },
  ]);
}

/**
 * Un-saving a day: if it has recordings on the phone, ask first, since they go with it.
 * `unsave` runs once the person agrees, or at once when there is nothing to delete.
 */
export function confirmUnsave(date: string | undefined, unsave: () => void) {
  const state = downloadsStore.getState();
  const usage = date ? dayUsage(state, date) : { bytes: 0, any: false };
  if (!date || !usage.any) return unsave();
  const kinds = (["recitation", "katha"] as const).filter(
    (k) => state.kept[`${date}/${k}`] || state.unfinished[`${date}/${k}`],
  );
  const what = kinds.map((k) => KIND_LABEL[k]).join(" and ");
  const size = usage.bytes ? ` (${formatBytes(usage.bytes)})` : "";
  Alert.alert(
    "Remove from Saved?",
    `This also deletes its ${what} ${kinds.length > 1 ? "recordings" : "recording"}${size} from this phone.`,
    [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => {
          unsave();
          for (const kind of kinds) removeRecording(date, kind);
        },
      },
    ],
  );
}
