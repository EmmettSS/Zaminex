import { Activity, BellRing, Building2, CheckSquare, LayoutDashboard, Settings, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Page, Role } from "./types";
import { pageIsAllowed, pageHasPermissionRequirement } from "./permissions";

export type NavigationGroupId = "workspace" | "cases" | "operations" | "finance" | "people" | "settings" | "oversight" | "supply" | "support";
export type NavigationEntry = {
  page: Page;
  label: string;
  keywords?: string;
  description?: string;
  roles?: readonly Role[];
  /** Listed for every role except these (the destination stays reachable elsewhere, e.g. the settings tabs). */
  hiddenForRoles?: readonly Role[];
  /**
   * A creation shortcut rather than a destination of its own. The sidebar lists it exactly like
   * its siblings (one aligned column) and keeps it next to the records it creates.
   */
  auxiliary?: boolean;
  /** Draws the group's thin divider above this entry, separating it from unrelated entries. */
  separatorBefore?: boolean;
};
export type NavigationGroup = {
  id: NavigationGroupId;
  heading: string;
  /** The group holds a different set of destinations per role, so its sidebar title follows suit. */
  headingFor?: Partial<Record<Role, string>>;
  icon: LucideIcon;
  /** The whole group is not listed for these roles. */
  hiddenForRoles?: readonly Role[];
  items: readonly NavigationEntry[];
};
export type ResolvedNavigationGroup = Omit<NavigationGroup, "items"> & { items: NavigationEntry[] };
export type SettingsEntry = {
  page: Page;
  label: string;
  keywords?: string;
};

