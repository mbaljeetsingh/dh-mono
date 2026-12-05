/**
 * The download end of a recording's button: ↓ to keep it on the phone, a ring while it
 * comes (tap to stop), ↻ for one that stopped (tap to resume or delete it), ✓ once it's here
 * (tap to remove).
 * The same control on a day's page and on a Saved card.
 */
import type { Day } from "@dh/core";
import { ArrowDownToLine, RotateCw } from "lucide-react-native";
import { Pressable } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

import {
  chooseStopped,
  confirmRemoveRecording,
  downloads,
  KIND_LABEL,
} from "@/hooks/use-downloads";
import { useSaved } from "@/hooks/use-saved";
import { useColors } from "@/hooks/use-theme";
import type { DownloadView } from "@/utils/downloads";
import type { TrackKind } from "@/utils/player-store";

const R = 9;
const C = 2 * Math.PI * R;

export function DownloadControl({
  day,
  kind,
  view,
  size = 22,
}: {
  day: Day;
  kind: TrackKind;
  view: DownloadView;
  size?: number;
}) {
  const colors = useColors();
  const saved = useSaved().isDaySaved(day);
  const label = KIND_LABEL[kind];
  const { onPress, a11y, icon } = (() => {
    switch (view.state) {
      case "loading":
        return {
          onPress: () => downloads.stop(day.date, kind),
          a11y: `Stop downloading ${label}`,
          icon: (
            <Svg width={size} height={size} viewBox="0 0 22 22">
              <Circle cx={11} cy={11} r={R} fill="none" stroke={colors.border} strokeWidth={2.5} />
              <Circle
                cx={11}
                cy={11}
                r={R}
                fill="none"
                stroke={colors.primary}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeDasharray={`${C * (view.fraction ?? 0.05)} ${C}`}
                transform="rotate(-90 11 11)"
              />
              <Rect x={8} y={8} width={6} height={6} rx={1} fill={colors.primary} />
            </Svg>
          ),
        };
      case "stopped":
        return {
          onPress: () => chooseStopped(day.date, kind, view.fraction),
          a11y: `${label} download stopped. Resume or delete it`,
          icon: <RotateCw size={size - 2} color={colors.primary} />,
        };
      case "kept":
        return {
          onPress: () => confirmRemoveRecording(day.date, kind),
          a11y: `${label} is on this phone. Remove it`,
          icon: (
            <Svg width={size} height={size} viewBox="0 0 24 24">
              <Circle cx={12} cy={12} r={10} fill={colors.primary} />
              <Path
                d="m8 12 3 3 5-6"
                fill="none"
                stroke={colors.primaryForeground}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          ),
        };
      default:
        return {
          onPress: () => downloads.start(day, kind),
          a11y: saved
            ? `Download ${label} to this phone`
            : `Download ${label} to this phone and save the day`,
          icon: <ArrowDownToLine size={size - 2} color={colors.mutedForeground} />,
        };
    }
  })();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      hitSlop={6}
      className="h-10 w-9 items-center justify-center rounded-full active:bg-muted"
    >
      {icon}
    </Pressable>
  );
}

/** The button's second line while a download is in hand; null to show the usual. */
export function downloadNote(view: DownloadView): string | null {
  const pct =
    "fraction" in view && view.fraction !== null ? ` ${Math.round(view.fraction * 100)}%` : "";
  if (view.state === "loading") return `Saving${pct}`;
  if (view.state === "stopped") return `Stopped${pct}`;
  if (view.state === "kept") return "On phone";
  return null;
}
