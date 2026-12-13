import {financialLimitLabels, type FinancialLimits} from "./financialLimits";
import type {NextStep} from "../components/NextStepPanel";
import type {RichDocument} from "../../../shared/components/content/richText";
import type {ContractDetailSchema,ContractPayment} from "../components/ContractDetailsForm";
import { daysInJalaliMonth, firstWeekdayOfJalaliMonth } from "../../../shared/lib/jdate";
import type { Role } from "../../../shared/lib/types";

export type InquiryStage =
  | "routing"
  | "reception"
  | "assignment"
  | "acceptance"
  | "needs"
  | "matching"
  | "introductions"
  | "viewings"
  | "negotiation"
  | "contract"
  | "closed";

export type InquiryStepKey = "lead" | Exclude<InquiryStage, "closed">;

export type InquiryPreference = {
  need_number?: number;
  id?: number;
  deal_type: number;
  deal_type_version?: number | null;
  deal_type_name?: string;
  budget_policy?: {financial_mapping: Record<string,string>;terms_schema?:Record<string,unknown>} | null;
  min_amount?: string | number | null;
  max_amount?: string | number | null;
  max_deposit?: string | number | null;
  max_monthly_rent?: string | number | null;
  min_area?: string | number | null;
  max_area?: string | number | null;
  criteria?: Record<string, unknown>;
  districts?: number[];
  property_types?: number[];
};

export type InquiryRecord = {
  next_step?: NextStep | null;
  id: number;
  code: string;
  contact: number;
  contact_name: string;
  contact_phone?: string;
  sales_range?: number | null;
  sales_range_name?: string | null;
  description?: string;
  lead_status?: string;
  lead_auto_accepted?: boolean;
  acceptance_status?: string;
  status: string;
  status_display?: string;
  stage: InquiryStage;
  stage_label?: string;
  stage_responsible?: string;
  assigned_to?: number | null;
  assigned_to_name?: string | null;
  due_at?: string | null;
  needs_confirmed_at?: string | null;
  version: number;
  preferences?: InquiryPreference[];
  has_range_routes?: boolean;
  routing_ready?: boolean;
  can_edit_needs?: boolean;
  can_assign?: boolean;
  can_create_introduction?: boolean;
  can_schedule_viewing?: boolean;
  can_create_deal?: boolean;
  action_blocked_reasons?: Record<string,string|null>;
  created_by?: number | null;
  created_at?: string;
  updated_at?: string;
};

export type MatchReason = { label: string; passed: boolean; detail?: string };

export type MatchResult = {
  preference?: number;
  preference_label?: string;
  property_file_id: number;
  listing_id?: number;
  title: string;
  property_title?: string;
  district?: string;
  area?: string | number | null;
  deal_type?: number;
  deal_type_name?: string;
  sale_price?: string | number | null;
  deposit?: string | number | null;
  monthly_rent?: string | number | null;
  matched: boolean;
  match_percent: number;
  reasons: MatchReason[];
  blockers: string[];
  already_introduced: boolean;
  previously_introduced?: boolean;
  buyer_consultant_name?: string;
  seller_consultant_name?: string;
  snapshot?: Record<string, unknown>;
};

export type DealStage = "NEGOTIATION" | "OFFERED" | "AGREED" | "CONTRACT" | "LOST" | "CANCELLED" | "COMPLETED" | "FINALIZED";

export type ViewingRecord = {
  id: number;
  introduction: number;
  scheduled_at: string;
  result: string;
  notes?: string;
  task?: number | null;
  completed_at?: string | null;
  inquiry_id?: number;
  inquiry_code?: string;
  contact_name?: string;
  property_file_title?: string;
  assigned_to_name?: string;
  version?: number;
};

export type ContractTermField = {
  key: string;
  label: string;
  type: "integer" | "decimal" | "text" | "boolean" | "date" | "select" | "multiselect";
  help_text?: string;
  usage?: "listing" | "final" | "both";
  options?: Array<{value:string; label:string}>;
  unit?: string;
  required: boolean;
};