const CATALOG_GROUPS: readonly NavigationGroup[] = [
  {
    id: "workspace", heading: "فضای کار", icon: LayoutDashboard, items: [
      { page: "document-search", label: "جستجوی اسناد", keywords: "شماره پرونده سند قرارداد تیکت زمینکس" },
      { page: "admin-dashboard", label: "نمای کلی", roles: ["admin", "general_manager", "internal_manager", "range_manager", "finance"], keywords: "داشبورد خلاصه شاخص" },
      { page: "consultant-dashboard", label: "نمای کلی", roles: ["consultant"], keywords: "داشبورد عملکرد" },
      { page: "my-tasks", label: "کارهای من", keywords: "وظیفه موعد پیگیری" },
      // Daily work above the divider, the shared intake and the history below it.
      { page: "crm-inbox", label: "کارتابل پذیرش", hiddenForRoles: ["consultant"], separatorBefore: true, keywords: "ارجاع پذیرش تمدید انصراف" },
      { page: "activity", label: "اعلان‌ها و سوابق", keywords: "اعلان سوابق تاریخچه" },
    ],
  },
  {
    id: "cases", heading: "پرونده‌ها", icon: Building2, items: [
      // People, then the property registration flow, then the applicant flow, then the supply side.
      { page: "crm-contacts", label: "دفتر مخاطبان", keywords: "اشخاص مالک متقاضی تماس" },
      { page: "add-property", label: "ثبت پرونده", separatorBefore: true, keywords: "ثبت ملک سرنخ پرونده کارشناسی" },
      { page: "crm-property-cases", label: "پرونده‌های ثبت ملک", keywords: "کارشناسی بررسی" },
      { page: "crm-inquiry-register", label: "ثبت درخواست متقاضی", separatorBefore: true, keywords: "نیاز بودجه" },
      { page: "crm-inquiries", label: "درخواست‌های متقاضیان", keywords: "نیاز تطبیق معرفی" },
      { page: "properties", label: "املاک", description: "مشخصات و اطلاعات ملک", separatorBefore: true, keywords: "دارایی نقشه" },
      { page: "property-files", label: "فایل‌های عرضه من", description: "فایل‌های عرضه خودتان", keywords: "قیمت شرایط فعال" },
      { page: "property-files-explore", label: "همه فایل‌های عرضه", description: "فایل‌های همه کارشناسان", keywords: "جست‌وجو معرفی" },
    ],
  },
  {
    id: "operations", heading: "پیگیری عملیات", icon: CheckSquare, items: [
      // The operations overview is available to the two management roles.
      { page: "crm-pipelines", label: "نمای مراحل کار", roles: ["admin", "general_manager", "internal_manager", "range_manager"], keywords: "مرحله کاریز عملیات ستون" },
      // The follow-up flow (introduction → viewing → follow-up) with its creation shortcut.
      { page: "crm-introductions", label: "معرفی‌ها", separatorBefore: true, keywords: "معرفی فایل شرایط بازخورد" },
      { page: "crm-viewings", label: "بازدیدها و تقویم", keywords: "بازدید تقویم نتیجه" },
      { page: "follow-ups", label: "پیگیری‌ها", keywords: "تماس نتیجه اقدام بعدی" },
      { page: "create-followup", label: "ایجاد پیگیری", auxiliary: true },
      // Support tickets with their creation shortcut.
      { page: "tickets-received", label: "تیکت‌ها", separatorBefore: true, keywords: "ارتباطات پیام داخلی کاربران" },
      { page: "create-ticket", label: "ثبت تیکت", auxiliary: true },
      // The task board, its calendar view and the create form.
      { page: "tasks-kanban", label: "تخته کارها", separatorBefore: true, auxiliary: true },
      { page: "tasks-calendar", label: "تقویم کارها", auxiliary: true },
      { page: "create-task", label: "افزودن کار", auxiliary: true },
    ],
  },
  {
    id: "finance", heading: "قرارداد و مالی", icon: Activity, items: [
      // The deal flow, then the money and reporting side of it.
      { page: "crm-deals", label: "مذاکرات", keywords: "مذاکره توافق" },
      { page: "crm-contracts", label: "قراردادها", keywords: "امضا اصلاحیه قطعی" },
      { page: "crm-finance", label: "کمیسیون و وجوه", separatorBefore: true, keywords: "مالی وصول سهم پرداخت" },
      { page: "crm-reports", label: "گزارش‌ها", keywords: "گزارش عملکرد تبدیل مالی" },
    ],
  },
  {
    id: "people", heading: "مدیریت کاربران و دسترسی", icon: Users, items: [
      { page: "consultants", label: "کارکنان", roles: ["admin", "general_manager", "internal_manager", "range_manager"], keywords: "کارشناس مشاور پروفایل" },
      { page: "add-consultant", label: "افزودن کارمند", roles: ["admin", "general_manager", "internal_manager", "range_manager"], auxiliary: true },
      // Range membership is a range-manager surface here: the admin edits the same records
      // as a tab of the settings page, so the admin sidebar keeps only the staff entries.
      { page: "settings-ranges", label: "رنج‌ها و تیم‌ها", roles: ["range_manager"], separatorBefore: true, keywords: "محدوده عضویت تیم" },
    ],
  },
  {
    id: "settings",
    heading: "تنظیمات و راهنما",
    // The admin manages workspace, login, deal-type and workflow settings as tabs of the
    // settings page, so this group carries only base data there and is titled accordingly.
    headingFor: { admin: "اطلاعات پایه" },
    // The consultant panel has no settings surface of its own.
    hiddenForRoles: ["consultant"],
    icon: Settings,
    items: [
      { page: "settings-workspace", label: "تنظیمات فضای کاری", hiddenForRoles: ["admin"], keywords: "شرکت رنگ تم" },
      { page: "guide", label: "راهنمای استفاده", keywords: "روابط موجودیت جریان راهنما" },
      // Base data, then deal types, then login options.
      { page: "manage-districts", label: "مدیریت مناطق", separatorBefore: true, keywords: "اطلاعات پایه مناطق ویژگی نوع ملک" },
      { page: "manage-channels", label: "کانال‌های انتشار و ورودی", keywords: "شیپور دیوار منبع آشنایی انتشار" },
      { page: "manage-property-types", label: "مدیریت کاربری و نوع ملک", roles: ["admin", "internal_manager", "general_manager"], keywords: "اطلاعات پایه کاربری انواع ملک" },
      { page: "manage-attributes", label: "ویژگی‌ها", auxiliary: true },
      { page: "settings-contract-templates", label: "تنظیمات قراردادها", keywords: "قرارداد بند عمومی الگو نسخه تب فیلد" },
      { page: "crm-deal-types", label: "تنظیمات معاملات", separatorBefore: true, keywords: "شرایط نسخه انتشار" },
      { page: "settings-login-options", label: "گزینه‌های ورود", hiddenForRoles: ["admin"], auxiliary: true },
    ],
  },
];

