import type {NextStep} from "../components/NextStepPanel";
import type { BadgeV, Role } from "../../../shared/lib/types";

export type SupplyStage =
  | "reception"
  | "assignment"
  | "acceptance"
  | "appraisal"
  | "review"
  | "completed"
  | "listing"
  | "closed";

export type WizardStepKey =
  | "lead"
  | "reception"
  | "assignment"
  | "acceptance"
  | "appraisal"
  | "review"
  | "completed"
  | "listing";

export type DealTermField = {
  key: string;
  label: string;
  type: "integer" | "decimal" | "text" | "boolean" | "date" | "select" | "multiselect";
  help_text?: string;
  usage?: "listing" | "final" | "both";
  semantic?: string;
  options?: Array<{value:string; label:string}>;
  unit?: string;
  required: boolean;
};

export type DealTermsSchema = {
  fields: DealTermField[];
};

export type DealTypeCatalogItem = {
  id: number;
  name: string;
  display_name: string;
  behavior_snapshot?: import("./dealBehavior").DealBehaviorPolicy;
  is_active: boolean;
  published_versions?: DealTypePublishedVersion[];
  published_version?: {
    id: number;
    version_number: number;
    behavior_snapshot?: import("./dealBehavior").DealBehaviorPolicy;
    terms_schema: DealTermsSchema;
    financial_fields?: string[];
  } | null;
};

export type DealTypePublishedVersion = NonNullable<DealTypeCatalogItem["published_version"]>;

/** Explicit version wins. A missing requested version never falls back to latest. */
export function listingTermsSchema(
  dealType: DealTypeCatalogItem | null,
  versionId?: number | string | null,
  ownSnapshot?: DealTermsSchema | null,
): DealTermsSchema | null {
  const selected = versionId == null || versionId === ""
    ? dealType?.published_version
    : [...(dealType?.published_versions || []), ...(dealType?.published_version ? [dealType.published_version] : [])]
      .find(version => String(version.id) === String(versionId));
  const schema = ownSnapshot ?? selected?.terms_schema;
  return schema?.fields ? {...schema, fields:schema.fields.filter(field => field.usage !== "final")} : null;
}

export type PropertyPartyRow = {
  id?: number;
  contactId?: number;
  fullName: string;
  phone: string;
  role: "OWNER" | "OWNER_REPRESENTATIVE" | "REPRESENTATIVE";
  sharePercent?: string | null;
  isPrimary?: boolean;
};

export type PropertyAppraisalSummary = {
  id?: number;
  report_text: string;
  visit_notes: string;
  findings: Record<string, string | number | boolean | null>;
  is_complete: boolean;
  archived_reports?: Array<{
    archived_at?: string;
    report_text?: string;
    visit_notes?: string;
    reopen_reason?: string;
  }>;
  updated_at?: string | null;
};

export type PropertyCaseRecord = {
  unranged_appraisal?: {owner_id:number;owner_name:string;submitted_at:string|null;submitted_by?:number|null;requirements:import("./unrangedAppraisal").AppraisalRequirement[]} | null;
  can_close?: boolean;
  next_step?: NextStep | null;
  personal_name?: string;
  id: number;
  code: string;
  contact: number;
  contact_name: string;
  created_by?: number | null;
  created_by_name?: string;
  contact_phone?: string;
  contact_phones?: string[];
  scope: number;
  scope_name: string;
  sales_range: number;
  sales_range_name: string;
  lead_source?: string;
  lead_source_display?: string;
  lead_status: string;
  lead_auto_accepted?: boolean;
  acceptance_status: string;
  status: string;
  stage: SupplyStage;
  case_owner?: number | null;
  case_owner_name?: string;
  completed_at?: string | null;
  completed_by?: number | null;
  appraisal_cycle?: number;
  can_finalize?: boolean;
  can_edit_appraisal?: boolean;
  can_edit_title?: boolean;
  can_reopen?: boolean;
  can_change_owner?: boolean;
  can_change_appraiser?: boolean;
  can_manage_listings?: boolean;
  can_view_property?: boolean;
  cycles?: Array<{id:number;number:number;started_at:string;completed_at?:string|null;reason?:string}>;
  assigned_to: number | null;
  assigned_to_name?: string;
  assigned_at?: string | null;
  due_at?: string | null;
  accepted_at?: string | null;
  property_title: string;
  description: string;
  resulting_property?: number | null;
  property_id?: number;
  resulting_property_code?: string;
  property_review_status?: string;
  property_review_reason?: string;
  appraisal?: PropertyAppraisalSummary | null;
  duplicate_of?: number | null;
  closure_reason?: string;
  version: number;
  created_at?: string;
  updated_at?: string;
};

