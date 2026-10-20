import type { Page, Role } from "./types";
import { pageIsAllowed } from "./permissions";

export type NavPageItem = {
  page: Page;
  label: string;
  section: string;
  keywords?: string;
};

const ADMIN_PAGES: NavPageItem[] = [
  { page: "admin-dashboard", label: "داشبورد", section: "ناوبری" },
  { page: "properties", label: "همه املاک", section: "املاک", keywords: "املاک" },
  { page: "add-property", label: "افزودن ملک", section: "املاک" },
  { page: "listings", label: "همه آگهی‌ها", section: "آگهی‌ها", keywords: "آگهی" },
  { page: "listings-explore", label: "اکسپلور آگهی‌ها", section: "آگهی‌ها", keywords: "جست‌وجو آگهی کارشناسان" },
  { page: "create-listing", label: "ساخت آگهی", section: "آگهی‌ها" },
  { page: "tasks-kanban", label: "تخته کانبان", section: "وظایف", keywords: "وظایف کانبان" },
  { page: "create-task", label: "افزودن وظیفه", section: "وظایف" },
  { page: "follow-ups", label: "فهرست پیگیری‌ها", section: "پیگیری‌ها", keywords: "پیگیری" },
  { page: "create-followup", label: "ایجاد پیگیری", section: "پیگیری‌ها" },
  { page: "tasks-calendar", label: "تقویم", section: "عملیات" },
  { page: "tickets-sent", label: "تیکت‌های ارسالی", section: "تیکت‌ها", keywords: "تیکت پشتیبانی" },
  { page: "tickets-received", label: "تیکت‌های دریافتی", section: "تیکت‌ها", keywords: "تیکت پاسخ" },
  { page: "tickets-all", label: "فهرست همه تیکت‌ها", section: "تیکت‌ها", keywords: "نظارت مدیریت" },
  { page: "create-ticket", label: "ثبت تیکت جدید", section: "تیکت‌ها" },
  { page: "consultants", label: "فهرست کارشناسان", section: "کارشناسان", keywords: "کارشناس" },
  { page: "add-consultant", label: "افزودن کارشناس", section: "کارشناسان" },
  { page: "activity", label: "گزارش فعالیت", section: "مدیریت لاگ‌ها" },
  { page: "manage-districts", label: "مدیریت مناطق", section: "اطلاعات پایه", keywords: "محله شهر استان" },
  { page: "manage-attributes", label: "مدیریت ویژگی‌ها", section: "اطلاعات پایه" },
  { page: "my-profile", label: "پروفایل من", section: "پروفایل", keywords: "نمای کلی" },
  { page: "my-profile-edit", label: "ویرایش پروفایل", section: "پروفایل" },
  { page: "my-profile-security", label: "امنیت", section: "پروفایل" },
  { page: "settings-workspace", label: "تنظیمات فضای کاری", section: "سیستم", keywords: "تنظیمات" },
  { page: "settings-permissions", label: "دسترسی‌ها", section: "سیستم", keywords: "تنظیمات" },
  { page: "settings-ranges", label: "رنج‌ها", section: "سیستم", keywords: "تنظیمات رنج محدوده کاری" },
  { page: "settings-login-options", label: "گزینه‌های ورود", section: "سیستم", keywords: "تنظیمات رمز پیامک otp" },
];

const CONSULTANT_PAGES: NavPageItem[] = [
  { page: "consultant-dashboard", label: "داشبورد", section: "ناوبری" },
  { page: "my-properties", label: "املاک من", section: "املاک", keywords: "املاک مسئول من" },
  { page: "add-property", label: "افزودن ملک", section: "املاک" },
  { page: "my-listings", label: "آگهی‌های من", section: "آگهی‌ها" },
  { page: "listings-explore", label: "اکسپلور آگهی‌ها", section: "آگهی‌ها", keywords: "جست‌وجو آگهی کارشناسان" },
  { page: "create-listing", label: "افزودن", section: "آگهی‌ها", keywords: "ساخت ثبت آگهی" },
  { page: "my-tasks", label: "فهرست وظایف", section: "وظایف", keywords: "وظایف جاری" },
  { page: "tasks-kanban", label: "تخته وظایف", section: "وظایف", keywords: "وظایف کانبان" },
  { page: "my-followups", label: "پیگیری‌های من", section: "پیگیری‌ها", keywords: "فهرست پیگیری" },
  { page: "tickets-sent", label: "تیکت‌های ارسالی", section: "تیکت‌ها", keywords: "تیکت پشتیبانی" },
  { page: "tickets-received", label: "تیکت‌های دریافتی", section: "تیکت‌ها", keywords: "تیکت پاسخ" },
  { page: "create-ticket", label: "ثبت تیکت جدید", section: "تیکت‌ها" },
  { page: "create-followup", label: "ایجاد پیگیری", section: "پیگیری‌ها" },
  { page: "my-profile", label: "پروفایل من", section: "پروفایل", keywords: "نمای کلی" },
  { page: "my-profile-edit", label: "ویرایش پروفایل", section: "پروفایل" },
  { page: "my-profile-security", label: "امنیت", section: "پروفایل" },
  { page: "settings-workspace", label: "تنظیمات فضای کاری", section: "سیستم", keywords: "تنظیمات" },
  { page: "settings-permissions", label: "دسترسی‌ها", section: "سیستم", keywords: "تنظیمات" },
];

export function getRoleNavPages(role?: Role, permissions?: string[] | null): NavPageItem[] {
  const resolvedRole: Role = role || "consultant";
  const pages =
    resolvedRole === "admin" || resolvedRole === "range_manager"
      ? ADMIN_PAGES
      : CONSULTANT_PAGES;
  if (!permissions) return pages;
  return pages.filter((item) => pageIsAllowed(item.page, resolvedRole, permissions));
}
