import type { Page, Role } from "./types";
import { pageIsAllowed } from "./permissions";

export type NavPageItem = {
  page: Page;
  label: string;
  section: string;
  keywords?: string;
};

const ADMIN_PAGES: NavPageItem[] = [
  { page: "admin-dashboard", label: "داشبورد", section: "فضای کار" },
  { page: "crm-inbox", label: "کارتابل پذیرش", section: "پرونده‌ها", keywords: "پذیرش ارجاع تمدید" },
  { page: "crm-property-register", label: "ثبت ملک", section: "پرونده‌ها", keywords: "ثبت سرنخ ملک" },
  { page: "crm-property-cases", label: "پرونده‌های ثبت ملک", section: "پرونده‌ها", keywords: "کارشناسی بررسی ملک" },
  { page: "crm-inquiries", label: "درخواست‌های متقاضی", section: "پرونده‌ها", keywords: "متقاضی نیاز تطبیق معرفی" },
  { page: "crm-contacts", label: "اشخاص", section: "پرونده‌ها", keywords: "مالک متقاضی تماس" },
  { page: "crm-pipelines", label: "کاریز عملیات", section: "پیگیری عملیات", keywords: "کاریز مرحله" },
  { page: "crm-explore", label: "اکسپلور فایل‌ها", section: "پیگیری عملیات", keywords: "عرضه فعال" },
  { page: "crm-deals", label: "معرفی، بازدید و مذاکره", section: "پیگیری عملیات", keywords: "بازدید مذاکره" },
  { page: "crm-contracts", label: "قراردادها", section: "قرارداد و مالی", keywords: "قرارداد امضا" },
  { page: "crm-finance", label: "کمیسیون و وجوه", section: "قرارداد و مالی", keywords: "مالی کمیسیون وصول سهم" },
  { page: "crm-deal-types", label: "انواع معامله", section: "تنظیمات و راهنما", keywords: "نوع معامله نسخه" },
  { page: "crm-reports", label: "گزارش‌های عملیات", section: "تنظیمات و راهنما", keywords: "گزارش" },
  { page: "crm-settings", label: "تنظیمات CRM", section: "تنظیمات و راهنما", keywords: "تنظیمات جریان کار مهلت ارجاع کمیسیون" },
  { page: "properties", label: "همه املاک", section: "پرونده‌ها", keywords: "املاک" },
  { page: "add-property", label: "افزودن ملک", section: "پرونده‌ها" },
  { page: "property-files", label: "همه فایل‌ها", section: "پرونده‌ها", keywords: "فایل" },
  { page: "property-files-explore", label: "اکسپلور فایل‌ها", section: "پرونده‌ها", keywords: "جست‌وجو فایل کارشناسان" },
  { page: "create-property-file", label: "ساخت فایل", section: "پرونده‌ها" },
  { page: "tasks-kanban", label: "تخته کانبان", section: "پیگیری عملیات", keywords: "وظایف کانبان" },
  { page: "create-task", label: "افزودن وظیفه", section: "پیگیری عملیات" },
  { page: "follow-ups", label: "فهرست پیگیری‌ها", section: "پیگیری عملیات", keywords: "پیگیری" },
  { page: "create-followup", label: "ایجاد پیگیری", section: "پیگیری عملیات" },
  { page: "tasks-calendar", label: "تقویم", section: "پیگیری عملیات" },
  { page: "tickets-sent", label: "تیکت‌های ارسالی", section: "پیگیری عملیات", keywords: "تیکت پشتیبانی" },
  { page: "tickets-received", label: "تیکت‌های دریافتی", section: "پیگیری عملیات", keywords: "تیکت پاسخ" },
  { page: "tickets-all", label: "فهرست همه تیکت‌ها", section: "پیگیری عملیات", keywords: "نظارت مدیریت" },
  { page: "create-ticket", label: "ثبت تیکت جدید", section: "پیگیری عملیات" },
  { page: "consultants", label: "فهرست کارشناسان", section: "مدیریت کاربران و دسترسی", keywords: "کارشناس" },
  { page: "add-consultant", label: "افزودن کارشناس", section: "مدیریت کاربران و دسترسی" },
  { page: "activity", label: "گزارش فعالیت", section: "تنظیمات و راهنما" },
  { page: "manage-districts", label: "مدیریت مناطق", section: "تنظیمات و راهنما", keywords: "محله شهر استان" },
  { page: "manage-attributes", label: "مدیریت ویژگی‌ها", section: "تنظیمات و راهنما" },
  { page: "my-profile", label: "پروفایل من", section: "تنظیمات و راهنما", keywords: "نمای کلی" },
  { page: "my-profile-edit", label: "ویرایش پروفایل", section: "تنظیمات و راهنما" },
  { page: "my-profile-security", label: "امنیت", section: "تنظیمات و راهنما" },
  { page: "settings-workspace", label: "تنظیمات فضای کاری", section: "تنظیمات و راهنما", keywords: "تنظیمات" },
  { page: "settings-permissions", label: "دسترسی‌ها", section: "مدیریت کاربران و دسترسی", keywords: "تنظیمات" },
  { page: "settings-ranges", label: "رنج‌ها و عضویت", section: "مدیریت کاربران و دسترسی", keywords: "تنظیمات رنج محدوده کاری" },
  { page: "settings-login-options", label: "گزینه‌های ورود", section: "تنظیمات و راهنما", keywords: "تنظیمات رمز پیامک otp" },
];

