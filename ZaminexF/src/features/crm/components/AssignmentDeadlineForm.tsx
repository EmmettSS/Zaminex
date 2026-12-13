import { toast } from '../../../shared/lib/utils';
import { useErrorState } from "../../../shared/lib/useErrorState";
import { AccessibleModal } from "./AccessibleModal";
import { useState } from "react";
import { JalaliDateTimeInput } from "../../../shared/components/ui/JalaliDateTimeInput";
import { Btn, Field, inputCls } from "./CrmUIKit";
import { post } from "../lib/crmApi";
import { emitSupplyCountersRefresh } from "../lib/supplyDomain";
import type { Row } from "../types";

export function AssignmentDeadlineForm({ csrfToken, subject, resource, enabled, onChanged, inline = false }: {
  csrfToken: string; subject: Row; resource: "property-cases" | "inquiries";
  enabled: boolean; onChanged: () => void; inline?: boolean;
}) {
  const [open,setOpen]=useState(false);
  const [due, setDue] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useErrorState("");
  
  if ((resource === "property-cases" && subject.stage !== "appraisal") || !enabled || !subject.assigned_to || subject.lead_status !== "ACCEPTED" || subject.status !== "ACTIVE") return null;
  const form=<form noValidate className="space-y-5" onSubmit={async (event) => {
    event.preventDefault();
    if (busy) return;
    const date = new Date(due);
    if (!due || !Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
      setError("مهلت جدید را در آینده انتخاب کنید."); return;
    }
    setBusy(true); setError(""); 
    try {
      await post(csrfToken, `/crm/api/${resource}/${subject.id}/change_deadline/`, {
        due_at: date.toISOString(), reason: reason.trim(), version: subject.version,
      });
      toast({type: 'success', message: "مهلت پرونده تغییر کرد."}); setDue(""); setReason("");
      setOpen(false); emitSupplyCountersRefresh(); onChanged();
    } catch (err) { setError(err instanceof Error ? err.message : "تغییر مهلت انجام نشد."); }
    finally { setBusy(false); }
  }}>
    <JalaliDateTimeInput name="assignment_deadline" label="مهلت جدید" value={due} onChange={setDue} required />
    <Field label="توضیح تغییر مهلت (اختیاری)"><input value={reason} onChange={event => setReason(event.target.value)} className={inputCls} /></Field>
    
    <div className="flex gap-2 justify-start"><Btn color="light" disabled={busy} onClick={()=>setOpen(false)}>انصراف</Btn>
    <Btn type="submit" color="primary" disabled={busy}>{busy ? "در حال ثبت…" : "ثبت تغییر مهلت"}</Btn>
    </div>
  </form>;
  return <div className={inline ? "contents" : "space-y-3 text-start"} dir="rtl">
    <div className={inline ? "flex [&>button]:min-h-10 [&>button]:w-full" : "flex justify-end"}><Btn color={inline ? "light" : "primary"} onClick={()=>setOpen(true)}>تغییر مهلت پرونده</Btn></div>
    
    <AccessibleModal open={open} title="تغییر مهلت پرونده" onClose={()=>{if(!busy)setOpen(false);}} maxWidthClass="max-w-xl">{form}</AccessibleModal>
  </div>;
}
