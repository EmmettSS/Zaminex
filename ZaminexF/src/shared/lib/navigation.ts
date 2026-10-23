import { Activity, Building2, CheckSquare, LayoutDashboard, Settings, Users } from "lucide-react";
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

export const NAVIGATION_GROUPS: readonly NavigationGroup[] = [
  {
    id: "workspace", heading: "فضای کار", icon: LayoutDashboard, items: [
      { page: "crm-dashboard", label: "نمای کلی", keywords: "داشبورد آمار عملیات" },
      { page: "my-tasks", label: "کارهای من", keywords: "وظیفه موعد" },
      { page: "crm-inbox", label: "کارتابل پذیرش", keywords: "ارجاع پذیرش تمدید" },
      { page: "activity", label: "گزارش فعالیت", keywords: "سوابق" },
      { page: "admin-dashboard", label: "خلاصه تحلیلی", roles: ["admin", "range_manager"], auxiliary: true },
      { page: "consultant-dashboard", label: "خلاصه عملکرد من", roles: ["consultant"], auxiliary: true },
      { page: "tasks-kanban", label: "تخته وظایف", auxiliary: true },
      { page: "tasks-calendar", label: "تقویم وظایف", auxiliary: true },
      { page: "create-task", label: "افزودن وظیفه", auxiliary: true },
    ],
  },
  {
    id: "cases", heading: "سرنخ و پرونده‌ها", icon: Building2, items: [
      { page: "crm-contacts", label: "اشخاص", keywords: "مالک متقاضی تماس" },
      { page: "crm-property-register", label: "ثبت ملک", keywords: "سرنخ کارشناسی" },
      { page: "crm-property-cases", label: "پرونده‌های ثبت ملک", keywords: "بررسی کارشناسی" },
      { page: "crm-inquiries", label: "درخواست متقاضیان", keywords: "نیاز بودجه تطبیق" },
      { page: "properties", label: "املاک", keywords: "دارایی نقشه" },
      { page: "property-files", label: "فایل‌های عرضه", keywords: "قیمت شرایط عرضه" },
      { page: "crm-explore", label: "اکسپلور فایل‌های عرضه", keywords: "جست‌وجو معرفی" },
      { page: "property-files-explore", label: "جست‌وجوی پیشرفته فایل‌ها", auxiliary: true },
      { page: "add-property", label: "ثبت مستقیم ملک", auxiliary: true },
      { page: "create-property-file", label: "ساخت فایل عرضه", auxiliary: true },
    ],
  },
  {
    id: "operations", heading: "پیگیری عملیات", icon: CheckSquare, items: [
      { page: "crm-pipelines", label: "کاریز عملیات", keywords: "مرحله مسئول پرونده" },
      { page: "follow-ups", label: "پیگیری‌ها", keywords: "تماس نتیجه اقدام بعدی" },
      { page: "tickets-received", label: "تیکت‌ها", keywords: "پشتیبانی پیام" },
      { page: "tickets-sent", label: "تیکت‌های ارسالی", auxiliary: true },
      { page: "tickets-all", label: "همه تیکت‌ها", roles: ["admin", "range_manager"], auxiliary: true },
      { page: "create-ticket", label: "ثبت تیکت", auxiliary: true },
      { page: "create-followup", label: "ثبت پیگیری", auxiliary: true },
    ],
  },
  {
    id: "finance", heading: "قرارداد و مالی", icon: Activity, items: [
      { page: "crm-deals", label: "معرفی، بازدید و مذاکره", keywords: "معرفی بازدید توافق" },
      { page: "crm-contracts", label: "قراردادها", keywords: "امضا اصلاحیه" },
      { page: "crm-finance", label: "کمیسیون و وجوه", keywords: "مالی وصول سهم پرداخت" },
      { page: "crm-reports", label: "گزارش‌ها", keywords: "گزارش عملکرد" },
    ],
  },
  {
    id: "people", heading: "مدیریت کاربران و دسترسی", icon: Users, items: [
      { page: "consultants", label: "کارکنان", keywords: "کارشناس مشاور پروفایل" },
      { page: "settings-permissions", label: "گروه‌ها و سطح دسترسی", roles: ["admin", "range_manager", "consultant"], keywords: "نقش مجوز" },
      { page: "crm-scopes", label: "رنج‌ها و تیم‌ها", keywords: "اعضا محدوده مسئول" },
      { page: "add-consultant", label: "افزودن کارشناس", auxiliary: true },
      { page: "settings-ranges", label: "عضویت رنج‌های جاری", roles: ["admin", "range_manager"], auxiliary: true },
    ],
  },
  {
    id: "settings", heading: "تنظیمات و راهنما", icon: Settings, items: [
      { page: "crm-deal-types", label: "انواع معامله", keywords: "شرایط نسخه انتشار" },
      { page: "manage-districts", label: "مناطق", keywords: "اطلاعات پایه محله شهر استان" },
      { page: "manage-attributes", label: "ویژگی‌ها", keywords: "اطلاعات پایه نوع ملک" },
      { page: "settings-workspace", label: "تنظیمات فضای کاری", keywords: "تم ظاهر" },
      { page: "crm-settings", label: "تنظیمات جریان", keywords: "مهلت ارجاع کمیسیون" },
      { page: "guide", label: "راهنمای ساختار", keywords: "روابط موجودیت مسیر راهنما" },
      { page: "settings-login-options", label: "گزینه‌های ورود", roles: ["admin", "range_manager"], auxiliary: true },
      { page: "my-profile", label: "پروفایل من", auxiliary: true },
      { page: "my-profile-edit", label: "ویرایش پروفایل", auxiliary: true },
      { page: "my-profile-security", label: "امنیت حساب", auxiliary: true },
    ],
  },
];

const FINANCE_PAGES: ReadonlySet<Page> = new Set([
  "my-tasks", "crm-finance", "crm-reports", "settings-workspace", "my-profile", "my-profile-edit", "my-profile-security",
]);

function resolveEntry(item: NavigationEntry, role: Role): NavigationEntry {
  if (role !== "consultant") return item;
  if (item.page === "properties") return { ...item, page: "my-properties", label: "املاک من" };
  if (item.page === "property-files") return { ...item, page: "my-property-files", label: "فایل‌های عرضه من" };
  if (item.page === "follow-ups") return { ...item, page: "my-followups" };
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
