/**
 * Share images. align.yml draws the day's images each morning with Chromium
 * (packages/share-card) and uploads them to /api/share/<date>/<format>. A chosen line or
 * a moment in the audio would need drawing on demand, which nothing does, so only the
 * day's Status image is offered.
 */
import type { Day } from "@dh/core";

export type ShareImageRequest = {
  day: Day;
  /** A single line (index into `day.verses`), or the Rahao/opening when omitted. */
  verse?: number;
  /** WhatsApp Status is 9:16; a line card is square. */
  format: "status" | "line";
  /** A moment in the recitation. */
  at?: number;
};

export function imageOffered(request: ShareImageRequest): boolean {
  return request.format === "status";
}

/** The day's Status image, or null when it isn't drawn (a day the aligner hasn't run on). */
export async function makeShareImage(request: ShareImageRequest): Promise<Blob | null> {
  if (!imageOffered(request)) return null;
  const res = await fetch(`/api/share/${request.day.date}/status`).catch(() => null);
  return res?.ok ? res.blob() : null;
}