export type PropertyReviewQueueItem = {
  id: number;
  property: number;
  property_code: string;
  property_title: string;
  property_area?: string | number | null;
  property_district?: string;
  property_address?: string;
  property_type_display?: string;
  registration_request: number | null;
  case_code: string;
  case_version?: number | null;
  scope_name?: string;
  assignee_name?: string;
  appraisal_summary?: PropertyAppraisalSummary | null;
  version: number;
  current_review_version?: number;
  version_drift: boolean;
  submitted_by: number | null;
  submitted_by_name: string;
  submitted_at: string;
  decision: "PENDING" | "APPROVED" | "CHANGES_REQUIRED";
  decision_display: string;
  reviewed_by_name?: string;
  reviewed_at?: string | null;
  reason: string;
  snapshot?: {
    title?: string | null;
    property_title?: string | null;
    address?: string | null;
    neighborhood?: string | null;
    district_id?: number | null;
    area?: number | null;
    rooms?: number | null;
    floor?: number | null;
    built_year?: number | null;
    property_type?: string | null;
    province_name?: string | null;
    city_name?: string | null;
    location_path?: string | null;
    latitude?: string | null;
    longitude?: string | null;
    property_type_ref_id?: number | null;
    property_type_display?: string | null;
    property_type_ref_name?: string | null;
    property_usage_id?: number | null;
    property_usage_name?: string | null;
    attributes?: Array<{ id: number; name: string; display_name: string; value: unknown; display_value: string }>;
    images?: Array<{ id: number; sort_order: number; url: string }>;
  };
};

export type WizardStepDefinition = {
  key: WizardStepKey;
  index: number;
  label: string;
  shortDesc: string;
};

export const WIZARD_STEPS: readonly WizardStepDefinition[] = [
  { key: "lead", index: 0, label: "ثبت سرنخ", shortDesc: "ثبت شخص، شماره تماس و شرح اولیه" },
  { key: "reception", index: 1, label: "تأیید و تعیین مسئول", shortDesc: "بررسی سرنخ، تعیین مسئول پرونده و مهلت" },
  { key: "appraisal", index: 2, label: "کارشناسی ملک", shortDesc: "ثبت مشخصات ملک، مالکان و گزارش کارشناسی" },
  { key: "completed", index: 3, label: "پایان تأمین", shortDesc: "پرونده تکمیل و بسته شد؛ ادامه عرضه در املاک" },
];

export const STAGE_LABELS_FA: Record<SupplyStage, string> = {
  reception: "پذیرش مدیر",
  assignment: "ارجاع",
  acceptance: "پذیرش مشاور",
  appraisal: "کارشناسی ملک",
  review: "تأیید ملک",
  completed: "تکمیل و بسته‌شده",
  listing: "پایان تأمین (قدیمی)",
  closed: "بسته‌شده",
};

/**
 * Legacy seed choices retained for compatibility tests. Active CRM options now come from
 * /basics/api/marketing-channels/; custom channel codes are not limited to this list.
 */
export const LEAD_SOURCE_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "OWNER_REFERRAL", label: "مراجعه یا تماس مالک" },
  { value: "ADVISOR_NETWORK", label: "شبکه ارتباطی مشاور" },
  { value: "PORTAL", label: "پرتال و آگهی" },
  { value: "DIVAR", label: "دیوار" },
  { value: "SHEYPOOR", label: "شیپور" },
  { value: "REFERRAL", label: "معرفی" },
  { value: "WALK_IN", label: "حضوری" },
  { value: "OTHER", label: "سایر" },
];

