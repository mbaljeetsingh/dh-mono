import type { ShareContent } from "@dh/core";
import { Check, Share2 } from "lucide-react";
import { type ComponentProps, useState } from "react";

import { Button } from "@/components/ui/button";
import { fetchDayImage, shareableDayImage } from "@/lib/day-image";

/**
 * Share: the device's own share sheet, on phones and computers. A whole day (`imageOf`) goes
 * as its image, with the text and link on phones and tablets. On a computer it goes alone: given
 * text too, WhatsApp on a Mac pastes the file's path and attaches the image twice (np-mono).
 * Everything else goes as text and a link, which a browser without a share sheet copies instead.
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
    const text = `${content.text}\n\n${content.url}`;
    const file = imageOf && "canShare" in navigator ? await shareableDayImage(imageOf) : null;
    const touch = matchMedia("(pointer: coarse)").matches;
    if (file && (await shared({ files: [file], ...(touch && { text }) }))) return;
    if ("share" in navigator && (await shared(content))) return;
    try {
      await navigator.clipboard.writeText(text);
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
