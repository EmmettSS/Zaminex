import { toast } from '../../../shared/lib/utils';
import {sortFollowupWork} from '../../followups/followupWorkflow';
import {IntroductionNeedGroups} from '../components/IntroductionDealGroups';
import {useSavedNeedsRouting} from "../components/useSavedNeedsRouting";
import {registrableTypes, type RegistrationOptions} from "../lib/registrationCoverage";
import {RangeRoutesButton} from "../components/RangeRoutesPanel";
import {NextStepPanel} from "../components/NextStepPanel";
import { FollowUpResolution } from "../../followups/components/FollowUpResolution";
import { statusBadge } from "../../../shared/components/ui/StatusBadge";
import {InquiryDealResult} from "../components/InquiryDealResult";
import { useWorkflowPolicy } from "../lib/workflowPolicy";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import {PersonalCaseNameButton} from "../components/PersonalCaseNameButton";
import {IntroductionAdvisors} from "../components/IntroductionAdvisors";
import {IntroductionStatusFilter,useIntroductionStatus,showIntroductionViewing} from "../components/IntroductionStatusFilter";
import {sortViewings,viewingStatus} from "../lib/viewingPresentation";
import {formatJalaliDateTime} from "../../../shared/lib/jdate";
import {ViewingSummary} from "../components/ViewingSummary";
import {DealMeetingActions} from "../components/DealMeetingActions";
import {ViewingPrintSheet} from "../components/ViewingPrintSheet";
import {ContactDetailsButton} from "../components/ContactDetailsButton";
import {IntroductionsComparison} from "../components/IntroductionsComparison";
import {PropertyFileActivityCard} from "../components/PropertyFileActivityCard";
import {ViewingActions} from "../components/ViewingActions";
import { InquiryNeedsSummary } from "../components/InquiryNeedsSummary";
import { usePageQuery } from "../../../shared/lib/pageQuery";
import { useEffect, useMemo, useRef, useState } from "react";
import { ClipboardList, FolderOpen, History, Plus } from "lucide-react";
import { Badge } from "../../../shared/components/ui/Badge";
import { EmptyState } from "../../../shared/components/ui/EmptyState";
import { Tabs } from "../../../shared/components/ui/Foundation";
import { JalaliDateInput } from "../../../shared/components/ui/JalaliDateInput";
import { JalaliDateTimeInput } from "../../../shared/components/ui/JalaliDateTimeInput";
import { usePermissions, type Role } from "../../../shared/lib/permissions";
import { Btn, Card, CaseCardHeader, Field, SearchBar, Shell, inputCls } from "../components/CrmUIKit";
import { CaseActivityPanel, CaseManagementActions } from "../components/CasePanels";
import { IntroductionActions } from "../components/IntroductionActions";
import { IntroductionFilePicker } from "../components/IntroductionFilePicker";
import { NeedsEditor, emptyNeedsRow, prepareNeedsRows, preferenceToNeedsRow } from "../components/NeedsEditor";
import { IntroductionModal } from "../components/IntroductionModal";
import { post } from "../lib/crmApi";
import { useLoad } from "../lib/useCrmLoad";
import { INQUIRY_STEPS, INQUIRY_STAGE_LABELS, deriveInquiryStep, rangeLabel, budgetLabel, formatFaMoney, formatFaNumber, stepGuidance, type InquiryRecord, type MatchResult } from "../lib/commercialDomain";
import type { CrmNavigate, Row } from "../types";

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: "فعال",
  CLOSED: "بسته",
  CANCELLED: "لغوشده",
  DUPLICATE: "تکراری",
  COMPLETED: "تکمیل‌شده",
};

const DETAIL_TABS = [
  { key: "summary", label: "خلاصه" },
  { key: "needs", label: "نیاز و بودجه" },
  { key: "matches", label: "فایل‌های پیشنهادی" },
  { key: "introductions", label: "معرفی‌شده" },
  { key: "viewings", label: "بازدیدها" },
  { key: "followups", label: "پیگیری‌ها" },
  { key: "deals", label: "مذاکرات" },
  { key: "contracts", label: "قراردادها" },
  { key: "history", label: "تاریخچه" },
];

