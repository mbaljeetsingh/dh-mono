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

export function createNativeAudioDriver(
  onStatus: (status: DriverStatus) => void,
  onError: () => void,
): AudioDriver {
  let player: AudioPlayer | null = null;
  /*
   * From a load until the file is ready and the jump to its start has landed. A
   * jump asked for sooner is dropped, and playing before it would be heard from
   * 0:00. Nothing is reported until then: a late status still has the last
   * recording's clock, which would be kept as this Katha's place.
   */
  let loading: { startAt: number; play: boolean; jumping: boolean } | null = null;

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
    const report = (now: { currentTime: number; duration: number; playing: boolean }) =>
      onStatus({
        position: now.currentTime ?? 0,
        duration: Number.isFinite(now.duration) ? (now.duration ?? 0) : 0,
        playing: now.playing ?? false,
      });
    next.addListener("playbackStatusUpdate", (status) => {
      // Said once, on a status that isn't loaded: no file there, or no connection.
      if (status.error) {
        loading = null;
        onError();
        return;
      }
      if (!status.isLoaded) return;
      if (loading) {
        const load = loading;
        // Asked of the player itself: a late status from the last file says loaded too.
        if (load.jumping || !next.isLoaded) return;
        if (load.startAt > 0) {
          load.jumping = true;
          void next.seekTo(load.startAt).finally(() => {
            if (loading !== load) return;
            loading = null;
            // A link's recording waits here paused, and would say nothing more until played.
            report(next);
            if (load.play) next.play();
          });
          return;
        }
        loading = null;
        // Moved back to the top while it loaded, with the play it was holding.
        if (load.play) next.play();
      }
      report(status);
    });
    return next;
  }

  return {
    load(url, startAt, info) {
      loading = { startAt, play: false, jumping: false };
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
      if (loading && loading.startAt > 0) loading.play = true;
      // From the top there's nothing to wait for, and a phone locked right after the tap plays.
      else player?.play();
    },
    pause() {
      if (loading) loading.play = false;
      player?.pause();
    },
    seek(seconds) {
      if (loading && !loading.jumping) loading.startAt = seconds;
      else void player?.seekTo(seconds);
    },
    announce(info: NowPlayingInfo) {
      player?.updateLockScreenMetadata(info);
    },
  };
}
