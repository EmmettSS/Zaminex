import type { ReactNode } from "react";
import { toPersianType } from "../../../shared/lib/utils";
import type { AttributeSchema } from "../../../shared/components/ui/DynamicAttributeFields";
import type { PropertyCaseRecord } from "../lib/supplyDomain";
import type { Row } from "../types";

function valueText(value: unknown): string {
  if (value === null || value === undefined || value === "") return "ثبت نشده";
  if (typeof value === "boolean") return value ? "بله" : "خیر";
  if (Array.isArray(value)) return value.length ? value.map(valueText).join("، ") : "ثبت نشده";
  if (typeof value === "number") return value.toLocaleString("fa-IR");
  return String(value);
}

function Detail({ label, value }: { label: string; value: unknown }) {
  return <div className="min-w-0 rounded-xl bg-secondary/60 p-3">
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">{valueText(value)}</dd>
  </div>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="space-y-3 border-t border-border pt-4">
    <h4 className="text-sm font-bold text-foreground">{title}</h4>
    {children}
  </section>;
}

/** Saved server values, rather than a browser draft, are the source of completed appraisal details. */
export function AppraisalDetails({ record, property, schema, schemaLoading, inProgress = false }: {
  inProgress?: boolean; record: PropertyCaseRecord; property: Row; schema: AttributeSchema | null; schemaLoading: boolean;
}) {
  const details: Row[] = Array.isArray(property.attributeDetails) ? property.attributeDetails : [];
  const fields = [...(schema?.fields || []), ...(schema?.facilities || [])].filter(field => field.coreField !== "area" && field.name !== "area");
  const seen = new Set(fields.map(field => field.name));
  const attributes = [
    ...fields.map(field => {
      const saved = details.find(item => item.name === field.name);
      const raw = property.attributes?.[field.name];
      const optionText = (value: unknown) => field.options?.find(option => option.value === String(value))?.displayName || valueText(value);
      const display = saved?.displayValue ?? (raw == null || raw === "" ? "ثبت نشده" : Array.isArray(raw) ? raw.map(optionText).join("، ") : optionText(raw));
      return { name: field.name, label: field.displayName, unit: field.unit, value: display };
    }),
    ...details.filter(item => !seen.has(item.name) && item.name !== "area").map(item => ({
      name: item.name, label: item.displayName, unit: item.unit, value: item.displayValue ?? item.value,
    })),
  ];
  const parties: Row[] = Array.isArray(property.parties) ? property.parties : [];
  const images: Row[] = Array.isArray(property.images) ? property.images : [];
  return <section aria-label="جزئیات کامل کارشناسی" className="space-y-5">
    <h3 className="text-base font-bold text-foreground">مرحلهٔ ۳: جزئیات کامل کارشناسی ثبت‌شده</h3>
    <p className="text-xs text-muted-foreground">{inProgress ? "کارشناسی در حال انجام است؛ اطلاعات ذخیره‌شدهٔ مسئول پرونده در این بخش نمایش داده می‌شود." : "اطلاعات ثبت‌شدهٔ کارشناسی؛ برای تغییر مشخصات، کارشناسی مجدد را آغاز کنید."}</p>
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <Detail label="عنوان ملک" value={record.property_title || property.title} />
      <Detail label="نوع ملک" value={property.propertyTypeDisplay || property.typeDisplay || toPersianType(property.type)} />
      <Detail label="کاربری" value={property.propertyUsageName} />
      <Detail label="متراژ (متر مربع)" value={property.area} />
      <Detail label="مسئول پرونده" value={record.assigned_to_name} />
      <Detail label="وضعیت گزارش" value={record.appraisal?.is_complete ? "کامل" : "ناقص"} />
    </dl>
    <Section title="ویژگی‌ها و امکانات ملک">
      {schemaLoading ? <p role="status" className="text-sm">در حال دریافت عنوان ویژگی‌ها…</p> : null}
      {attributes.length ? <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{attributes.map(field =>
        <Detail key={field.name} label={field.unit ? `${field.label} (${field.unit})` : field.label} value={field.value} />,
      )}</dl> : <p className="text-sm text-muted-foreground">ویژگی دیگری ثبت نشده است.</p>}
    </Section>
    <Section title="موقعیت و نشانی ملک">
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Detail label="استان" value={property.provinceName} />
        <Detail label="شهر" value={property.cityName} />
        <Detail label="محله" value={property.neighborhood || property.district} />
        <Detail label="نشانی دقیق ملک" value={property.address || property.fullAddress} />
        <Detail label="عرض جغرافیایی" value={property.latitude} />
        <Detail label="طول جغرافیایی" value={property.longitude} />
      </dl>
    </Section>
    <Section title="تصاویر ثبت‌شدهٔ ملک">
      {images.length ? <div className="flex flex-wrap gap-3">{images.map((image, index) =>
        <a key={image.id} href={image.url} target="_blank" rel="noopener noreferrer" aria-label={`مشاهده تصویر ${index + 1}`}>
          <img src={image.url} alt={`تصویر ثبت‌شده ${index + 1}`} className="h-28 w-36 rounded-xl object-contain" loading="lazy" />
        </a>,
      )}</div> : <p className="text-sm text-muted-foreground">تصویری ثبت نشده است.</p>}
    </Section>
    <Section title="ویدئوهای ثبت‌شدهٔ ملک">
      {Array.isArray(property.videos) && property.videos.length ? <div className="grid gap-3 sm:grid-cols-2">{(property.videos as Row[]).map((video, index) => <video key={String(video.id)} src={String(video.url)} controls tabIndex={0} playsInline preload="metadata" aria-label={`ویدئوی ملک ${index + 1}`} className="aspect-video w-full rounded-xl bg-black" />)}</div> : <p className="text-sm text-muted-foreground">ویدئویی ثبت نشده است.</p>}
    </Section>
    <Section title="مالکان و نمایندگان قانونی ملک">
      {parties.length ? parties.map((party, index) => <dl key={party.id || index} className="grid gap-3 rounded-xl border p-3 sm:grid-cols-2 lg:grid-cols-4 bg-card">
        <Detail label="نام کامل" value={party.fullName} />
        <Detail label="شماره تماس" value={party.phone} />
        <Detail label="نقش" value={party.roleDisplay || (party.role === "OWNER" ? "مالک" : "نماینده مالک")} />
        <Detail label="سهم مالکیت (درصد)" value={party.sharePercent} />
        <Detail label="شخص اصلی" value={party.isPrimary} />
      </dl>) : <p className="text-sm text-muted-foreground">شخصی ثبت نشده است.</p>}
    </Section>
    <Section title="گزارش و یادداشت‌های کارشناسی">
      <dl className="grid gap-3 sm:grid-cols-2">
        <Detail label="وضعیت سند" value={record.appraisal?.findings?.document_status} />
        <Detail label="متن کامل گزارش کارشناسی" value={record.appraisal?.report_text} />
        <Detail label="یادداشت‌های داخلی بازدید و هماهنگی کلید" value={record.appraisal?.visit_notes} />
      </dl>
    </Section>
  </section>;
}