export function Inquiries({
  csrfToken,
  navigate,
  initialRecordId,
  role,
  currentUserId,
}: {
  csrfToken: string;
  navigate: CrmNavigate;
  initialRecordId?: string | null;
  role: Role;
  currentUserId?: string | null;
}) {
  const workflowPolicy = useWorkflowPolicy();
  const { can } = usePermissions();
  const { query: pageQuery, update: updateQuery } = usePageQuery();
  const [search, setSearch] = useState("");
  const [status, setStatusState] = useState(() => pageQuery.get("status") === "ACTIVE" ? "ACTIVE" : "");
  const setStatus = (value: string) => { setStatusState(value); updateQuery({status:value || null},true); };
  const [stageFilter, setStageFilter] = useState("");
  const [dealType, setDealType] = useState("");
  const [assignee, setAssignee] = useState("");
  const [range, setRange] = useState("");
  const [createdAfter, setCreatedAfter] = useState("");
  const [createdBefore, setCreatedBefore] = useState("");
  const [tab, setTab] = useState("summary");
  const manualTabInquiry = useRef<string | null>(null);
  function chooseTab(value: string) { manualTabInquiry.current = selectedId; setTab(value); }
  
  const [busy, setBusy] = useState(false);
  const [relatedRevision, setRelatedRevision] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(initialRecordId ? String(initialRecordId) : null);
  const [needsErrors,setNeedsErrors]=useState<string[]>([]);
  const needsErrorRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(needsErrors.length)needsErrorRef.current?.focus();},[needsErrors]);
  useEffect(()=>setNeedsErrors([]),[selectedId]);
  const [needsRows, setNeedsRows] = useState([emptyNeedsRow()]);
  const [introOpen, setIntroOpen] = useState(false);
  const [introTarget, setIntroTarget] = useState<MatchResult | null>(null);
  const [followForm, setFollowForm] = useState<Record<string, string>>({ title: "", type: "Call", date: "", notes: "" });
  const [followResult, setFollowResult] = useState<Record<string, Record<string, string>>>({});
  const [resultDealId,setResultDealId]=useState<number|null>(null);
  const [closeStatus, setCloseStatus] = useState({ status: "CLOSED", reason: "" });

  useEffect(() => {
    setSelectedId(initialRecordId ? String(initialRecordId) : null);
    manualTabInquiry.current = null;
  }, [initialRecordId]);

  const filterUrl = `/crm/api/inquiries/filter-options/?scope_access=${can("scope.view") ? "1" : "0"}`;
  const filterLoad = useLoad(can("inquiry.view") ? [filterUrl] : [], csrfToken, [can("scope.view")]);
  const filterOptions = filterLoad.data[filterUrl];
  const scopes: Row[] = filterOptions?.scopes || [];
  const canFilterAssignee = can("inquiry.view") && can("scope.view") && filterOptions?.can_filter_assignee === true;
  const showRangeFilter = can("inquiry.view") && scopes.length > 1;
  const effectiveRange = showRangeFilter && scopes.some(scope => String(scope.id) === range) ? range : "";
  const memberships: Row[] = (filterOptions?.memberships || []).filter((member: Row) => !effectiveRange || String(member.sales_range) === effectiveRange);
  const effectiveAssignee = canFilterAssignee && memberships.some(member => String(member.user) === assignee) ? assignee : "";
  const uniqueMembers = [...new Map(memberships.map(member => [String(member.user), member])).values()];

  const inquiryQuery = useMemo(() => {
    const params = new URLSearchParams();
    params.set("page_size", "100");
    if (search.trim()) params.set("search", search.trim());
    if (status) params.set("status", status);
    if (dealType) params.set("deal_type", dealType);
    if (effectiveAssignee) params.set("assigned_to", effectiveAssignee);
    if (effectiveRange) params.set("sales_range", effectiveRange);
    if (createdAfter) params.set("created_after", createdAfter);
    if (createdBefore) params.set("created_before", createdBefore);
    return `/crm/api/inquiries/?${params.toString()}`;
  }, [search, status, dealType, effectiveAssignee, effectiveRange, createdAfter, createdBefore]);

  const referenceUrls = useMemo(
    () => [
      "/crm/api/deal-types/?page_size=100",
      "/basics/api/districts/?page_size=300",
      "/basics/api/property-types/?page_size=100",
    ],
    [],
  );

  const listLoad = useLoad(selectedId ? [] : [inquiryQuery], csrfToken);
  const detailUrl = selectedId ? `/crm/api/inquiries/${selectedId}/` : '';
  const detailLoad = useLoad(detailUrl ? [detailUrl] : [], csrfToken);
  const referenceLoad = useLoad(referenceUrls, csrfToken);
  const [duplicateCandidatesRequested,setDuplicateCandidatesRequested] = useState(false);
  useEffect(()=>setDuplicateCandidatesRequested(false),[selectedId]);
  const duplicateCandidatesUrl = '/crm/api/inquiries/?page_size=100';
  const duplicateCandidatesLoad = useLoad(selectedId && duplicateCandidatesRequested && can('inquiry.manage') ? [duplicateCandidatesUrl] : [], csrfToken);
  const duplicateCandidatesReady = duplicateCandidatesRequested && !duplicateCandidatesLoad.loading && !duplicateCandidatesLoad.error && duplicateCandidatesUrl in duplicateCandidatesLoad.data;

  const catalogsReady = !referenceLoad.loading && !referenceLoad.error;
  const data = selectedId ? detailLoad.data : listLoad.data;
  const error = selectedId ? detailLoad.error : listLoad.error;
  const loading = selectedId ? detailLoad.loading : listLoad.loading;
  const reload = async () => { await Promise.all([listLoad.reload(), detailLoad.reload()]); };
  const rows: InquiryRecord[] = data[inquiryQuery] || [];
  const stageOf = (row: InquiryRecord) => row.stage === "closed" || ["CLOSED", "CANCELLED", "DUPLICATE", "LOST", "COMPLETED"].includes(row.status) ? "closed" : deriveInquiryStep(row);
  const stageCounts = rows.reduce<Record<string,number>>((counts,row) => { const stage = stageOf(row); counts[stage] = (counts[stage] || 0) + 1; return counts; }, {});
  const visibleRows = stageFilter ? rows.filter(row => stageOf(row) === stageFilter) : rows;
  const dealTypes: Row[] = referenceLoad.data[referenceUrls[0]] || [];
  const districts: Row[] = referenceLoad.data[referenceUrls[1]] || [];
  const propertyTypes: Row[] = referenceLoad.data[referenceUrls[2]] || [];
  const selected: InquiryRecord | null = selectedId ? (data[`/crm/api/inquiries/${selectedId}/`] as InquiryRecord | undefined) || null : null;
  const needsGrant = can("inquiry.manage") && selected?.can_edit_needs === true && selected.status === "ACTIVE" && (selected.lead_status !== "PENDING" || selected.has_range_routes === true);
  const registrationUrl = "/crm/api/scopes/registration-options/";
  const registrationLoad = useLoad(tab === "needs" && needsGrant ? [registrationUrl] : [], csrfToken);
  const rawRegistration = registrationLoad.data[registrationUrl];
  const registrationReady = rawRegistration && typeof rawRegistration.restricted === 'boolean' && Array.isArray(rawRegistration.ranges);
  const registration: RegistrationOptions = registrationReady ? rawRegistration : {restricted:true,ranges:[]};
  const canEditNeeds = catalogsReady && needsGrant && Boolean(registrationReady) && registrableTypes(dealTypes,registration).length > 0;
  const readyForMatches = !!selected?.needs_confirmed_at && selected.routing_ready === true;
  const relatedTabUrl = selectedId ? ({
    matches: readyForMatches ? `/crm/api/inquiries/${selectedId}/matches/` : "",
    introductions: can("introduction.view") ? `/crm/api/introductions/?inquiry=${selectedId}&page_size=100` : "",
    viewings: can("viewing.view") ? `/crm/api/viewings/?inquiry=${selectedId}&page_size=100` : "",
    deals: can("deal.view") ? `/crm/api/deals/?inquiry=${selectedId}&page_size=100` : "",
    contracts: can("contract.view") ? `/crm/api/contracts/?inquiry=${selectedId}&page_size=100` : "",
    followups: "/followups/api/followups/?page_size=100",
  } as Record<string, string>)[tab] : "";
  const introductionUrl = selectedId && can("introduction.view") ? `/crm/api/introductions/?inquiry=${selectedId}&page_size=100` : "";
  const relatedUrls = [...new Set([relatedTabUrl, introductionUrl, ...(selectedId && tab === "introductions" && can("viewing.view") ? [`/crm/api/viewings/?inquiry=${selectedId}&page_size=100`] : [])].filter(Boolean))];
  const relatedLoad = useLoad(relatedUrls, csrfToken, [selected?.version, relatedRevision]);
  const matches: MatchResult[] = selectedId ? (relatedLoad.data[`/crm/api/inquiries/${selectedId}/matches/`] as MatchResult[] | undefined) || [] : [];
  const introductions: Row[] = selectedId ? (relatedLoad.data[`/crm/api/introductions/?inquiry=${selectedId}&page_size=100`] as Row[] | undefined) || [] : [];
  const viewings: Row[] = selectedId ? (relatedLoad.data[`/crm/api/viewings/?inquiry=${selectedId}&page_size=100`] as Row[] | undefined) || [] : [];
  const viewingFilter=useIntroductionStatus(sortViewings(viewings),String(selectedId||""),"viewing");
  const deals: Row[] = selectedId ? (relatedLoad.data[`/crm/api/deals/?inquiry=${selectedId}&page_size=100`] as Row[] | undefined) || [] : [];
  const contracts: Row[] = selectedId ? (relatedLoad.data[`/crm/api/contracts/?inquiry=${selectedId}&page_size=100`] as Row[] | undefined) || [] : [];
  const allFollowUps: Row[] = relatedLoad.data["/followups/api/followups/?page_size=100"] || [];
  const followUps = useMemo(() => sortFollowupWork(allFollowUps.filter((item) => String(item.inquiryId ?? item.inquiry) === String(selectedId))), [allFollowUps, selectedId]);

  useEffect(() => {
    if (!selected) {
      setNeedsRows([emptyNeedsRow(dealTypes[0]?.id)]);
      return;
    }
    const existing = selected.preferences || [];
    setNeedsRows(existing.length ? existing.map((item) => preferenceToNeedsRow(item as Row)) : [emptyNeedsRow(dealTypes[0]?.id)]);
  }, [selected?.id, selected?.version, dealTypes.length]);

  const routingDialog=useSavedNeedsRouting(csrfToken,selected,can("inquiry.view")&&(can("case.assign")||can("inquiry.manage")),
    new Map(dealTypes.map(type=>[Number(type.id),String(type.inquiry_display_name||type.display_name||type.name||'نوع معامله')])),
    new Map(districts.map(district=>[Number(district.id),String(district.displayName||district.display_name||district.name||'محله')])),reload,needsGrant ? () => chooseTab("needs") : undefined);

  async function act(target: string, body: Row = {}, success = "انجام شد.") {
    setBusy(true);
    try {
      const saved = await post(csrfToken, target, body);
      toast({type: 'success', message: success});
      setRelatedRevision(value => value + 1);
      await reload();
      return saved;
    } catch (errorValue) {
      toast({type: 'error', message: errorValue instanceof Error ? errorValue.message : "عملیات ناموفق بود."});
      return false;
    } finally {
      setBusy(false);
    }
  }

  function openInquiry(id: string | number) {
    setSelectedId(String(id));
    navigate("crm-inquiries", id);
    manualTabInquiry.current = null;
    setTab("summary");
    
  }

  useEffect(() => {
    if (!selected || manualTabInquiry.current === String(selected.id)) return;
    const stage = deriveInquiryStep(selected);
    setTab(({lead:"needs",reception:"summary",matching:"matches",introductions:"introductions",viewings:"viewings",negotiation:"deals",contract:"contracts"} as Record<string,string>)[stage] || "summary");
  }, [selected?.id, selected?.stage]);



  const nextAction = selected ? stepGuidance(selected, role, currentUserId) : null;
  const needSummary = selected?.preferences?.length
    ? selected.preferences.map((item) => budgetLabel(item, dealTypes.find((type) => String(type.id) === String(item.deal_type))?.published_version?.behavior_snapshot?.financial_mapping)).join(" · ")
    : "نیاز ثبت نشده است";

  return (
    <Shell
      title={selectedId ? (selected ? `درخواست ${selected.code}` : "جزئیات درخواست") : "درخواست‌های متقاضی"}
      subtitle={selectedId ? (selected?.personal_name || selected?.contact_name) : "نیاز و بودجه برای هر نوع معامله جداست؛ تطبیق فقط پیشنهاد می‌دهد و معرفی با اقدام صریح ثبت می‌شود."}
      error={error || filterLoad.error ? "دریافت اطلاعات درخواست‌ها انجام نشد؛ دوباره تلاش کنید." : undefined}
      loading={loading && !Object.keys(data).length}
      onReload={() => { void reload(); void filterLoad.reload(); }}
    >
      {referenceLoad.loading ? <p role="status">در حال دریافت گزینه‌های نیاز و بودجه…</p> : referenceLoad.error ? <div role="alert" className="mb-3 rounded-xl border p-3"><p>گزینه‌های نیاز و بودجه دریافت نشد؛ دوباره تلاش کنید.</p><Btn color="light" onClick={referenceLoad.reload}>تلاش دوباره دریافت گزینه‌ها</Btn></div> : null}
      {selectedId && selected ? <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <PersonalCaseNameButton kind="inquiries" id={selected.id} name={selected.personal_name} code={selected.code} csrfToken={csrfToken} onChanged={reload}/>
          <Btn onClick={() => navigate("crm-inquiry-register")}><Plus size="1rem" />ثبت جدید</Btn>
          <Btn color="light" onClick={()=>{setSelectedId(null);navigate("crm-inquiries");}}><FolderOpen size="1rem" />بازگشت به فهرست درخواست‌ها</Btn>
          <Btn color="light" onClick={() => chooseTab("history")}><History size="1rem" />سوابق</Btn>
        </div>
        <Btn color="light" onClick={() => navigate("crm-inquiry-register", selected.id)}>مشاهده مراحل درخواست</Btn>
      </div> : null}
      {!selectedId ? <>
      <section aria-label="جست‌وجو و فیلتر درخواست‌ها" className="mb-5 space-y-4 rounded-2xl border border-border bg-card p-4 md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 [&>div]:min-w-0 [&>div]:flex-1 [&>div]:basis-80">
        <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو بر اساس کد درخواست، متقاضی، تلفن یا مسئول…" flush />
        <Btn onClick={() => navigate("crm-inquiry-register")}><Plus size="1rem" /> ثبت درخواست متقاضی</Btn>
      </div>
      <div className="flex flex-wrap gap-2 border-y border-border py-4" role="group" aria-label="دسته‌بندی درخواست‌ها بر اساس مرحله">
        {[{key:"",label:"همه"}, ...INQUIRY_STEPS.filter(step => step.key !== "reception" || !workflowPolicy?.auto_accept_inquiries), {key:"closed",label:"بسته‌شده"}].map(item => <button key={item.key} type="button" aria-pressed={stageFilter === item.key} disabled={loading || Boolean(error)} onClick={()=>setStageFilter(item.key)} className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-wait ${stageFilter === item.key ? "border-primary bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-secondary"}`}>
          {item.label} ({loading ? "…" : error ? "—" : formatFaNumber(item.key ? stageCounts[item.key] || 0 : rows.length, "۰")})
        </button>)}
      </div>
      <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="min-w-0 space-y-1.5"><span className="block text-xs font-medium text-foreground">وضعیت</span>
        <UnifiedSelect aria-label="وضعیت" value={status} onChange={(event) => setStatus(event.target.value)} className={`${inputCls} h-12`}>
          <option value="">همهٔ وضعیت‌ها</option>
          {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </UnifiedSelect>
        </div>
        <div className="min-w-0 space-y-1.5"><span className="block text-xs font-medium text-foreground">نوع معامله</span>
        <UnifiedSelect aria-label="نوع معامله" value={dealType} onChange={(event) => setDealType(event.target.value)} className={`${inputCls} h-12`}>
          <option value="">همهٔ انواع معامله</option>
          {dealTypes.map((type) => <option key={type.id} value={type.id}>{type.inquiry_display_name || type.display_name || type.displayName || "عنوان نوع ثبت نشده"}</option>)}
        </UnifiedSelect>
        </div>
        {canFilterAssignee && uniqueMembers.length > 1 ? <div className="min-w-0 space-y-1.5"><span className="block text-xs font-medium text-foreground">مسئول</span>
        <UnifiedSelect aria-label="مسئول" value={effectiveAssignee} onChange={(event) => setAssignee(event.target.value)} className={`${inputCls} h-12`}>
          <option value="">همهٔ مسئولان</option>
          {uniqueMembers.map((member) => <option key={`${member.id}-${member.user}`} value={member.user}>{member.full_name || member.user_name}</option>)}
        </UnifiedSelect>
        </div> : null}
        {showRangeFilter ? <div className="min-w-0 space-y-1.5"><span className="block text-xs font-medium text-foreground">رنج</span>
        <UnifiedSelect aria-label="رنج" value={effectiveRange} onChange={(event) => setRange(event.target.value)} className={`${inputCls} h-12`}>
          <option value="">همهٔ رنج‌ها</option>
          {scopes.map((scope) => <option key={scope.id} value={scope.id}>{scope.name}</option>)}
        </UnifiedSelect>
        </div> : null}
        <div className="grid min-w-0 grid-cols-1 items-end gap-4 sm:col-span-2 sm:grid-cols-2 lg:col-span-4 lg:grid-cols-2">
        <JalaliDateInput label="از تاریخ" value={createdAfter} onChange={setCreatedAfter} className="h-12" />
        <JalaliDateInput label="تا تاریخ" value={createdBefore} onChange={setCreatedBefore} className="h-12" />
        </div>
      </div>
      </section>
      </> : null}
      
      <div className="space-y-4">
        {!selectedId ? <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {visibleRows.map((row) => (
            <Card
              key={row.id}
              className="flex flex-col justify-between space-y-3"
            >
              <div className="flex-1 space-y-1"><button type="button" className="w-full text-right" onClick={() => openInquiry(row.id)}>
                <CaseCardHeader code={row.code} title={row.personal_name ? `${row.personal_name} · ${row.contact_name}` : row.contact_name} badges={<Badge label={INQUIRY_STAGE_LABELS[row.stage] || row.stage_label || "نامشخص"} variant="teal" dot/>}/>
              </button>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">{row.has_range_routes ? <><span>مسئولیت‌ها بر اساس نیاز</span>{can("inquiry.view")?<RangeRoutesButton csrfToken={csrfToken} inquiryId={row.id} preferences={row.preferences} label="مشاهده" readOnly={!can("case.assign")} onChanged={reload}/>:null}</> : `مسئول: ${row.assigned_to_name || "نیازمند تعیین مسئول"}${row.sales_range_name ? ` · رنج: ${row.sales_range_name}` : ""}`}</div>
                <div className="mt-1 text-xs text-muted-foreground">نیاز: {row.preferences?.length ? row.preferences.map((item) => budgetLabel(item)).join(" · ") : "ثبت نشده"}</div>
                <div className="mt-1 text-xs text-muted-foreground">آخرین به‌روزرسانی: {row.updated_at ? new Date(row.updated_at).toLocaleString("fa-IR") : "نامشخص"}</div>
                <div className="mt-1 text-xs text-muted-foreground">اقدام بعدی: {stepGuidance(row, role, currentUserId).headline}</div>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5"><Badge label={row.status_display || STATUS_LABELS[row.status] || "وضعیت نامشخص"} variant={row.status === "ACTIVE" ? "success" : "muted"}/><div className="flex gap-1.5"><Btn color="light" onClick={()=>navigate("crm-inquiry-register",row.id)}>ویزارد</Btn><Btn onClick={()=>openInquiry(row.id)}>باز کردن درخواست</Btn></div></div>
            </Card>
          ))}
          {!visibleRows.length && !loading && !error ? <div className="col-span-full rounded-2xl border border-dashed border-border bg-card"><EmptyState icon={<ClipboardList size={24} aria-hidden="true" />} title={stageFilter ? "درخواستی در این مرحله یافت نشد" : "درخواستی یافت نشد"} description="مرحله یا فیلترها را تغییر دهید یا درخواست تازه‌ای ثبت کنید." /></div> : null}
        </div> : null}

        {selectedId ? <div className="grid items-start gap-4 lg:grid-cols-12"><Card className="min-w-0 space-y-3 lg:col-span-8">
          {selected ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge label={selected.status !== "ACTIVE" ? "مرحله عملیاتی: پایان پیگیری" : `مرحله: ${INQUIRY_STEPS.find(step => step.key === deriveInquiryStep(selected))?.label || selected.stage_label || "نامشخص"}`} variant="teal" dot />
                  <Badge label={selected.status_display || STATUS_LABELS[selected.status] || "وضعیت نامشخص"} variant={selected.status === "ACTIVE" ? "info" : "muted"} dot />
                </div>
                <span className="text-xs text-muted-foreground">نسخه: {formatFaNumber(selected.version, "۰")}</span>
              </div>
              <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                <div className="rounded-xl bg-secondary p-3">
                  <span className="block text-muted-foreground">متقاضی</span>
                  <strong className="mt-1 block break-words text-sm text-foreground">{selected.contact_name || "نامشخص"}</strong>
                  <div className="mt-2"><ContactDetailsButton key={selected.contact} contactId={selected.contact} csrfToken={csrfToken}/></div>
                  <span className="mt-0.5 block text-muted-foreground">تلفن: <bdi>{selected.contact_phone || "بر اساس دسترسی"}</bdi></span>
                </div>
                <section aria-label="مسئولیت پرونده" className="rounded-xl bg-secondary p-3">
                  <h3 className="text-xs text-muted-foreground">مسئولیت پرونده</h3>
                  {selected.has_range_routes ? <>
                    <strong className="mt-1 block text-sm text-foreground">مسئولیت‌ها بر اساس نیاز</strong>
                    {selected.due_at ? <span className="mt-1 block text-muted-foreground">مهلت کلی پرونده: {formatJalaliDateTime(selected.due_at).full}</span> : null}
                    {can("inquiry.view") ? <div className="mt-3"><RangeRoutesButton key={selected.id} label="مشاهده ارجاع‌ها" csrfToken={csrfToken} inquiryId={selected.id} preferences={selected.preferences} onChanged={reload}/></div> : null}
                  </> : <>
                    <strong className="mt-1 block break-words text-sm text-foreground">{selected.assigned_to_name || "نیازمند تعیین مسئول"}</strong>
                    {selected.sales_range_name ? <span className="mt-1 block text-muted-foreground">رنج: {selected.sales_range_name}</span> : null}
                    <span className="mt-1 block text-muted-foreground">{selected.due_at ? `مهلت پیگیری: ${formatJalaliDateTime(selected.due_at).full}` : "مهلت پیگیری تعیین نشده"}</span>
                  </>}
                </section>
              </div>
              {selected.next_step ? <NextStepPanel guidance={selected.next_step} navigate={navigate}/> : (<div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/5 p-3">
                <div className="min-w-0 flex-1"><h3 className="text-sm font-bold">الان چه کاری انجام بدهم؟ — {nextAction?.headline}</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{nextAction?.body}</p></div>
                {nextAction?.canAct ? <div className="shrink-0"><Btn onClick={() => navigate("crm-inquiry-register", selected.id)}>ورود به مرحله جاری درخواست</Btn></div> : null}
              </div>)}
              <Tabs value={tab} tabs={DETAIL_TABS} onChange={chooseTab} />
              {tab !== "matches" && relatedTabUrl && (relatedLoad.error || !(relatedTabUrl in relatedLoad.data)) ? (
                relatedLoad.error ? <div role="alert" className="space-y-2 rounded-xl border p-3 bg-card"><p>اطلاعات این بخش دریافت نشد؛ این خطا به معنی خالی‌بودن پرونده نیست.</p><Btn onClick={relatedLoad.reload}>تلاش دوباره دریافت این بخش</Btn></div> : <p role="status">در حال دریافت اطلاعات این بخش…</p>
              ) : <>

              {tab === "summary" ? (
                <div className="space-y-3">
                  <div className="grid gap-2 text-sm sm:grid-cols-2">
                    <div className="rounded-xl bg-secondary px-3 py-2">نیاز: {needSummary}</div>
                    <div className="rounded-xl bg-secondary px-3 py-2">آخرین فعالیت: {selected.updated_at ? new Date(selected.updated_at).toLocaleString("fa-IR") : "نامشخص"}</div>
                  </div>
                  {["CLOSED", "CANCELLED", "DUPLICATE"].includes(selected.status) ? (
                    <p className="rounded-xl bg-muted px-3 py-2 text-xs">دلیل بستن: {selected.description || "ثبت نشده"}</p>
                  ) : null}
                  {can("inquiry.manage") && selected.status === "ACTIVE" ? (
                    <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50/60 p-3 dark:border-amber-500/35 dark:bg-amber-500/12">
                      <Field label="وضعیت پایانی">
                        <UnifiedSelect value={closeStatus.status} onChange={(event) => setCloseStatus({ ...closeStatus, status: event.target.value })} className={inputCls}>
                          <option value="CLOSED">بستن درخواست</option>
                          <option value="CANCELLED">لغو درخواست</option>
                          <option value="DUPLICATE">تکراری</option>
                        </UnifiedSelect>
                      </Field>
                      <Field label="دلیل الزامی">
                        <input value={closeStatus.reason} onChange={(event) => setCloseStatus({ ...closeStatus, reason: event.target.value })} className={inputCls} />
                      </Field>
                      <Btn
                        color="light"
                        disabled={!closeStatus.reason.trim() || busy}
                        onClick={() => act(`/crm/api/inquiries/${selected.id}/change_status/`, { status: closeStatus.status, reason: closeStatus.reason.trim(), version: selected.version }, "وضعیت درخواست ثبت شد.")}
                      >
                        ثبت وضعیت
                      </Btn>
                    </div>
                  ) : null}
                  <CaseManagementActions
                    csrfToken={csrfToken}
                    subject={selected as unknown as Row}
                    subjectType="inquiry"
                    scopes={scopes}
                    candidates={(duplicateCandidatesRequested ? duplicateCandidatesLoad.data[duplicateCandidatesUrl] || [] : listLoad.data[inquiryQuery] || []) as Row[]}
                    duplicateCandidatesLoad={{ready:duplicateCandidatesReady,loading:duplicateCandidatesRequested && duplicateCandidatesLoad.loading,error:duplicateCandidatesLoad.error,request:()=>{if(can('inquiry.manage'))setDuplicateCandidatesRequested(true);},retry:duplicateCandidatesLoad.reload}}
                    enabled={can("inquiry.manage")}
                    onChanged={reload}
                  />
                </div>
              ) : null}
              {tab === "needs" ? (
                <div className="space-y-3">
                  {needsErrors.length ? <div ref={needsErrorRef} role="alert" tabIndex={-1} className="rounded-xl border border-destructive p-3 text-sm text-destructive"><p className="font-bold">نیاز و بودجه را اصلاح کنید</p><ul>{needsErrors.map(error=><li key={error}>{error}</li>)}</ul></div> : null}
                  {needsGrant && catalogsReady && !canEditNeeds ? <div role="status" className="rounded-xl border border-border p-3 text-sm">{registrationLoad.loading ? "در حال بررسی محدودهٔ ثبت…" : registrationLoad.error || !registrationReady ? "محدودهٔ ثبت دریافت نشد؛ دوباره تلاش کنید." : "رنج فعالی با نوع معامله و محلهٔ قابل ثبت برای شما تعریف نشده است."}{!registrationLoad.loading ? <Btn color="light" onClick={()=>void registrationLoad.reload()}>تلاش دوباره</Btn> : null}</div> : null}
                  {!canEditNeeds ? <div className="space-y-2">{!needsGrant ? <p className="text-sm">{selected.status !== "ACTIVE" ? "درخواست فعال نیست؛ نیاز و بودجه فقط قابل مشاهده است." : selected.lead_status === "PENDING" ? "درخواست در انتظار تأیید است؛ نیاز و بودجه فعلاً فقط قابل مشاهده است." : "ویرایش نیاز و بودجه برای شما در وضعیت فعلی مجاز نیست."}</p> : null}<InquiryNeedsSummary preferences={selected.preferences} dealTypes={dealTypes} districts={districts} propertyTypes={propertyTypes}/></div> : <fieldset disabled={busy}><NeedsEditor rows={needsRows} onChange={rows=>{setNeedsErrors([]);setNeedsRows(rows);}} dealTypes={dealTypes} districts={districts} propertyTypes={propertyTypes} coverage={registration}/></fieldset>}
                  {canEditNeeds ?
                  <Btn
                    disabled={busy || !canEditNeeds}
                    onClick={async () => {if(!canEditNeeds)return;const prepared=prepareNeedsRows(needsRows);setNeedsErrors(prepared.errors);if(!prepared.errors.length){const success=await act(`/crm/api/inquiries/${selected.id}/save_needs/`, { version: selected.version, preferences: prepared.payload }, "نیاز و بودجه ثبت شد.");if(success)chooseTab(success.routing_ready===true?"matches":"summary");}}}
                  >
                    ذخیرهٔ نیاز و بودجه
                  </Btn> : null}
                </div>
              ) : null}
              {tab === "matches" && !readyForMatches ? <div className="space-y-2"><p className="text-sm text-muted-foreground">نمایش پیشنهادها پس از تکمیل نیاز، ارجاع نیازها و تأیید درخواست فعال می‌شود.</p><Btn color="light" onClick={() => navigate("crm-inquiry-register", selected.id)}>مشاهده مرحله جاری درخواست</Btn></div> : null}
              {tab === "matches" && readyForMatches ? (
                <IntroductionFilePicker navigate={navigate} inquiryId={selected.id} preferences={selected.preferences} requestedNeeds={(selected.preferences || []).filter(preference=>preference.id!=null).map((preference,index)=>{const type=dealTypes.find(item=>Number(item.id)===Number(preference.deal_type));return {id:Number(preference.id),deal_type:Number(preference.deal_type),label:`نیاز ${(preference.need_number??index+1).toLocaleString('fa-IR')} · ${String(type?.inquiry_display_name || preference.deal_type_name || type?.display_name || type?.displayName || type?.name || 'نوع معامله')} · ${rangeLabel(preference.min_area,preference.max_area)}${preference.min_area!=null||preference.max_area!=null?' متر':''}`}})} csrfToken={csrfToken} matchesLoading={relatedLoad.loading || (!relatedLoad.error && !(relatedTabUrl in relatedLoad.data))} matchesError={relatedLoad.error} onReloadMatches={relatedLoad.reload}
                  onEditNeeds={needsGrant ? () => chooseTab("needs") : undefined}
                  matches={matches}
                  offerable={can("introduction.manage") && selected.can_create_introduction !== false}
                  blockedReason={!can("introduction.manage") ? "مجوز ثبت معرفی فایل برای حساب شما فعال نیست؛ از مدیر بخواهید دسترسی شما را بررسی کند." : selected.action_blocked_reasons?.can_create_introduction || undefined}
                  busy={busy}
                  onIntroduce={(match) => { setIntroTarget(match); setIntroOpen(true); }}
                  onFeedback={() => chooseTab("introductions")}
                />
              ) : null}
              {tab === "introductions" ? (
                <IntroductionNeedGroups inquiryId={selected.id} preferences={selected.preferences} rows={introductions} csrfToken={csrfToken}>{({rows:needIntroductions,filteredRows,filter})=><>
                  <IntroductionsComparison introductions={needIntroductions} csrfToken={csrfToken} navigate={navigate} onChanged={async message=>{toast({type: 'success', message: message});await Promise.all([reload(),relatedLoad.reload()]);setRelatedRevision(value=>value+1);}}/>
{filter}
<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
{filteredRows.map(
                  item => (
                    <PropertyFileActivityCard navigate={navigate} key={item.id} introductionState={item.introduction_state} availabilityMessage={item.availability_message} inquiryId={item.inquiry} file={item.property_file_card} title={item.property_file_title}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>{item.status_display || (item.status === "OPEN" ? "باز" : "بسته")}</span>
                        <Badge size="comfortable" label={item.customer_interest === "NOT_INTERESTED" ? "بدون علاقه" : item.customer_interest === "INTERESTED" ? "علاقه‌مند" : "بی‌پاسخ"} variant={item.customer_interest === "INTERESTED" ? "success" : item.customer_interest === "NOT_INTERESTED" ? "danger" : "muted"} />
                      </div>
                      <IntroductionAdvisors introduction={item}/>
                      {viewings.filter(viewing => String(viewing.introduction) === String(item.id) && showIntroductionViewing(item,viewing)).map(viewing => <ViewingSummary key={viewing.id} viewing={viewing}/>)}
                      <IntroductionActions introduction={item} csrfToken={csrfToken} currentUserId={currentUserId} hasViewing={viewings.some(viewing => viewing.result !== "CANCELLED" && needIntroductions.some(intro => String(intro.id) === String(viewing.introduction) && String(intro.property_file) === String(item.property_file)))} onChanged={async (success, action) => { toast({type: 'success', message: success}); await Promise.all([reload(), relatedLoad.reload()]); setRelatedRevision(value => value + 1); if (action === "viewing") chooseTab("viewings"); }} />
                    </PropertyFileActivityCard>
                  ))}
</div>
                  {!needIntroductions.length ? <div className="space-y-2"><p>هنوز فایلی به متقاضی معرفی نشده است؛ پیشنهادها را بررسی کنید.</p><Btn color="light" onClick={() => chooseTab("matches")}>بررسی فایل‌های پیشنهادی</Btn></div> : null}
                </>}</IntroductionNeedGroups>
              ) : null}
              {tab === "viewings" ? (
                <div className="space-y-2">
                  <ViewingPrintSheet key={selected.id} viewings={viewings} title={`${selected.code} · ${selected.contact_name}`}/>
                  <IntroductionStatusFilter {...viewingFilter} kind="viewing"/>
<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {viewingFilter.rows.map((item) => (
                    <PropertyFileActivityCard navigate={navigate} key={item.id} introductionState={item.introduction_state} availabilityMessage={item.availability_message} inquiryId={item.inquiry} file={item.property_file_card} title={item.property_file_title}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>{formatJalaliDateTime(item.scheduled_at).full}</span>
                        <Badge size="comfortable" {...viewingStatus(item)} />
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">مسئول: {item.assigned_to_name || "—"} · نتیجه: {item.result_display || "در انتظار نتیجه"}</p>
                      <ViewingActions viewing={item} csrfToken={csrfToken} onNegotiation={()=>chooseTab("deals")} existingDeal={deals.some(deal=>String(deal.viewing)===String(item.id))} onChanged={async()=>{await Promise.all([reload(),relatedLoad.reload()]);}}/>
                    </PropertyFileActivityCard>
                  ))}
</div>
                  {!viewings.length ? <p className="text-sm text-muted-foreground">بازدیدی ثبت نشده است؛ پس از معرفی فایل، زمان بازدید را در مسیر مرحله‌ای ثبت کنید.</p> : null}
                  <Btn color="light" onClick={() => navigate("crm-inquiry-register", selected.id)}>ادامه برای ثبت بازدید</Btn>
                  <Btn color="light" onClick={() => navigate("crm-viewings")}>تقویم بازدیدها</Btn>
                </div>
              ) : null}
              {tab === "followups" ? (
                <div className="space-y-3">
                  {!followUps.length ? <p className="text-sm text-muted-foreground">پیگیری ثبت نشده است؛ برای هماهنگی با متقاضی، فرم زیر را پر کنید.</p> : null}
                  {followUps.map((item) => (
                    <div key={item.id} className="rounded-xl border p-3 text-sm bg-card">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>{item.title} · {new Date(item.date).toLocaleString("fa-IR")}</span>
                        {statusBadge(item.status)}
                      </div>
                      <FollowUpResolution record={item} />
                      {item.status === "scheduled" && !item.is_archived && !item.managedByWorkflow ? (
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          <input value={followResult[item.id]?.outcome || ""} onChange={(event) => setFollowResult({ ...followResult, [item.id]: { ...followResult[item.id], outcome: event.target.value } })} placeholder="نتیجهٔ پیگیری" className={inputCls} />
                          <input value={followResult[item.id]?.next_action || ""} onChange={(event) => setFollowResult({ ...followResult, [item.id]: { ...followResult[item.id], next_action: event.target.value } })} placeholder="اقدام بعدی (اختیاری)" className={inputCls} />
                          {/* A date + clock pair owns a whole row: in a half-width track it used to
                              spill over the next field. */}
                          <div className="sm:col-span-2">
                            <JalaliDateTimeInput name={`next_${item.id}`} label="زمان اقدام بعدی" value={followResult[item.id]?.next_action_at || ""} onChange={(value) => setFollowResult({ ...followResult, [item.id]: { ...followResult[item.id], next_action_at: value } })} />
                          </div>
                          <div className="flex justify-end sm:col-span-2">
                            <Btn color="light" disabled={!followResult[item.id]?.outcome} onClick={() => act(`/followups/api/followups/${item.id}/complete/`, followResult[item.id] || {}, "پیگیری تکمیل شد.")}>ثبت نتیجه</Btn>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ))}
                  <div className="grid gap-x-4 gap-y-5 rounded-xl border p-3 sm:grid-cols-2 bg-card">
                    <Field label="موضوع پیگیری"><input value={followForm.title} onChange={(event) => setFollowForm({ ...followForm, title: event.target.value })} className={inputCls} /></Field>
                    <Field label="نوع">
                      <UnifiedSelect value={followForm.type} onChange={(event) => setFollowForm({ ...followForm, type: event.target.value })} className={inputCls}>
                        <option value="Call">تماس</option>
                        <option value="Meeting">جلسه</option>
                        <option value="Email">ایمیل</option>
                        <option value="Site Visit">بازدید</option>
                      </UnifiedSelect>
                    </Field>
                    {/* «زمان پیگیری» is a date + clock pair, so it takes a full row instead of a
                        half track where the two controls overlapped each other. */}
                    <div className="sm:col-span-2">
                      <JalaliDateTimeInput name="follow_date" label="زمان پیگیری" value={followForm.date} onChange={(value) => setFollowForm((current) => ({ ...current, date: value }))} required />
                    </div>
                    <div className="sm:col-span-2">
                      <Field label="یادداشت"><input value={followForm.notes} onChange={(event) => setFollowForm({ ...followForm, notes: event.target.value })} className={inputCls} /></Field>
                    </div>
                    <div className="sm:col-span-2">
                      <Btn
                        disabled={!followForm.title.trim() || !followForm.date || busy}
                        onClick={() => act("/followups/api/followups/", { title: followForm.title, type: followForm.type, contact: selected.contact_name, date: followForm.date, consultantId: currentUserId ? Number(currentUserId) : null, inquiryId: selected.id, notes: followForm.notes }, "پیگیری ثبت شد.")}
                      >
                        ثبت پیگیری
                      </Btn>
                    </div>
                  </div>
                </div>
              ) : null}
              {tab === "deals" ? (
                <div className="space-y-2">
                  {deals.map((item) => (
                    <div key={item.id} className="rounded-xl border p-3 text-sm bg-card">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>{item.property_file_title} · {item.stage_label || "مرحله نامشخص"}</span>
                        <Btn color="light" onClick={() => navigate("crm-deals", item.id)}>صفحهٔ مذاکره</Btn>
                      </div>
                      <DealMeetingActions deal={item} csrfToken={csrfToken} onChanged={async()=>{await Promise.all([reload(),relatedLoad.reload()]);}}>
                      {item.result_only && ["NEGOTIATION","AGREED"].includes(item.stage)?<Btn color="light" disabled={selected.status !== "ACTIVE" || !can("deal.manage")} onClick={()=>setResultDealId(item.id)}>ثبت نتیجه</Btn>:null}
                      </DealMeetingActions>
                      {!item.result_only && item.stage === "NEGOTIATION" ? (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <Btn color="light" disabled={busy || selected.status !== "ACTIVE" || !can("deal.manage")} onClick={() => act(`/crm/api/deals/${item.id}/succeed/`, { version: item.version, result_only: false }, "توافق ثبت شد؛ پرونده برای تنظیم قرارداد آماده است.")}>ثبت توافق و آماده‌سازی قرارداد</Btn>
                          <Btn color="light" disabled={selected.status !== "ACTIVE" || !can("deal.manage")} onClick={()=>setResultDealId(item.id)}>عدم توافق</Btn>
                        </div>
                      ) : null}
                      {item.result_only && item.result_notes?<p className="mt-2 whitespace-pre-wrap text-sm">نتیجه قرار: {item.stage==="FINALIZED"?"موفق":"ناموفق"} · {item.result_notes}</p>:null}
                    {!item.result_only && item.stage === "AGREED" ? <div className="mt-3 space-y-2"><p>توافق ثبت شده است؛ مرحله بعد تنظیم قرارداد توسط مسئول مجاز است.</p>{can("contract.manage") ? <Btn color="light" onClick={()=>navigate("crm-contracts")}>رفتن به قراردادها</Btn> : <p>برای تنظیم قرارداد با مدیر هماهنگ کنید.</p>}</div> : null}
                    </div>
                  ))}
                  {!deals.length ? <div className="space-y-2"><p>مذاکره‌ای ثبت نشده است؛ پس از ثبت نتیجه بازدید، مسیر درخواست را ادامه دهید.</p><Btn color="light" onClick={() => navigate("crm-inquiry-register", selected.id)}>ادامه مسیر درخواست</Btn></div> : null}
                </div>
              ) : null}
              {tab === "contracts" && !can("contract.view") ? <p className="text-sm text-muted-foreground">مشاهده قراردادها برای حساب شما مجاز نیست؛ سایر اطلاعات درخواست در دسترس است.</p> : null}
              {tab === "contracts" && can("contract.view") ? (
                <div className="space-y-2">
                  {contracts.map((item) => (
                    <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm bg-card">
                      <span>{item.contract_number} · {item.status_display || "وضعیت نامشخص"}</span>
                      <Btn color="light" onClick={() => navigate("crm-contracts", item.id)}>صفحهٔ قرارداد</Btn>
                    </div>
                  ))}
                  {!contracts.length ? <div className="space-y-2"><p>قراردادی ثبت نشده است؛ پس از توافق مذاکره، مسئول مجاز قرارداد را تنظیم می‌کند.</p><Btn color="light" onClick={() => navigate("crm-inquiry-register", selected.id)}>مشاهده مرحله جاری درخواست</Btn></div> : null}
                </div>
              ) : null}
              {tab === "history" ? <p className="text-sm text-muted-foreground">رویدادها، کارها و پیگیری‌های این درخواست در ستون کناری نمایش داده می‌شوند.</p> : null}
              </>}
            </>
          ) : (
            <div className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted-foreground">
              <ClipboardList size="1.75rem" />
              <p>{selectedId ? (loading ? "در حال دریافت درخواست…" : error ? "دریافت درخواست ناموفق بود؛ تلاش دوباره را بزنید." : "درخواست انتخاب‌شده در دسترس نیست؛ از فهرست انتخاب کنید.") : "یک درخواست را از فهرست انتخاب کنید."}</p>
              <p className="text-xs">آمار این فهرست: {formatFaNumber(rows.length)} درخواست · بیشترین مبلغ نیاز: {formatFaMoney(rows[0]?.preferences?.[0]?.max_amount)}</p>
            </div>
          )}
        </Card>{selected?<aside aria-label="ستون کارها و پیگیری‌های درخواست" className="min-w-0 space-y-4 lg:col-span-4"><div className="lg:sticky lg:top-4"><CaseActivityPanel key={selected.id} csrfToken={csrfToken} subject={selected as unknown as Row} subjectType="inquiry"/></div></aside>:null}</div> : null}
      </div>
      <InquiryDealResult deal={resultDealId ? deals.find(item=>item.id===resultDealId)||null:null} csrfToken={csrfToken} onClose={()=>setResultDealId(null)} onRefresh={relatedLoad.reload} onChanged={async()=>{await Promise.all([reload(),relatedLoad.reload()]);toast({type: 'success', message: "نتیجه مذاکره ثبت شد."});}}/>
      <IntroductionModal
        open={introOpen}
        match={introTarget}
        busy={busy}
        onClose={() => { setIntroOpen(false); setIntroTarget(null); }}
        onConfirm={() => {
          if (!introTarget || !selected) return;
          void act(`/crm/api/inquiries/${selected.id}/introduce/`, { listing_id: introTarget.property_file_id, ...(introTarget.preference!=null?{preference:introTarget.preference}:{}) }, "فایل معرفی شد.").then(success => {
            if (!success) return;
            setIntroOpen(false); setIntroTarget(null);  chooseTab("introductions");
          });
        }}
      />
      {routingDialog}
    </Shell>
  );
}

