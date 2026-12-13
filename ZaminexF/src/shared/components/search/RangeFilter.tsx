import React, { useId, useState } from "react";
import {
  ChevronDown,
  DollarSign,
  ArrowLeftRight,
  CalendarDays,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../../app/components/ui/popover";
import { Input } from "../ui/Input";
import { JalaliDateInput } from "../ui/JalaliDateInput";
import { validateSearchValues } from "../../lib/searchFilters";
import { formatJalali } from "../../lib/jdate";
import type { SearchFilterDef } from "../ui/DynamicSearchFilters";
export type RangeValue = { min: string; max: string };
export function RangeFilter({
  label,
  unit,
  value,
  onChange,
  dataType = "decimal",
  isPrice = false,
  placeholder,
}: {
  label: string;
  unit?: string;
  value: RangeValue;
  onChange: (value: RangeValue) => void;
  dataType?: string;
  isPrice?: boolean;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false),
    [local, setLocal] = useState(value),
    [error, setError] = useState("");
  const errorId = useId();
  const caption = label + (unit ? ` (${unit})` : "");
  const display = (v: string) =>
    dataType === "date"
      ? formatJalali(v)
      : Number.isFinite(Number(v))
        ? Number(v).toLocaleString("fa-IR", { maximumFractionDigits: 10 })
        : v;
  const summary = [
    value.min ? `از ${display(value.min)}` : "",
    value.max ? `تا ${display(value.max)}` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const changeOpen = (next: boolean) => {
    setOpen(next);
    setLocal(value);
    setError("");
  };
  const apply = () => {
    const def: SearchFilterDef = {
      id: 0,
      name: "range",
      displayName: label,
      dataType,
      filterType: "range",
      unit,
      inputType: isPrice ? "price" : undefined,
      isCore: false,
      sortOrder: 0,
      options: [],
    };
    const result = validateSearchValues([def], {
      range_min: local.min,
      range_max: local.max,
    });
    if (result.errors.range) {
      setError(result.errors.range);
      return;
    }
    onChange({ min: result.values.range_min, max: result.values.range_max });
    setOpen(false);
  };
  const Icon = isPrice
    ? DollarSign
    : dataType === "date"
      ? CalendarDays
      : ArrowLeftRight;
  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`بازه ${label}`}
          className={`flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xl border border-input bg-input-background px-3 py-2.5 text-right text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${open ? "border-primary ring-2 ring-ring" : summary ? "border-primary/50" : "border-input"}`}
        >
          <Icon size="1rem" className="shrink-0 text-muted-foreground" />
          <span
            className={`min-w-0 flex-1 truncate ${summary ? "font-medium text-foreground" : "text-muted-foreground"}`}
            title={summary ? `${caption}: ${summary}` : undefined}
          >
            {summary || placeholder || `بازه ${label}`}
          </span>
          <ChevronDown
            size="1rem"
            className={`shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        dir="rtl"
        aria-label={`تنظیم بازه ${label}`}
        className="w-72 max-w-[calc(100vw-2rem)] space-y-3 rounded-2xl border-border bg-card p-3 shadow-xl"
      >
        <p className="text-xs font-semibold">{label}</p>
        {(["min", "max"] as const).map((key, index) => (
          <div key={key}>
            {dataType === "date" ? (
              <JalaliDateInput
                ariaLabel={`${index ? "حداکثر" : "حداقل"} ${caption}`}
                label={`${index ? "حداکثر" : "حداقل"} ${caption}`}
                value={local[key]}
                onChange={(v) => {
                  setLocal((p) => ({ ...p, [key]: v }));
                  setError("");
                }}
              />
            ) : (
              <Input
                label={`${index ? "حداکثر" : "حداقل"} ${caption}`}
                ariaLabel={`${index ? "حداکثر" : "حداقل"} ${caption}`}
                placeholder={index ? "حداکثر" : "حداقل"}
                isPrice={isPrice}
                value={local[key]}
                onChange={(v) => {
                  setLocal((p) => ({ ...p, [key]: v }));
                  setError("");
                }}
              />
            )}
          </div>
        ))}
        {error && (
          <p id={errorId} role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={apply}
            className="min-h-9 flex-1 cursor-pointer rounded-xl bg-primary px-3 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring"
          >
            اعمال
          </button>
          <button
            type="button"
            onClick={() => {
              onChange({ min: "", max: "" });
              setLocal({ min: "", max: "" });
              setError("");
              setOpen(false);
            }}
            className="min-h-9 flex-1 cursor-pointer rounded-xl border border-border px-3 py-2 text-xs hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
          >
            پاک‌کردن
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
