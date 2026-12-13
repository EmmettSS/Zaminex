import { pushAppHistory, requestAppNavigation } from "./appNavigationGuard";
import type { Page } from "./types";
import { buildAppPath } from "./appRouting";

export type WorkTarget = { page: Page; id: string; query?: string; search?: string };

export type NotificationTarget =
  | ({ kind: "record" } & WorkTarget)
  | { kind: "ticket"; id: string; folder: "sent" | "received" }
  | { kind: "propertyFile" | "property"; id: string }
  | { kind: "none" };

function validId(value: unknown): string | undefined {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  if (typeof value === "number" && !Number.isSafeInteger(value)) return undefined;
  const id = String(value).trim();
  return /^[1-9]\d*$/.test(id) ? id : undefined;
}

export function resolveNotificationTarget(notification: unknown): NotificationTarget {
  if (!notification || typeof notification !== "object") return { kind: "none" };
  const source = notification as Record<string, unknown>;
  const metadata = source.metadata && typeof source.metadata === "object"
    ? source.metadata as Record<string, unknown>
    : {};
  const subject = typeof metadata.subject_type === "string" ? metadata.subject_type.toUpperCase() : "";
  if (subject === 'PROPERTY_FILE' || subject === 'PROPERTY') {
    const id = validId(metadata.subject_id);
    return id ? {kind: subject === 'PROPERTY_FILE' ? 'propertyFile' : 'property', id} : {kind:'none'};
  }
  const subjects: Record<string, { page: Page; query?: string }> = {
    PROPERTY_CASE: { page: "crm-property-cases" },
    PROPERTY_REGISTRATION_REQUEST: { page: "crm-property-cases" },
    INQUIRY: { page: "crm-inquiries" },
    INTRODUCTION: { page: "crm-introductions", query: "introduction" },
    VIEWING: { page: "crm-viewings", query: "viewing" },
    DEAL: { page: "crm-deals" },
    CONTRACT: { page: "crm-contracts" },
    TASK: { page: "my-tasks", query: "task" },
    FOLLOWUP: { page: "follow-ups", query: "followup" },
    COMMISSION: { page: "crm-finance", query: "commission" },
    PAYMENT: { page: "crm-finance", query: "payment" },
  };
  if (subjects[subject]) {
    const id = validId(metadata.subject_id);
    return id ? { kind: "record", ...subjects[subject], id } : { kind: "none" };
  }
  const taskId = validId(metadata.taskId) ?? validId(metadata.task_id);
  const followupId = validId(metadata.followupId) ?? validId(metadata.followup_id);
  if (taskId) return { kind: "record", page: "my-tasks", query: "task", id: taskId };
  if (followupId) return { kind: "record", page: "follow-ups", query: "followup", id: followupId };
  const type = typeof source.type === "string" ? source.type : "";
  const propertyFileId = validId(metadata.propertyFileId) ?? validId(metadata.property_file_id);
  const propertyId = validId(metadata.propertyId) ?? validId(metadata.property_id);
  const ticketId = validId(metadata.ticketId) ?? validId(metadata.ticket_id);

  if (type.startsWith("property_file_")) {
    return propertyFileId ? { kind: "propertyFile", id: propertyFileId } : { kind: "none" };
  }
  if (type.startsWith("property_")) {
    return propertyId ? { kind: "property", id: propertyId } : { kind: "none" };
  }
  if (ticketId) {
    return {
      kind: "ticket",
      id: ticketId,
      folder: metadata.ticketFolder === "sent" ? "sent" : "received",
    };
  }
  if (propertyFileId) return { kind: "propertyFile", id: propertyFileId };
  if (propertyId) return { kind: "property", id: propertyId };
  return { kind: "none" };
}

export function notificationTargetPath(target: NotificationTarget): string | null {
  if (target.kind === "none") return null;
  if (target.kind === "record") return workTargetPath(target);
  if (target.kind === "ticket") return buildAppPath(target.folder === "sent" ? "tickets-sent" : "tickets-received", target.id);
  return buildAppPath(target.kind === "propertyFile" ? "property-file-detail" : "property-detail", target.id);
}

export function notificationTargetLabel(target: NotificationTarget): string | null {
  if (target.kind === 'none') return null;
  if (target.kind === 'propertyFile') return 'مشاهده فایل عرضه';
  if (target.kind === 'property') return 'مشاهده ملک';
  if (target.kind === 'ticket') return 'مشاهده تیکت';
  const labels: Partial<Record<Page, string>> = {
    'crm-property-cases':'مشاهده پرونده ثبت ملک', 'crm-inquiries':'مشاهده درخواست متقاضی',
    'crm-introductions':'مشاهده معرفی', 'crm-viewings':'مشاهده بازدید',
    'crm-deals':'مشاهده مذاکره', 'crm-contracts':'مشاهده قرارداد',
    'my-tasks':'مشاهده وظیفه', 'follow-ups':'مشاهده پیگیری',
  };
  if (target.page === 'crm-finance') return target.query === 'payment' ? 'مشاهده سند وجه' : 'مشاهده کمیسیون';
  return labels[target.page] || 'مشاهده جزئیات';
}

export function workTargetPath(target: WorkTarget): string {
  return target.query
    ? `${buildAppPath(target.page)}?${new URLSearchParams({ [target.query]: target.id })}`
    : `${buildAppPath(target.page, target.id)}${target.search ? `?${target.search}` : ""}`;
}

export function openWorkPath(path: string) {
  requestAppNavigation(() => {
    pushAppHistory({}, path);
    window.dispatchEvent(new PopStateEvent("popstate", { state: { appNavigationConfirmed: true } }));
  });
}

export function resolveTaskTarget(task: Record<string, unknown>): WorkTarget | null {
  const supplyFileId = validId(task.supplyFileId);
  const supplyPropertyId = validId(task.propertyId);
  if (supplyFileId && supplyPropertyId) return {page: "property-detail", id: supplyPropertyId, search: new URLSearchParams({tab: "supplies", listing: supplyFileId}).toString()};
  const caseId = validId(task.propertyCaseId) ?? validId(task.property_case) ?? validId(task.property_case_id);
  if (caseId) return { page: "crm-property-cases", id: caseId };
  const inquiryId = validId(task.inquiryId) ?? validId(task.inquiry) ?? validId(task.inquiry_id);
  if (inquiryId) return { page: "crm-inquiries", id: inquiryId };
  const propertyId = validId(task.propertyId) ?? validId(task.property);
  return propertyId ? { page: "property-detail", id: propertyId } : null;
}
