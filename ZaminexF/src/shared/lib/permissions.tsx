import React, { createContext, useContext, useMemo } from "react";

import type { Page, Role } from "./types";

export type PermissionCode =
  | "ai.manage"
  | "numbering.manage"
  | "sms.archive" | "sms.manage" | "system.status"
  | "case.reopen" | "case.assign_owner" | "case.assign_appraiser" | "property.view" | "listing.view" | "listing.create" | "listing.edit" | "listing.status" | "introduction.view" | "viewing.view" | "deal.view" | "contract.view" | "ticket.view" | "ticket.create" | "report.view"
  | "automation.manage" | "workflow.manage" | "notification.manage" | "role.manage" | "contract_template.manage"
  | "task.view" | "followup.view" | "staff.create" | "staff.status" | "staff.delete"
  | "basics.property_types" | "basics.attributes" | "channels.publish" | "channels.incoming"
  | "staff.manage"
  | "property.create"
  | "property.edit"
  | "property.archive"
  | "property.delete"
  | "property.assign"
  | "property.review"
  | "property.export"
  | "property.appraisal"
  | "property_file.create"
  | "property_file.edit"
  | "property_file.assign"
  | "property_file.status"
  | "followup.manage"
  | "task.manage"
  | "consultant.manage"
  | "consultant.password_reset"
  | "consultant.analytics"
  | "ticket.view_all"
  | "ticket.export"
  | "activity.view"
  | "activity.delete"
  | "analytics.view"
  | "company.edit"
  | "basics.manage"
  | "login.settings"
  | "staff.username"
  | "profile.edit"
  | "contact.view" | "contact.manage" | "case.view" | "case.create" | "case.accept_lead" | "case.assign" | "case.appraise" | "property.review_decide" | "inquiry.view" | "inquiry.manage" | "introduction.manage" | "inquiry.share" | "viewing.manage" | "deal.manage" | "pipeline.view" | "scope.view" | "scope.create" | "scope.edit" | "scope.delete" | "dealtype.manage" | "contract.manage" | "finance.view" | "finance.manage" | "finance.policy";

export const ALL_PERMISSION_CODES: PermissionCode[] = [
  "staff.username",
  "ai.manage",
  "numbering.manage",
  "task.view", "followup.view", "staff.create", "staff.status", "staff.delete",
  "basics.property_types", "basics.attributes", "channels.publish", "channels.incoming",
  "sms.archive", "sms.manage", "system.status",
  "case.reopen", "case.assign_owner", "case.assign_appraiser", "property.view", "listing.view", "listing.create", "listing.edit", "listing.status", "introduction.view", "viewing.view", "deal.view", "contract.view", "ticket.view", "ticket.create", "report.view",
  "automation.manage", "workflow.manage", "notification.manage", "role.manage", "contract_template.manage",
  "staff.manage",
  "property.create",
  "property.edit",
  "property.archive",
  "property.delete",
  "property.assign",
  "property.review",
  "property.export",
  "property.appraisal",
  "property_file.create",
  "property_file.edit",
  "property_file.assign",
  "property_file.status",
  "followup.manage",
  "task.manage",
  "consultant.manage",
  "consultant.password_reset",
  "consultant.analytics",
  "ticket.view_all",
  "ticket.export",
  "activity.view",
  "activity.delete",
  "analytics.view",
  "company.edit",
  "basics.manage",
  "login.settings",
  "profile.edit",
  "contact.view", "contact.manage", "case.view", "case.create", "case.accept_lead", "case.assign", "case.appraise", "property.review_decide", "inquiry.view", "inquiry.manage", "introduction.manage", "inquiry.share", "viewing.manage", "deal.manage", "pipeline.view", "scope.view", "scope.create", "scope.edit", "scope.delete", "dealtype.manage", "contract.manage", "finance.view", "finance.manage", "finance.policy",
];

const SUPPLY_PERMISSION_ALIASES: Record<string, PermissionCode> = {
  "property.review": "property.review_decide",
  "property_file.create": "listing.create",
  "property_file.edit": "listing.edit",
  "property_file.status": "listing.status",
};

