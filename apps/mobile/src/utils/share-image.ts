/**
 * The WhatsApp Status image: coming soon.
 *
 * packages/share-card is being built to draw it (the "Darbar" frame, always
 * light; docs/frames.html). When it lands, this is the one function to wire:
 * render the card for the day, or for one line, to a PNG on this phone and
 * return its file URI for the share sheet. Until then it returns null and the
 * share menu says "coming soon".
 */
import type { Day } from "@dh/core";

export const STATUS_IMAGE_READY = false;

export async function statusImage(_day: Day, _verse?: number): Promise<string | null> {
  return null;
}
