import { useToastFeedback } from '../../lib/useToastFeedback';
import React, { useEffect, useId, useState } from "react";
import { Search, SlidersHorizontal, X, ChevronDown } from "lucide-react";
import { FilterField } from "./FilterField";
import { DealTypeMultiSelect } from "./DealTypeMultiSelect";
import { Btn } from "../ui/Btn";
import { Card } from "../ui/Card";
import { Input } from "../ui/Input";
import { SelectField } from "../ui/SelectField";
import { SearchLocations } from "./SearchLocations";
import {
  DynamicSearchFilters,
  useSearchSchemaState,
} from "../ui/DynamicSearchFilters";
import type { SearchFilterDef } from "../ui/DynamicSearchFilters";
import {
  attributeValues,
  searchChips,
  validateSearchValues,
} from "../../lib/searchFilters";
import type { SearchValues } from "../../lib/searchFilters";
import {
  dealFinancialRanges,
  selectionFinancialType,
  clearUnavailableFinancialRanges,
} from "../../lib/dealFinancialRanges";
import type { FinancialRangeField } from "../../lib/dealFinancialRanges";

type Option = {
  id: string | number;
  displayName: string;
  financialFields?: FinancialRangeField[];
};
type Extra = {
  key: string;
  label: string;
  options: { label: string; value: string }[];
  render?: (
    value: string,
    onChange: (value: string) => void,
  ) => React.ReactNode;
};
const areaDef: SearchFilterDef = {
  id: -1,
  name: "area",
  displayName: "متراژ",
  dataType: "decimal",
  filterType: "range",
  unit: "متر مربع",
  isCore: true,
  coreField: "area",
  sortOrder: 0,
  options: [],
};
const withoutArea = (defs: SearchFilterDef[]) =>
  defs.filter((f) => !(f.isCore && f.coreField === "area"));
const prefixed = (defs: SearchFilterDef[], prefix: string) =>
  defs.map((f) => ({ ...f, name: prefix + f.name }));
const areaConditions = (values: SearchValues) => ({
  ...values,
  area_min: values.areaMin || "",
  area_max: values.areaMax || "",
});

