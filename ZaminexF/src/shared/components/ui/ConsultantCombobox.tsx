import { Popover, PopoverTrigger, PopoverContent } from "../../../app/components/ui/popover";
import { ChevronDown, Search, Check, ChevronUp, MoreVertical, X } from "lucide-react";
import React, { useState, useEffect, useRef, useCallback, useMemo, useId } from "react";
import { Badge } from "./Badge";
import { ProfileAvatar } from "./ProfileAvatar";
import { Input } from "./Input";
import { cx } from "../../lib/utils";
import { fuzzyFilter } from "../../lib/fuzzySearch";
import { userRoleLabel } from "../../lib/permissions";
function ConsultantCombobox({
  value,
  onChange,
  label,
  required,
  disabled,
  error,
  loading = false,
  personLabel = "کارشناس",
  consultants,
  allowedRoles = ["AGENT", "RANGE_MANAGER"],
}: {
  value: string;
  onChange: (v: string) => void;
  label?: string;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  loading?: boolean;
  personLabel?: string;
  /** Role codes the picker may offer; a general manager is listed only where the caller allows it. */
  allowedRoles?: string[];
  consultants: Array<{
    id: string | number;
    full_name?: string;
    role?: string;
    user?: {
      id?: string | number;
      first_name?: string;
      last_name?: string;
      username?: string;
      role?: string;
    };
    branch?: string;
    range_names?: string[];
    is_active?: boolean;
    profile_image?: string | null;
  }>;
}) {
  const fieldId = useId();
  const errorId = `${fieldId}-error`;
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(0);

  const assignableConsultants = consultants.filter((c) => {
    const r = (c.user?.role ?? c.role ?? "").toString().toUpperCase();
    return !r || allowedRoles.includes(r);
  });

  const consultantItems = assignableConsultants.map((c) => {
    const name =
      c.full_name?.trim() ||
      `${c.user?.first_name || ""} ${c.user?.last_name || ""}`.trim() ||
      `${personLabel} نامشخص`;

    const branch = c.branch || "";
    const role = userRoleLabel((c.user?.role ?? c.role ?? "").toString());

    return {
      id: String(c.user?.id || c.id),
      name,
      role,
      branch,
      ranges: c.range_names?.length ? `رنج [${c.range_names.join(" | ")}]` : "",
      imageUrl: c.profile_image ?? null,
      active: c.is_active ?? true,
      avatar:
        name
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((part) => part[0]?.toUpperCase() || "")
          .join("") || "??",
    };
  });

  const selected = useMemo(() => consultantItems.find((c) => c.id === String(value)), [consultantItems, value]);
  const filtered = useMemo(
    () => fuzzyFilter(consultantItems, q, (c) => `${c.name} ${c.role} ${c.ranges} ${c.branch}`),
    [consultantItems, q]
  );

  useEffect(() => {
    if (open) {
      setFocused(0);
    } else {
      setQ("");
    }
  }, [open]);

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setFocused((p) => Math.min(p + 1, filtered.length - 1));
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setFocused((p) => Math.max(p - 1, 0));
    }
    if (e.key === "Enter" && filtered[focused]) {
      e.preventDefault();
      onChange(filtered[focused].id);
      setOpen(false);
    }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setOpen(false); }
  };

  const hl = (text: string) => {
    if (!q) return <>{text}</>;
    const i = text.toLowerCase().indexOf(q.toLowerCase());
    if (i === -1) return <>{text}</>;
    return (
      <>
        {text.slice(0, i)}
        <mark className="bg-primary/20 text-primary rounded-sm not-italic">
          {text.slice(i, i + q.length)}
        </mark>
        {text.slice(i + q.length)}
      </>
    );
  };

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {label && (
        <label htmlFor={fieldId} className="text-sm font-medium text-foreground">
          {label}
          {required && <span className="text-primary mr-1">*</span>}
        </label>
      )}
      <Popover open={open && !disabled} onOpenChange={setOpen}>
      <div className="relative">
        <PopoverTrigger asChild><button
          type="button"
          id={fieldId}
          aria-label={label ? `${label} ${selected?.name || `انتخاب ${personLabel}…`}` : undefined}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          disabled={disabled}
          className={cx(
            "w-full min-w-0 h-11 min-h-11 px-3.5 py-2 rounded-xl border border-input bg-input-background text-right text-sm flex items-center justify-between gap-2 outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring transition-colors",
            disabled ? "opacity-60 cursor-not-allowed" : "hover:border-primary/30"
          )}
        >
          {selected ? (
            <>
              <ProfileAvatar imageUrl={selected.imageUrl} initials={selected.avatar} size="xs" />
              <span className="min-w-0 flex-1 truncate text-start font-medium" title={selected.name}>{selected.name}</span>
            </>
          ) : (
            <span className="flex-1 text-muted-foreground">{loading ? "در حال بارگذاری…" : `انتخاب ${personLabel}…`}</span>
          )}
          <ChevronDown
            size="1rem"
            className={cx(
              "text-muted-foreground transition-transform flex-shrink-0",
              open && "rotate-180"
            )}
          />
        </button></PopoverTrigger>

        {open && !disabled && (
          <PopoverContent align="start" sideOffset={4} dir="rtl"
            onOpenAutoFocus={event => { event.preventDefault(); inputRef.current?.focus(); }}
            className="z-[200] w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] max-h-[var(--radix-popover-content-available-height)] bg-card rounded-xl border border-border shadow-lg overflow-hidden p-0">
            <div className="p-2 border-b border-border">
              <div className="relative">
                <Search
                  size="1rem"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  ref={inputRef}
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setFocused(0);
                  }}
                  onKeyDown={handleKey}
                  placeholder="جستجوی نام، نقش، شعبه…"
                  className="w-full pr-8 pl-3 py-2 text-sm border border-input bg-input-background rounded-lg outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-ring"
                />
              </div>
            </div>

            <div className="max-h-[min(13rem,calc(var(--radix-popover-content-available-height)-4rem))] overflow-y-auto py-1">
              {filtered.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">
                  {loading ? "در حال بارگذاری…" : `${personLabel} یافت نشد`}
                </p>
              ) : (
                filtered.map((c, i) => (
                  <button
                    key={c.id}
                    type="button"
                    onMouseEnter={() => setFocused(i)}
                    onClick={() => {
                      onChange(c.id);
                      setOpen(false);
                    }}
                    className={cx(
                      "w-full flex items-center gap-3 px-3 py-2.5 text-right transition-colors",
                      i === focused ? "bg-secondary" : "hover:bg-secondary/50"
                    )}
                  >
                    <ProfileAvatar imageUrl={c.imageUrl} initials={c.avatar} size="sm" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium">{hl(c.name)}</p>
                      <p className="text-xs text-muted-foreground">
                        {[c.role, c.ranges, c.branch].filter(Boolean).join("، ")}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <div
                        className={cx(
                          "w-1.5 h-1.5 rounded-full",
                          c.active ? "bg-emerald-400" : "bg-muted-foreground"
                        )}
                      />
                      {String(value) === c.id && <Check size="1rem" className="text-primary" />}
                    </div>
                  </button>
                ))
              )}
            </div>
          </PopoverContent>
        )}
      </div>
      </Popover>
      {error && <p id={errorId} role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-2.5 py-2 text-xs leading-relaxed text-destructive">{error}</p>}
    </div>
  );
}

export { ConsultantCombobox };
