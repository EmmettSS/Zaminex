import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AccessibleModal } from "../../../shared/components/ui/AccessibleModal";
import { apiErrorMessage, apiFetch, readJson } from "../../../shared/lib/apiClient";
import { Btn } from "../../../shared/components/ui/Btn";
import { Input } from "../../../shared/components/ui/Input";

type RangeOption = { id: number; name: string };

/** null opts out; an empty array opts in but still needs a valid choice. */
export function DistrictRangePicker({ csrfToken, value, onChange, disabled }: {
  csrfToken: string;
  value: number[] | null;
  onChange: (ids: number[] | null) => void;
  disabled: boolean;
}) {
  const enabled = value !== null;
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<RangeOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setOpen(false);
      setOptions([]);
      setError("");
      setSearch("");
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError("");
    onChange([]);
    (async () => {
      try {
        const response = await apiFetch("/basics/api/districts/range_options/", {
          method: "GET", cache: "no-store", signal: controller.signal,
        }, csrfToken);
        const data = await readJson(response);
        if (!response.ok) throw new Error(apiErrorMessage(data, "دریافت رنج‌ها ناموفق بود."));
        if (!Array.isArray(data) || !data.every(item => Number.isSafeInteger(item.id) && item.id > 0 && typeof item.name === "string")) {
          throw new Error("دریافت رنج‌ها ناموفق بود.");
        }
        if (controller.signal.aborted) return;
        setOptions(data);
        if (data.length === 1) onChange([data[0].id]);
      } catch (cause) {
        if (!controller.signal.aborted) {
          setOptions([]);
          setError(cause instanceof Error ? cause.message : "دریافت رنج‌ها ناموفق بود.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [enabled, csrfToken, retry, onChange]);

  const filtered = options.filter(item => item.name.includes(search.trim()));
  const selectedOptions = options.filter(item => value?.includes(item.id));
  const closePicker = () => {
    setOpen(false);
    setSearch("");
    if (!value?.length) onChange(null);
  };
  return <div className="mt-4 border-t border-border pt-4 space-y-3">
    <label className="flex min-h-11 items-center gap-2 text-sm cursor-pointer">
      <input type="checkbox" className="size-4 accent-primary focus-visible:ring-2 focus-visible:ring-ring" checked={enabled} disabled={disabled}
        onChange={event => {
          onChange(event.target.checked ? [] : null);
          setOpen(event.target.checked);
        }} />
      افزودن خودکار به رنج‌ها
    </label>
    {enabled && !open && <div className="flex flex-wrap items-center gap-2">
      {selectedOptions.map(option => <span key={option.id} className="rounded-lg bg-secondary px-2.5 py-1.5 text-xs">{option.name}</span>)}
      <Btn variant="secondary" size="sm" disabled={disabled} onClick={() => setOpen(true)}>ویرایش رنج‌ها</Btn>
    </div>}
    {enabled && open && createPortal(<AccessibleModal
      open title="انتخاب رنج‌ها" onClose={closePicker} dismissible={!disabled} maxWidthClass="max-w-lg"
    ><div className="space-y-3" aria-busy={loading}>
      <p className="text-xs text-muted-foreground">این محله با ذخیره به رنج‌های انتخابی اضافه می‌شود.</p>
      {loading ? <p role="status" className="text-sm text-muted-foreground">در حال دریافت رنج‌ها…</p>
        : error ? <div className="space-y-2"><p role="alert" className="text-sm text-destructive">{error}</p><Btn size="sm" variant="secondary" disabled={disabled} onClick={() => setRetry(current => current + 1)}>تلاش مجدد</Btn></div>
        : !options.length ? <p role="status" className="text-sm text-muted-foreground">رنج فعالی برای انتخاب در دسترس نیست.</p>
        : options.length === 1 ? <p className="text-sm">{options[0].name}</p>
        : <fieldset disabled={disabled} className="space-y-2">
          <legend className="text-sm font-medium mb-2">رنج‌های مقصد</legend>
          <Input label="جست‌وجوی رنج" placeholder="نام رنج…" value={search} onChange={setSearch} />
          <div className="max-h-56 overflow-y-auto rounded-xl border border-border p-2 space-y-1">
            {filtered.map(option => <label key={option.id} className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm cursor-pointer hover:bg-secondary focus-within:ring-2 focus-within:ring-ring">
              <input type="checkbox" className="size-4 accent-primary" checked={value?.includes(option.id) ?? false}
                onChange={event => onChange(event.target.checked ? [...(value ?? []), option.id] : (value ?? []).filter(id => id !== option.id))} />
              {option.name}
            </label>)}
            {!filtered.length && <p className="p-2 text-sm text-muted-foreground">رنجی با این نام یافت نشد.</p>}
          </div>
          <p className="text-xs text-muted-foreground">{value?.length ? `${value.length.toLocaleString("fa-IR")} رنج انتخاب شده` : "حداقل یک رنج را انتخاب کنید."}</p>
        </fieldset>}
      <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
        <Btn variant="secondary" onClick={closePicker} disabled={disabled}>بستن</Btn>
        <Btn variant="primary" onClick={closePicker} disabled={disabled || loading || !!error || !value?.length}>تأیید انتخاب‌ها</Btn>
      </div>
    </div></AccessibleModal>, document.body)}
  </div>;
}