// A single catalog owns destination labels and role constraints; layouts only arrange them.
const ENTRY_CATALOG = new Map(CATALOG_GROUPS.flatMap(group => group.items.map(item => [item.page, item] as const)));

function navigationGroup(id: NavigationGroupId, heading: string, icon: LucideIcon, pages: Page[]): NavigationGroup {
  return { id, heading, icon, items: pages.map(page => {
    const entry = ENTRY_CATALOG.get(page);
    if (!entry) throw new Error(`Unknown navigation destination: ${page}`);
    return { ...entry, separatorBefore: false };
  }) };
}

const daily = ["my-tasks", "activity"] as Page[];
const customers = ["crm-inquiries", "crm-property-cases", "crm-contacts"] as Page[];
const supply = ["properties", "property-files", "property-files-explore"] as Page[];
const operations = ["crm-introductions", "crm-viewings", "follow-ups", "crm-deals"] as Page[];
const money = ["crm-contracts", "crm-finance", "crm-reports"] as Page[];
const baseData = navigationGroup("settings", "اطلاعات پایه", Settings, ["manage-districts", "manage-channels", "manage-property-types", "manage-attributes", "crm-deal-types", "settings-contract-templates"]);
const support = navigationGroup("support", "ارتباطات", BellRing, ["tickets-received"]);

function managementLayout(): readonly NavigationGroup[] {
  return [
    navigationGroup("oversight", "مدیریت و نظارت", LayoutDashboard, ["admin-dashboard", "document-search", "crm-reports", "crm-pipelines"]),
    navigationGroup("workspace", "کارهای روزانه", CheckSquare, ["crm-inbox", ...daily]),
    navigationGroup("cases", "مشتریان و پرونده‌ها", Users, customers),
    navigationGroup("supply", "املاک و عرضه", Building2, supply),
    navigationGroup("operations", "پیگیری معاملات", CheckSquare, operations),
    navigationGroup("finance", "قرارداد و مالی", Activity, ["crm-contracts", "crm-finance"]),
    navigationGroup("people", "کارکنان", Users, ["consultants"]), baseData, support,
  ];
}

