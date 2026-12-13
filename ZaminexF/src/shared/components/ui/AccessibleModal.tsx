import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

type AccessibleModalProps = {
  open: boolean;
  dismissible?: boolean;
  fullScreen?: boolean;
  title: string;
  subtitle?: string;
  titleAside?: React.ReactNode;
  onClose: () => void;
  maxWidthClass?: string;
  closeOnBackdrop?: boolean;
  children: React.ReactNode;
};

const openModalStack: symbol[] = [];

const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "[href]",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

export function AccessibleModal({
  open,
  dismissible = true,
  fullScreen = false,
  title,
  subtitle,
  titleAside,
  onClose,
  maxWidthClass = "max-w-2xl",
  closeOnBackdrop = true,
  children,
}: AccessibleModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const tokenRef = useRef<symbol>(Symbol("supply-modal"));
  const dismissibleRef = useRef(dismissible);
  dismissibleRef.current = dismissible;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const token = tokenRef.current;
    openModalStack.push(token);
    const activeEl = document.activeElement as HTMLElement | null;
    previousFocusRef.current = activeEl && typeof activeEl.focus === "function" ? activeEl : null;

    const focusTimer = window.setTimeout(() => {
      const container = dialogRef.current;
      if (!container) return;
      const first = container.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      (first || container).focus();
    }, 0);

    function handleKeyDown(event: KeyboardEvent) {
      if (openModalStack[openModalStack.length - 1] !== token) return;
      if (event.key === "Escape") {
        // Portalled selects and menus own Escape while their popup is open.
        if (event.target instanceof Element && event.target.closest('[role="listbox"], [role="menu"]')) return;
        event.preventDefault();
        event.stopPropagation();
        if(dismissibleRef.current)onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const container = dialogRef.current;
      if (!container) return;
      const items = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (!items.length) {
        event.preventDefault();
        container.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (!container.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown, true);
      const idx = openModalStack.lastIndexOf(token);
      if (idx !== -1) openModalStack.splice(idx, 1);
      const target = previousFocusRef.current;
      if (target && document.contains(target)) {
        target.focus();
      }
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs ${fullScreen ? "p-0" : "p-4"}`}
      onMouseDown={(event) => {
        if (dismissible && closeOnBackdrop && event.target === event.currentTarget) onClose();
      }}
      dir="rtl"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`flex flex-col overflow-hidden border border-border bg-card text-foreground shadow-xl outline-none ${fullScreen ? "h-dvh max-h-dvh w-screen max-w-none rounded-none" : `max-h-[90vh] w-full ${maxWidthClass} rounded-2xl`}`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
            <h2 id={titleId} className="text-base font-bold text-foreground">
              {title}
            </h2>
            {titleAside}
            </div>
            {subtitle ? (
              <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
            ) : null}
          </div>
          {dismissible ? <button
            type="button"
            aria-label="بستن پنجره"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <X size="1rem" />
          </button> : null}
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}
