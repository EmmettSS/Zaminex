import React from "react";
import { X } from "lucide-react";
export function FilterField({
  label,
  active,
  onClear,
  children,
}: {
  label: string;
  active: boolean;
  onClear: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-1.5">
      <div className="flex min-h-5 items-center justify-between gap-2">
        <span className="text-xs font-medium text-foreground">{label}</span>
        <button
          type="button"
          aria-label={`پاک‌کردن ${label}`}
          title={`پاک‌کردن ${label}`}
          disabled={!active}
          onClick={onClear}
          className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:invisible disabled:pointer-events-none"
        >
          <X size="0.875rem" />
        </button>
      </div>
      {children}
    </div>
  );
}