const ROLE_LAYOUTS: Record<Role, readonly NavigationGroup[]> = {
  consultant: [
    navigationGroup("workspace", "فضای کار", LayoutDashboard, ["consultant-dashboard", "document-search", ...daily]),
    navigationGroup("cases", "مشتریان و پرونده‌ها", Users, customers),
    navigationGroup("supply", "املاک و عرضه", Building2, supply),
    navigationGroup("operations", "پیگیری معاملات", CheckSquare, operations),
    navigationGroup("finance", "قرارداد و مالی", Activity, money),
    support,
  ],
  range_manager: [
    navigationGroup("workspace", "فضای کار", LayoutDashboard, ["admin-dashboard", "document-search", ...daily]),
    navigationGroup("oversight", "نظارت رنج", CheckSquare, ["crm-inbox", "crm-pipelines"]),
    navigationGroup("cases", "مشتریان و پرونده‌ها", Users, customers),
    navigationGroup("supply", "املاک و عرضه", Building2, supply),
    navigationGroup("operations", "پیگیری معاملات", CheckSquare, operations),
    navigationGroup("finance", "قرارداد و عملکرد", Activity, money),
    navigationGroup("people", "تیم رنج", Users, ["consultants", "settings-ranges"]),
    support,
  ],
  admin: [
    navigationGroup("oversight", "مدیریت و نظارت", LayoutDashboard, ["admin-dashboard", "document-search", "crm-reports", "crm-pipelines"]),
    navigationGroup("workspace", "کارهای روزانه", CheckSquare, ["crm-inbox", ...daily]),
    navigationGroup("cases", "مشتریان و پرونده‌ها", Users, customers),
    navigationGroup("supply", "املاک و عرضه", Building2, supply),
    navigationGroup("finance", "معاملات و مالی", Activity, ["crm-introductions", "crm-viewings", "follow-ups", "crm-deals", "crm-contracts", "crm-finance"]),
    navigationGroup("people", "کارکنان", Users, ["consultants"]),
    baseData,
    support,
  ],
  general_manager: managementLayout(),
  internal_manager: managementLayout(),
  // Finance was outside the requested redesign and retains its existing navigation.
  finance: CATALOG_GROUPS,
};

// Known IDs for persisted expansion state, including older saved group identifiers.
export const NAVIGATION_GROUPS: readonly NavigationGroup[] = Array.from(
  new Map([...CATALOG_GROUPS, ...Object.values(ROLE_LAYOUTS).flat()].map(group => [group.id, group])).values(),
);

export const SETTINGS_ENTRIES: readonly SettingsEntry[] = [
  { page: "settings-workspace", label: "فضای کاری", keywords: "اطلاعات شرکت رنگ سازمانی تم" },
  { page: "settings-ai", label: "هوش مصنوعی", keywords: "تحلیل ملک کارمندان سرویس" },
  { page: "settings-numbering", label: "شماره‌گذاری", keywords: "پیشوند پرونده اسناد شماره" },
  { page: "settings-permissions", label: "دسترسی‌ها", keywords: "نقش مجوز دسترسی" },
  { page: "settings-ranges", label: "رنج‌ها", keywords: "محدوده عضویت" },
  { page: "crm-settings", label: "تنظیمات گردش کار", keywords: "مهلت ارجاع کمیسیون" },
  { page: "settings-notifications", label: "اعلانات", keywords: "اعلان اطلاع‌رسانی پیگیری وظیفه خودکار سوییچ" },
  { page: "settings-login-options", label: "ورود و پیامک", keywords: "رمز پیامک ورود قالب آرشیو اطلاع‌رسانی" },
  { page: "guide", label: "راهنمای ساختار", keywords: "روابط موجودیت مسیر راهنما" },
];

export const PROFILE_ENTRIES: readonly SettingsEntry[] = [
  { page: "my-profile", label: "پروفایل من", keywords: "نمای کلی" },
  { page: "my-profile-edit", label: "ویرایش پروفایل", keywords: "نام تصویر" },
  { page: "my-profile-security", label: "امنیت حساب", keywords: "رمز عبور" },
];

const SETTINGS_PAGES: ReadonlySet<Page> = new Set([
  "settings-ai",
  "settings-numbering",
  "settings-workspace",
  "settings-permissions",
  "settings-ranges",
  "settings-notifications",
  "settings-login-options",
  "crm-settings",
  "manage-property-types",
  "manage-districts",
  "manage-channels",
  "manage-attributes",
  "guide",
]);

const FINANCE_PAGES: ReadonlySet<Page> = new Set([
  "document-search",
  "my-tasks",
  "activity",
  "crm-contracts",
  "crm-finance",
  "crm-reports",
]);

