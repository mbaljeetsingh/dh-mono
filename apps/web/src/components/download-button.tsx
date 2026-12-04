import { Download } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { fetchDayImage } from "@/lib/day-image";

/** Saves the day's image, the one Share sends. */
export function DownloadButton({ date }: { date: string }) {
  const [missing, setMissing] = useState(false);

  async function download() {
    const file = await fetchDayImage(date);
    if (!file) {
      setMissing(true);
      setTimeout(() => setMissing(false), 2500);
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    // Later, not now: revoking at once can cancel the download.
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  }

  return (
    <>
      <span
        role="status"
        className="absolute top-full left-0 text-xs sm:right-0 sm:left-auto whitespace-nowrap"
      >
        {missing && (
          <span className="rounded-md bg-popover px-2 py-1 text-muted-foreground shadow-sm">
            No image for this day yet
          </span>
        )}
      </span>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Download image"
        onClick={() => void download()}
      >
        <Download />
      </Button>
    </>
  );
}
