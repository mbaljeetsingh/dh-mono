import { dayImage } from "@dh/core";

/**
 * Browsers open the share sheet only within a few seconds of the tap (Safari is strictest),
 * so a slow download gives way to sharing the text and link.
 */
const WAIT_MS = 2500;

const files = new Map<string, Promise<File | null>>();

/** The day's share image, fetched once; null when it isn't drawn yet or can't be reached. */
export function fetchDayImage(date: string): Promise<File | null> {
  let file = files.get(date);
  if (!file) {
    file = load(date);
    files.set(date, file);
    // Not kept when missing: it may be drawn while the page is open.
    void file.then((f) => f ?? files.delete(date));
  }
  return file;
}

async function load(date: string): Promise<File | null> {
  const { path, filename } = dayImage(date);
  try {
    const res = await fetch(path);
    return res.ok ? new File([await res.blob()], filename, { type: "image/png" }) : null;
  } catch {
    return null;
  }
}

/** The image if this browser can share it and it arrives in time for the share sheet. */
export async function shareableDayImage(date: string): Promise<File | null> {
  const file = await Promise.race([
    fetchDayImage(date),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), WAIT_MS)),
  ]);
  return file && navigator.canShare?.({ files: [file] }) ? file : null;
}