export type ContractTermsSchema = { fields: ContractTermField[]; central_fields?: boolean };

export type ContractRecord = {
  ownership?: import("../components/OwnershipTransferPanel").OwnershipSummary | null;
  can_cancel_draft?:boolean;
  cancellation_reason?:string;
  cancelled_at?:string;
  display_name?:string;
  inquiry?: number;
  inquiry_code?: string;
  contact_name?: string;
  property_title?: string;
  property_file_card?: {id?:number;imageUrl?:string;title?:string};
  id: number;
  deal: number;
  contract_number: string;
  status: string;
  deal_type?: number | null;
  deal_type_name?: string;
  deal_type_version?: number;
  subject_property?:Record<string,any>;
  content_documents?:Record<string,RichDocument>;
  details_schema?:ContractDetailSchema|null;
  details_defaults?:Record<string,string>;
  contract_details?:Record<string,string>;
  payment_schedule?:ContractPayment[];
  registration_details?:Record<string,string>;
  subject_text?:string;
  financial_defaults?:Record<string,unknown>;
  terms_schema?: ContractTermsSchema;
  signatures_complete?: boolean | null;
  representations?: {id:number;principal_id:number;representative_id:number;authority:string;signature_policy:string}[];
  behavior?: import("./dealBehavior").DealBehaviorPolicy;
  general_terms_template?: {id:number;title:string;body:string;body_document?:RichDocument}|null;
  specific_terms?:string;
  payment_terms?:string;
  content_history?:Array<Record<string,unknown>>;
  general_terms_snapshot?: {title?:string;body?:string;body_document?:RichDocument;template_id?:number;template_updated_at?:string};
  terms_snapshot?: Record<string, unknown>;
  terms_history?: Array<Record<string, unknown>>;
  sale_price?: string | number | null;
  deposit?: string | number | null;
  monthly_rent?: string | number | null;
  signed_at?: string | null;
  effective_at?: string | null;
  finalized_at?: string | null;
  version: number;
  parties?: Array<{ id: number; contact: number; contact_name: string; party_role: string; signature_status: string; identity_snapshot?: Record<string, unknown> }>;
  attachments?: Array<Record<string, unknown>>;
  amendments?: Array<Record<string, unknown>>;
};

export type StepDefinition = {
  key: InquiryStepKey;
  label: string;
  owner: string;
  description: string;
};

export const INQUIRY_STEPS: readonly StepDefinition[] = [
  {key:"lead",label:"ثبت درخواست",owner:"ثبت‌کننده و مدیر رنج",description:"اطلاعات درخواست و تعیین کارشناس"},
  {key:"reception",label:"تأیید و ارجاع مدیر رنج",owner:"مدیر رنج",description:"تأیید درخواست و تعیین کارشناس و مهلت"},
  {key:"routing",label:"تکمیل ارجاع نیازها",owner:"مسئول مجاز ارجاع",description:"انتخاب رنج و تعیین کارشناس هر نیاز"},
  {key:"matching",label:"فایل‌های پیشنهادی",owner:"کارشناس مسئول",description:"بررسی پیشنهادها و جست‌وجوی فایل‌های عرضه"},
  {key:"introductions",label:"معرفی‌شده‌ها",owner:"کارشناس مسئول",description:"پیگیری معرفی، ثبت علاقه‌مندی و هماهنگی بازدید"},
  {key:"viewings",label:"بازدید",owner:"کارشناس مسئول",description:"زمان‌بندی و نتیجه بازدید"},
  {key:"negotiation",label:"مذاکره",owner:"کارشناس مسئول",description:"توافق یا عدم توافق"},
];

export const INQUIRY_STAGE_LABELS: Record<InquiryStage, string> = {
  routing: "تکمیل ارجاع نیازها",
  reception: "تأیید و ارجاع مدیر رنج",
  assignment: "تأیید و ارجاع مدیر رنج",
  acceptance: "تکمیل نیاز",
  needs: "تکمیل اطلاعات درخواست",
  matching: "فایل‌های پیشنهادی",
  introductions: "معرفی‌شده‌ها",
  viewings: "بازدید",
  negotiation: "مذاکره",
  contract: "قرارداد",
  closed: "بسته‌شده",
};

