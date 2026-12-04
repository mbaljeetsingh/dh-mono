import type { ShareContent } from "@dh/core";
import { Check, Share2 } from "lucide-react";
import { type ComponentProps, useState } from "react";

import { Button } from "@/components/ui/button";
import { fetchDayImage, shareableDayImage } from "@/lib/day-image";

/**
 * Share: the device's own share sheet, on phones and computers. A whole day (`imageOf`) goes
 * as its image, alone: some apps drop the picture when text comes with it. Everything else
 * goes as text and a link, which a browser without a share sheet copies instead.
 */
export function ShareButton({
  content,
  imageOf,
  label,
  children,
  ...props
}: {
  content: ShareContent;
  /** The date whose image to share. */
  imageOf?: string;
  label: string;
} & Omit<ComponentProps<typeof Button>, "content">) {
  const [copied, setCopied] = useState(false);

  // Started before the click lands, so the share sheet opens sooner.
  const prepare = () => {
    if (imageOf && "canShare" in navigator) void fetchDayImage(imageOf);
  };

  async function share() {
    const file = imageOf && "canShare" in navigator ? await shareableDayImage(imageOf) : null;
    if (file && (await shared({ files: [file] }))) return;
    if ("share" in navigator && (await shared(content))) return;
    try {
      await navigator.clipboard.writeText(`${content.text}\n\n${content.url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Refused: nothing more to try.
    }
  }

  return (
    <Button
      {...props}
      aria-label={copied ? "Copied" : label}
      onPointerEnter={prepare}
      onPointerDown={prepare}
      onClick={() => void share()}
    >
      {copied ? <Check /> : <Share2 />}
      {children}
    </Button>
  );
}

/** Opens the share sheet. False when the browser refused; closing the sheet is not a refusal. */
async function shared(data: ShareData): Promise<boolean> {
  try {
    await navigator.share(data);
    return true;
  } catch (error) {
    return error instanceof Error && error.name === "AbortError";
  }
}