export function SearchPanel({
  mode,
  catalog,
  applied,
  onApply,
  extras = [],
  csrfToken,
  busy = false,
  total,
  toolbar,
}: {
  mode: "properties" | "files";
  catalog?: { propertyTypes: Option[]; dealTypes: Option[] } | null;
  applied: SearchValues;
  onApply: (values: SearchValues) => void;
  extras?: Extra[];
  csrfToken?: string;
  busy?: boolean;
  total?: number;
  toolbar?: React.ReactNode;
}) {
  const id = useId();
  const [draft, setDraft] = useState<SearchValues>(applied);
  const [expanded, setExpanded] = useState(false);
  const [more, setMore] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const setNotice = useToastFeedback('info');
  useEffect(() => {
    setDraft(applied);
    setErrors({});
  }, [applied]);
  const schema = useSearchSchemaState(
    draft.propertyTypeRef,
    mode === "files" ? draft.dealType : undefined,
    csrfToken,
  );
  const sameTypes =
    (draft.propertyTypeRef || "") === (applied.propertyTypeRef || "") &&
    (mode === "properties" ||
      (draft.dealType || "") === (applied.dealType || ""));
  const previousSchema = useSearchSchemaState(
    sameTypes ? undefined : applied.propertyTypeRef,
    !sameTypes && mode === "files" ? applied.dealType : undefined,
    csrfToken,
  );
  const appliedSchema = sameTypes ? schema : previousSchema;
  const deal = selectionFinancialType(
    draft.dealType || "",
    catalog?.dealTypes || [],
  );
  const ranges = mode === "files" ? dealFinancialRanges(deal) : [];
  const propDefs = withoutArea(schema.propertyFilters),
    fileDefs = schema.dealFilters;
  const financialDefs = (list: typeof ranges): SearchFilterDef[] =>
    list.map((r, i) => ({
      id: -10 - i,
      name: r.prefix,
      displayName: r.label,
      dataType: "integer",
      filterType: "range",
      inputType: "price",
      unit: "تومان",
      isCore: true,
      sortOrder: i,
      options: [],
    }));
  const draftDefs = [
    ...prefixed(propDefs, "attr_"),
    ...prefixed(fileDefs, "fileattr_"),
  ];
  const set = (key: string, value: string) => {
    setDraft((p) => ({ ...p, [key]: value }));
    setErrors({});
  };
  const changeType = (key: "propertyTypeRef" | "dealType", value: string) => {
    const prefix = key === "propertyTypeRef" ? "attr_" : "fileattr_";
    const next = {
      ...Object.fromEntries(
        Object.entries(draft).filter(([k]) => !k.startsWith(prefix)),
      ),
      [key]: value,
    };
    const cleaned =
      key === "dealType"
        ? clearUnavailableFinancialRanges(
            next as SearchValues & { dealType: string },
            selectionFinancialType(value, catalog?.dealTypes || []),
          )
        : next;
    setDraft(cleaned);
    setErrors({});
    setNotice(
      Object.entries(draft).some(
        ([k, v]) => k !== key && Boolean(v) && !cleaned[k],
      )
        ? "ویژگی‌های وابسته به نوع قبلی پاک شدند؛ برای به‌روزرسانی نتایج جست‌وجو را بزنید."
        : "",
    );
  };
  const apply = () => {
    if (schema.loading || schema.error) return;
    const dynamic = validateSearchValues(draftDefs, draft);
    const area = validateSearchValues([areaDef], areaConditions(draft));
    const moneyInput = { ...draft };
    for (const r of ranges)
      for (const suffix of ["Min", "Max"])
        moneyInput[`${r.prefix}_${suffix.toLowerCase()}`] =
          draft[r.prefix + suffix] || "";
    const money = validateSearchValues(financialDefs(ranges), moneyInput);
    const nextErrors = { ...dynamic.errors, ...area.errors, ...money.errors };
    if (Number(area.values.area_min) < 0 || Number(area.values.area_max) < 0)
      nextErrors.area = "متراژ نمی‌تواند منفی باشد.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      setExpanded(true);
      setMore(true);
      return;
    }
    const next: SearchValues = {
      ...dynamic.values,
      areaMin: area.values.area_min,
      areaMax: area.values.area_max,
    };
    for (const r of ranges)
      for (const suffix of ["Min", "Max"])
        next[r.prefix + suffix] =
          money.values[`${r.prefix}_${suffix.toLowerCase()}`];
    onApply(next);
    setNotice("");
  };
  const baseLabels: Record<string, string> = {
    q: "عبارت جست‌وجو",
    propertyTypeRef: "نوع ملک",
    dealType: "نوع معامله",
    city: "شهر",
    district: "محله",
    ...Object.fromEntries(extras.map((e) => [e.key, e.label])),
  };
  const appliedDeal = selectionFinancialType(
    applied.dealType || "",
    catalog?.dealTypes || [],
  );
  const appliedRanges =
    mode === "files" ? dealFinancialRanges(appliedDeal) : [];
  const chipDefs = [
    ...prefixed(withoutArea(appliedSchema.propertyFilters), "attr_"),
    ...prefixed(appliedSchema.dealFilters, "fileattr_"),
  ];
  const chips = searchChips(chipDefs, applied);
  const areaChip = searchChips([areaDef], areaConditions(applied)).map((c) => ({
    ...c,
    keys: ["areaMin", "areaMax"],
  }));
  chips.push(...areaChip);
  for (const r of appliedRanges) {
    const c = searchChips(financialDefs([r]), {
      [r.prefix + "_min"]: applied[r.prefix + "Min"] || "",
      [r.prefix + "_max"]: applied[r.prefix + "Max"] || "",
    });
    chips.push(
      ...c.map((x) => ({ ...x, keys: [r.prefix + "Min", r.prefix + "Max"] })),
    );
  }
  for (const [key, label] of Object.entries(baseLabels))
    if (applied[key]) {
      const options =
        key === "propertyTypeRef"
          ? catalog?.propertyTypes.map((x) => ({
              value: String(x.id),
              label: x.displayName,
            }))
          : key === "dealType"
            ? catalog?.dealTypes.map((x) => ({
                value: String(x.id),
                label: x.displayName,
              }))
            : extras.find((x) => x.key === key)?.options;
      chips.push({
        keys: [key],
        label: `${label}: ${
          (key === "dealType"
            ? applied[key]
                .split(",")
                .map((id) => options?.find((x) => x.value === id)?.label || id)
                .join("، ")
            : options?.find((x) => x.value === applied[key])?.label) ||
          applied[key]
        }`,
      });
    }
  const remove = (keys: string[]) => {
    const next = { ...applied };
    for (const key of keys) delete next[key];
    if (keys.includes("city")) delete next.district;
    if (keys.includes("propertyTypeRef"))
      for (const k of Object.keys(next))
        if (k.startsWith("attr_")) delete next[k];
    if (keys.includes("dealType"))
      for (const k of Object.keys(next))
        if (
          k.startsWith("fileattr_") ||
          /^(sale|rent|deposit)(Min|Max)$/.test(k)
        )
          delete next[k];
    onApply(next);
  };
  const dirty = Object.keys({ ...draft, ...applied }).some(
    (k) => (draft[k] || "") !== (applied[k] || ""),
  );
  const groups = (defs: SearchFilterDef[]) => {
    const facility = defs.filter((f) => f.isFacility);
    const other = defs.filter((f) => !f.isFacility);
    return [
      { label: "مشخصات ملک", defs: other },
      { label: "امکانات", defs: facility },
    ].filter((g) => g.defs.length);
  };
  return (
    <section
      aria-label={
        mode === "files"
          ? "جست‌وجوی پیشرفته فایل عرضه"
          : "جست‌وجوی پیشرفته املاک"
      }
      className="mb-5 space-y-3"
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="min-w-48 flex-1">
            <Input
              ariaLabel={
                mode === "files" ? "جست‌وجوی فایل‌ها" : "جست‌وجوی املاک"
              }
              value={draft.q || ""}
              onChange={(v) => set("q", v)}
              placeholder={
                mode === "files"
                  ? "جست‌وجوی عنوان فایل، ملک یا محله…"
                  : "جست‌وجوی عنوان، کد یا محله…"
              }
              icon={<Search size="1rem" />}
            />
          </div>
          <button
            type="button"
            aria-controls={id}
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
            className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-card px-3 py-2.5 text-sm hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
          >
            <SlidersHorizontal size="1rem" />
            فیلترها
            {chips.length > 0 && (
              <span className="text-primary">
                {chips.length.toLocaleString("fa-IR")}
              </span>
            )}
          </button>
          <Btn
            type="submit"
            size="sm"
            disabled={busy || schema.loading || !!schema.error}
          >
            <Search size="1rem" />
            جست‌وجو
          </Btn>
          {toolbar}
        </div>
        <div id={id} hidden={!expanded}>
          <Card className="space-y-3 p-4">
            <div className="grid grid-cols-1 items-start gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
              {mode === "files" && (
                <DealTypeMultiSelect
                  value={draft.dealType || ""}
                  onChange={(v) => changeType("dealType", v)}
                  dealTypes={catalog?.dealTypes || []}
                />
              )}
              <FilterField
                label="نوع ملک"
                active={Boolean(draft.propertyTypeRef)}
                onClear={() => changeType("propertyTypeRef", "")}
              >
                <SelectField
                  hideLabel
                  label="نوع ملک"
                  placeholder="همه انواع ملک"
                  value={draft.propertyTypeRef || ""}
                  onChange={(v) => changeType("propertyTypeRef", v)}
                  options={(catalog?.propertyTypes || []).map((x) => ({
                    label: x.displayName,
                    value: String(x.id),
                  }))}
                />
              </FilterField>
              {expanded && (
                <SearchLocations
                  city={draft.city || ""}
                  district={draft.district || ""}
                  onChange={(location) => {
                    setDraft((previous) => ({ ...previous, ...location }));
                    setErrors({});
                  }}
                  csrfToken={csrfToken}
                />
              )}
              {mode === "properties" && (
                <DynamicSearchFilters
                  filters={[areaDef]}
                  values={areaConditions(draft)}
                  onChange={(k, v) =>
                    set(k === "area_min" ? "areaMin" : "areaMax", v)
                  }
                  errors={errors}
                />
              )}
            </div>
            {mode === "files" && (
              <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
                <DynamicSearchFilters
                  filters={[areaDef]}
                  values={areaConditions(draft)}
                  onChange={(k, v) =>
                    set(k === "area_min" ? "areaMin" : "areaMax", v)
                  }
                  errors={errors}
                />
                {ranges.map((r) => (
                  <DynamicSearchFilters
                    key={r.prefix}
                    filters={financialDefs([r])}
                    values={{
                      [r.prefix + "_min"]: draft[r.prefix + "Min"] || "",
                      [r.prefix + "_max"]: draft[r.prefix + "Max"] || "",
                    }}
                    onChange={(k, v) =>
                      set(r.prefix + (k.endsWith("_min") ? "Min" : "Max"), v)
                    }
                    errors={errors}
                  />
                ))}
              </div>
            )}
            {mode === "files" && !draft.dealType && (
              <p className="text-xs text-muted-foreground">
                با انتخاب نوع معامله، بازه‌های مالی مرتبط نمایش داده می‌شوند.
              </p>
            )}
            <div className="border-t border-border pt-3">
              <button
                type="button"
                aria-expanded={more}
                aria-controls={id + "-more"}
                onClick={() => setMore((v) => !v)}
                className="flex w-full cursor-pointer items-center justify-between rounded-lg py-2 text-sm font-semibold hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
              >
                ویژگی‌های بیشتر
                <ChevronDown
                  size="1rem"
                  className={
                    more
                      ? "rotate-180 transition-transform"
                      : "transition-transform"
                  }
                />
              </button>
              {schema.error && (
                <div
                  role="alert"
                  className="flex items-center gap-3 text-sm text-destructive"
                >
                  {schema.error}
                  <Btn
                    type="button"
                    size="xs"
                    variant="secondary"
                    onClick={schema.retry}
                  >
                    تلاش دوباره
                  </Btn>
                </div>
              )}
              <div
                id={id + "-more"}
                hidden={!more}
                className="grid grid-cols-1 gap-x-4 gap-y-3 pt-3 sm:grid-cols-2 lg:grid-cols-4"
              >
                {!draft.propertyTypeRef && (
                  <p className="text-xs text-muted-foreground">
                    برای دیدن ویژگی‌های ملک، نوع ملک را انتخاب کنید.
                  </p>
                )}
                {schema.loading && (
                  <p role="status" className="text-sm text-muted-foreground">
                    در حال دریافت ویژگی‌ها…
                  </p>
                )}

                {!schema.loading && !schema.error && (
                  <>
                    {draft.propertyTypeRef && !propDefs.length && (
                      <p className="text-xs text-muted-foreground">
                        برای این نوع ملک ویژگی اختصاصی قابل جست‌وجو تعریف نشده
                        است.
                      </p>
                    )}
                    {groups(propDefs).map((g) => (
                      <fieldset key={g.label} className="contents">
                        <legend className="sr-only">{g.label}</legend>
                        <div className="contents">
                          <DynamicSearchFilters
                            filters={g.defs}
                            values={attributeValues(draft)}
                            onChange={(k, v) => set("attr_" + k, v)}
                            errors={Object.fromEntries(
                              Object.entries(errors)
                                .filter(([k]) => k.startsWith("attr_"))
                                .map(([k, v]) => [k.slice(5), v]),
                            )}
                          />
                        </div>
                      </fieldset>
                    ))}
                    {fileDefs.length > 0 && (
                      <fieldset className="contents">
                        <legend className="sr-only">ویژگی‌های فایل</legend>
                        <div className="contents">
                          <DynamicSearchFilters
                            filters={fileDefs}
                            values={attributeValues(draft, "fileattr_")}
                            onChange={(k, v) => set("fileattr_" + k, v)}
                            errors={Object.fromEntries(
                              Object.entries(errors)
                                .filter(([k]) => k.startsWith("fileattr_"))
                                .map(([k, v]) => [k.slice(9), v]),
                            )}
                          />
                        </div>
                      </fieldset>
                    )}
                  </>
                )}
                {extras.length > 0 && (
                  <fieldset className="contents">
                    <legend className="sr-only">فیلترهای تکمیلی</legend>
                    <div className="contents">
                      {extras.map((x) => (
                        <FilterField
                          key={x.key}
                          label={x.label}
                          active={Boolean(draft[x.key])}
                          onClear={() => set(x.key, "")}
                        >
                          {x.render ? (
                            x.render(draft[x.key] || "", (v) => set(x.key, v))
                          ) : (
                            <SelectField
                              hideLabel
                              label={x.label}
                              placeholder="همه"
                              value={draft[x.key] || ""}
                              onChange={(v) => set(x.key, v)}
                              options={x.options}
                            />
                          )}
                        </FilterField>
                      ))}
                    </div>
                  </fieldset>
                )}
              </div>
            </div>
            
            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
              <Btn
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  onApply({});
                  setNotice("");
                }}
              >
                پاک‌کردن فیلترها
              </Btn>
              {dirty && (
                <span className="text-xs text-muted-foreground">
                  تغییرات هنوز در نتایج اعمال نشده‌اند
                </span>
              )}
            </div>
          </Card>
        </div>
      </form>
      <div
        className="flex flex-wrap items-center gap-2"
        aria-label="شرط‌های اعمال‌شده"
      >
        {total !== undefined && (
          <span className="ml-1 text-xs text-muted-foreground" role="status">
            {busy
              ? "در حال جست‌وجو…"
              : `${total.toLocaleString("fa-IR")} ${mode === "files" ? "فایل" : "ملک"}`}
          </span>
        )}
        {chips.map((c) => (
          <button
            type="button"
            key={c.keys.join(",")}
            onClick={() => remove(c.keys)}
            aria-label={`حذف ${c.label}`}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-secondary/50 px-2.5 py-1.5 text-xs hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
          >
            {c.label}
            <X size="0.875rem" />
          </button>
        ))}
      </div>
    </section>
  );
}