export const DEAL_STAGE_LABELS: Record<string, string> = {
  NEGOTIATION: "مذاکره",
  OFFERED: "پیشنهاد",
  AGREED: "توافق",
  CONTRACT: "قرارداد",
  FINALIZED: "قطعی‌شده",
  COMPLETED: "تکمیل‌شده",
  LOST: "عدم توافق",
  CANCELLED: "لغو‌شده",
};

export const CLOSED_STATUSES = ["CLOSED", "CANCELLED", "DUPLICATE", "LOST"];

export function deriveInquiryStep(record: InquiryRecord | null | undefined): InquiryStepKey {
  if (!record) return "lead";
  if (record.status === "ACTIVE" && record.has_range_routes && record.needs_confirmed_at && record.routing_ready === false && (!record.stage || ["routing", "matching", "introductions", "viewings", "negotiation", "contract"].includes(record.stage))) return "routing";
  if (record.stage === "reception" || record.stage === "assignment") return "reception";
  if (record.stage === "acceptance" || record.stage === "needs") return "lead";
  // Closed/completed is a status, never a fictitious contract step.
  if (record.stage === "contract") return "negotiation"; // legacy saved links / API responses
  if (record.stage && record.stage !== "closed") return record.stage as InquiryStepKey;
  if (record.stage === "closed" || CLOSED_STATUSES.includes(String(record.status)) || record.status === "COMPLETED") return "lead";
  const leadStatus = record.lead_status || "NEW";
  if (leadStatus === "NEW" || leadStatus === "PENDING") return "reception";
  if (!record.has_range_routes || record.routing_ready !== true) return "routing";
  if (!record.needs_confirmed_at) return "lead";
  return "matching";
}

export function stepIndex(step: InquiryStepKey): number {
  const index = INQUIRY_STEPS.findIndex((item) => item.key === step);
  return index < 0 ? 0 : index;
}

export function completedStepCount(step: InquiryStepKey): number {
  return stepIndex(step);
}

export function formatFaNumber(value: string | number | null | undefined, emptyLabel = "نامشخص"): string {
  if (value === null || value === undefined || String(value).trim() === "") return emptyLabel;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return emptyLabel;
  return parsed.toLocaleString("fa-IR");
}

export function formatFaMoney(value: string | number | null | undefined): string {
  const formatted = formatFaNumber(value);
  return formatted === "نامشخص" ? formatted : `${formatted} تومان`;
}

export function sortMatches(matches: MatchResult[]): MatchResult[] {
  return [...matches].sort((left, right) => {
    if (left.matched !== right.matched) return left.matched ? -1 : 1;
    if (right.match_percent !== left.match_percent) return right.match_percent - left.match_percent;
    return left.property_file_id - right.property_file_id;
  });
}

export function matchSummary(match: MatchResult): string {
  if (match.matched) return "همهٔ شرط‌های الزامی و بودجه منطبق است";
  if (match.blockers.length) return match.blockers.join("، ");
  const failed = match.reasons.filter((reason) => !reason.passed).map((reason) => reason.label);
  return failed.length ? `ناسازگاری در ${failed.join("، ")}` : "شرط‌های کافی برای تطبیق ثبت نشده است";
}

export function rangeLabel(min: string | number | null | undefined, max: string | number | null | undefined, format = formatFaNumber, emptyLabel = "بدون محدودیت"): string {
  const hasMin = min !== null && min !== undefined && String(min).trim() !== "";
  const hasMax = max !== null && max !== undefined && String(max).trim() !== "";
  if (hasMin && hasMax) return `از ${format(min)} تا ${format(max)}`;
  if (hasMin) return `از ${format(min)}`;
  if (hasMax) return `تا ${format(max)}`;
  return emptyLabel;
}

