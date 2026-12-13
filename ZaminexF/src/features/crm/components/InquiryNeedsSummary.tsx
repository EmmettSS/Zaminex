import {budgetMappingForType} from "../lib/dealBehavior";
import { budgetLabel, formatFaMoney, formatFaNumber, rangeLabel, type InquiryPreference } from '../lib/commercialDomain';
import type { Row } from '../types';

export function InquiryNeedsSummary({preferences = [], dealTypes, districts, propertyTypes}: {preferences?: InquiryPreference[]; dealTypes: Row[]; districts: Row[]; propertyTypes: Row[]}) {
  const names = (ids: number[] | undefined, options: Row[]) => (ids || []).map(id => {
    const item = options.find(option => String(option.id) === String(id));
    return item?.display_name || item?.displayName || 'عنوان ثبت نشده';
  }).join('، ');
  return <div className="space-y-3 text-sm">
    {!preferences.length ? <p>نیازی همراه درخواست ثبت نشده است؛ پس از تأیید و ارجاع، مسئول درخواست آن را تکمیل می‌کند.</p> : null}
    {preferences.map((preference, index) => {
      const type = dealTypes.find(item => String(item.id) === String(preference.deal_type));
      const conditions = (preference.criteria?.required || []) as Row[];
      return <div key={preference.id || index} className="space-y-1 rounded-xl border p-3 bg-card">
        <p className="font-bold">نیاز {(preference.need_number??index+1).toLocaleString('fa-IR')} · {type?.inquiry_display_name || type?.display_name || preference.deal_type_name || 'نیاز ثبت‌شده'}</p>
        <p>بودجه: {budgetLabel(preference, preference.budget_policy?.financial_mapping ?? budgetMappingForType(type), type?.published_version?.terms_schema)}</p>
        <p>متراژ: {rangeLabel(preference.min_area, preference.max_area)}{preference.min_area != null || preference.max_area != null ? " متر" : ""} · حداقل اتاق: {formatFaNumber(preference.criteria?.min_rooms as number | undefined, "بدون محدودیت")}</p>
        <p>مناطق: {names(preference.districts, districts) || 'بدون محدودیت'}</p>
        <p>انواع ملک: {names(preference.property_types, propertyTypes) || 'بدون محدودیت'}</p>
        {conditions.length ? <p>شروط ضروری: {conditions.map(item => `${item.label || 'شرط ثبت‌شده'} ${({'EQ':'برابر با','GTE':'حداقل','LTE':'حداکثر','IN':'از میان'} as Record<string,string>)[item.operator] || item.operator || ''} ${Array.isArray(item.value) ? item.value.map(value => typeof value === 'number' ? formatFaNumber(value) : String(value)).join('، ') : ['sale_price','deposit','monthly_rent'].includes(item.field) && typeof item.value !== 'object' ? formatFaMoney(item.value) : typeof item.value === 'object' && item.value !== null ? JSON.stringify(item.value) : String(item.value ?? 'ثبت نشده')}`).join('؛ ')}</p> : null}
      </div>;
    })}
  </div>;
}
