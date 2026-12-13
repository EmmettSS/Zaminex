import React from "react";
import { X } from "lucide-react";
import { CityCombobox } from "../ui/CityCombobox";
import { UnifiedSelect } from "../ui/UnifiedSelect";
import { useLocationTree } from "../ui/LocationSelect";
import { FilterField } from "./FilterField";
import { Btn } from "../ui/Btn";
export function SearchLocations({
  city,
  district,
  onChange,
  csrfToken,
}: {
  city: string;
  district: string;
  onChange: (location: { city: string; district: string }) => void;
  csrfToken?: string;
}) {
  const draft = { city, district };
  const onCity = (value: string) => onChange({ city: value, district: "" });
  const onDistrict = (value: string) => onChange({ city, district: value });
  const { tree, loading, error, retry } = useLocationTree(csrfToken);
  const cities = (tree || []).flatMap((p) => p.cities || []);
  const districts = cities
    .filter((c) => Boolean(draft.city) && c.displayName === draft.city)
    .flatMap((c) => (c.districts || []).map((d) => d.displayName));
  return (
    <>
      {loading && (
        <p role="status" className="text-xs text-muted-foreground">
          در حال دریافت شهرها و محله‌ها…
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 text-sm text-destructive"
        >
          {error}
          <Btn type="button" size="xs" variant="secondary" onClick={retry}>
            دریافت دوباره موقعیت‌ها
          </Btn>
        </div>
      )}
      <FilterField
        label="شهر"
        active={Boolean(draft.city)}
        onClear={() => onCity("")}
      >
        <CityCombobox
          value={draft.city || ""}
          onChange={onCity}
          citiesList={cities.map((c) => c.displayName)}
        />
      </FilterField>
      <FilterField
        label="محله"
        active={Boolean(draft.district)}
        onClear={() => onDistrict("")}
      >
        <UnifiedSelect
          multiple
          aria-label="محله"
          disabled={!draft.city || loading || Boolean(error)}
          value={(draft.district || "").split(",").filter(Boolean)}
          onChange={(event) =>
            onDistrict(
              Array.from(
                event.currentTarget.selectedOptions,
                (option) => option.value,
              ).join(","),
            )
          }
        >
          {[...new Set(districts)].map((district) => (
            <option key={district} value={district}>
              {district}
            </option>
          ))}
        </UnifiedSelect>
        {!draft.city ? (
          <p className="text-xs text-muted-foreground">
            ابتدا شهر را انتخاب کنید.
          </p>
        ) : !loading && !error && districts.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            برای این شهر محله‌ای ثبت نشده است.
          </p>
        ) : null}
        {draft.city &&
          (draft.district || "")
            .split(",")
            .filter(Boolean)
            .map((district) => (
              <button
                key={district}
                type="button"
                aria-label={`حذف محله ${district}`}
                onClick={() =>
                  onDistrict(
                    (draft.district || "")
                      .split(",")
                      .filter((value) => value !== district)
                      .join(","),
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg bg-secondary px-2 py-1 text-xs focus-visible:ring-2 focus-visible:ring-ring"
              >
                {district}
                <X size="0.875rem" aria-hidden="true" />
              </button>
            ))}
      </FilterField>
    </>
  );
}