export function budgetLabel(preference: InquiryPreference | null | undefined, mapping?: unknown, termsSchema?: Record<string,unknown>): string {
  if (!preference) return "بودجه ثبت نشده است";
  const fields = mapping && typeof mapping === 'object' ? mapping as Record<string, string> : undefined;
  const has = (value: unknown) => value !== undefined && value !== null && String(value).trim() !== "";
  const parts: string[] = [];
  if ((!fields || fields.sale_price || has(preference.min_amount) || has(preference.max_amount)) && (has(preference.min_amount) || has(preference.max_amount))) parts.push(rangeLabel(preference.min_amount, preference.max_amount, formatFaMoney));
  if ((!fields || fields.deposit || has(preference.max_deposit)) && has(preference.max_deposit)) parts.push(`ودیعه تا ${formatFaMoney(preference.max_deposit)}`);
  if ((!fields || fields.monthly_rent || has(preference.max_monthly_rent)) && has(preference.max_monthly_rent)) parts.push(`اجاره تا ${formatFaMoney(preference.max_monthly_rent)}`);
  parts.push(...financialLimitLabels(preference.criteria?.financial_limits as FinancialLimits|undefined, preference.budget_policy?.financial_mapping || fields || {}, preference.budget_policy?.terms_schema || termsSchema));
  return parts.join(' · ') || (fields && !Object.keys(fields).length ? 'این نوع معامله بودجهٔ مبلغی ندارد' : 'بودجه ثبت نشده است');
}

export function stepGuidance(record: InquiryRecord | null | undefined, role: Role, currentUserId?: string | null): { headline: string; body: string; canAct: boolean } {
  if (record?.next_step) return record.next_step;
  const step = deriveInquiryStep(record);
  if (!record) {
    return { headline: "درخواست تازهٔ متقاضی", body: ["admin", "general_manager", "internal_manager", "range_manager"].includes(role || "") ? "متقاضی، نوع معامله، بودجه و محدوده را ثبت کنید؛ کارشناس و مهلت را تعیین کنید تا تأیید و ارجاع هم‌زمان انجام شود." : "متقاضی، نوع معامله، بودجه و محدوده را ثبت کنید؛ سپس درخواست برای تأیید و تعیین کارشناس به مدیر رنج می‌رود.", canAct: true };
  }
  if (record.status === "COMPLETED") return { headline: "پرونده با موفقیت تکمیل شده است", body: "اطلاعات و سوابق برای مشاهده باقی است.", canAct: false };
  if (record.status !== "ACTIVE") {
    return { headline: "این درخواست بسته شده است", body: "اطلاعات و سوابق پرونده برای مشاهده باقی است؛ برای ادامه، وضعیت و دلیل بسته‌شدن را با مدیر رنج بررسی کنید.", canAct: false };
  }
  const isLeadManager = ["admin", "general_manager", "internal_manager", "range_manager"].includes(role || "");
  if (step === "routing") {
    return { headline:"ارجاع نیازها را کامل کنید", body:"برای هر نیاز، رنج و کارشناس مسئول را در مراحل ارجاع مشخص کنید.", canAct:false };
  }
  if (step === "reception") {
    return (record.can_assign ?? isLeadManager)
      ? { headline: "درخواست در انتظار پذیرش مدیر رنج است", body: "پس از بررسی، کارشناس و مهلت را انتخاب کنید؛ پذیرش و ارجاع هم‌زمان ثبت می‌شوند.", canAct: true }
      : { headline: "درخواست برای پذیرش به مدیر رنج سپرده شده است", body: "تا پذیرش مدیر، اقدام بعدی روی این پرونده انجام نمی‌شود.", canAct: false };
  }
  if (step === "lead") {
    return { headline: "نیاز و بودجه را برای هر نوع معامله ثبت کنید", body: "برای هر نوع معامله، بازهٔ مبلغ، ودیعه و اجاره، مناطق و انواع ملک جداگانه ثبت می‌شود.", canAct: record.can_edit_needs === true };
  }
  if (step === "matching") {
    return { headline: "فایل‌های منطبق را بررسی و صریحاً معرفی کنید", body: "تطبیق فقط پیشنهاد است؛ معرفی با ثبت صریح و درج وضعیت شرایط فایل انجام می‌شود.", canAct: record.can_create_introduction !== false };
  }
  if (step === "introductions") {
    return { headline: "معرفی‌ها را پیگیری و بازخورد متقاضی را ثبت کنید", body: "پیگیری برای گرفتن پاسخ در دسترس است؛ پس از ثبت علاقه‌مندی، بازدید را زمان‌بندی کنید.", canAct: record.can_schedule_viewing !== false || record.can_create_deal !== false };
  }
  if (step === "viewings") {
    return { headline: "بازدید را زمان‌بندی و نتیجهٔ آن را ثبت کنید", body: "ثبت بازدید یک وظیفهٔ هم‌زمان می‌سازد و ثبت نتیجه آن وظیفه را می‌بندد.", canAct: record.can_schedule_viewing !== false };
  }
  if (step === "negotiation") {
    return { headline: "نتیجهٔ مذاکره را ثبت کنید", body: "برای حالت «فقط ثبت نتیجه»، موفق یا ناموفق بودن و توضیحات را ثبت کنید؛ در حالت عادی، توافق موفق به تنظیم قرارداد می‌رسد و عدم توافق دلیل الزامی دارد.", canAct: record.can_create_deal !== false };
  }
  return { headline: "قرارداد در جریان است", body: "تنظیم شرایط، ثبت امضا و قطعی‌سازی توسط مسئول دارای دسترسی انجام می‌شود.", canAct: role === "admin" || role === "general_manager" };
}

