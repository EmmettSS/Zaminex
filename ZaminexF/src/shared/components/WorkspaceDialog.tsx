import { useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";

/** Shared modal boundary for task and navigation dialogs. */
export function WorkspaceDialog({ title, onClose, children, className = "max-w-2xl" }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  const [opener] = useState(() => document.activeElement instanceof HTMLElement ? document.activeElement : null);
  return <Dialog.Root open onOpenChange={open => { if (!open) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm" />
      <Dialog.Content onCloseAutoFocus={event => { if (opener?.isConnected) { event.preventDefault(); opener.focus(); } }} dir="rtl" aria-describedby={undefined} onInteractOutside={event => event.preventDefault()} className={`fixed z-50 top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-2rem)] max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain outline-none ${className}`}>
        <Dialog.Title className="sr-only">{title}</Dialog.Title>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
