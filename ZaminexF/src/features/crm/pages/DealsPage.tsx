import { toast } from '../../../shared/lib/utils';
import {NextStepPanel} from "../components/NextStepPanel";
import {InquiryDealResult} from "../components/InquiryDealResult";
import { useErrorState } from "../../../shared/lib/useErrorState";
import {ActionError} from "../components/ActionError";
import {ImageOff,ChevronLeft} from "lucide-react";
import {DealMeetingActions} from "../components/DealMeetingActions";
import { usePageQuery } from "../../../shared/lib/pageQuery";
import { useLinkedRecord } from "../../../shared/lib/useLinkedRecord";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "../../../shared/components/ui/Badge";
import { EmptyState } from "../../../shared/components/ui/EmptyState";
import { usePermissions } from "../../../shared/lib/permissions";
import { Btn, Card, Field, SearchBar, Shell, inputCls } from "../components/CrmUIKit";
import { post } from "../lib/crmApi";
import { useLoad } from "../lib/useCrmLoad";
import { DEAL_STAGE_LABELS } from "../lib/commercialDomain";
import type { CrmNavigate, Row } from "../types";

const STAGE_ORDER = ["NEGOTIATION", "AGREED", "CONTRACT", "FINALIZED"];



export function Deals({ csrfToken, navigate, recordId }: { csrfToken: string; navigate: CrmNavigate; recordId?: string | null; currentUserId?: string | null }) {
  const { can } = usePermissions();
  const { query: pageQuery, update: updateQuery } = usePageQuery();
  const activeOnly = pageQuery.get("active") === "1";
  const mineOnly = pageQuery.get("mine") === "1";
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState("");
  const [groupByCase,setGroupByCase]=useState(false);
  const [caseStages,setCaseStages]=useState<Record<string,string>>({});
  const [selectedId, setSelectedId] = useState<string | null>(recordId ? String(recordId) : null);
  const [resultNotes, setResultNotes] = useState("");
  const [resultOpen,setResultOpen]=useState(false);
  
  const [actionError,setActionError]=useErrorState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSelectedId(recordId?String(recordId):null);
  }, [recordId]);

  const query = useMemo(() => {
    const params = new URLSearchParams({ page_size: "100" });
    if (search.trim()) params.set("search", search.trim());
    if (activeOnly) params.set("active", "1");
    if (mineOnly) params.set("mine", "1");
    return `/crm/api/deals/?${params.toString()}`;
  }, [search, activeOnly, mineOnly]);
  const urls = useMemo(() => [query], [query]);
  const { data, error, loading, reload } = useLoad(urls, csrfToken);
  const deals: Row[] = data[query] || [];
  const linked = useLinkedRecord("/crm/api/deals/", "deal", recordId);
  const selected = (String(linked.record?.id) === selectedId ? linked.record : null) || deals.find((item) => String(item.id) === String(selectedId)) || null;
  const roleLabels:Record<string,string>=selected?.role_policy?.party_roles||{};
  const activeIndex = selected ? STAGE_ORDER.indexOf(selected.stage) : -1;

  const stageKeys=[...STAGE_ORDER,"LOST"];
  function stageFilter(rows:Row[],value:string,onChange:(value:string)=>void,label:string){
    return <div role="group" aria-label={label} className="flex flex-wrap gap-2">{["",...stageKeys].map(key=>{const count=key?rows.filter(row=>row.stage===key).length:rows.length;return <button type="button" key={key} aria-pressed={value===key} onClick={()=>onChange(key)} className={`min-h-10 cursor-pointer rounded-full border px-3 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${value===key?"border-primary bg-primary text-primary-foreground":"border-border bg-card text-muted-foreground hover:bg-secondary"}`}>{key?DEAL_STAGE_LABELS[key]:"همه"} <span className="tabular-nums">({count.toLocaleString("fa-IR")})</span></button>;})}</div>;
  }
  function renderDeal(item:Row){return <Card key={item.id} className="hover:border-primary"><button type="button" className="flex w-full cursor-pointer items-center gap-4 rounded-lg text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`مشاهده مذاکره ${item.property_file_title}`} onClick={()=>{setSelectedId(String(item.id));navigate("crm-deals",item.id);}}><span className="flex h-20 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-secondary">{item.property_file_card?.imageUrl?<img src={item.property_file_card.imageUrl} alt={item.property_file_title} width={96} height={80} className="h-full w-full object-contain" loading="lazy"/>:<ImageOff size="1.375rem" aria-hidden="true" className="text-muted-foreground"/>}</span><span className="min-w-0 flex-1 space-y-2"><span className="block text-xs text-muted-foreground">{item.inquiry_code}</span><strong className="block text-base">{item.property_file_title}</strong><span className="block text-sm text-muted-foreground">متقاضی: {item.contact_name} · مسئول: {item.assigned_to_name||"—"}</span>{item.next_step?<span className="block text-xs text-muted-foreground">قدم بعدی: {item.next_step.headline}</span>:null}</span><Badge label={DEAL_STAGE_LABELS[item.stage] || "وضعیت نامشخص"} variant={item.stage==="FINALIZED"?"success":item.stage==="LOST"?"danger":item.stage==="AGREED"?"info":"warning"}/><ChevronLeft size="1.125rem" aria-hidden="true" className="shrink-0 text-muted-foreground"/></button></Card>;}
  function closeDetails(){setSelectedId(null);setActionError("");setResultNotes("");setResultOpen(false);navigate("crm-deals");}


  async function createContractDraft() {
    if (busy || !selected?.can_create_contract || !can("contract.manage") || !can("contract.view")) return;
    setBusy(true);setActionError("");
    try {
      const draft = await post(csrfToken, "/crm/api/contracts/", {deal:selected.id});
      navigate("crm-contracts", draft.id);
    } catch (errorValue) {
      setActionError(errorValue instanceof Error ? errorValue.message : "ساخت پیش‌نویس ناموفق بود.");
    } finally {setBusy(false);}
  }

  async function act(target: string, body: Row, success: string) {
    if(busy)return;
    setBusy(true);setActionError("");
    try {
      const result = await post(csrfToken, target, body);
      toast({type: 'success', message: success});
      if (result?.contract_id && can("contract.view")) {
        navigate("crm-contracts", result.contract_id);
        return;
      }
      await reload();
      linked.reload();
    } catch (errorValue) {
      setActionError(errorValue instanceof Error ? errorValue.message : "عملیات ناموفق بود.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell
      title={selectedId?"جزئیات مذاکره":"مذاکرات"}
      subtitle="مذاکره از معرفی معتبر یا بازدید مثبت شروع می‌شود؛ عدم توافق دلیل و اقدام بعدی می‌خواهد."
      error={error}
      loading={loading && !Object.keys(data).length}
      onReload={reload}
    >
      {!selectedId?<div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو بر اساس کد درخواست، فایل یا مسئول…" flush />
        <div className="flex gap-2">
          <Btn color="light" onClick={() => navigate("crm-introductions")}>معرفی‌ها</Btn>
        </div>
      </div>:null}
      {!selectedId && (activeOnly || mineOnly) ? <div role="status" className="mb-3 flex items-center gap-3 text-sm text-muted-foreground"><span>{mineOnly ? "مذاکرات فعال من" : "مذاکرات فعال"} · فقط در حال مذاکره و توافق‌شده</span><Btn color="light" onClick={() => updateQuery({active:null,mine:null})}>نمایش همه مذاکرات</Btn></div> : null}
      {linked.error ? <p role="alert" className="text-destructive">{linked.error}</p> : null}
      {linked.loading ? <p role="status">در حال دریافت اطلاعات…</p> : null}
      
      <div>
        {!selectedId?<div className="space-y-3">
          <div role="group" aria-label="نمایش مذاکرات" className="flex gap-2"><Btn color={!groupByCase?"primary":"light"} onClick={()=>setGroupByCase(false)}>همه</Btn><Btn color={groupByCase?"primary":"light"} onClick={()=>setGroupByCase(true)}>به تفکیک پرونده</Btn></div>
          {groupByCase?Array.from(new Set(deals.map(item=>String(item.inquiry)))).map(id=>{
            const rows=deals.filter(item=>String(item.inquiry)===id);
            const filter=caseStages[id]||"";
            const visible=rows.filter(item=>!filter || item.stage===filter);
            return <section key={id} aria-label={`پرونده ${rows[0].inquiry_code}`} className="space-y-3 rounded-2xl border border-border p-3 bg-card"><h2 className="text-base font-bold">{rows[0].contact_name} · {rows[0].inquiry_code} <span className="text-sm text-muted-foreground">({rows.length.toLocaleString("fa-IR")} مذاکره)</span></h2>{stageFilter(rows,filter,value=>setCaseStages(current=>({...current,[id]:value})),`مرحله مذاکرات پرونده ${rows[0].inquiry_code}`)}{visible.map(renderDeal)}{!visible.length?<p className="text-sm text-muted-foreground">در این مرحله برای این پرونده مذاکره‌ای نیست.</p>:null}</section>;
          }):<>{stageFilter(deals,stage,setStage,"مرحله همه مذاکرات")}{deals.filter(item=>!stage || item.stage===stage).map(renderDeal)}{deals.length && !deals.some(item=>!stage || item.stage===stage)?<p className="text-sm text-muted-foreground">مذاکره‌ای در این مرحله نیست؛ فیلتر مرحله را تغییر دهید.</p>:null}</>}
          {!deals.length && !loading && !error?<EmptyState title="مذاکره‌ای یافت نشد" description="از معرفی با بازدید مورد پسند، مذاکره را آغاز کنید."/>:null}
        </div>:null}
        {selectedId?<Card className="space-y-4">
          <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-border pb-4"><Btn color="light" onClick={closeDetails}>بازگشت به مذاکرات</Btn><span className="text-sm text-muted-foreground">پرونده مذاکره</span></div>
          <ActionError message={actionError}/>
          {linked.error?<p role="alert" className="text-destructive">{linked.error}</p>:null}
          
          {selected ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-muted-foreground">{selected.inquiry_code}</div>
                  <h2 className="text-lg font-bold">{selected.property_file_title}</h2>
                  <p className="mt-2 text-sm leading-7 text-muted-foreground">متقاضی: {selected.contact_name}<br/>مسئول مذاکره: {selected.assigned_to_name || "—"}</p>
                </div>
                <Btn color="light" onClick={() => navigate("crm-inquiries", selected.inquiry)}>پروندهٔ متقاضی</Btn>
              </div>
              {selected.next_step ? <NextStepPanel guidance={selected.next_step} navigate={navigate} currentPage="crm-deals" currentId={selected.id}/> : null}
              {selected.result_only?<p role="status" className="rounded-xl bg-secondary p-3">{selected.stage==="FINALIZED"?"نتیجه قرار: موفق":selected.stage==="LOST"?"نتیجه قرار: ناموفق":"ثبت نتیجه بدون قرارداد"}</p>:<section aria-label="وضعیت پرونده" className="space-y-3 rounded-xl border border-border bg-secondary/20 p-4"><h3 className="text-sm font-bold">۱. وضعیت پرونده</h3><ol className="grid grid-cols-4 gap-1 text-center text-xs">
                {STAGE_ORDER.map((item, index) => (
                  <li key={item} className={`rounded-xl border p-2 ${selected.stage === item ? "border-primary bg-primary/10" : index < activeIndex ? "bg-secondary" : ""}`}>
                    <span className="block font-bold">{DEAL_STAGE_LABELS[item]}</span>
                    <span className="text-muted-foreground">{selected.stage === item ? "جاری" : index < activeIndex ? "طی‌شده" : "بعدی"}</span>
                  </li>
                ))}
              </ol></section>}
              {selected.result_only&&selected.result_notes?<p className="whitespace-pre-wrap text-sm">توضیحات نتیجه: {selected.result_notes}</p>:null}
              {selected.stage === "LOST" ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/12 dark:text-red-300">دلیل عدم توافق: {selected.closure_reason || "ثبت نشده"}</p> : null}
              <div className="grid items-start gap-4 lg:grid-cols-[1fr_1.4fr]">
                <section aria-label="جلسه مذاکره" className="rounded-xl border border-border p-4 bg-card"><h3 className="font-bold">۲. زمان جلسه</h3><p className="mt-1 text-sm leading-7 text-muted-foreground">{selected.meeting_at ? "زمان برگزاری جلسه را اینجا ویرایش کنید." : ["NEGOTIATION", "AGREED"].includes(selected.stage) ? "در انتظار تعیین تاریخ و ساعت جلسه" : "برای این مذاکره زمانی ثبت نشده است."}</p>
              <DealMeetingActions key={selected.id} deal={selected} csrfToken={csrfToken} onChanged={async()=>{await reload();linked.reload();}}/>
                </section>
              <section aria-label="طرفین مذاکره" className="space-y-3 rounded-xl border border-border p-4 bg-card">
                <h3 className="font-bold">۳. طرفین مذاکره</h3>
                <p className="text-sm leading-7 text-muted-foreground">طرف‌های تعریف‌شده برای این نوع معامله را بررسی کنید.</p>
                {(selected.participants || []).map((item: Row) => (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2 text-sm bg-card">
                    <span>{item.contact_name}</span>
                    <span className="text-xs text-muted-foreground">{roleLabels[item.participant_role] || item.participant_role}{item.is_primary ? " · طرف اصلی" : ""}</span>
                  </div>
                ))}
                {(selected.participants || []).length ? null : <p className="text-xs text-muted-foreground">طرفی ثبت نشده است.</p>}

              </section></div>
              {selected.result_only && ["NEGOTIATION","AGREED"].includes(selected.stage)?<section aria-label="ثبت نتیجه قرار" className="space-y-3 border-t border-border pt-5"><p className="text-sm text-muted-foreground">موفق یا ناموفق بودن قرار را همراه توضیح ثبت کنید.</p><Btn disabled={busy||!can("deal.manage")} onClick={()=>setResultOpen(true)}>ثبت نتیجه</Btn></section>:null}
              {!selected.result_only && selected.stage === "NEGOTIATION" ? (
                <section aria-label="ثبت نتیجه مذاکره" className="space-y-4 border-t border-border pt-5">
                  <div><h3 className="text-lg font-bold">۴. ثبت نتیجه مذاکره</h3><p className="mt-1 text-sm leading-7 text-muted-foreground">پس از مشخص‌شدن تصمیم طرفین، یکی از دو نتیجه زیر را ثبت کنید.</p></div>
                  <div className="grid items-start gap-4 lg:grid-cols-2">
                    <div className="space-y-3 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
                      <h4 className="font-bold text-emerald-700 dark:text-emerald-300">طرفین به توافق رسیدند</h4>
                      <p className="text-sm leading-7 text-muted-foreground">توافق را ثبت کنید؛ ساخت پیش‌نویس قرارداد به مدیران کل دارای دسترسی ارجاع می‌شود.</p>
                      <Field label="توضیحات توافق (اختیاری)"><textarea aria-label="توضیحات توافق" value={resultNotes} onChange={event=>setResultNotes(event.target.value)} className={inputCls} rows={3}/></Field>
                      <Btn color="success" size="comfortable" disabled={busy || !can("deal.manage")} onClick={()=>act(`/crm/api/deals/${selected.id}/succeed/`,{result_notes:resultNotes,version:selected.version,result_only:false},"توافق ثبت شد؛ ساخت قرارداد به مسئول مجاز ارجاع شد.")}>ثبت توافق</Btn>
                    </div>
                    <div className="space-y-3 rounded-xl border border-rose-500/25 bg-rose-500/5 p-4">
                      <h4 className="font-bold text-rose-700 dark:text-rose-300">طرفین به توافق نرسیدند</h4>
                      <p className="text-sm leading-7 text-muted-foreground">دلیل را بنویسید؛ این مذاکره با وضعیت عدم توافق بسته می‌شود.</p>
                      <Btn color="negative" size="comfortable" disabled={busy || !can("deal.manage")} onClick={()=>setResultOpen(true)}>ثبت عدم توافق</Btn>
                    </div>
                  </div>
                </section>
              ) : null}
              {!selected.result_only && ["AGREED", "CONTRACT", "FINALIZED"].includes(selected.stage) ? (
                <section aria-label="قرارداد این مذاکره" className="space-y-3 rounded-xl border border-border bg-secondary/30 p-4">
                  <h3 className="font-bold">قرارداد این مذاکره</h3>
                  {selected.contract_id ? <>
                    <p className="text-sm">شماره قرارداد: <strong dir="ltr">{selected.contract_number || "—"}</strong></p>
                    {can("contract.view") && <Btn color="light" onClick={()=>navigate("crm-contracts", selected.contract_id)}>مشاهده قرارداد</Btn>}
                  </> : <>
                    <p className="text-sm leading-7 text-muted-foreground">توافق ثبت شده است. پیش‌نویس قرارداد همین مذاکره را بسازید و تکمیل کنید.</p>
                    {selected.can_create_contract && can("contract.manage") && can("contract.view")
                      ? <Btn disabled={busy} onClick={createContractDraft}>ساخت پیش‌نویس قرارداد</Btn>
                      : <p className="text-sm text-muted-foreground">ساخت قرارداد با مسئول دارای دسترسی است.</p>}
                  </>}
                </section>
              ) : null}
            </>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">{linked.loading?"در حال دریافت مذاکره…":"اطلاعات مذاکره در دسترس نیست."}</p>
          )}
          </div>
        </Card>:null}
      </div>
      <InquiryDealResult deal={resultOpen?selected:null} csrfToken={csrfToken} onClose={()=>setResultOpen(false)} onRefresh={async()=>{await Promise.all([reload(),linked.reload()]);}} onChanged={async()=>{await Promise.all([reload(),linked.reload()]);toast({type: 'success', message: "نتیجه مذاکره ثبت شد."});}}/>
    </Shell>
  );
}