export type TermsValidation = {
  errors: Record<string, string>;
  missing: string[];
  values: Record<string, unknown>;
  valid: boolean;
};

export function validateContractTerms(schema: ContractTermsSchema | null | undefined, terms: Record<string, unknown> | null | undefined): TermsValidation {
  const fields = schema?.fields || [];
  const values = terms || {};
  const errors: Record<string, string> = {};
  const missing: string[] = [];
  if (!schema) {
    return { errors: { terms: "تعریف شرایط برای این نوع معامله ثبت نشده است." }, missing, values, valid: false };
  }
  const allowed = new Set(fields.map((field) => field.key));
  Object.keys(values).forEach((key) => {
    if (!allowed.has(key)) errors[key] = "این فیلد در تعریف شرایط معامله وجود ندارد.";
  });
  fields.forEach((field) => {
    const value = values[field.key];
    if (value === null || value === undefined || String(value).trim() === "") {
      if (field.required) {
        errors[field.key] = `وارد کردن ${field.label} الزامی است.`;
        missing.push(field.label);
      }
      return;
    }
    if (field.type === "integer" || field.type === "decimal") {
      if (typeof value === "boolean") {
        errors[field.key] = "مقدار عددی در بازه مجاز وارد کنید.";
        return;
      }
      const numeric = Number(String(value).replace(/[٠-٩۰-۹]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹".indexOf(digit) % 10)));
      const withinRange = Number.isFinite(numeric) && numeric >= 0 && numeric < 1e18 && (field.unit !== "درصد" || numeric <= 100);
      const integral = field.type !== "integer" || Number.isInteger(numeric);
      if (!withinRange || !integral) errors[field.key] = "مقدار عددی در بازه مجاز وارد کنید.";
    } else if (field.type === "boolean" && typeof value !== "boolean") {
      errors[field.key] = "مقدار بله یا خیر معتبر نیست.";
    } else if (field.type === "text" && typeof value !== "string") {
      errors[field.key] = "مقدار متنی معتبر نیست.";
    } else if (field.type === "date") {
      const date = new Date(String(value));
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value)) || Number.isNaN(date.valueOf()) || date.toISOString().slice(0,10) !== value) errors[field.key] = "تاریخ معتبر نیست.";
    } else if (field.type === "select" && (typeof value !== "string" || !(field.options || []).some(option=>option.value === value))) {
      errors[field.key] = "گزینه انتخاب‌شده معتبر نیست.";
    } else if (field.type === "multiselect" && (!Array.isArray(value) || new Set(value).size !== value.length || value.some(item=>typeof item !== "string" || !(field.options || []).some(option=>option.value === item)))) {
      errors[field.key] = "گزینه‌های انتخاب‌شده معتبر نیستند.";
    }
  });
  return { errors, missing, values, valid: Object.keys(errors).length === 0 };
}

