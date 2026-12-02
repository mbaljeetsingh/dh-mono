/**
 * The native half of the player: expo-audio behind the store's `AudioDriver`.
 *
 * Kept as thin as kp-mono's (apps/mobile/src/lib/audio-driver.ts there), and
 * for the same reasons:
 * - One player for the whole session, created outside React, its source
 *   swapped on each load. A hook-created player dies with its screen, and
 *   removing a player can release the audio session, which iOS won't hand
 *   back to an app in the background.
 * - `setActiveForLockScreen` with `interruptionMode: "doNotMix"`. Without the
 *   lock-screen session Android stops background playback after about three
 *   minutes; with it, the lock screen owns the session, so it can't mix.
 * - 100 ms status updates: the 500 ms default visibly lags the lit line.
 */
import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioLockScreenOptions,
  type AudioPlayer,
} from "expo-audio";

import type { AudioDriver, DriverStatus, NowPlayingInfo } from "@/utils/player-store";

const UPDATE_INTERVAL_MS = 100;

/*
 * Skip buttons rather than next/previous track. expo-audio only sends track
 * commands to a playlist, and a line skip from the lock screen needs a native
 * event it doesn't have yet (kp-mono patches one in). 15 s is about one line.
 */
const LOCK_SCREEN: AudioLockScreenOptions = {
  showSeekBackward: true,
  showSeekForward: true,
  seekBackwardIntervalSeconds: 15,
  seekForwardIntervalSeconds: 15,
};

export function createNativeAudioDriver(onStatus: (status: DriverStatus) => void): AudioDriver {
  let player: AudioPlayer | null = null;
  /*
   * A seek asked for before the file reports itself loaded is dropped, and
   * playback would start at 0:00. Held here and applied on the first loaded
   * status instead.
   */
  let pendingSeek: number | null = null;

  void setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: true,
    interruptionMode: "doNotMix",
    allowsRecording: false,
    shouldRouteThroughEarpiece: false,
  });

  function create(url: string): AudioPlayer {
    const next = createAudioPlayer(
      { uri: url },
      { updateInterval: UPDATE_INTERVAL_MS, keepAudioSessionActive: true },
    );
    next.addListener("playbackStatusUpdate", (status) => {
      if (!status.isLoaded) return;
      if (pendingSeek !== null) {
        const t = pendingSeek;
        pendingSeek = null;
        void next.seekTo(t);
        return;
      }
      onStatus({
        position: status.currentTime ?? 0,
        duration: Number.isFinite(status.duration) ? (status.duration ?? 0) : 0,
        playing: status.playing ?? false,
      });
    });
    return next;
  }

  return {
    load(url, startAt, info) {
      pendingSeek = startAt > 0 ? startAt : null;
      if (player) {
        // Paused first: iOS resumes a source swapped in while the old one
        // played, and no later pause cancels that (kp-mono).
        player.pause();
        player.replace({ uri: url });
      } else {
        player = create(url);
      }
      player.setActiveForLockScreen(true, info, LOCK_SCREEN);
    },
    play() {
      player?.play();
    },
    pause() {
      player?.pause();
    },
    seek(seconds) {
      if (!player) return;
      if (player.isLoaded) void player.seekTo(seconds);
      else pendingSeek = seconds;
    },
    announce(info: NowPlayingInfo) {
      player?.updateLockScreenMetadata(info);
    },
  };
}