function resolveEntry(item: NavigationEntry, role: Role): NavigationEntry {
  if (role !== "consultant") return item;
  if (item.page === "properties") return { ...item, page: "my-properties", label: "املاک من" };
  if (item.page === "property-files") return { ...item, page: "my-property-files", label: "فایل‌های عرضه من" };
  if (item.page === "follow-ups") return { ...item, page: "my-followups", label: "پیگیری‌های من" };
  return item;
}

export function getNavigationGroups(role: Role = "consultant", permissions?: string[] | null): ResolvedNavigationGroup[] {
  return ROLE_LAYOUTS[role]
    .filter((group) => !group.hiddenForRoles?.includes(role))
    .map((group) => ({
      ...group,
      heading: group.headingFor?.[role] ?? group.heading,
      items: group.items
        .filter((item) => !item.hiddenForRoles?.includes(role))
        .filter((item) => !item.roles || item.roles.includes(role))
        .map((item) => resolveEntry(item, role))
        .filter((item) => role !== "finance" || FINANCE_PAGES.has(item.page))
        .filter((item) => pageIsAllowed(item.page, role, permissions)),
    }))
    .filter((group) => group.items.length > 0);
}

/** Destinations removed from the sidebar remain available through page search. */
export function getNavigationShortcuts(role: Role = "consultant", permissions?: string[] | null): NavigationEntry[] {
  const visible = new Set(getNavigationGroups(role, permissions).flatMap(group => group.items.map(item => item.page)));
  return CATALOG_GROUPS
    .filter(group => !group.hiddenForRoles?.includes(role))
    .flatMap(group => group.items)
    .filter(item => (permissions && pageHasPermissionRequirement(item.page)) ||
      (!item.hiddenForRoles?.includes(role) && (!item.roles || item.roles.includes(role))))
    .map(item => resolveEntry(item, role))
    .filter(item => !visible.has(item.page))
    .filter(item => role !== "finance" || FINANCE_PAGES.has(item.page) ||
      (!!permissions && pageHasPermissionRequirement(item.page)))
    .filter(item => pageIsAllowed(item.page, role, permissions));
}

export function getSettingsEntries(role: Role = "consultant", permissions?: string[] | null): SettingsEntry[] {
  const entries = SETTINGS_ENTRIES.filter((entry) => pageIsAllowed(entry.page, role, permissions)).map(entry => entry.page === "guide" ? { ...entry, label: role === "admin" ? "راهنمای ساختار فنی" : "راهنمای استفاده" } : entry);
  // The system admin already reaches templates through base-data navigation.
  if (!["admin", "internal_manager", "general_manager"].includes(role) && pageIsAllowed("settings-contract-templates", role, permissions)) {
    entries.push({ page: "settings-contract-templates", label: "تنظیمات قراردادها", keywords: "قالب قرارداد بند الگو" });
  }
  // Explicit base-data grants must remain reachable even outside the default role layout.
  for (const page of ['manage-districts', 'manage-channels', 'manage-property-types', 'manage-attributes', 'crm-deal-types'] as Page[]) {
    if (!['admin', 'internal_manager', 'general_manager'].includes(role) && permissions && pageIsAllowed(page, role, permissions)) {
      const entry = ENTRY_CATALOG.get(page);
      if (entry && !entries.some(item => item.page === page)) entries.push(entry);
    }
  }
  return entries;
}

export function isSettingsPage(page: Page): boolean {
  return SETTINGS_PAGES.has(page);
}

export function navigationStorageKey(userId: string): string {
  return `zaminex:navigation:${encodeURIComponent(userId)}`;
}

export function readExpandedGroups(storage: Pick<Storage, "getItem">, key: string): NavigationGroupId[] {
  try {
    const value: unknown = JSON.parse(storage.getItem(key) || '["workspace"]');
    if (!Array.isArray(value)) return ["workspace"];
    return NAVIGATION_GROUPS.filter((group) => value.includes(group.id)).map((group) => group.id);
  } catch {
    return ["workspace"];
  }
}