export function contractPartyName(party: NonNullable<ContractRecord["parties"]>[number]): string {
  const name = party.identity_snapshot?.full_name;
  return typeof name === "string" && name.trim() ? name.trim() : party.contact_name;
}

export function contractSignatureRequirement(contract: ContractRecord, party: NonNullable<ContractRecord['parties']>[number]) {
  const needsOwnSignature = (id: number) => {
    const record = contract.parties?.find(item => item.id === id);
    if (!record) return false;
    const definition = contract.behavior?.roles.find(role => role.code === record.party_role);
    return definition ? definition.signature : (contract.details_schema?.signature_roles || [record.party_role]).includes(record.party_role);
  };
  const links = (contract.representations || []).filter(link => link.authority.trim());
  const substitutes = links.filter(link => link.principal_id === party.id && ['representative', 'both'].includes(link.signature_policy));
  const asRepresentative = links.some(link => link.representative_id === party.id && ['representative', 'both'].includes(link.signature_policy) && needsOwnSignature(link.principal_id));
  const ownRequired = needsOwnSignature(party.id) && (!substitutes.length || substitutes.some(link => link.signature_policy === 'both'));
  return {required: ownRequired || asRepresentative, message: substitutes.length && needsOwnSignature(party.id) ? 'امضا با نماینده ثبت می‌شود' : 'نیاز به امضا ندارد'};
}

export function contractMissingItems(contract: ContractRecord | null | undefined, schema?: ContractTermsSchema | null): string[] {
  if (!contract) return ["قرارداد انتخاب نشده است."];
  const items: string[] = [];
  const validation = validateContractTerms(schema || null, contract.terms_snapshot || {});
  items.push(...validation.missing);
  if (!contract.parties || !contract.parties.length) items.push("طرفین قرارداد ثبت نشده‌اند.");
  for(const role of contract.behavior?.roles||[])if(new Set((contract.parties||[]).filter(p=>p.party_role===role.code).map(p=>p.contact)).size<role.minimum)items.push(`تعداد مخاطبان نقش ${role.label} کافی نیست.`);
  for(const section of contract.details_schema?.layout?.sections||[])for(const field of section.fields)if(field.required&&!(contract.contract_details||{})[field.key])items.push(`اطلاعات الزامی تکمیل نشده: ${field.label}`);
  const unsigned = contract.signatures_complete ? [] : (contract.parties || []).filter((party) => party.signature_status !== "SIGNED" && contractSignatureRequirement(contract, party).required);
  if (unsigned.length) items.push(`امضای ${unsigned.map(contractPartyName).join("، ")} ثبت نشده است.`);
  return items;
}

export const FINANCIAL_TERM_LABELS: Record<string, string> = {
  sale_price: "ثمن معامله",
  deposit: "ودیعه",
  monthly_rent: "اجاره ماهانه",
  down_payment: "پیش‌پرداخت",
  installments: "شرح اقساط",
  owner_share: "سهم مالک",
  contribution: "آورده",
  exchange_asset: "عوض معامله",
  cash_difference: "مابه‌التفاوت",
};

export function contractFinancialSummary(contract: ContractRecord | null | undefined): { label: string; value: string }[] {
  if (!contract) return [];
  const terms = contract.terms_snapshot || {};
  const rows: Array<{ label: string; value: string }> = [];

  Object.entries(terms).forEach(([key, value]) => {
    if (value === null || value === undefined || String(value).trim() === "") return;
    const label = contract.terms_schema?.fields?.find(field=>field.key===key)?.label || FINANCIAL_TERM_LABELS[key] || "شرط مالی";
    const numeric = ["sale_price", "deposit", "monthly_rent", "down_payment", "cash_difference"].includes(key);
    rows.push({ label, value: numeric ? formatFaMoney(value as string | number) : String(value) });
  });
  if (!rows.length) rows.push({ label: "شرایط مالی", value: "ثبت نشده است" });
  return rows;
}

