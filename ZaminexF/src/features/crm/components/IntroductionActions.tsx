import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import {ActionError} from "./ActionError";
import {Eye} from "lucide-react";
import { AccessibleModal } from "./AccessibleModal";
import { useState } from "react";
import { usePermissions } from "../../../shared/lib/permissions";
import { JalaliDateTimeInput } from "../../../shared/components/ui/JalaliDateTimeInput";
import { Btn, Field, inputCls } from "./CrmUIKit";
import { post } from "../lib/crmApi";
import type { Row } from "../types";

export function IntroductionActions({ introduction, csrfToken, currentUserId, onChanged, hasViewing = false, feedbackOnly = false, viewingBlocked = false }: {
  introduction: Row; csrfToken: string; currentUserId?: string | null; hasViewing?: boolean; feedbackOnly?: boolean; viewingBlocked?: boolean; onChanged: (message: string, action: string) => Promise<unknown>;
}) {
  const {can} = usePermissions();
  const [mode,setMode] = useState("");
  const [date,setDate] = useState("");
  const [notes,setNotes] = useState("");
  const [followupType,setFollowupType] = useState("Call");
  const title = `پیگیری معرفی فایل ${introduction.property_file_title || introduction.property_file || introduction.id}`.slice(0,255);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  async function save(path: string, body: Row, success: string) {
    if(busy)return;
    setBusy(true);setMessage("");
    try {await post(csrfToken,path,body); await onChanged(success, path.endsWith("/feedback/") ? "feedback" : mode); setMessage("");setMode("");setDate("");setNotes("");setFollowupType("Call");}
    catch(error){setMessage(error instanceof Error?error.message:"ثبت انجام نشد؛ دوباره تلاش کنید.");}
    finally{setBusy(false);}
  }
  const open = introduction.status === "OPEN";
  const interested = open && introduction.customer_interest === "INTERESTED";
  if (introduction.introduction_state && introduction.introduction_state !== "AVAILABLE") return <p className="text-sm text-muted-foreground">این معرفی برای اقدام تازه در دسترس نیست.</p>;
  return <div className="mt-auto space-y-3 pt-3">
    {introduction.rejection_reason ? <p className="text-base leading-7">دلیل عدم علاقه: {introduction.rejection_reason}</p> : null}
    {introduction.feedback ? <p className="text-base leading-7">بازخورد: {introduction.feedback}</p> : null}
    <div className="grid grid-cols-2 gap-2">
      {open && can("introduction.manage") ? <>
        <Btn size="compact" color="success" disabled={busy || introduction.customer_interest === "INTERESTED"} onClick={()=>void save(`/crm/api/introductions/${introduction.id}/feedback/`,{customer_interest:"INTERESTED",version:introduction.version},"علاقه‌مندی ثبت شد.")}>علاقه‌مند</Btn>
        <Btn size="compact" color="negative" disabled={busy} onClick={()=>{setMessage("");setMode("reject");}}>بدون علاقه</Btn>
      </> : null}
      {!feedbackOnly && !viewingBlocked && interested && can("viewing.manage") ? <Btn size="compact" color="info" disabled={busy || hasViewing} onClick={()=>setMode(mode==="viewing"?"":"viewing")}><Eye size="1.1875rem" aria-hidden="true"/>{hasViewing ? "بازدید ثبت شده" : "ثبت بازدید"}</Btn> : null}
      {!feedbackOnly && open && introduction.customer_interest !== "NOT_INTERESTED" && can("followup.manage") ? <Btn size="compact" color="warning" disabled={busy} onClick={()=>setMode(mode==="followup"?"":"followup")}>ثبت پیگیری</Btn> : null}
    </div>

    <AccessibleModal open={open && mode==="reject"} title="تأیید عدم علاقه" onClose={()=>{if(!busy)setMode("");}} maxWidthClass="max-w-xl">
      <div className="space-y-5">
        <p className="text-base leading-7">آیا متقاضی به «{introduction.property_file_title || introduction.property_file || introduction.id}» علاقه ندارد؟ با تأیید، عدم علاقه ثبت و این معرفی بسته می‌شود.</p>
        <ActionError message={message}/>
        <div className="flex flex-wrap gap-3">
          <Btn size="comfortable" color="light" disabled={busy} onClick={()=>setMode("")}>انصراف</Btn>
          <Btn size="comfortable" color="negative" disabled={busy} onClick={()=>void save(`/crm/api/introductions/${introduction.id}/feedback/`,{customer_interest:"NOT_INTERESTED",version:introduction.version},"عدم علاقه ثبت و معرفی بسته شد.")}>{busy?"در حال ثبت…":"تأیید عدم علاقه"}</Btn>
        </div>
      </div>
    </AccessibleModal>

    <AccessibleModal open={(interested && mode==="viewing") || (open && introduction.customer_interest !== "NOT_INTERESTED" && mode==="followup")} title={mode==="viewing"?"ثبت بازدید":"ثبت پیگیری معرفی"} onClose={()=>{if(!busy)setMode("");}} maxWidthClass="max-w-xl">
    <div className="space-y-3">
      {mode==="followup" ? <p className="rounded-xl bg-secondary p-3 text-sm font-semibold">{title}</p> : null}
      {mode==="followup" ? <Field label="نوع پیگیری"><UnifiedSelect aria-label="نوع پیگیری" value={followupType} onChange={event=>setFollowupType(event.target.value)} className={inputCls}><option value="Call">تماس تلفنی</option><option value="Meeting">جلسه حضوری</option><option value="Email">ارسال پیام/ایمیل</option><option value="Site Visit">بازدید میدانی ملک</option></UnifiedSelect></Field> : null}
      <JalaliDateTimeInput name={`${mode}_${introduction.id}`} label={mode==="viewing"?"زمان بازدید":"زمان پیگیری"} value={date} onChange={setDate} required/>
      <Field label="یادداشت"><textarea className={inputCls} value={notes} onChange={event=>setNotes(event.target.value)}/></Field>
      <Btn size="comfortable" disabled={busy || !date || (mode==="followup" && !title.trim())} onClick={()=>void (mode==="viewing" ? save("/crm/api/viewings/",{introduction:introduction.id,scheduled_at:date,notes},"بازدید ثبت شد.") : save("/followups/api/followups/",{introductionId:introduction.id,inquiryId:introduction.inquiry,consultantId:currentUserId?Number(currentUserId):null,contact:introduction.contact_name || "",title:title.trim(),type:followupType,date,notes:`معرفی ${introduction.id} · ${introduction.property_file_title || ""}\n${notes}`},"پیگیری ثبت شد."))}>ثبت {mode==="viewing"?"زمان بازدید":"پیگیری معرفی"}</Btn>
      <ActionError message={message}/>
      <Btn size="comfortable" color="light" disabled={busy} onClick={()=>setMode("")}>انصراف</Btn>
    </div></AccessibleModal>
    {!mode?<ActionError message={message}/>:null}
  </div>;
}
