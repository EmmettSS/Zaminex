import { Activity, BellRing, Building2, CheckSquare, LayoutDashboard, Settings, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Page, Role } from "./types";
import { pageIsAllowed } from "./permissions";

export type NavigationGroupId = "workspace" | "cases" | "operations" | "finance" | "people" | "settings";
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
      { page: "admin-dashboard", label: "نمای کلی", roles: ["admin", "range_manager", "finance"], keywords: "داشبورد خلاصه شاخص" },
      { page: "consultant-dashboard", label: "نمای کلی", roles: ["consultant"], keywords: "داشبورد عملکرد" },
      { page: "my-tasks", label: "کارهای من", keywords: "وظیفه موعد پیگیری" },
      { page: "crm-inbox", label: "کارتابل پذیرش", keywords: "ارجاع پذیرش تمدید انصراف" },
      { page: "activity", label: "اعلان‌ها و سوابق", keywords: "اعلان سوابق تاریخچه" },
    ],
  },
  {
    id: "cases", heading: "سرنخ و پرونده‌ها", icon: Building2, items: [
      { page: "crm-contacts", label: "اشخاص", keywords: "مالک متقاضی تماس" },
      { page: "crm-property-register", label: "ثبت ملک", keywords: "ثبت پرونده سرنخ کارشناسی" },
      { page: "crm-inquiry-register", label: "ثبت درخواست متقاضی", keywords: "نیاز بودجه" },
      { page: "crm-property-cases", label: "پرونده‌های ثبت ملک", keywords: "کارشناسی بررسی" },
      { page: "crm-inquiries", label: "درخواست متقاضیان", keywords: "نیاز تطبیق معرفی" },
      { page: "properties", label: "املاک", keywords: "دارایی نقشه" },
      { page: "property-files", label: "فایل‌های عرضه", keywords: "قیمت شرایط فعال" },
      { page: "crm-reviews", label: "صف بررسی", roles: ["admin", "range_manager"], keywords: "تأیید برگشت کارشناسی" },
      { page: "property-files-explore", label: "اکسپلور فایل‌های عرضه", keywords: "جست‌وجو معرفی" },
      { page: "add-property", label: "ثبت پرونده", auxiliary: true },
      { page: "create-property-file", label: "ساخت فایل", auxiliary: true },
    ],
  },
  {
    id: "operations", heading: "پیگیری عملیات", icon: CheckSquare, items: [
      { page: "crm-pipelines", label: "کاریز عملیات", keywords: "مرحله کاریز ستون" },
      { page: "crm-introductions", label: "معرفی‌ها", keywords: "معرفی فایل شرایط بازخورد" },
      { page: "crm-viewings", label: "بازدیدها و تقویم", keywords: "بازدید تقویم نتیجه" },
      { page: "follow-ups", label: "پیگیری‌ها", keywords: "تماس نتیجه اقدام بعدی" },
      { page: "tickets-received", label: "تیکت‌ها", keywords: "پشتیبانی پیام" },
      { page: "create-followup", label: "ایجاد پیگیری", auxiliary: true },
      { page: "create-ticket", label: "ثبت تیکت", auxiliary: true },
      { page: "tasks-kanban", label: "تخته کارها", auxiliary: true },
      { page: "tasks-calendar", label: "تقویم کارها", auxiliary: true },
      { page: "create-task", label: "افزودن کار", auxiliary: true },
    ],
  },
  {
    id: "finance", heading: "قرارداد و مالی", icon: Activity, items: [
      { page: "crm-deals", label: "مذاکرات", keywords: "مذاکره توافق" },
      { page: "crm-contracts", label: "قراردادها", keywords: "امضا اصلاحیه قطعی" },
      { page: "crm-finance", label: "کمیسیون و وجوه", keywords: "مالی وصول سهم پرداخت" },
      { page: "crm-reports", label: "گزارش‌ها", keywords: "گزارش عملکرد تبدیل مالی" },
    ],
  },
  {
    id: "people", heading: "مدیریت کاربران و دسترسی", icon: Users, items: [
      { page: "consultants", label: "کارکنان", roles: ["admin", "range_manager"], keywords: "کارشناس مشاور پروفایل" },
      { page: "settings-permissions", label: "گروه‌ها و سطح دسترسی", roles: ["admin"], keywords: "گروه مجوز نقش" },
      { page: "settings-ranges", label: "رنج‌ها و تیم‌ها", roles: ["admin", "range_manager"], keywords: "محدوده عضویت تیم" },
      { page: "add-consultant", label: "افزودن کارمند", roles: ["admin", "range_manager"], auxiliary: true },
    ],
  },
  {
    id: "settings", heading: "تنظیمات و راهنما", icon: Settings, items: [
      { page: "crm-deal-types", label: "انواع معامله", keywords: "شرایط نسخه انتشار" },
      { page: "manage-districts", label: "اطلاعات پایه", keywords: "مناطق ویژگی نوع ملک" },
      { page: "settings-workspace", label: "تنظیمات فضای کاری", keywords: "شرکت رنگ تم" },
      { page: "guide", label: "راهنمای ساختار", keywords: "روابط موجودیت جریان راهنما" },
      { page: "manage-attributes", label: "ویژگی‌ها", auxiliary: true },
      { page: "settings-login-options", label: "گزینه‌های ورود", auxiliary: true },
      { page: "crm-settings", label: "تنظیمات جریان", auxiliary: true },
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

const SETTINGS_PAGES: ReadonlySet<Page> = new Set([
  "settings-workspace",
  "settings-permissions",
  "settings-ranges",
  "settings-login-options",
  "crm-settings",
  "crm-deal-types",
  "manage-districts",
  "manage-attributes",
  "guide",
]);

const FINANCE_PAGES: ReadonlySet<Page> = new Set([
  "my-tasks",
  "activity",
  "crm-contracts",
  "crm-finance",
  "crm-reports",
  "crm-pipelines",
]);

function resolveEntry(item: NavigationEntry, role: Role): NavigationEntry {
  if (role !== "consultant") return item;
  if (item.page === "properties") return { ...item, page: "my-properties", label: "املاک من" };
  if (item.page === "property-files") return { ...item, page: "my-property-files", label: "فایل‌های عرضه من" };
  if (item.page === "follow-ups") return { ...item, page: "my-followups", label: "پیگیری‌های من" };
  return item;
}

export function getNavigationGroups(role: Role = "consultant", permissions?: string[] | null): ResolvedNavigationGroup[] {
  return NAVIGATION_GROUPS.map((group) => ({
    ...group,
    items: group.items
      .filter((item) => !item.roles || item.roles.includes(role))
      .map((item) => resolveEntry(item, role))
      .filter((item) => role !== "finance" || FINANCE_PAGES.has(item.page))
      .filter((item) => pageIsAllowed(item.page, role, permissions)),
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