const CONSULTANT_PAGES: NavPageItem[] = [
  { page: "consultant-dashboard", label: "داشبورد", section: "فضای کار" },
  { page: "crm-inbox", label: "کارتابل پذیرش", section: "پرونده‌ها", keywords: "پذیرش ارجاع" },
  { page: "crm-property-register", label: "ثبت ملک", section: "پرونده‌ها", keywords: "ثبت سرنخ" },
  { page: "crm-property-cases", label: "پرونده‌های ثبت ملک", section: "پرونده‌ها", keywords: "کارشناسی ملک" },
  { page: "crm-inquiries", label: "درخواست‌های متقاضی", section: "پرونده‌ها", keywords: "متقاضی تطبیق" },
  { page: "crm-contacts", label: "اشخاص", section: "پرونده‌ها", keywords: "اشخاص تماس" },
  { page: "crm-pipelines", label: "کاریز عملیات", section: "پیگیری عملیات", keywords: "کاریز" },
  { page: "crm-explore", label: "اکسپلور فایل‌ها", section: "پیگیری عملیات", keywords: "عرضه" },
  { page: "crm-deals", label: "معرفی، بازدید و مذاکره", section: "پیگیری عملیات", keywords: "بازدید مذاکره" },
  { page: "my-properties", label: "املاک من", section: "پرونده‌ها", keywords: "املاک مسئول من" },
  { page: "add-property", label: "افزودن ملک", section: "پرونده‌ها" },
  { page: "my-property-files", label: "فایل‌های من", section: "پرونده‌ها" },
  { page: "property-files-explore", label: "اکسپلور فایل‌ها", section: "پرونده‌ها", keywords: "جست‌وجو فایل کارشناسان" },
  { page: "create-property-file", label: "افزودن", section: "پرونده‌ها", keywords: "ساخت ثبت فایل" },
  { page: "my-tasks", label: "فهرست وظایف", section: "پیگیری عملیات", keywords: "وظایف جاری" },
  { page: "tasks-kanban", label: "تخته وظایف", section: "پیگیری عملیات", keywords: "وظایف کانبان" },
  { page: "my-followups", label: "پیگیری‌های من", section: "پیگیری عملیات", keywords: "فهرست پیگیری" },
  { page: "tickets-sent", label: "تیکت‌های ارسالی", section: "پیگیری عملیات", keywords: "تیکت پشتیبانی" },
  { page: "tickets-received", label: "تیکت‌های دریافتی", section: "پیگیری عملیات", keywords: "تیکت پاسخ" },
  { page: "create-ticket", label: "ثبت تیکت جدید", section: "پیگیری عملیات" },
  { page: "create-followup", label: "ایجاد پیگیری", section: "پیگیری عملیات" },
  { page: "my-profile", label: "پروفایل من", section: "تنظیمات و راهنما", keywords: "نمای کلی" },
  { page: "my-profile-edit", label: "ویرایش پروفایل", section: "تنظیمات و راهنما" },
  { page: "my-profile-security", label: "امنیت", section: "تنظیمات و راهنما" },
  { page: "settings-workspace", label: "تنظیمات فضای کاری", section: "تنظیمات و راهنما", keywords: "تنظیمات" },
  { page: "settings-permissions", label: "دسترسی‌ها", section: "مدیریت کاربران و دسترسی", keywords: "تنظیمات" },
];

export function getRoleNavPages(role?: Role, permissions?: string[] | null): NavPageItem[] {
  const resolvedRole: Role = role || "consultant";
  const pages =
    resolvedRole === "finance"
      ? ADMIN_PAGES.filter((item) => item.page === "crm-finance" || item.page === "crm-reports" || item.page.startsWith("my-profile") || item.page === "settings-workspace")
      : resolvedRole === "admin" || resolvedRole === "range_manager"
        ? ADMIN_PAGES
        : CONSULTANT_PAGES;
  if (!permissions) return pages;
  return pages.filter((item) => pageIsAllowed(item.page, resolvedRole, permissions));
}
