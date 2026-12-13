const RESULT_SOURCE_LABELS: Record<string, string> = {
  crm: "ثبت در CRM",
  public: "پاسخ مشتری در لینک عمومی",
  workflow: "گردش کار",
};

/** Resolution metadata belongs to the follow-up; cancellation is not completion. */
export function FollowUpResolution({record}: {record: {managedByWorkflow?:boolean;purpose?:string;status?: string; cancellation_reason?: string | null; result_source?: string | null}}) {
  const actions:Record<string,string>={viewing_schedule:'ثبت بازدید',viewing_result:'ثبت نتیجه بازدید',negotiation_start:'شروع مذاکره'};
  return <>
    {record.status==='scheduled'&&record.managedByWorkflow?<p className="text-sm text-muted-foreground">با {actions[record.purpose||'']||'انجام مرحله'} در پرونده، این پیگیری خودکار انجام‌شده می‌شود.</p>:null}
    {record.status === "cancelled" && record.cancellation_reason ? <p className="text-sm leading-8 whitespace-pre-wrap break-words">علت لغو: {record.cancellation_reason}</p> : null}
    {record.result_source && RESULT_SOURCE_LABELS[record.result_source] ? <p className="text-xs text-muted-foreground">منبع نتیجه: {RESULT_SOURCE_LABELS[record.result_source]}</p> : null}
  </>;
}
