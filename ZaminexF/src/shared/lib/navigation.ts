import { Activity, BellRing, Building2, CheckSquare, LayoutDashboard, MapPin, MessageSquare, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Page, Role } from "./types";
import { pageIsAllowed } from "./permissions";

export type NavigationGroupId = "workspace" | "tasks" | "cases" | "tickets" | "followups" | "finance" | "people" | "basics";
export type NavigationEntry = {
  page: Page;
  label: string;
  keywords?: string;
  roles?: readonly Role[];
  auxiliary?: boolean;
};
export type NavigationGroup = {
  id: NavigationGroupId;
  heading: string;
  icon: LucideIcon;
  items: readonly NavigationEntry[];
};
export type ResolvedNavigationGroup = Omit<NavigationGroup, "items"> & { items: NavigationEntry[] };
export type SettingsEntry = {
  page: Page;
  label: string;
  keywords?: string;
};

export const NAVIGATION_GROUPS: readonly NavigationGroup[] = [
  {
    id: "workspace", heading: "فضای کار", icon: LayoutDashboard, items: [
      { page: "admin-dashboard", label: "داشبورد", roles: ["admin", "range_manager"], keywords: "نمای کلی خلاصه تحلیلی آمار" },
      { page: "consultant-dashboard", label: "داشبورد", roles: ["consultant"], keywords: "نمای کلی عملکرد" },
      { page: "crm-inbox", label: "کارتابل پذیرش", keywords: "ارجاع پذیرش تمدید" },
      { page: "crm-pipelines", label: "کاریز عملیات", keywords: "مرحله مسئول پرونده" },
      { page: "activity", label: "گزارش فعالیت", keywords: "سوابق" },
    ],
  },
  {
    id: "tasks", heading: "وظایف", icon: CheckSquare, items: [
      { page: "my-tasks", label: "وظایف من", keywords: "کار موعد" },
      { page: "tasks-kanban", label: "تخته کانبان", keywords: "وظایف ستون" },
      { page: "tasks-calendar", label: "تقویم", keywords: "وظایف زمان‌بندی" },
      { page: "create-task", label: "افزودن وظیفه", auxiliary: true },
    ],
  },
  {
    id: "cases", heading: "پرونده‌ها", icon: Building2, items: [
      { page: "crm-contacts", label: "اشخاص", keywords: "مالک متقاضی تماس" },
      { page: "crm-property-cases", label: "پرونده‌های ثبت ملک", keywords: "بررسی کارشناسی" },
      { page: "crm-reviews", label: "تأیید ملک", roles: ["admin", "range_manager"], keywords: "صف بررسی کارشناسی تایید" },
      { page: "crm-inquiries", label: "درخواست متقاضیان", keywords: "نیاز بودجه تطبیق" },
      { page: "crm-inquiry-register", label: "ثبت درخواست متقاضی", keywords: "متقاضی نیاز بودجه پذیرش", auxiliary: true },
      { page: "properties", label: "املاک", keywords: "دارایی نقشه" },
      { page: "property-files", label: "فایل‌ها", keywords: "قیمت شرایط عرضه" },
      { page: "property-files-explore", label: "اکسپلور فایل‌های عرضه", keywords: "جست‌وجو معرفی" },
      { page: "add-property", label: "ثبت پرونده", keywords: "سرنخ کارشناسی ثبت ملک", auxiliary: true },
      { page: "create-property-file", label: "ساخت فایل", auxiliary: true },
    ],
  },
  {
    id: "tickets", heading: "تیکت‌ها", icon: MessageSquare, items: [
      { page: "tickets-received", label: "تیکت‌های دریافتی", keywords: "پشتیبانی پیام" },
      { page: "tickets-sent", label: "تیکت‌های ارسالی", keywords: "پشتیبانی پیگیری" },
      { page: "tickets-all", label: "همه تیکت‌ها", roles: ["admin", "range_manager"], keywords: "نظارت مدیریت" },
      { page: "create-ticket", label: "ثبت تیکت جدید", auxiliary: true },
    ],
  },
  {
    id: "followups", heading: "پیگیری‌ها", icon: BellRing, items: [
      { page: "follow-ups", label: "فهرست پیگیری‌ها", keywords: "تماس نتیجه اقدام بعدی" },
      { page: "create-followup", label: "ایجاد پیگیری", auxiliary: true },
    ],
  },
  {
    id: "finance", heading: "قرارداد و مالی", icon: Activity, items: [
      { page: "crm-introductions", label: "معرفی‌ها", keywords: "معرفی فایل شرایط بازخورد" },
      { page: "crm-viewings", label: "بازدیدها و تقویم", keywords: "بازدید تقویم زمان نتیجه وظیفه" },
      { page: "crm-deals", label: "مذاکره‌ها", keywords: "مذاکره توافق عدم توافق طرفین" },
      { page: "crm-contracts", label: "قراردادها", keywords: "امضا اصلاحیه" },
      { page: "crm-finance", label: "کمیسیون و وجوه", keywords: "مالی وصول سهم پرداخت" },
      { page: "crm-reports", label: "گزارش‌های عملیات", keywords: "گزارش عملکرد" },
    ],
  },
  {
    id: "people", heading: "کارشناسان", icon: Users, items: [
      { page: "consultants", label: "فهرست کارشناسان", roles: ["admin", "range_manager"], keywords: "کارشناس مشاور پروفایل" },
      { page: "add-consultant", label: "افزودن کارشناس", roles: ["admin", "range_manager"], auxiliary: true },
    ],
  },
  {
    id: "basics", heading: "اطلاعات پایه", icon: MapPin, items: [
      { page: "manage-districts", label: "مدیریت مناطق", keywords: "محله شهر استان" },
      { page: "manage-attributes", label: "مدیریت ویژگی‌ها", keywords: "نوع ملک ویژگی" },
    ],
  },
];

