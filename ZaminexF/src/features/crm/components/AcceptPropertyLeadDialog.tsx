import { useErrorState } from "../../../shared/lib/useErrorState";
import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ConsultantCombobox } from "../../../shared/components/ui/ConsultantCombobox";
import { JalaliDateTimeInput } from "../../../shared/components/ui/JalaliDateTimeInput";
import { useLoad } from "../lib/useCrmLoad";
import { buildAssignableStaffOptions, type AssignableStaffRow } from "../lib/staffDomain";
import { post } from "../lib/crmApi";
import { Btn } from "./CrmUIKit";
import type { Row } from "../types";

export function AcceptPropertyLeadDialog({ record, csrfToken, onClose, onAccepted, subjectType = "property" }: {
  subjectType?: "property" | "inquiry"; record: Row; csrfToken: string; onClose: () => void; onAccepted: () => void;
}) {
  const base = subjectType === "inquiry" ? "inquiries" : "property-cases";
  const trigger = useRef(document.activeElement as HTMLElement | null);
  const staffUrl = `/crm/api/${base}/${record.id}/assignable-staff/`;
  const { data, loading, error, reload } = useLoad([staffUrl], csrfToken);
  const staff = buildAssignableStaffOptions(data[staffUrl] as AssignableStaffRow[] | undefined);
  const [assignee, setAssignee] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [saving, setSaving] = useState(false);
  const [, setMessage] = useErrorState("");
  const submitting = useRef(false);
  const defaultApplied = useRef(false);
  useEffect(() => {
    if (!loading && !error && staff.length && !defaultApplied.current) {
      defaultApplied.current = true;
      if (staff.some(person => String(person.id) === String(record.created_by))) setAssignee(String(record.created_by));
    }
  }, [loading, error, data, record.created_by]);

  async function accept() {
    if (submitting.current) return;
    if (!staff.some(person => String(person.id) === assignee) || !dueAt) {
      setMessage("کارشناس و مهلت انجام را انتخاب کنید."); return;
    }
    const deadline = new Date(dueAt);
    if (!Number.isFinite(deadline.getTime()) || deadline.getTime() <= Date.now()) {
      setMessage("مهلت انجام باید در آینده باشد."); return;
    }
    submitting.current = true;
    setSaving(true); setMessage("");
    try {
      await post(csrfToken, `/crm/api/${base}/${record.id}/accept_lead/`, {
        assigned_to: Number(assignee), due_at: deadline.toISOString(), version: record.version,
      });
      onAccepted();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "پذیرش و ارجاع انجام نشد؛ دوباره تلاش کنید.");
    } finally { submitting.current = false; setSaving(false); }
  }

  return <Dialog.Root open onOpenChange={open => { if (!open && !submitting.current) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
      <Dialog.Content dir="rtl" onPointerDownOutside={event => event.preventDefault()} onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus(); }} className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 space-y-5 overflow-y-auto rounded-2xl border bg-card p-6 text-foreground shadow-xl">
        <Dialog.Title className="text-lg font-bold">{subjectType === "inquiry" ? "پذیرش و ارجاع درخواست متقاضی" : "پذیرش و ارجاع ملک"}</Dialog.Title>
        <Dialog.Description className="text-sm text-muted-foreground">برای پرونده {record.code} کارشناس و مهلت را تعیین کنید. پذیرش و ارجاع با هم ثبت می‌شوند.</Dialog.Description>
        <form onSubmit={event => { event.preventDefault(); void accept(); }} className="space-y-5">
          {error ? <div role="alert"><p>{error}</p><Btn type="button" color="light" onClick={reload}>تلاش دوباره</Btn></div> : null}
          {!loading && !error && !staff.length ? <p role="status">کارشناس فعالی برای این رنج وجود ندارد.</p> : null}
          <fieldset disabled={saving || loading || Boolean(error)} className="space-y-4">
            <ConsultantCombobox label="کارشناس (الزامی)" required consultants={staff} allowedRoles={["AGENT", "RANGE_MANAGER"]} loading={loading} value={assignee} onChange={setAssignee} />
            <JalaliDateTimeInput name="inbox_appraisal_due_at" label={subjectType === "inquiry" ? "مهلت پیگیری (الزامی)" : "مهلت کارشناسی (الزامی)"} value={dueAt} onChange={setDueAt} required />
          </fieldset>
          
          <div className="flex justify-end gap-2 border-t pt-4">
            <Btn type="button" color="light" disabled={saving} onClick={onClose}>انصراف</Btn>
            <Btn type="submit" disabled={saving || loading || Boolean(error) || !staff.length}>{saving ? "در حال ثبت…" : "پذیرش و ارجاع به کارشناس"}</Btn>
          </div>
        </form>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
