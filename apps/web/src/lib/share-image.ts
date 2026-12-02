/**
 * The one seam for share images. `packages/share-card` (built in parallel) will draw the
 * WhatsApp Status and line images with the Darbar frame; when it lands, implement
 * `makeShareImage` with it and flip `shareImagesReady`. The Share menu already offers
 * "Status image" and "Download image" and shows them as coming soon until then.
 */
import type { Day } from "@dh/core";

export type ShareImageRequest = {
  day: Day;
  /** A single line (index into `day.verses`), or the Rahao/opening when omitted. */
  verse?: number;
  /** WhatsApp Status is 9:16; a line card is square. */
  format: "status" | "line";
  /** A moment in the recitation, printed on the card as ▶ m:ss. */
  at?: number;
};

export const shareImagesReady = false;

/** A PNG for the request, or null while share images are not built yet. */
export async function makeShareImage(_request: ShareImageRequest): Promise<Blob | null> {
  return null;
}