export type CalendarCell = { key: string; day: number | null; isoDate: string | null };

export function buildViewingCalendar(jy: number, jm: number): CalendarCell[] {
  const total = daysInJalaliMonth(jy, jm);
  const offset = firstWeekdayOfJalaliMonth(jy, jm);
  const cells: CalendarCell[] = [];
  for (let blank = 0; blank < offset; blank += 1) cells.push({ key: `blank-${blank}`, day: null, isoDate: null });
  for (let day = 1; day <= total; day += 1) {
    cells.push({ key: `${jy}-${jm}-${day}`, day, isoDate: `${jy}-${String(jm).padStart(2, "0")}-${String(day).padStart(2, "0")}` });
  }
  return cells;
}

export type InquiryDraftEnvelope = { schemaVersion: 1; savedAt: string; baseVersion: number | null; fields: Record<string, unknown> };

export function inquiryDraftKey(userKey: string, inquiryId?: string | number | null): string {
  const user = encodeURIComponent(String(userKey || "guest").trim() || "guest");
  return `zaminex:inquiry-draft:v1:${user}:${inquiryId ? String(inquiryId) : "new"}`;
}

export function readInquiryDraft(userKey: string, inquiryId?: string | number | null): InquiryDraftEnvelope | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(inquiryDraftKey(userKey, inquiryId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<InquiryDraftEnvelope>;
    if (parsed.schemaVersion !== 1 || !parsed.fields || typeof parsed.fields !== "object") return null;
    return { schemaVersion: 1, savedAt: String(parsed.savedAt || ""), baseVersion: typeof parsed.baseVersion === "number" ? parsed.baseVersion : null, fields: parsed.fields };
  } catch {
    return null;
  }
}

export function writeInquiryDraft(userKey: string, inquiryId: string | number | null | undefined, fields: Record<string, unknown>, baseVersion: number | null): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      inquiryDraftKey(userKey, inquiryId),
      JSON.stringify({ schemaVersion: 1, savedAt: new Date().toISOString(), baseVersion, fields }),
    );
  } catch {
    return;
  }
}

export function clearInquiryDraft(userKey: string, inquiryId?: string | number | null): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(inquiryDraftKey(userKey, inquiryId));
  } catch {
    return;
  }
}

export type LastInquiryCase = { id: number; code: string; contactName: string; stageLabel: string; visitedAt: string };

const LAST_INQUIRY_TTL_MS = 7 * 24 * 3_600_000;

function lastInquiryKey(userKey: string): string {
  return `zaminex:inquiry-last:v1:${encodeURIComponent(String(userKey || "guest").trim() || "guest")}`;
}

export function saveLastInquiryCase(userKey: string, entry: Omit<LastInquiryCase, "visitedAt">, nowMs = Date.now()): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(lastInquiryKey(userKey), JSON.stringify({ ...entry, visitedAt: new Date(nowMs).toISOString() }));
  } catch {
    return;
  }
}

export function readLastInquiryCase(userKey: string, nowMs = Date.now()): LastInquiryCase | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(lastInquiryKey(userKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastInquiryCase>;
    if (!parsed.id || !parsed.code) return null;
    const visitedMs = Date.parse(String(parsed.visitedAt || ""));
    if (!Number.isFinite(visitedMs) || nowMs - visitedMs > LAST_INQUIRY_TTL_MS) return null;
    return {
      id: Number(parsed.id),
      code: String(parsed.code),
      contactName: String(parsed.contactName || ""),
      stageLabel: String(parsed.stageLabel || ""),
      visitedAt: String(parsed.visitedAt || ""),
    };
  } catch {
    return null;
  }
}

export function clearLastInquiryCase(userKey: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(lastInquiryKey(userKey));
  } catch {
    return;
  }
}
