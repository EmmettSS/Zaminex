import { describe, expect, it } from "vitest";
import { resolveNotificationTarget, notificationTargetPath, resolveTaskTarget } from "./notificationTarget";

describe("direct work destinations", () => {
  it("opens the case needing approval rather than its resulting property", () => {
    const target = resolveNotificationTarget({ type: "property_pending_review", metadata: { subject_type: "PROPERTY_CASE", subject_id: 14, propertyId: 99 } });
    expect(notificationTargetPath(target)).toBe("/app/crm/property-cases/14/");
  });
  it.each([
    ["PROPERTY_REGISTRATION_REQUEST", "/app/crm/property-cases/14/"],
    ["INQUIRY", "/app/crm/inquiries/14/"],
    ["INTRODUCTION", "/app/crm/introductions/?introduction=14"],
    ["VIEWING", "/app/crm/viewings/?viewing=14"],
    ["DEAL", "/app/crm/deals/14/"],
    ["CONTRACT", "/app/crm/contracts/14/"],
    ["TASK", "/app/my-tasks/?task=14"],
    ["FOLLOWUP", "/app/follow-ups/?followup=14"],
    ["COMMISSION", "/app/crm/finance/?commission=14"],
    ["PAYMENT", "/app/crm/finance/?payment=14"],
  ])("keeps the exact %s subject", (subject_type, expected) => {
    expect(notificationTargetPath(resolveNotificationTarget({ type: "task_assigned", metadata: { subject_type, subject_id: 14, propertyId: 99 } }))).toBe(expected);
  });
  it("does not replace a malformed case with an unrelated property", () => {
    expect(resolveNotificationTarget({ metadata: { subject_type: "PROPERTY_CASE", subject_id: "bad", propertyId: 99 } })).toEqual({ kind: "none" });
  });
  it("opens the task's case before the property", () => {
    expect(resolveTaskTarget({ propertyCaseId: 14, propertyId: 99 })).toEqual({ page: "crm-property-cases", id: "14" });
    expect(resolveTaskTarget({ inquiry_id: 25, propertyId: 99 })).toEqual({ page: "crm-inquiries", id: "25" });
    expect(resolveTaskTarget({ propertyId: 99 })).toEqual({ page: "property-detail", id: "99" });
    expect(resolveTaskTarget({})).toBeNull();
  });
});
