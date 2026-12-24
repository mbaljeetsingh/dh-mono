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
  type AudioStatus,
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
   * Where a load or a seek is taking it, until it's there. Nothing is reported on the way: a
   * late status still has the clock from before, which would be kept as this Katha's place.
   * Play waits too: a jump asked of a file still loading is dropped, and in a loaded one iOS
   * does the play first, which at the end of a file is no play at all.
   */
  let move: { to: number; play: boolean; sent: boolean } | null = null;
  /** The position last reported. */
  let last = 0;

  function report(status: AudioStatus) {
    last = status.currentTime ?? 0;
    onStatus({
      position: last,
      duration: Number.isFinite(status.duration) ? (status.duration ?? 0) : 0,
      playing: status.playing ?? false,
    });
  }

  /** Asked of the player itself, where a status on its way here may be from before a move. */
  function reportNow() {
    const now = player!.currentStatus;
    if (now.isLoaded) report(now);
  }

  function jump(to: number, play: boolean) {
    const sent = { to, play, sent: true };
    move = sent;
    void player!.seekTo(to).finally(() => {
      // Overtaken by another, it's that one that lands.
      if (move === sent) land();
    });
  }

  function land() {
    const play = move?.play;
    move = null;
    // A link's recording waits here paused, and would say nothing more until played.
    reportNow();
    if (play) player!.play();
  }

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
      // Said once, on a status that isn't loaded: no file there, or no connection.
      if (status.error) {
        move = null;
        onError();
        return;
      }
      if (!status.isLoaded) return;
      if (move) {
        // Asked of the player itself: a late status from the last file says loaded too.
        if (move.sent || !next.isLoaded) return;
        if (move.to > 0) jump(move.to, move.play);
        else land();
      } else if (Math.abs(status.currentTime - last) > 1) {
        // Moved without being asked: by the lock screen, or it's a late one of the last file.
        reportNow();
      } else {
        report(status);
      }
    });
    return next;
  }

  return {
    load(url, startAt, info) {
      move = { to: startAt, play: false, sent: false };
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
      if (move && (move.sent || move.to > 0)) move.play = true;
      // From the top there's nothing to wait for, and a phone locked right after the tap plays.
      else player?.play();
    },
    pause() {
      if (move) move.play = false;
      player?.pause();
    },
    seek(seconds) {
      if (move && !move.sent) move.to = seconds;
      else if (player) jump(seconds, move?.play ?? false);
    },
    announce(info: NowPlayingInfo) {
      player?.updateLockScreenMetadata(info);
    },
  };
}
