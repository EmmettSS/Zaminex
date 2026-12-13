import { describe, expect, it } from "vitest";
import { resolveNotificationTarget, notificationTargetLabel } from "./notificationTarget";

describe("notification targets", () => {
  it('uses the explicit supply subject before unrelated task/property aliases', () => {
    const target = resolveNotificationTarget({type:'task_assigned',metadata:{subject_type:'PROPERTY_FILE',subject_id:47,propertyFileId:99,taskId:3}});
    expect(target).toEqual({kind:'propertyFile',id:'47'});
    expect(notificationTargetLabel(target)).toBe('مشاهده فایل عرضه');
    expect(resolveNotificationTarget({metadata:{subject_type:'PROPERTY_FILE',subject_id:'bad',propertyFileId:99}})).toEqual({kind:'none'});
    expect(resolveNotificationTarget({metadata:{subject_type:'PROPERTY',subject_id:12,propertyId:99}})).toEqual({kind:'property',id:'12'});
  });
  it('labels followup and appraisal destinations separately', () => {
    expect(notificationTargetLabel(resolveNotificationTarget({metadata:{subject_type:'FOLLOWUP',subject_id:7}}))).toBe('مشاهده پیگیری');
    expect(notificationTargetLabel(resolveNotificationTarget({metadata:{subject_type:'PROPERTY_CASE',subject_id:7}}))).toBe('مشاهده پرونده ثبت ملک');
    expect(notificationTargetLabel({kind:'none'})).toBeNull();
  });
  it.each(["property_file_pending_review", "property_file_approved", "property_file_rejected"])(
    "opens the propertyFile for %s even when property and ticket IDs exist",
    (type) => {
      expect(resolveNotificationTarget({ type, metadata: { propertyFileId: 12, propertyId: 34, ticketId: 56 } }))
        .toEqual({ kind: "propertyFile", id: "12" });
    },
  );

  it.each(["property_pending_review", "property_approved", "property_rejected", "property_assigned"])(
    "preserves property targets for %s",
    (type) => {
      expect(resolveNotificationTarget({ type, metadata: { propertyId: 34, propertyFileId: 12, ticketId: 56 } }))
        .toEqual({ kind: "property", id: "34" });
    },
  );

  it.each(["ticket_created", "ticket_reply", "ticket_status_changed", "unknown"])(
    "prefers a ticket for %s",
    (type) => {
      expect(resolveNotificationTarget({ type, metadata: { ticketId: 56, propertyFileId: 12, propertyId: 34 } }))
        .toEqual({ kind: "ticket", id: "56", folder: "received" });
    },
  );

  it("reads the sent folder only from ticketFolder", () => {
    expect(resolveNotificationTarget({ metadata: { ticket_id: "56", ticketFolder: "sent" } }))
      .toEqual({ kind: "ticket", id: "56", folder: "sent" });
    expect(resolveNotificationTarget({ metadata: { ticketId: "56", ticketFolder: "other" } }))
      .toEqual({ kind: "ticket", id: "56", folder: "received" });
  });

  it("prefers a propertyFile over a property for unknown types", () => {
    expect(resolveNotificationTarget({ type: "unknown", metadata: { property_file_id: "12", property_id: "34" } }))
      .toEqual({ kind: "propertyFile", id: "12" });
    expect(resolveNotificationTarget({ metadata: { property_id: "34" } }))
      .toEqual({ kind: "property", id: "34" });
  });

  it.each(["0", "abc", 0, -1, 1.5, "-1", "1.5", "1e2", "", true, null, undefined, Number.MAX_SAFE_INTEGER + 1])(
    "ignores invalid identifiers: %s",
    (id) => {
      expect(resolveNotificationTarget({ metadata: { ticketId: id, propertyFileId: id, propertyId: id } }))
        .toEqual({ kind: "none" });
    },
  );

  it("uses a valid alias when the primary ID is invalid", () => {
    expect(resolveNotificationTarget({ type: "property_file_approved", metadata: { propertyFileId: "abc", property_file_id: 12 } }))
      .toEqual({ kind: "propertyFile", id: "12" });
  });

  it("never substitutes a different subject for a typed notification", () => {
    expect(resolveNotificationTarget({ type: "property_file_approved", metadata: { propertyFileId: "0", propertyId: 34 } }))
      .toEqual({ kind: "none" });
    expect(resolveNotificationTarget({ type: "property_pending_review", metadata: { propertyId: "abc", ticketId: 56 } }))
      .toEqual({ kind: "none" });
  });

  it.each([undefined, null, {}, { metadata: null }, { metadata: "invalid" }])(
    "returns none when metadata is absent or unusable: %s",
    (notification) => {
      expect(resolveNotificationTarget(notification)).toEqual({ kind: "none" });
    },
  );

  it("does not mutate the notification", () => {
    const notification = Object.freeze({ type: "property_file_approved", metadata: Object.freeze({ propertyFileId: 12, propertyId: 34 }) });
    expect(resolveNotificationTarget(notification)).toEqual({ kind: "propertyFile", id: "12" });
  });

  // Drawer navigation and read-state behavior are exercised in NotifDrawer.runtime.test.tsx.
});

it('opens supply work in the exact property supply tab before the generic case target', async () => {
 const {resolveTaskTarget,workTargetPath}=await import('./notificationTarget');
 const target=resolveTaskTarget({propertyId:9,propertyCaseId:27,supplyFileId:43});
 expect(target).toEqual({page:'property-detail',id:'9',search:'tab=supplies&listing=43'});
 expect(workTargetPath(target!)).toBe('/app/properties/9/?tab=supplies&listing=43');
});
