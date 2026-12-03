import { Copy, Download, Image, Link2, MessageCircle, Share2 } from "lucide-react";
import { cloneElement, type ReactElement, useEffect, useState } from "react";

import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { makeShareImage, type ShareImageRequest, shareImagesReady } from "@/lib/share-image";
import { type ShareContent, whatsappUrl, withLink } from "@/lib/share";
import { cn } from "@/lib/utils";

/** Copy to the clipboard; false if the browser refused. */
export async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** The phone's own share sheet, where there is one. */
export function canShareNatively(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.share === "function";
}

/**
 * Whether Share should go straight to the system share sheet: phones and tablets (a coarse
 * pointer) that have one. Desktop browsers with navigator.share keep our menu, where Copy
 * text and Copy link are one click.
 */
function sharesDirectly(): boolean {
  return canShareNatively() && matchMedia("(pointer: coarse)").matches;
}

export async function shareNatively(content: ShareContent): Promise<void> {
  try {
    await navigator.share({ title: content.title, text: content.text, url: content.url });
  } catch {
    // Dismissed by the reader, or refused: nothing to do.
  }
}

/** "Copied" for a moment on whichever item was used, announced to screen readers. */
export function useFlash(): [string | null, (key: string) => void] {
  const [flash, setFlash] = useState<string | null>(null);
  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => setFlash(null), 1600);
    return () => clearTimeout(id);
  }, [flash]);
  return [flash, setFlash];
}

/**
 * Share. On phones, the button opens the system share sheet directly (the Web Share API).
 * Elsewhere it opens our menu: the share sheet if the browser has one, WhatsApp, Copy text
 * and Copy link. Share images come from packages/share-card and show as coming soon until
 * they're wired in (src/lib/share-image.ts).
 */
export function ShareMenu({
  content,
  copyText,
  moment,
  image,
  trigger,
  title = "Share",
  className,
}: {
  content: ShareContent;
  /** What "Copy text" copies, if more than the share text (the whole shabad). */
  copyText?: string;
  /** A link to the moment playing, e.g. "Link at 2:04". */
  moment?: { label: string; url: string } | null;
  image: ShareImageRequest;
  trigger: ReactElement;
  title?: string;
  /** "dark" inside Now Playing: the menu is portalled out of its dark subtree. */
  className?: string;
}) {
  const [flash, setFlash] = useFlash();
  const [native, setNative] = useState(false);
  const [direct, setDirect] = useState(false);
  // After hydration: the server can't know the device, and the HTML must match.
  useEffect(() => {
    setNative(canShareNatively());
    setDirect(sharesDirectly());
  }, []);

  async function copied(key: string, text: string) {
    setFlash((await copy(text)) ? key : `${key}-failed`);
  }

  async function downloadImage() {
    const blob = await makeShareImage(image);
    if (!blob) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `hukamnama-${image.day.date}.png`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  if (direct) {
    return cloneElement(trigger as ReactElement<{ onClick?: () => void }>, {
      onClick: () => void shareNatively(content),
    });
  }

  return (
    <Popover>
      <PopoverTrigger render={trigger} />
      <PopoverContent className={className}>
        <PopoverTitle className="px-2 pt-1 pb-1.5 text-xs font-semibold text-subtle-foreground">
          {title}
        </PopoverTitle>
        <ul className="flex flex-col">
          {native && (
            <Item icon={<Share2 />} onClick={() => void shareNatively(content)}>
              Share…
            </Item>
          )}
          <Item icon={<MessageCircle />} href={whatsappUrl(content)}>
            WhatsApp
          </Item>
          <Item
            icon={<Copy />}
            onClick={() => void copied("text", copyText ?? withLink(content))}
            done={flash === "text"}
          >
            Copy text
          </Item>
          <Item
            icon={<Link2 />}
            onClick={() => void copied("link", content.url)}
            done={flash === "link"}
          >
            Copy link
          </Item>
          {moment && (
            <Item
              icon={<Link2 />}
              onClick={() => void copied("moment", moment.url)}
              done={flash === "moment"}
            >
              {moment.label}
            </Item>
          )}
          <li role="separator" className="my-1 h-px bg-border" />
          <Item icon={<Image />} disabled={!shareImagesReady} soon={!shareImagesReady}>
            Status image
          </Item>
          <Item
            icon={<Download />}
            disabled={!shareImagesReady}
            soon={!shareImagesReady}
            onClick={() => void downloadImage()}
          >
            Download image
          </Item>
        </ul>
        <p role="status" className="sr-only">
          {flash?.endsWith("-failed") ? "Couldn't copy" : flash ? "Copied" : ""}
        </p>
      </PopoverContent>
    </Popover>
  );
}

function Item({
  icon,
  children,
  onClick,
  href,
  disabled,
  soon,
  done,
}: {
  icon: ReactElement;
  children: React.ReactNode;
  onClick?: () => void;
  href?: string;
  disabled?: boolean;
  soon?: boolean;
  done?: boolean;
}) {
  const cls = cn(
    "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 [&_svg]:size-4 [&_svg]:text-muted-foreground",
    disabled && "pointer-events-none opacity-60",
  );
  const inner = (
    <>
      {icon}
      <span className="flex-1">{children}</span>
      {soon && (
        <span className="rounded-full bg-muted px-1.5 py-0.5 text-[0.65rem] font-medium text-muted-foreground">
          Coming soon
        </span>
      )}
      {done && <span className="text-xs font-medium text-success">Copied</span>}
    </>
  );
  return (
    <li>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className={cls}>
          {inner}
        </a>
      ) : (
        <button type="button" className={cls} onClick={onClick} disabled={disabled}>
          {inner}
        </button>
      )}
    </li>
  );
}
