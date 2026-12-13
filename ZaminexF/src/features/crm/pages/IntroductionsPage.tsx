import { toast } from '../../../shared/lib/utils';
import {StartNegotiationAction} from '../components/StartNegotiationAction';
import { useErrorState } from "../../../shared/lib/useErrorState";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import {IntroductionTimeline} from "../components/IntroductionTimeline";
import {introductionProgress} from "../lib/introductionProgress";
import {IntroductionListRow} from "../components/IntroductionListRow";
import {AccessibleModal} from "../components/AccessibleModal";
import {IntroductionActions} from "../components/IntroductionActions";
import {ActionError} from "../components/ActionError";
import {ViewingSummary} from "../components/ViewingSummary";
import {showIntroductionViewing} from "../components/IntroductionStatusFilter";
import {IntroductionAdvisors} from "../components/IntroductionAdvisors";
import {PropertyFileActivityCard} from "../components/PropertyFileActivityCard";
import {ViewingActions} from "../components/ViewingActions";
import { useEffect, useMemo, useState } from "react";
import { EmptyState } from "../../../shared/components/ui/EmptyState";
import { usePermissions, type Role } from "../../../shared/lib/permissions";
import { Btn, SearchBar, Shell, inputCls } from "../components/CrmUIKit";
import { useLoad } from "../lib/useCrmLoad";
import { formatFaMoney, formatFaNumber } from "../lib/commercialDomain";
import type { CrmNavigate, Row } from "../types";

import { useLinkedRecord } from "../../../shared/lib/useLinkedRecord";

const INTEREST_LABELS: Record<string, string> = {
  UNKNOWN: "بی‌پاسخ",
  INTERESTED: "علاقه‌مند",
  NOT_INTERESTED: "بدون علاقه",
};