/** Default of the server field, used whenever a stored value is no longer part of the enum. */
export const DEFAULT_LEAD_SOURCE = "OWNER_REFERRAL";

/** True when `value` is one of the codes the server accepts. */
export function isLeadSource(value: unknown): boolean {
  return LEAD_SOURCE_OPTIONS.some((option) => option.value === value);
}

/**
 * Keeps a previously stored draft usable: older drafts saved codes the server never accepted
 * (`DIRECT_CALL`, `WEBSITE`, …), so they are replaced by the default instead of failing the submit.
 */
export function normalizeLeadSource(value: unknown): string {
  const candidate = typeof value === "string" ? value.trim().toUpperCase() : "";
  return isLeadSource(candidate) ? candidate : DEFAULT_LEAD_SOURCE;
}

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function normalizePersianSearch(raw: string): string {
  let out = String(raw || "");
  for (let i = 0; i < 10; i += 1) {
    out = out.replaceAll(PERSIAN_DIGITS[i], String(i)).replaceAll(ARABIC_DIGITS[i], String(i));
  }
  return out
    .replaceAll("ي", "ی")
    .replaceAll("ك", "ک")
    .replaceAll("ة", "ه")
    .replaceAll("\u200c", " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function formatFaInt(value: string | number | null | undefined, unknownLabel = "نامشخص"): string {
  if (value === null || value === undefined || String(value).trim() === "") return unknownLabel;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return unknownLabel;
  return parsed.toLocaleString("fa-IR");
}

export function formatFaAmount(value: string | number | null | undefined, unit = "تومان"): string {
  if (value === null || value === undefined || String(value).trim() === "") return "نامشخص";
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return "نامشخص";
  return `${parsed.toLocaleString("fa-IR")} ${unit}`.trim();
}

export function deriveWizardStage(record: PropertyCaseRecord | null | undefined): WizardStepKey {
  if (!record) return "lead";
  if (record.status === "COMPLETED") return "completed";
  switch (record.stage) {
    case "reception":
      return "reception";
    case "assignment":
      return "reception";
    case "acceptance":
      return "appraisal";
    case "appraisal":
      return "appraisal";
    case "review":
      return "review";
    case "completed":
    case "listing":
      return "completed";
    case "closed":
      return record.resulting_property ? "review" : "reception";
    default:
      return "reception";
  }
}

export function wizardStepIndex(step: WizardStepKey): number {
  const found = WIZARD_STEPS.find((item) => item.key === step);
  return found ? found.index : 0;
}

export type RoleGuidance = {
  headline: string;
  body: string;
  canActNow: boolean;
  futureLockReason: string;
};

export function stageGuidanceForRole(
  record: PropertyCaseRecord | null | undefined,
  role: Role,
  currentUserId?: string | null,
): RoleGuidance {
  if (record?.next_step) return {headline:record.next_step.headline,body:record.next_step.body,canActNow:record.next_step.canAct,futureLockReason:"اقدام‌های هر مرحله به وضعیت پرونده و دسترسی شما وابسته‌اند؛ از مرحله جاری ادامه دهید."};
  if (!record) {
    return {
      headline: "ثبت اطلاعات اولیه و مالک",
      body: "نام و شماره تماس شخص مرتبط، شرح اولیهٔ ملک و منبع سرنخ را ثبت کنید تا پروندهٔ تأمین ایجاد شود.",
      canActNow: role !== "finance",
      futureLockReason: "ابتدا باید پروندهٔ ثبت ملک ایجاد شود تا مراحل بعدی فعال شوند.",
    };
  }
  const isManager = ["admin", "general_manager", "internal_manager", "range_manager"].includes(role || "");
  const isAssignee = Boolean(record.assigned_to && currentUserId && String(record.assigned_to) === String(currentUserId));

  if (record.status === "COMPLETED" || record.stage === "completed" || record.stage === "listing") {
    return {headline:"کارشناسی تکمیل و پرونده بسته شد", body:"ملک در بخش املاک در دسترس است. ساخت و مدیریت فایل عرضه از جزئیات ملک انجام می‌شود.", canActNow:false, futureLockReason:"این پرونده پایان یافته است؛ اصلاح فقط پس از بازگشایی مدیر مجاز انجام می‌شود."};
  }
  if (record.stage === "closed") {
    return {
      headline: "این پرونده بسته یا متوقف شده است",
      body: record.closure_reason
        ? `دلیل ثبت‌شده: ${record.closure_reason}`
        : "برای ادامهٔ عملیات روی این پرونده، ابتدا مدیر رنج باید پرونده را بازگشایی کند.",
      canActNow: isManager,
      futureLockReason: "پرونده در وضعیت بسته قرار دارد و پیشروی در مراحل بعدی متوقف است.",
    };
  }
  if (record.stage === "reception") {
    return isManager
      ? {
          headline: "سرنخ منتظر پذیرش شماست",
          body: "اطلاعات تماس و شرح اولیه را بررسی کنید؛ مسئول پرونده و مهلت را مشخص کنید و سرنخ را تأیید کنید.",
          canActNow: true,
          futureLockReason: "تا پیش از پذیرش سرنخ توسط مدیر رنج، ارجاع و کارشناسی فعال نمی‌شود.",
        }
      : {
          headline: "در انتظار پذیرش مدیر رنج",
          body: "سرنخ ثبت شده و برای مدیر رنج ارسال شده است. پس از پذیرش و ارجاع، ادامهٔ کار برای مشاور فعال می‌شود.",
          canActNow: false,
          futureLockReason: "این مرحله در اختیار مدیر رنج است و پس از پذیرش سرنخ باز می‌شود.",
        };
  }
  if (record.stage === "assignment") {
    return isManager
      ? {
          headline: "مشاور مسئول و مهلت کارشناسی را تعیین کنید",
          body: "یک مشاور فعال در رنج انتخاب کنید و مهلت انجام کارشناسی را ثبت کنید.",
          canActNow: true,
          futureLockReason: "پیش از تعیین مشاور مسئول و مهلت الزامی، مرحلهٔ کارشناسی آغاز نمی‌شود.",
        }
      : {
          headline: "در انتظار ارجاع توسط مدیر رنج",
          body: "سرنخ پذیرفته شده است و مدیر رنج باید مشاور مسئول و مهلت کارشناسی را مشخص کند.",
          canActNow: false,
          futureLockReason: "پس از ارجاع پرونده به مشاور مسئول، مرحلهٔ بعد فعال می‌شود.",
        };
  }
  if (record.stage === "appraisal" || record.stage === "acceptance") {
    const needsFixes = record.property_review_status === "CHANGES_REQUIRED";
    return isAssignee
      ? {
          headline: needsFixes ? "اصلاحات مورد نظر مدیر را اعمال و دوباره ارسال کنید" : "مشخصات ملک، مالکان و گزارش کارشناسی را تکمیل کنید",
          body: "آدرس، منطقه، متراژ، نوع ملک، اشخاص مرتبط با ملک و متن کامل گزارش کارشناسی را تکمیل کنید؛ ملک پس از ثبت نهایی کارشناسی خودکار تأیید می‌شود.",
          canActNow: true,
          futureLockReason: "تکمیل معتبر کارشناسی پیش‌نیاز تأیید خودکار ملک است.",
        }
      : {
          headline: "کارشناسی توسط مشاور مسئول در جریان است",
          body: "تکمیل مشخصات ملک و گزارش بازدید در اختیار مشاور مسئول پرونده است.",
          canActNow: false,
          futureLockReason: "پس از تکمیل کارشناسی، پرونده بسته و ملک در املاک در دسترس می‌شود.",
        };
  }
  if (record.stage === "review") {
    return {
      headline: "تأیید خودکار پرونده قبلی",
      body: "این پرونده از صف بررسی قبلی باقی مانده است؛ با تکمیل معتبر کارشناسی خودکار تأیید می‌شود. مدیر می‌تواند فقط عنوان ملک را ویرایش کند.",
      canActNow: isAssignee,
      futureLockReason: "تکمیل معتبر کارشناسی برای پایان پرونده الزامی است.",
    };
  }
  return isAssignee || isManager
    ? {
        headline: "ملک تأیید شده است؛ فایل‌های عرضه را مدیریت کنید",
        body: "برای هر نوع معاملهٔ مجاز یک فایل عرضه تعریف کنید، شرایط اختصاصی آن را ثبت کنید و وضعیت پیش‌نویس، فعال یا متوقف را مدیریت کنید.",
        canActNow: true,
        futureLockReason: "",
      }
    : {
        headline: "ملک تأیید شده است",
        body: "مدیریت فایل‌های عرضه در اختیار مشاور مسئول یا مدیر رنج است.",
        canActNow: false,
        futureLockReason: "",
      };
}

export type StallInfo = {
  waitingDays: number;
  isStalled: boolean;
  isOverdue: boolean;
  canReassignUnanswered: boolean;
};

export function computeStallInfo(record: PropertyCaseRecord, nowMs = Date.now()): StallInfo {
  const anchorRaw =
    record.stage === "acceptance"
      ? record.assigned_at || record.updated_at || record.created_at
      : record.updated_at || record.assigned_at || record.created_at;
  const anchorMs = anchorRaw ? new Date(anchorRaw).getTime() : nowMs;
  const elapsedMs = Math.max(0, nowMs - (Number.isFinite(anchorMs) ? anchorMs : nowMs));
  const waitingDays = Math.floor(elapsedMs / 86_400_000);
  const dueMs = record.due_at ? new Date(record.due_at).getTime() : NaN;
  const isOverdue = record.status !== "COMPLETED" && record.stage !== "completed" && record.stage !== "closed" && record.stage !== "listing" && Number.isFinite(dueMs) && nowMs > dueMs;
  const canReassignUnanswered = false; // Property assignments do not wait for a consultant response.
  const isStalled = record.stage === "appraisal" ? isOverdue : record.status !== "COMPLETED" && record.stage !== "completed" && record.stage !== "closed" && record.stage !== "listing" && (isOverdue || waitingDays >= 3);
  return { waitingDays, isStalled, isOverdue, canReassignUnanswered };
}

export type SupplyDraftEnvelope<T> = {
  schemaVersion: 1;
  savedAt: string;
  baseVersion: number | null;
  fields: T;
};

export function supplyDraftKey(userKey: string, caseId?: string | number | null): string {
  const cleanUser = encodeURIComponent(String(userKey || "guest").trim() || "guest");
  const cleanCase = caseId ? String(caseId).trim() : "new";
  return `zaminex:supply-draft:v1:${cleanUser}:${cleanCase}`;
}

export function readSupplyDraft<T>(userKey: string, caseId?: string | number | null): SupplyDraftEnvelope<T> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(supplyDraftKey(userKey, caseId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SupplyDraftEnvelope<T>>;
    if (parsed.schemaVersion !== 1 || !parsed.fields || typeof parsed.fields !== "object") return null;
    return {
      schemaVersion: 1,
      savedAt: String(parsed.savedAt || ""),
      baseVersion: typeof parsed.baseVersion === "number" ? parsed.baseVersion : null,
      fields: parsed.fields,
    };
  } catch {
    return null;
  }
}

export function writeSupplyDraft<T extends Record<string, unknown>>(
  userKey: string,
  caseId: string | number | null | undefined,
  fields: T,
  baseVersion: number | null,
): void {
  if (typeof window === "undefined") return;
  try {
    const payload: SupplyDraftEnvelope<T> = {
      schemaVersion: 1,
      savedAt: new Date().toISOString(),
      baseVersion,
      fields,
    };
    window.localStorage.setItem(supplyDraftKey(userKey, caseId), JSON.stringify(payload));
  } catch {
    return;
  }
}

export function clearSupplyDraft(userKey: string, caseId?: string | number | null): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(supplyDraftKey(userKey, caseId));
  } catch {
    return;
  }
}