const PAGE_PERMISSIONS: Partial<Record<Page, PermissionCode[]>> = {
  properties: ["property.view"],
  "my-properties": ["property.view"],
  "property-detail": ["property.view"],
  "property-files": ["listing.view"],
  "my-property-files": ["listing.view"],
  "property-file-detail": ["listing.view"],
  "property-files-explore": ["listing.view"],
  "settings-ranges": ["scope.view", "scope.create", "scope.edit", "scope.delete"],
  "settings-ai": ["ai.manage"],
  "settings-numbering": ["numbering.manage"],
  "settings-permissions": ["role.manage"],
  "settings-contract-templates": ["contract_template.manage"],
  "crm-settings": ["workflow.manage"],
  "settings-notifications": ["notification.manage", "automation.manage"],
  "admin-dashboard": ["analytics.view"],
  "add-property": ["property.create", "case.create"],
  "edit-property": ["property.edit"],
  "create-property-file": ["listing.create"],
  "edit-property-file": ["listing.edit"],
  "tasks-kanban": ["task.view"],
  "tasks-calendar": ["task.view"],
  "my-tasks": ["task.view"],
  "follow-ups": ["followup.view"],
  "my-followups": ["followup.view"],
  "edit-followup": ["followup.manage"],
  "create-task": ["task.manage"],
  "create-followup": ["followup.manage"],
  "tickets-all": ["ticket.view_all"],
  consultants: ["staff.manage"],
  "add-consultant": ["staff.create"],
  "edit-consultant": ["consultant.manage"],
  activity: ["activity.view"],
  "manage-property-types": ["basics.property_types"],
  "manage-districts": ["basics.manage"],
  "manage-channels": ["channels.publish", "channels.incoming"],
  "manage-attributes": ["basics.attributes"],
  "settings-login-options": ["login.settings", "sms.manage", "sms.archive", "system.status"],
  "crm-dashboard": ["analytics.view"],
  "crm-inbox": ["case.view", "inquiry.view"],
  "crm-contacts": ["contact.view"],
  "crm-property-register": ["property.create", "case.create"],
  "crm-property-cases": ["case.view"],
  "crm-reviews": ["property.review_decide"],
  "crm-inquiries": ["inquiry.view"],
  "crm-inquiry-register": ["inquiry.view"],
  "crm-introductions": ["introduction.view"],
  "crm-viewings": ["viewing.view"],
  "crm-pipelines": ["pipeline.view"],
  "all-properties": ["property.view"],
  "consultant-dashboard": ["analytics.view"],
  "property-reports": ["report.view", "analytics.view"],
  "create-ticket": ["ticket.create"],
  "tickets-sent": ["ticket.view"],
  "tickets-received": ["ticket.view"],
  "crm-explore": ["listing.view"],
  "crm-deals": ["deal.view"],
  "crm-contracts": ["contract.view"],
  "crm-finance": ["finance.view"],
  "crm-deal-types": ["dealtype.manage"],
  "crm-reports": ["report.view", "analytics.view", "finance.view"],
};

export function pageHasPermissionRequirement(page: Page): boolean {
  return !!PAGE_PERMISSIONS[page]?.length;
}

export function roleLabel(role?: Role | null): string {
  if (role === "admin") return "مدیر سیستم";
  if (role === "general_manager") return "مدیر کل";
  if (role === "internal_manager") return "مدیر داخلی";
  if (role === "range_manager") return "مدیر رنج";
  if (role === "finance") return "مالی";
  return "کارشناس";
}

export function userRoleLabel(code?: string | null): string {
  if (code === "ADMIN") return "مدیر سیستم";
  if (code === "GENERAL_MANAGER") return "مدیر کل";
  if (code === "INTERNAL_MANAGER") return "مدیر داخلی";
  if (code === "RANGE_MANAGER") return "مدیر رنج";
  if (code === "AGENT") return "کارشناس";
  if (code === "FINANCE") return "مالی";
  return code || "";
}

export function isStaffRole(role?: Role | null): boolean {
  return ["admin", "general_manager", "internal_manager", "range_manager"].includes(role || "");
}

export function permissionIsAllowed(code: string, role?: Role): boolean {
  if (code === "staff.username") return role === "admin";
  // Every known permission can be granted to an editable role.
  void role;
  return ALL_PERMISSION_CODES.includes(code as PermissionCode);
}

export function pageIsAllowed(
  page: Page,
  role: Role,
  permissions?: string[] | null,
): boolean {
  if (page === "my-profile-security" || page === "guide") return true;
  if (page === "settings-contract-templates") return !!permissions?.includes("contract_template.manage");
  if (page === "document-search") return true;
  if (!permissions) return false;
  if (page === "property-reports" && !permissions.includes("property.view")) return false;
  const required = PAGE_PERMISSIONS[page];
  if (!required) return true;
  return required.some((code) => permissionIsAllowed(code, role) && permissions.includes(code));
}

type PermissionContextValue = {
  permissions: string[] | null;
  can: (code: PermissionCode) => boolean;
};

const PermissionContext = createContext<PermissionContextValue>({
  permissions: null,
  can: () => false,
});

export function PermissionProvider({
  permissions,
  children,
  role,
}: {
  role?: Role;
  permissions: string[] | null;
  children: React.ReactNode;
}) {
  const value = useMemo(
    () => ({
      permissions,
      can: (code: PermissionCode) =>
        permissionIsAllowed(code, role) && !!permissions?.includes(SUPPLY_PERMISSION_ALIASES[code] || code),
    }),
    [permissions, role],
  );
  return (
    <PermissionContext.Provider value={value}>
      {children}
    </PermissionContext.Provider>
  );
}

export function usePermissions(): PermissionContextValue {
  return useContext(PermissionContext);
}
