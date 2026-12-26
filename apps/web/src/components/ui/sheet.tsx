import { Dialog } from "@base-ui/react/dialog";
import { XIcon } from "lucide-react";
import { useRef } from "react";
import type * as React from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * A modal panel on Base UI's Dialog (focus trap, Escape, scroll lock). `side="bottom"` is
 * a sheet from the bottom on phones that becomes a centred dialog on wider screens;
 * `side="right"` is a side panel on wide screens and a bottom sheet on phones.
 */
const Sheet = Dialog.Root;
const SheetTrigger = Dialog.Trigger;
const SheetClose = Dialog.Close;

function SheetContent({
  side = "bottom",
  className,
  children,
  closeLabel = "Close",
  ...props
}: Dialog.Popup.Props & { side?: "bottom" | "right"; closeLabel?: string }) {
  // Focus the panel itself on open: focusing its first button drew a focus ring that read
  // as that button being picked.
  const panel = useRef<HTMLDivElement>(null);
  return (
    <Dialog.Portal>
      <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/40 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
      <Dialog.Popup
        ref={panel}
        initialFocus={panel}
        className={cn(
          "fixed z-50 flex max-h-[88dvh] flex-col overflow-hidden bg-popover text-popover-foreground shadow-xl outline-none",
          "transition-[transform,opacity] duration-200 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0",
          // Phones: a sheet from the bottom.
          "inset-x-0 bottom-0 rounded-t-2xl data-ending-style:translate-y-8 data-starting-style:translate-y-8",
          side === "bottom" &&
            "sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-[min(560px,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:data-ending-style:-translate-y-[48%] sm:data-starting-style:-translate-y-[48%]",
          side === "right" &&
            "sm:inset-y-0 sm:right-0 sm:left-auto sm:max-h-none sm:w-[380px] sm:rounded-none sm:rounded-l-2xl sm:data-ending-style:translate-x-8 sm:data-ending-style:translate-y-0 sm:data-starting-style:translate-x-8 sm:data-starting-style:translate-y-0",
          className,
        )}
        {...props}
      >
        {children}
        <Dialog.Close
          render={<Button variant="ghost" size="icon-sm" className="absolute top-3 right-3" />}
          aria-label={closeLabel}
        >
          <XIcon />
        </Dialog.Close>
      </Dialog.Popup>
    </Dialog.Portal>
  );
}

function SheetTitle({ className, ...props }: Dialog.Title.Props) {
  return (
    <Dialog.Title className={cn("font-display text-base/6 font-semibold", className)} {...props} />
  );
}

function SheetDescription({ className, ...props }: Dialog.Description.Props) {
  return (
    <Dialog.Description className={cn("text-sm text-muted-foreground", className)} {...props} />
  );
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-col gap-1 border-b px-5 pt-4 pb-3 pr-12", className)}
      {...props}
    />
  );
}

function SheetBody({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("flex-1 overflow-y-auto px-5 py-4", className)} {...props} />;
}

export {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
};