export function Introductions({
  csrfToken,
  navigate,
  initialRecordId,
  currentUserId,
}: {
  csrfToken: string;
  navigate: CrmNavigate;
  initialRecordId?: string | null;
  role: Role;
  currentUserId?: string | null;
}) {
  const { can } = usePermissions();
  const linked = useLinkedRecord("/crm/api/introductions/", "introduction",initialRecordId);
  const [search, setSearch] = useState("");
  const [groupByCase,setGroupByCase]=useState(false);
  const [status, setStatus] = useState("OPEN");
  const [interest, setInterest] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  
  const [actionError,setActionError]=useErrorState("");
  const busy = false;

  const query = useMemo(() => {
    const params = new URLSearchParams({ page_size: "100" });
    if (search.trim()) params.set("search", search.trim());
    if (status) params.set("stage_status", status);
    return `/crm/api/introductions/?${params.toString()}`;
  }, [search, status]);

  const { data, error, loading, reload } = useLoad([query], csrfToken);
  const viewingUrl="/crm/api/viewings/?page_size=300";
  const dealUrl="/crm/api/deals/?page_size=300";
  const canReadViewings=can("viewing.view");
  const canReadDeals=can("deal.view");
  const viewingLoad=useLoad(canReadViewings?[viewingUrl]:[],csrfToken);
  const dealLoad=useLoad(canReadDeals?[dealUrl]:[],csrfToken);
  const contractUrl="/crm/api/contracts/?page_size=300";
  const contractLoad=useLoad(can("contract.view")?[contractUrl]:[],csrfToken);
  const viewingReady=canReadViewings && !viewingLoad.loading && !viewingLoad.error;
  const dealsReady=canReadDeals && !dealLoad.loading && !dealLoad.error;
  const allIntroductions:Row[]=data[query]||[];
  const viewings: Row[] = viewingLoad.data[viewingUrl] || [];
  const deals: Row[] = dealLoad.data[dealUrl] || [];
  const closedIntroductionIds = new Set([
    ...viewings.filter((viewing) => viewing.result !== "CANCELLED").map((viewing) => String(viewing.introduction)),
    ...deals.map((deal) => String(deal.introduction)),
  ]);
  const introductions = allIntroductions.filter((item) => {
    if (interest && item.customer_interest !== interest) return false;
    if (!status) return true;
    if (typeof item.stage_is_open === "boolean") return (status === "OPEN") === item.stage_is_open;
    if (status === "CLOSED") return true;
    const closed = item.status === "CLOSED" || item.customer_interest === "NOT_INTERESTED"
      || closedIntroductionIds.has(String(item.id));
    return !closed;
  });
  useEffect(() => { if (linked.id) setSelectedId(linked.id); }, [linked.id]);
  const selected = allIntroductions.find((item) => String(item.id) === String(selectedId)) || (String(linked.record?.id) === selectedId ? linked.record : null) || null;
  function fileViewings(intro:Row){return viewings.filter(viewing=>String(viewing.introduction)===String(intro.id) || (String(viewing.inquiry_id)===String(intro.inquiry) && String(viewing.property_file_card?.id)===String(intro.property_file)) || allIntroductions.some(source=>String(source.id)===String(viewing.introduction) && String(source.inquiry)===String(intro.inquiry) && String(source.property_file)===String(intro.property_file)));}
  const selectedViewings = selected ? viewings.filter(viewing=>String(viewing.introduction)===String(selected.id)) : [];
  const visibleSelectedViewings=selected ? selectedViewings.filter(item=>showIntroductionViewing(selected,item)):[];
  const interestedViewing = selectedViewings.find((item) => String(item.introduction)===String(selected?.id) && item.completed_at && item.result === "INTERESTED");
  const selectedDeal = selected ? deals.find((item) => String(item.introduction) === String(selected.id) && !["LOST"].includes(item.stage)) : null;
  const snapshot = (selected?.introduced_terms_snapshot || {}) as Row;

  function openNegotiation(dealId: string | number) {
    setSelectedId(null);
    
    setActionError("");
    navigate("crm-deals", dealId);
  }

  async function refresh(){await Promise.all([reload(),viewingLoad.reload(),dealLoad.reload(),contractLoad.reload()]);linked.reload();}

  function relatedDeal(intro: Row) {
    if (!dealsReady) return undefined;
    const related=deals.filter(item=>String(item.introduction)===String(intro.id)).sort((a,b)=>Number(b.id)-Number(a.id));
    return related.find(item=>item.stage!=="LOST") || related[0];
  }

  function progressAction(intro:Row):(()=>void)|undefined {
    const deal = relatedDeal(intro);
    if(deal){
      const contract=!contractLoad.loading && !contractLoad.error ? (contractLoad.data[contractUrl] || []).filter((item:Row)=>String(item.deal)===String(deal.id)).sort((a:Row,b:Row)=>Number(b.id)-Number(a.id))[0]:null;
      return ()=>navigate(contract && ["CONTRACT","FINALIZED"].includes(deal.stage)?"crm-contracts":"crm-deals",contract && ["CONTRACT","FINALIZED"].includes(deal.stage)?contract.id:deal.id);
    }
    const viewing=viewingReady?viewings.filter(item=>String(item.introduction)===String(intro.id) && item.result!=="CANCELLED").sort((a,b)=>Number(b.id)-Number(a.id))[0]:null;
    return viewing?()=>navigate("crm-viewings",viewing.id):undefined;
  }

  function renderRow(item:Row){return <IntroductionListRow deal={relatedDeal(item)} onNegotiation={id=>navigate("crm-deals",id)} onProgress={progressAction(item)} onViewing={id=>navigate("crm-viewings",id)} key={item.id} introduction={item} progress={introductionProgress(item,viewings,deals,viewingReady,dealsReady)} viewingState={!canReadViewings?"forbidden":viewingLoad.error?"error":viewingLoad.loading?"loading":"ready"} viewing={viewings.filter(viewing=>String(viewing.introduction)===String(item.id) && viewing.result!=="CANCELLED").sort((a,b)=>Number(b.id)-Number(a.id))[0]} onOpen={()=>{setSelectedId(String(item.id));setActionError("");}}/>;}

  return (
    <Shell
      title="معرفی‌ها"
      subtitle="هر معرفی تصویر شرایط فایل را در خود دارد؛ بازخورد متقاضی و هماهنگی بازدید روی همین معرفی ثبت می‌شود."
      error={error}
      loading={loading && !Object.keys(data).length}
      onReload={refresh}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو بر اساس کد درخواست، فایل یا متقاضی…" flush />
        <Btn onClick={() => navigate("crm-inquiries")}>فهرست درخواست‌ها</Btn>
      </div>
      <div className="mb-4 grid gap-2 md:grid-cols-3">
        <UnifiedSelect aria-label="وضعیت معرفی" value={status} onChange={(event) => setStatus(event.target.value)} className={inputCls}>
          <option value="">همهٔ وضعیت‌ها</option>
          <option value="OPEN">باز</option>
          <option value="CLOSED">بسته</option>
        </UnifiedSelect>
        <UnifiedSelect aria-label="علاقه متقاضی" value={interest} onChange={(event) => setInterest(event.target.value)} className={inputCls}>
          <option value="">همهٔ بازخوردها</option>
          {Object.entries(INTEREST_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </UnifiedSelect>
        <div className="flex items-center text-xs text-muted-foreground">{formatFaNumber(introductions.length)} معرفی در این نما</div>
      </div>
      {linked.error ? <p role="alert" className="text-destructive">{linked.error}</p> : null}
      {linked.loading ? <p role="status">در حال دریافت معرفی…</p> : null}
      
      {!selectedId?<ActionError message={actionError}/>:null}
      <div className="@container/introductions space-y-3">
        <div role="group" aria-label="نمایش معرفی‌ها" className="flex gap-2"><Btn color={!groupByCase?"primary":"light"} onClick={()=>setGroupByCase(false)}>همه</Btn><Btn color={groupByCase?"primary":"light"} onClick={()=>setGroupByCase(true)}>به تفکیک پرونده</Btn></div>
        <div className="hidden gap-3 px-3 text-xs font-semibold text-muted-foreground @min-[44rem]/introductions:grid @min-[44rem]/introductions:grid-cols-[5rem_minmax(0,1fr)_13rem_8rem] @min-[54rem]/introductions:grid-cols-[5rem_minmax(0,1fr)_13rem_9rem_8rem]"><span>تصویر</span><span>فایل و متقاضی</span><span>مرحله فعلی و بازخورد</span><span className="hidden @min-[54rem]/introductions:block">بازدید</span><span>تاریخ ثبت</span></div>
        {groupByCase ? Array.from(new Set(introductions.map(item=>String(item.inquiry)))).map(id=>{const rows=introductions.filter(item=>String(item.inquiry)===id);return <section key={id} className="space-y-2 rounded-xl border p-3 bg-card"><h2 className="font-bold">{rows[0].contact_name} · {rows[0].inquiry_code} <span className="text-sm text-muted-foreground">({formatFaNumber(rows.length)} معرفی)</span></h2><ul className="space-y-2">{rows.map(renderRow)}</ul></section>;}) : <ul aria-label="فهرست معرفی‌ها" className="space-y-2">{introductions.map(renderRow)}</ul>}

        {!introductions.length && !loading && !error?<EmptyState title="معرفی‌ای یافت نشد" description="فیلترها را تغییر دهید یا از فهرست درخواست‌ها فایل معرفی کنید."/>:null}
      </div>
      <AccessibleModal open={Boolean(selectedId && selected)} title="جزئیات معرفی" subtitle={selected?.inquiry_code} maxWidthClass="max-w-4xl" closeOnBackdrop={false} onClose={()=>{setSelectedId(null);setActionError("");linked.close();}}>
          <ActionError message={actionError}/>
          
          {selected ? (
            <>
              <div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">{selected.inquiry_code}</div>
                <h2 className="text-lg font-bold">{selected.property_file_title}</h2>
                <div className="my-4 rounded-xl border bg-secondary/30 p-4"><IntroductionTimeline deal={relatedDeal(selected)} onNegotiation={id=>navigate("crm-deals",id)} onProgress={progressAction(selected)} onViewing={id=>navigate("crm-viewings",id)} introduction={selected} viewing={viewingReady?selectedViewings.filter(item=>item.result!=="CANCELLED").sort((a,b)=>Number(b.id)-Number(a.id))[0]:undefined} progress={introductionProgress(selected,viewings,deals,viewingReady,dealsReady)}/></div>
                <p className="text-xs text-muted-foreground">متقاضی: {selected.contact_name}</p>
              </div>
                <IntroductionAdvisors introduction={selected}/>
              <dl className="grid gap-2 rounded-xl border p-3 text-sm sm:grid-cols-2 bg-card">
                <div className="flex justify-between gap-2"><dt className="text-muted-foreground">منطقه</dt><dd>{snapshot.district || "نامشخص"}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-muted-foreground">متراژ</dt><dd>{formatFaNumber(snapshot.area)} متر</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-muted-foreground">مبلغ فروش</dt><dd>{formatFaMoney(snapshot.sale_price)}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-muted-foreground">ودیعه</dt><dd>{formatFaMoney(snapshot.deposit)}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-muted-foreground">اجارهٔ ماهانه</dt><dd>{formatFaMoney(snapshot.monthly_rent)}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-muted-foreground">وضعیت فایل هنگام معرفی</dt><dd>{({DRAFT:"پیش‌نویس",ACTIVE:"فعال",PAUSED:"متوقف",ARCHIVED:"بایگانی‌شده"} as Record<string,string>)[snapshot.status] || "نامشخص"}</dd></div>
              </dl>
              <div className="relative space-y-3 border-r border-t border-border pb-5 pr-5 pt-3"><span aria-hidden="true" className="absolute -right-[0.3125rem] top-5 h-2 w-2 rounded-full bg-emerald-500 ring-4 ring-card"/><h3 className="font-bold">بازخورد و اقدام‌های معرفی</h3>
                <IntroductionActions key={selected.id} introduction={selected} csrfToken={csrfToken} currentUserId={currentUserId} viewingBlocked={!viewingReady} hasViewing={fileViewings(selected).some(viewing=>viewing.result!=="CANCELLED")} onChanged={async success=>{toast({type: 'success', message: success});await refresh();}}/>
              </div>
              <div className="relative space-y-3 border-r border-t border-border pb-5 pr-5 pt-3"><span aria-hidden="true" className="absolute -right-[0.3125rem] top-5 h-2 w-2 rounded-full bg-blue-500 ring-4 ring-card"/><h3 className="font-bold">بازدیدهای این معرفی</h3>
                {!canReadViewings?<p className="text-sm text-muted-foreground">مشاهده بازدیدها برای این حساب مجاز نیست.</p>:viewingLoad.error?<div className="space-y-2"><ActionError message="اطلاعات بازدیدها دریافت نشد؛ این وضعیت به معنی نداشتن بازدید نیست."/><Btn color="light" onClick={viewingLoad.reload}>تلاش دوباره دریافت بازدیدها</Btn></div>:viewingLoad.loading?<p role="status">در حال دریافت بازدیدها…</p>:null}
                {viewingReady && visibleSelectedViewings.map((item) => (
                  <PropertyFileActivityCard navigate={navigate} key={item.id} file={item.property_file_card} title={item.property_file_title}>
                    <ViewingSummary viewing={item} onOpen={() => navigate("crm-viewings", item.id)}/>
                    {selected.status === "OPEN" && selected.customer_interest !== "NOT_INTERESTED" && String(item.introduction)===String(selected.id) && (!item.completed_at || dealsReady) ? <ViewingActions viewing={item} csrfToken={csrfToken} existingDeal={deals.some(deal=>String(deal.viewing)===String(item.id))} onNegotiation={dealId=>{const targetId=dealId ?? deals.find(deal=>String(deal.viewing)===String(item.id))?.id;if(targetId)openNegotiation(targetId);}} onChanged={async()=>{await refresh();}}/> : null}
                  </PropertyFileActivityCard>
                ))}
                {viewingReady && !visibleSelectedViewings.length ? <p className="text-sm text-muted-foreground">{selected.customer_interest === "NOT_INTERESTED" ? "معرفی بدون علاقه بسته شده است؛ سوابق بازدید در پرونده متقاضی محفوظ‌اند." : "بازدیدی ثبت نشده است."}</p> : null}
              </div>
              <div className="relative space-y-2 border-r border-t border-border pb-5 pr-5 pt-3">
                <span aria-hidden="true" className="absolute -right-[0.3125rem] top-5 h-2 w-2 rounded-full bg-purple-500 ring-4 ring-card"/><h3 className="font-bold">مذاکره</h3>
                {!canReadDeals?<p className="text-sm text-muted-foreground">مشاهده مذاکره برای این حساب مجاز نیست.</p>:dealLoad.error?<div className="space-y-2"><ActionError message="اطلاعات مذاکره دریافت نشد؛ این وضعیت به معنی نبود مذاکره نیست."/><Btn color="light" onClick={dealLoad.reload}>تلاش دوباره دریافت مذاکره</Btn></div>:dealLoad.loading?<p role="status">در حال دریافت مذاکره…</p>:selectedDeal ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2 text-sm bg-card">
                    <span>{selectedDeal.stage_label || "مرحله نامشخص"}</span>
                    <Btn color="light" onClick={() => openNegotiation(selectedDeal.id)}>صفحهٔ مذاکره</Btn>
                  </div>
                ) : selected.status === "OPEN" && selected.customer_interest !== "NOT_INTERESTED" && viewingReady && interestedViewing && can("deal.manage") ? (
                  <StartNegotiationAction disabled={busy} basis={{viewing:interestedViewing.id}} csrfToken={csrfToken} label="شروع مذاکره از بازدید مورد پسند" onChanged={async()=>{await refresh();}}/>
                ) : (
                  <p className="text-xs text-muted-foreground">برای شروع مذاکره، نتیجهٔ بازدیدی با علاقهٔ متقاضی لازم است.</p>
                )}
              </div>
              <div className="flex flex-wrap gap-2 border-t pt-3">
                <Btn color="light" onClick={() => navigate("crm-inquiries", selected.inquiry)}>پروندهٔ متقاضی</Btn>
                <Btn color="light" onClick={() => navigate("crm-viewings")}>تقویم بازدیدها</Btn>

              </div>
            </>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">یک معرفی را انتخاب کنید.</p>
          )}
      </AccessibleModal>
    </Shell>
  );
}