export type LastVisitedCase = {
  id: number;
  code: string;
  title: string;
  stageLabel: string;
  visitedAt: string;
};

function lastVisitedKey(userKey: string): string {
  return `zaminex:last-visited-case:v1:${encodeURIComponent(String(userKey || "guest").trim() || "guest")}`;
}

export function saveLastVisitedCase(userKey: string, entry: Omit<LastVisitedCase, "visitedAt">): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      lastVisitedKey(userKey),
      JSON.stringify({ ...entry, visitedAt: new Date().toISOString() }),
    );
  } catch {
    return;
  }
}

export function readLastVisitedCase(userKey: string): LastVisitedCase | null {
  if (typeof window === "undefined") return;
  try {
    const raw = window.sessionStorage.getItem(lastVisitedKey(userKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastVisitedCase>;
    if (!parsed.id || !parsed.code) return null;
    return {
      id: Number(parsed.id),
      code: String(parsed.code),
      title: String(parsed.title || parsed.code),
      stageLabel: String(parsed.stageLabel || ""),
      visitedAt: String(parsed.visitedAt || ""),
    };
  } catch {
    return null;
  }
}

export function clearLastVisitedCase(userKey: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(lastVisitedKey(userKey));
  } catch {
    return;
  }
}

export type DealTypeChangePreview = {
  preservedTerms: Record<string, string | number | boolean | string[]>;
  incompatibleFields: Array<{ key: string; label: string }>;
  addedRequiredFields: DealTermField[];
};

export function previewDealTypeChange(
  previousSchema: DealTermsSchema | null | undefined,
  nextSchema: DealTermsSchema | null | undefined,
  currentTerms: Record<string, string | number | boolean | string[] | null | undefined>,
): DealTypeChangePreview {
  const prevLabels = new Map<string, string>(
    (previousSchema?.fields || []).map((f) => [f.key, f.label]),
  );
  const nextFields = nextSchema?.fields || [];
  const nextKeys = new Set(nextFields.map((f) => f.key));
  const preservedTerms: Record<string, string | number | boolean | string[]> = {};
  const incompatibleFields: Array<{ key: string; label: string }> = [];

  for (const [key, val] of Object.entries(currentTerms || {})) {
    if (val === null || val === undefined || String(val).trim() === "") continue;
    if (nextKeys.has(key)) {
      preservedTerms[key] = val;
    } else {
      incompatibleFields.push({ key, label: prevLabels.get(key) || key });
    }
  }

  const addedRequiredFields = nextFields.filter(
    (field) => field.required && !(field.key in preservedTerms),
  );

  return { preservedTerms, incompatibleFields, addedRequiredFields };
}

export function supplyStatusBadgeMeta(
  domain: "property_review" | "listing" | "case",
  rawStatus: string | null | undefined,
): { label: string; variant: BadgeV } {
  const norm = String(rawStatus || "").trim().toUpperCase();
  if (domain === "property_review") {
    if (norm === "APPROVED") return { label: "تأییدشده", variant: "success" };
    if (norm === "PENDING") return { label: "در انتظار بررسی", variant: "warning" };
    if (norm === "CHANGES_REQUIRED") return { label: "نیازمند اصلاح", variant: "danger" };
    if (norm === "NOT_SUBMITTED") return { label: "کارشناسی نهایی نشده", variant: "muted" };
    return { label: "وضعیت نامشخص", variant: "muted" };
  }
  if (domain === "listing") {
    if (norm === "ACTIVE") return { label: "فعال", variant: "info" };
    if (norm === "PAUSED") return { label: "متوقف", variant: "warning" };
    if (norm === "DRAFT") return { label: "پیش‌نویس", variant: "muted" };
    if (norm === "SOLD") return { label: "واگذارشده", variant: "purple" };
    return { label: "بایگانی", variant: "muted" };
  }
  if (norm === "COMPLETED") return { label: "کارشناسی تکمیل‌شده", variant: "success" };
  if (norm === "CLOSED") return { label: "بسته", variant: "muted" };
  if (norm === "CANCELLED") return { label: "لغوشده", variant: "danger" };
  if (norm === "DUPLICATE") return { label: "تکراری", variant: "warning" };
  return { label: "جریان فعال", variant: "info" };
}

const SUPPLY_REFRESH_EVENT = "zaminex:supply-counters-refresh";

export function emitSupplyCountersRefresh(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(SUPPLY_REFRESH_EVENT));
}

export function subscribeSupplyCountersRefresh(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(SUPPLY_REFRESH_EVENT, listener);
  return () => window.removeEventListener(SUPPLY_REFRESH_EVENT, listener);
}