export const SETTINGS_ENTRIES: readonly SettingsEntry[] = [
  { page: "settings-workspace", label: "فضای کاری", keywords: "اطلاعات شرکت رنگ سازمانی تم" },
  { page: "settings-permissions", label: "دسترسی‌ها", keywords: "نقش مجوز دسترسی" },
  { page: "settings-ranges", label: "رنج‌ها", keywords: "محدوده عضویت" },
  { page: "crm-settings", label: "تنظیمات گردش کار", keywords: "مهلت ارجاع کمیسیون" },
  { page: "crm-deal-types", label: "انواع معامله", keywords: "شرایط نسخه انتشار" },
  { page: "settings-login-options", label: "گزینه‌های ورود", keywords: "رمز پیامک ورود" },
  { page: "guide", label: "راهنمای ساختار", keywords: "روابط موجودیت مسیر راهنما" },
];

export const PROFILE_ENTRIES: readonly SettingsEntry[] = [
  { page: "my-profile", label: "پروفایل من", keywords: "نمای کلی" },
  { page: "my-profile-edit", label: "ویرایش پروفایل", keywords: "نام تصویر" },
  { page: "my-profile-security", label: "امنیت حساب", keywords: "رمز عبور" },
];

const SETTINGS_PAGES: ReadonlySet<Page> = new Set(SETTINGS_ENTRIES.map((entry) => entry.page));

const FINANCE_PAGES: ReadonlySet<Page> = new Set(["my-tasks", "crm-finance", "crm-reports"]);

function resolveEntry(item: NavigationEntry, role: Role): NavigationEntry {
  if (role !== "consultant") return item;
  if (item.page === "properties") return { ...item, page: "my-properties", label: "املاک من" };
  if (item.page === "property-files") return { ...item, page: "my-property-files", label: "فایل‌های من" };
  if (item.page === "follow-ups") return { ...item, page: "my-followups", label: "پیگیری‌های من" };
  return item;
}

export function getNavigationGroups(role: Role = "consultant", permissions?: string[] | null): ResolvedNavigationGroup[] {
  return NAVIGATION_GROUPS.map((group) => ({
    ...group,
    items: group.items
      .filter((item) => !item.roles || item.roles.includes(role))
      .map((item) => resolveEntry(item, role))
      .filter((item) => (role !== "finance" || FINANCE_PAGES.has(item.page)) && pageIsAllowed(item.page, role, permissions)),
  })).filter((group) => group.items.length > 0);
}

export function getSettingsEntries(role: Role = "consultant", permissions?: string[] | null): SettingsEntry[] {
  return SETTINGS_ENTRIES.filter((entry) => pageIsAllowed(entry.page, role, permissions));
}

export function isSettingsPage(page: Page): boolean {
  return SETTINGS_PAGES.has(page);
}

export function navigationStorageKey(userId: string): string {
  return `zaminex:navigation:${encodeURIComponent(userId)}`;
}

export function readExpandedGroups(storage: Pick<Storage, "getItem">, key: string): NavigationGroupId[] {
  try {
    const value: unknown = JSON.parse(storage.getItem(key) || "[]");
    if (!Array.isArray(value)) return [];
    return NAVIGATION_GROUPS.filter((group) => value.includes(group.id)).map((group) => group.id);
  } catch {
    return [];
  }
}
