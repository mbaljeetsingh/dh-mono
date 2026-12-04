import type { ShareContent } from "@dh/core";
import { Check, Share2 } from "lucide-react";
import { type ComponentProps, useState } from "react";

import { Button } from "@/components/ui/button";

/** Share: the device's own share sheet. A browser without one copies the text and link instead. */
export function ShareButton({
  content,
  label,
  children,
  ...props
}: { content: ShareContent; label: string } & Omit<ComponentProps<typeof Button>, "content">) {
  const [copied, setCopied] = useState(false);

  async function share() {
    try {
      if (navigator.share) return await navigator.share(content);
      await navigator.clipboard.writeText(`${content.text}\n\n${content.url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Dismissed by the reader, or refused: nothing to do.
    }
  }

  return (
    <Button {...props} aria-label={copied ? "Copied" : label} onClick={() => void share()}>
      {copied ? <Check /> : <Share2 />}
      {children}
    </Button>
  );
}
