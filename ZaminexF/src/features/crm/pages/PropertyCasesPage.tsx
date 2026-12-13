import {ClosePropertyCaseAction} from "../components/ClosePropertyCaseAction";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import {CaseReferralsModal} from "../components/CaseReferralsModal";
import {NextStepPanel} from "../components/NextStepPanel";
import { AccessibleModal } from "../components/AccessibleModal";
import { replaceAppHistory } from "../../../shared/lib/appNavigationGuard";
import { AssignmentDeadlineForm } from "../components/AssignmentDeadlineForm";
import { useWorkflowPolicy } from "../lib/workflowPolicy";
import { useErrorState } from "../../../shared/lib/useErrorState";
import {PersonalCaseNameButton} from "../components/PersonalCaseNameButton";
import {ContactDetailsButton} from "../components/ContactDetailsButton";
import { formatJalaliDateTime } from "../../../shared/lib/jdate";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ClipboardList,
  UserCheck,
  House,
  CheckCircle2,
  ArrowLeft,
  Clock,
  FolderOpen,
  History,
  LayoutGrid,
  List,
  Plus,
} from "lucide-react";
import { AppraisalDeadline } from "../components/AppraisalDeadline";
import { PropertyDetailModal } from "../../properties/components/PropertyDetailModal";
import { Badge } from "../../../shared/components/ui/Badge";
import { ConsultantCombobox } from "../../../shared/components/ui/ConsultantCombobox";
import { JalaliDateTimeInput } from "../../../shared/components/ui/JalaliDateTimeInput";
import { EmptyState } from "../../../shared/components/ui/EmptyState";
import { usePermissions, type Role } from "../../../shared/lib/permissions";
import { CaseActivityPanel, CaseHistoryModal, CaseManagementActions } from "../components/CasePanels";
import { Btn, Card, CaseCardHeader, Field, SearchBar, Shell, inputCls } from "../components/CrmUIKit";
import { post } from "../lib/crmApi";
import { buildAssignableStaffOptions, type AssignableStaffRow } from "../lib/staffDomain";
import { useLoad } from "../lib/useCrmLoad";
import {
  STAGE_LABELS_FA,
  WIZARD_STEPS,
  deriveWizardStage,
  clearLastVisitedCase,
  computeStallInfo,
  emitSupplyCountersRefresh,
  formatFaInt,
  normalizePersianSearch,
  readLastVisitedCase,
  saveLastVisitedCase,
  stageGuidanceForRole,
  supplyStatusBadgeMeta,
  type PropertyCaseRecord,
  type SupplyStage,
} from "../lib/supplyDomain";
import type { CrmPageProps, Row } from "../types";

const STAGE_ORDER: readonly SupplyStage[] = [
  "reception",
  "assignment",
  "appraisal",
  "completed",
  "closed",
];

function readQueryState() {
  if (typeof window === "undefined") {
    return { stage: "", search: "", view: "cards" as "cards" | "table" };
  }
  const params = new URLSearchParams(window.location.search);
  return {
    stage: params.get("stage") || "",
    search: params.get("search") || "",
    view: params.get("view") === "table" ? ("table" as const) : ("cards" as const),
  };
}

function writeQueryState(next: { stage: string; search: string; view: "cards" | "table" }) {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams(window.location.search);
  if (next.stage) params.set("stage", next.stage);
  else params.delete("stage");
  if (next.search.trim()) params.set("search", next.search.trim());
  else params.delete("search");
  if (next.view === "table") params.set("view", "table");
  else params.delete("view");
  const suffix = params.toString();
  replaceAppHistory({}, `${window.location.pathname}${suffix ? `?${suffix}` : ""}`);
}

export function PropertyCasesPage({ csrfToken, role, currentUserId, recordId, navigate, embedded }: CrmPageProps) {
  const workflowPolicy = useWorkflowPolicy();
  const { can, permissions } = usePermissions();
  const typedRole = (role || "consultant") as Role;
  const isManager = ["admin", "general_manager", "internal_manager", "range_manager"].includes(typedRole) || (permissions !== null && (can("case.reopen") || can("case.assign_owner") || can("case.assign_appraiser")));
  const userKey = `${typedRole}:${currentUserId || "self"}`;

  const initialQuery = useMemo(() => readQueryState(), []);
  const [stageFilter, setStageFilter] = useState<string>(initialQuery.stage);
  const [search, setSearch] = useState<string>(initialQuery.search);
  const [viewMode, setViewMode] = useState<"cards" | "table">(initialQuery.view);
  const [lastVisited, setLastVisited] = useState(() => readLastVisitedCase(userKey));
  const [propertyPreviewOpen, setPropertyPreviewOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [actionMessage, setActionMessage] = useState("");
  const actionInFlight=useRef(false);
  const [actionBusy,setActionBusy]=useState(false);
  const [actionError, setActionError] = useErrorState("");

  const [caseOwnerId,setCaseOwnerId]=useState("");
  const [ownerRangeId,setOwnerRangeId]=useState("");
  const responsibilityDefaults=useRef("");
  const [ownerReason,setOwnerReason]=useState("");
  const [dueAt, setDueAt] = useState("");
  const [managerTitle, setManagerTitle] = useState("");
  const [reopenReason, setReopenReason] = useState("");
  const [reopenOpen,setReopenOpen]=useState(false);
  const [editResponsibility,setEditResponsibility]=useState<"owner" | "assignment" | null>(null);

  const detailUrl = recordId ? `/crm/api/property-cases/${recordId}/` : "";
  const listUrl = `/crm/api/property-cases/${stageFilter ? `?stage=${encodeURIComponent(stageFilter)}` : ""}`;
  const urls = recordId
    ? [
        detailUrl,
        "/crm/api/property-cases/",
        "/crm/api/scopes/form-options/",
      ]
    : [listUrl];

  const { data, error, loading, reload } = useLoad(urls, csrfToken, [recordId, stageFilter, isManager]);

  const activeCase = recordId ? ((data[detailUrl] || null) as PropertyCaseRecord | null) : null;
  const ownerOptionsUrl = `/crm/api/property-cases/${recordId}/owner-options/`;
  const ownerOptions = useLoad(editResponsibility === "owner" && activeCase?.can_change_owner ? [ownerOptionsUrl] : [], csrfToken, [activeCase?.version]);
  const ownerOptionsError = ownerOptions.error || (ownerOptions.forbiddenUrls.length ? "اجازه دریافت فهرست کارشناسان را ندارید؛ مجوزهای حساب را تازه‌سازی کنید." : "");
  const ownerRanges = (Array.isArray(ownerOptions.data[ownerOptionsUrl]) ? ownerOptions.data[ownerOptionsUrl] : []) as {id:number|null; name:string; staff:AssignableStaffRow[]}[];
  const ownerStaff = buildAssignableStaffOptions(ownerRanges.find(item=>String(item.id ?? "__none__")===ownerRangeId)?.staff, currentUserId);
  useEffect(()=>{
    if (editResponsibility === "owner" && !ownerOptions.loading && !ownerOptionsError && ownerRanges.length === 1 && String(ownerRanges[0].id ?? "__none__") !== ownerRangeId) {
      setOwnerRangeId(String(ownerRanges[0].id ?? "__none__"));setCaseOwnerId("");
    }
  }, [editResponsibility, ownerOptions.loading, ownerOptionsError, ownerRanges, ownerRangeId]);
  function openOwnerChange() {
    if (!activeCase?.can_change_owner) return;
    setActionError("");setOwnerReason("");setDueAt(activeCase.due_at || "");
    setOwnerRangeId(String(activeCase.sales_range || activeCase.scope || "__none__"));
    setCaseOwnerId(String(activeCase.assigned_to || activeCase.case_owner || ""));
    setEditResponsibility("owner");
  }
  const isAssignee = currentUserId != null && activeCase?.assigned_to != null && String(activeCase.assigned_to) === String(currentUserId);
  const listItems = ((recordId ? data["/crm/api/property-cases/"] : data[listUrl]) || []) as PropertyCaseRecord[];
  const scopes = (data["/crm/api/scopes/form-options/"] || []) as Row[];
  const staffUrl = `/crm/api/property-cases/${recordId}/assignable-staff/`;
  const staffLoad = useLoad(activeCase && (activeCase.can_reopen || activeCase.can_change_owner || activeCase.can_change_appraiser || (permissions !== null && can("case.assign"))) ? [staffUrl] : [], csrfToken, [activeCase?.version]);
  const assignableStaff = buildAssignableStaffOptions(
    staffLoad.data[staffUrl] as AssignableStaffRow[] | undefined,
    currentUserId,
  );
  useEffect(() => {
    if (!activeCase) return;
    const identity = `${recordId}:${activeCase.id}:${activeCase.assigned_to}:${activeCase.case_owner}`;
    if (responsibilityDefaults.current === identity) return;
    responsibilityDefaults.current = identity;
    setCaseOwnerId(activeCase?.assigned_to == null ? (activeCase?.case_owner == null ? "" : String(activeCase.case_owner)) : String(activeCase.assigned_to));
  }, [recordId, activeCase?.id, activeCase?.assigned_to, activeCase?.case_owner]);

  useEffect(() => {
    if (!recordId) {
      setLastVisited(readLastVisitedCase(userKey));
      writeQueryState({ stage: stageFilter, search, view: viewMode });
    }
  }, [recordId, stageFilter, search, viewMode, userKey]);

  useEffect(() => {
    if (!activeCase) return;
    setManagerTitle(activeCase.property_title || "");
    saveLastVisitedCase(userKey, {
      id: activeCase.id,
      code: activeCase.code,
      title: activeCase.property_title || activeCase.contact_name || activeCase.code,
      stageLabel: STAGE_LABELS_FA[activeCase.stage] || "وضعیت نامشخص",
    });
  }, [activeCase, userKey]);

  const filteredItems = useMemo(() => {
    const q = normalizePersianSearch(search);
    if (!q) return listItems;
    return listItems.filter((item) =>
      normalizePersianSearch(
        `${item.code} ${item.property_title || ""} ${item.description || ""} ${item.contact_name || ""} ${item.assigned_to_name || ""} ${item.scope_name || ""}`,
      ).includes(q),
    );
  }, [listItems, search]);

  const stageCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const st of STAGE_ORDER) counts[st] = 0;
    for (const item of listItems) {
      counts[item.stage] = (counts[item.stage] || 0) + 1;
    }
    return counts;
  }, [listItems]);

  async function runAction(url: string, body: Row, okText: string) {
    if(actionInFlight.current)return;
    actionInFlight.current=true;setActionBusy(true);
    setActionError("");
    setActionMessage("");
    try {
      await post(csrfToken, url, body);
      setActionMessage(okText);
      setEditResponsibility(null);
      emitSupplyCountersRefresh();
      reload();
      return true;
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "اجرای عملیات ناموفق بود.");
      return false;
    } finally {actionInFlight.current=false;setActionBusy(false);}
  }

  if (typedRole === "finance") {
    return (
      <Shell title="پرونده‌های ثبت ملک" subtitle="مدیریت جریان تأمین ملک" embedded={embedded}>
        <Card className="py-10 text-center">
          <p className="text-sm font-semibold text-foreground">عدم دسترسی به پرونده‌های عملیاتی تأمین ملک</p>
          <p className="mt-1 text-xs text-muted-foreground">نقش مالی فقط به بخش کمیسیون، وجوه و گزارش‌های مالی دسترسی دارد.</p>
        </Card>
      </Shell>
    );
  }

  if (recordId) {
    if (loading) {
      return (
        <Shell title="جزئیات پروندهٔ تأمین ملک" loading embedded={embedded}>
          <div />
        </Shell>
      );
    }
    if (error || !activeCase) {
      return (
        <Shell title="جزئیات پروندهٔ تأمین ملک" error={error || "پروندهٔ مورد نظر یافت نشد یا در محدودهٔ دسترسی شما نیست."} onReload={reload} embedded={embedded}>
          <Btn type="button" color="light" onClick={() => navigate("crm-property-cases")}>
            بازگشت به فهرست پرونده‌ها
          </Btn>
        </Shell>
      );
    }

    const stall = computeStallInfo(activeCase);
    const guidance = stageGuidanceForRole(activeCase, typedRole, currentUserId);
    const overviewSupplyAction = (activeCase.resulting_property && permissions !== null && can("case.view") && can("listing.view") ? <section aria-label="اقدام‌های عرضه در نمای کلی">
                <CaseReferralsModal key={`overview-supplies-${activeCase.id}`} caseId={Number(activeCase.id)} caseInfo={activeCase} closed={activeCase.status !== "ACTIVE"} caseStatus={activeCase.status} autoOpen={false} role={typedRole} currentUserId={currentUserId} csrfToken={csrfToken} onChanged={reload} navigate={navigate}/>
              </section> : null);
    const entryStep = WIZARD_STEPS.find(step => step.key === deriveWizardStage(activeCase));
    const showStageActions = (activeCase.status === "COMPLETED" && activeCase.resulting_property && activeCase.can_edit_title === true && can("property.edit")) || (activeCase.stage === "reception" && (isManager || can("case.accept_lead"))) || (activeCase.status === "ACTIVE" && activeCase.stage === "assignment" && (isManager || can("case.assign"))) || (isManager && activeCase.status === "ACTIVE" && activeCase.stage !== "appraisal") || (activeCase.stage === "review" && isAssignee) || (isManager && activeCase.status !== "COMPLETED" && activeCase.stage !== "appraisal");
    const caseBadge = supplyStatusBadgeMeta("case", activeCase.status);
    const propReviewBadge = supplyStatusBadgeMeta("property_review", activeCase.property_review_status);
    return (
      <Shell
        title={`پرونده ${activeCase.code}${activeCase.status !== "ACTIVE" ? " (بسته‌شده)" : ""}`}
        subtitle={activeCase.personal_name || activeCase.property_title || activeCase.description || activeCase.contact_name}
        onReload={reload}
        embedded={embedded}
      >
        <div className="mb-4 min-w-0 rounded-xl border border-border bg-card p-3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div role="group" aria-label="مسیرهای پرونده" className="flex flex-wrap items-center gap-2 [&>button]:min-h-10">
            <Btn type="button" color="light" onClick={() => navigate("crm-property-register")}>
              <span className="inline-flex items-center gap-1.5">
                <Plus size="1rem" />
                ثبت جدید
              </span>
            </Btn>
            <Btn type="button" color="light" onClick={() => navigate("crm-property-cases")}>
              <span className="inline-flex items-center gap-1.5">
                <FolderOpen size="1rem" />
                پرونده‌ها
              </span>
            </Btn>
            <Btn type="button" color="light" onClick={() => setHistoryOpen(true)}>
              <span className="inline-flex items-center gap-1.5">
                <History size="1rem" />
                سوابق
              </span>
            </Btn>
          </div>
            <div className="[&>button]:min-h-10"><PersonalCaseNameButton kind="property-cases" id={activeCase.id} name={activeCase.personal_name} code={activeCase.code} csrfToken={csrfToken} onChanged={reload}/></div>
          </div>
          <div role="group" aria-label="اقدامات پرونده" className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] items-start gap-2 pt-3 [&>button]:min-h-10 [&>button]:w-full">
            <Btn type="button" color="light" onClick={() => navigate("crm-property-register", activeCase.id)}>
              مشاهده مراحل ثبت ملک
            </Btn>
            <CaseReferralsModal key={`${activeCase.id}:${activeCase.status}`} caseId={Number(activeCase.id)} caseInfo={activeCase} closed={activeCase.status !== "ACTIVE"} caseStatus={activeCase.status} role={typedRole} currentUserId={currentUserId} csrfToken={csrfToken} onChanged={reload} navigate={navigate}/>
            {activeCase.can_change_owner && activeCase.status === "ACTIVE" ? <Btn color="light" onClick={openOwnerChange}>ارجاع به مسئول دیگر</Btn> : null}
            <ClosePropertyCaseAction record={activeCase} csrfToken={csrfToken} onChanged={reload}/>
            <AssignmentDeadlineForm key={`deadline-${activeCase.id}`} csrfToken={csrfToken} subject={activeCase as unknown as Row} resource="property-cases" inline enabled={isManager && activeCase.status === "ACTIVE"} onChanged={reload} />
            {activeCase.can_reopen ? <Btn color="light" onClick={()=>{setActionError("");setDueAt("");setReopenOpen(true);}}>بازگشایی پرونده</Btn> : null}
            {activeCase.resulting_property && (activeCase.status !== "COMPLETED" || activeCase.can_view_property) ? (
              <Btn type="button" color="light" onClick={() => setPropertyPreviewOpen(true)}>
                جزئیات ملک ({activeCase.resulting_property_code || formatFaInt(activeCase.resulting_property)})
              </Btn>
            ) : null}
          </div>
        </div>

        <nav aria-label="مراحل پرونده تأمین" className="mb-4 grid w-full grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-2">
          {WIZARD_STEPS.filter(step=>step.key !== "reception" || !activeCase.lead_auto_accepted).map(step=>{
            const current = deriveWizardStage(activeCase);
            const selected = step.key === current;
            const completed = WIZARD_STEPS.findIndex(item=>item.key === current) > step.index;
            const Icon = step.key === "lead" ? ClipboardList : step.key === "reception" ? UserCheck : step.key === "appraisal" ? House : CheckCircle2;
            return <div key={step.key} aria-current={selected ? "step" : undefined} className={`flex items-center gap-2 rounded-xl border p-3 text-xs ${selected ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground"}`}><Icon size="1.125rem" aria-hidden="true"/><span className="font-bold">{step.label}</span>{completed ? <CheckCircle2 size="1rem" className="ms-auto text-emerald-600 dark:text-emerald-400" aria-label="انجام‌شده"/> : null}</div>;
          })}
        </nav>

        {propertyPreviewOpen && activeCase.resulting_property && (activeCase.status !== "COMPLETED" || activeCase.can_view_property) ? <PropertyDetailModal
          key={String(activeCase.resulting_property)} propertyId={activeCase.resulting_property}
          csrfToken={csrfToken} role={typedRole} currentUserId={currentUserId}
          onClose={() => setPropertyPreviewOpen(false)} navigate={navigate}
        /> : null}

        {actionMessage ? (
          <div role="status" className="mb-4 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-foreground">
            {actionMessage}
          </div>
        ) : null}
        {actionError && !reopenOpen && !editResponsibility ? (
          <div role="alert" className="mb-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {actionError}
          </div>
        ) : null}

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge label={`مرحله: ${STAGE_LABELS_FA[activeCase.stage]}`} variant="teal" dot />
                  <Badge label={caseBadge.label} variant={caseBadge.variant} dot />
                  {activeCase.resulting_property ? (
                    <Badge label={`وضعیت ملک: ${propReviewBadge.label}`} variant={propReviewBadge.variant} dot />
                  ) : null}
                  {stall.isStalled ? <Badge label="راکد" variant="danger" /> : null}
                </div>
                <span className="text-xs text-muted-foreground">اطلاعات پرونده تأمین ملک</span>
              </div>

              {activeCase.resulting_property && activeCase.property_review_status !== "APPROVED" ? (
                <p className="text-sm text-muted-foreground" role="status">
                  {activeCase.property_review_status === "CHANGES_REQUIRED"
                    ? (activeCase.property_review_reason || "دلیل اصلاح ثبت نشده است؛ از مسئول بررسی پرونده پیگیری کنید.")
                    : activeCase.property_review_status === "PENDING"
                      ? "اطلاعات ملک ثبت شده و در انتظار بررسی است."
                      : activeCase.property_review_status === "NOT_SUBMITTED"
                        ? "برای تأیید ملک، کارشناسی باید تکمیل و نهایی شود."
                        : "وضعیت بررسی ملک دریافت نشده است؛ صفحه را تازه کنید."}
                </p>
              ) : null}

              <div className="grid gap-3 text-xs sm:grid-cols-2">
                <div className="rounded-xl bg-secondary p-3">
                  <span className="block text-muted-foreground">شخص مرتبط</span>
                  <strong className="mt-1 block text-sm text-foreground">{activeCase.contact_name || "نامشخص"}</strong>
                  <div className="mt-2"><ContactDetailsButton key={activeCase.contact} contactId={activeCase.contact} csrfToken={csrfToken}/></div>
                  {(activeCase.contact_phones?.length || activeCase.contact_phone) ? (
                    <span dir="ltr" className="mt-0.5 block text-start font-mono text-muted-foreground">
                      {activeCase.contact_phones?.length ? activeCase.contact_phones.join(" · ") : activeCase.contact_phone}
                    </span>
                  ) : null}
                </div>
                <div className="rounded-xl bg-secondary p-3">
                  <span className="block text-muted-foreground">رنج</span>
                  <strong className="mt-1 block text-sm text-foreground">
                    {activeCase.scope_name || activeCase.sales_range_name || "نامشخص"}
                  </strong>
                  {activeCase.can_change_owner && activeCase.status === "ACTIVE" ? <div className="mt-2"><Btn color="light" onClick={openOwnerChange}>ارجاع به مسئول دیگر</Btn></div> : null}
                  <span className="mt-0.5 block text-muted-foreground">
                    منبع: {activeCase.lead_source_display || "نامشخص"}
                  </span>
                </div>
              </div>
              <section aria-label="مسئولیت‌ها و زمان پرونده" className="grid gap-4 rounded-xl border border-border p-4 sm:grid-cols-2">
                <div><span className="text-xs text-muted-foreground">مشاور مسئول پرونده</span><strong className="mt-1 block text-sm">{activeCase.assigned_to_name || activeCase.case_owner_name || "تعیین‌نشده"}</strong></div>
                <div><span className="text-xs text-muted-foreground">{activeCase.status === "COMPLETED" ? "زمان تکمیل" : "مهلت پرونده"}</span><div className="mt-1 text-sm">{activeCase.status === "COMPLETED" ? (activeCase.completed_at ? formatJalaliDateTime(activeCase.completed_at).full : "در سابقه ثبت نشده") : (activeCase.due_at ? formatJalaliDateTime(activeCase.due_at).full : "تعیین‌نشده")}</div>{activeCase.status === "ACTIVE" ? <AppraisalDeadline record={activeCase} /> : null}</div>
              </section>
              <section aria-label="اطلاعات ثبت پرونده" className="space-y-2 text-sm">
                <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted-foreground"><span>ثبت‌کننده: {activeCase.created_by_name || "ثبت نشده"}</span><span>تاریخ ایجاد: {activeCase.created_at ? formatJalaliDateTime(activeCase.created_at).full : "ثبت نشده"}</span></div>
                <p className="whitespace-pre-wrap leading-relaxed"><span className="text-muted-foreground">شرح پرونده: </span>{activeCase.description || "شرحی ثبت نشده است."}</p>
              </section>

              {activeCase.next_step ? <><NextStepPanel guidance={activeCase.next_step} navigate={navigate}>{overviewSupplyAction ? <div className="mt-3">{overviewSupplyAction}</div> : null}</NextStepPanel>{activeCase.status === "COMPLETED" && activeCase.resulting_property && activeCase.can_view_property ? <Btn onClick={()=>navigate("property-detail",String(activeCase.resulting_property))}>مشاهده ملک</Btn> : null}</> : (<div className="rounded-xl border border-primary/25 bg-primary/5 p-3.5 text-xs">
                <span className="font-bold text-foreground">الان چه کاری انجام بدهم؟ — {guidance.headline}</span>
                <p className="mt-1 leading-relaxed text-muted-foreground">{guidance.body}</p>
                {overviewSupplyAction ? <div className="mt-3">{overviewSupplyAction}</div> : null}
                {activeCase.status === "COMPLETED" && activeCase.resulting_property && activeCase.can_view_property ? <div className="mt-3"><Btn onClick={()=>navigate("property-detail",String(activeCase.resulting_property))}>مشاهده ملک</Btn></div> : null}
                {guidance.canActNow && activeCase.stage !== "closed" && entryStep ? (
                  <div className="mt-3">
                    <Btn type="button" onClick={() => navigate("crm-property-register", activeCase.id)}>
                      ورود به مرحله {entryStep.label}
                    </Btn>
                  </div>
                ) : null}
              </div>)}

            </Card>

            {showStageActions ? <Card className="space-y-4">
              <h3 className="text-sm font-bold text-foreground">اقدام‌های مرحله‌ای پرونده</h3>
              {activeCase.stage === "reception" && (isManager || can("case.accept_lead")) ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 bg-card">
                  <span className="text-xs text-muted-foreground">بررسی اولیه انجام شد؟ سرنخ را بپذیرید تا وارد مرحلهٔ ارجاع شود.</span>
                  <Btn
                    type="button"
                    onClick={() =>
                      void runAction(
                        `/crm/api/property-cases/${activeCase.id}/accept_lead/`,
                        { version: activeCase.version },
                        "سرنخ پذیرفته شد.",
                      )
                    }
                  >
                    پذیرش سرنخ
                  </Btn>
                </div>
              ) : null}

              {activeCase.status === "ACTIVE" && activeCase.stage === "assignment" && (isManager || can("case.assign")) ? (
                <div><Btn color="light" onClick={()=>{setActionError("");setEditResponsibility("assignment");}}>{"تعیین مسئول پرونده"}</Btn>
                <AccessibleModal open={editResponsibility === "assignment"} title="تعیین مسئول پرونده" onClose={()=>{if(!actionBusy)setEditResponsibility(null);}} maxWidthClass="max-w-3xl">
                {actionError ? <p role="alert" className="mb-3 text-sm text-destructive">{actionError}</p> : null}
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!caseOwnerId || !dueAt || !Number.isFinite(new Date(dueAt).getTime()) || new Date(dueAt).getTime() <= Date.now()) {
                      setActionError("انتخاب مسئول پرونده و مهلت آینده انجام کارشناسی الزامی است.");
                      return;
                    }
                    const endpoint = "assign";
                    void runAction(
                      `/crm/api/property-cases/${activeCase.id}/${endpoint}/`,
                      {

                        case_owner: Number(caseOwnerId),
                        assigned_to: Number(caseOwnerId),
                        due_at: new Date(dueAt).toISOString(),
                        version: activeCase.version,
                      },
                      "مسئول پرونده تعیین شد.",
                    );
                  }}
                  className="grid items-end gap-4 rounded-xl border p-4 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,1.6fr)] bg-card"
                >
                  <ConsultantCombobox personLabel="مسئول پرونده"
                    label="مسئول پرونده"
                    required
                    consultants={assignableStaff}
                    allowedRoles={assignableStaff.map(person=>person.user.role)}
                    loading={staffLoad.loading && !assignableStaff.length}
                    value={caseOwnerId}
                    onChange={setCaseOwnerId}
                  />
                  <JalaliDateTimeInput name="due_at" label="مهلت کارشناسی (الزامی)" value={dueAt} onChange={setDueAt} required />
                  <div className="flex justify-end border-t border-border pt-3 lg:col-span-2">
                    <Btn type="submit" disabled={actionBusy}>{"ثبت مسئول پرونده"}</Btn>
                  </div>
                </form></AccessibleModal></div>
              ) : null}

              {activeCase.status === "COMPLETED" && activeCase.resulting_property && activeCase.can_edit_title === true && can("property.edit") ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!managerTitle.trim()) {
                      setActionError("عنوان مدیریتی ملک نمی‌تواند خالی باشد.");
                      return;
                    }
                    void runAction(
                      `/crm/api/property-cases/${activeCase.id}/set_property_title/`,
                      { property_title: managerTitle.trim(), version: activeCase.version },
                      "عنوان مدیریتی ملک ذخیره شد.",
                    );
                  }}
                  className="grid gap-2 rounded-xl border p-3 sm:grid-cols-2 bg-card"
                >
                  <div className="sm:col-span-2">
                    <Field label="عنوان مدیریتی ملک (اختصاصی مدیر رنج / مدیر ارشد)">
                      <input
                        value={managerTitle}
                        onChange={(e) => setManagerTitle(e.target.value)}
                        placeholder="عنوان رسمی ملک برای نمایش سازمانی و فایل عرضه"
                        className={inputCls}
                      />
                    </Field>
                  </div>
                  <div className="flex items-end">
                    <Btn type="submit" color="light">
                      ذخیره عنوان ملک
                    </Btn>
                  </div>
                </form>
              ) : null}

              {activeCase.stage === "review" && isAssignee ? (
                <div className="space-y-3 rounded-xl border p-3 bg-card">
                  <p className="text-xs">این پرونده از صف بررسی قبلی باقی مانده است؛ تأیید پس از اعتبارسنجی کارشناسی خودکار انجام می‌شود.</p>
                  <Btn type="button" onClick={() => void runAction(
                    `/crm/api/property-cases/${activeCase.id}/submit_property_for_review/`,
                    { version: activeCase.version }, "کارشناسی تکمیل شد و ملک ثبت و تأیید شد.",
                  )}>تکمیل تأیید خودکار پرونده قبلی</Btn>
                </div>
              ) : null}

              <CaseManagementActions
                csrfToken={csrfToken}
                subject={activeCase as unknown as Row}
                subjectType="property_case"
                scopes={scopes}
                candidates={listItems as unknown as Row[]}
                enabled={isManager && activeCase.status !== "COMPLETED" && activeCase.stage !== "appraisal"}
                onChanged={reload}
              />
            </Card> : null}
          </div>
          <aside aria-label="ستون کارها و پیگیری‌های پرونده" className="space-y-4 lg:col-span-4">
            <div className="lg:sticky lg:top-4">
              <CaseActivityPanel csrfToken={csrfToken} subject={activeCase as unknown as Row} subjectType="property_case"/>
            </div>
          </aside>
        </div>

              {activeCase.can_change_owner && activeCase.status === "ACTIVE" ? <div><AccessibleModal open={editResponsibility === "owner"} title="ارجاع به مسئول دیگر" onClose={()=>{if(!actionBusy)setEditResponsibility(null);}} maxWidthClass="max-w-xl">{actionError ? <p role="alert" className="mb-3 text-sm text-destructive">{actionError}</p> : null}<form className="form-section space-y-3 rounded-xl border border-border bg-card p-4" onSubmit={event=>{event.preventDefault();if(ownerOptions.loading||ownerOptionsError||!ownerRangeId||!ownerStaff.some(person=>String(person.user.id)===caseOwnerId)||!caseOwnerId||!ownerReason.trim()||!dueAt||!Number.isFinite(new Date(dueAt).getTime())||new Date(dueAt).getTime()<=Date.now()){setActionError("مسئول پرونده، دلیل تغییر و مهلت آینده را مشخص کنید.");return;}void runAction(`/crm/api/property-cases/${activeCase.id}/change-owner/`,{sales_range:ownerRangeId === "__none__" ? null : Number(ownerRangeId),case_owner:Number(caseOwnerId),assigned_to:Number(caseOwnerId),...(dueAt ? {due_at:new Date(dueAt).toISOString()} : {}),reason:ownerReason.trim(),version:activeCase.version},"ارجاع به مسئول جدید و مهلت انجام کارشناسی ثبت شد.");}}>
                {ownerOptions.loading ? <p role="status">در حال دریافت رنج‌ها و کارشناسان مجاز…</p> : ownerOptionsError ? <div role="alert"><p>{ownerOptionsError}</p><Btn color="light" onClick={()=>ownerOptions.reload()}>تلاش دوباره</Btn></div> : <>
                {ownerRanges.length > 1 ? <Field label="رنج مقصد"><UnifiedSelect name="owner_sales_range" aria-label="رنج مقصد" className={inputCls} value={ownerRangeId} onChange={event=>{setOwnerRangeId(event.target.value);setCaseOwnerId("");}}><option value="">انتخاب رنج</option>{ownerRanges.map(item=><option key={item.id ?? "__none__"} value={String(item.id ?? "__none__")}>{item.name}</option>)}</UnifiedSelect></Field> : <p className="text-sm">رنج: {ownerRanges[0]?.name || "گزینه‌ای برای تعیین مسئول دریافت نشد؛ فهرست را دوباره دریافت کنید."}</p>}
                <ConsultantCombobox personLabel="مسئول پرونده" label="مشاور مسئول پرونده" consultants={ownerStaff} allowedRoles={ownerStaff.map(person=>person.user.role)} value={caseOwnerId} onChange={setCaseOwnerId}/>
                {!ownerRanges.length ? <Btn color="light" onClick={()=>ownerOptions.reload()}>دریافت دوباره کارشناسان</Btn> : null}
                {ownerRanges.length > 0 && ownerRangeId && !ownerStaff.length ? <p role="status" className="text-sm text-muted-foreground">{ownerRangeId === "__none__" ? "کارشناس فعال و مجاز برای کارشناسی بدون رنج موجود نیست." : "کارشناس فعالی برای این رنج موجود نیست."}</p> : null}
                </>}
                <JalaliDateTimeInput name="owner_due_at" label="مهلت پرونده" value={dueAt} onChange={setDueAt} required />
                <Field label="دلیل تغییر مسئولیت"><input className={inputCls} value={ownerReason} onChange={event=>setOwnerReason(event.target.value)}/></Field>
                <Btn type="submit" disabled={actionBusy || ownerOptions.loading || !!ownerOptionsError || !ownerStaff.some(person=>String(person.user.id)===caseOwnerId)}>ثبت ارجاع</Btn>
              </form></AccessibleModal></div> : null}
              {activeCase.can_reopen ? <>

                <AccessibleModal open={reopenOpen} title="بازگشایی جهت اصلاح" maxWidthClass="max-w-xl" onClose={()=>{if(!actionBusy)setReopenOpen(false);}}>
                <form className="space-y-5" onSubmit={event=>{
                event.preventDefault();const correctionDue=new Date(dueAt);if(!reopenReason.trim()||!caseOwnerId||!dueAt){setActionError("دلیل، مسئول پرونده و موعد تازه الزامی‌اند.");return;}
                if(!Number.isFinite(correctionDue.getTime())||correctionDue.getTime()<=Date.now()){setActionError("موعد اصلاح را در آینده انتخاب کنید.");return;}
                void runAction(`/crm/api/property-cases/${activeCase.id}/reopen-for-correction/`,{reason:reopenReason.trim(),case_owner:Number(caseOwnerId),assigned_to:Number(caseOwnerId),due_at:correctionDue.toISOString(),version:activeCase.version},"پرونده برای اصلاح باز شد و گزارش قبلی محفوظ ماند.").then(ok=>{if(ok){setReopenOpen(false);navigate("crm-property-register",activeCase.id);}});
              }}>
                {actionError?<p role="alert" className="text-sm text-destructive">{actionError}</p>:null}
                <p className="text-xs text-muted-foreground">عرضه‌های فعال تا پایان اصلاح متوقف می‌شوند؛ پس از آن انتشار دوباره به انتخاب مسئول عرضه است.</p>
                <Field label="دلیل بازگشایی"><textarea rows={3} className={`${inputCls} resize-none`} value={reopenReason} onChange={event=>setReopenReason(event.target.value)}/></Field>
                <ConsultantCombobox personLabel="مسئول پرونده" label="مشاور مسئول پرونده برای اصلاح" consultants={assignableStaff} allowedRoles={assignableStaff.map(person=>person.user.role)} value={caseOwnerId} onChange={setCaseOwnerId}/>
                <JalaliDateTimeInput label="موعد تازه اصلاح" value={dueAt} onChange={setDueAt} required/>
                <div className="flex justify-end gap-2"><Btn color="light" disabled={actionBusy} onClick={()=>setReopenOpen(false)}>انصراف</Btn><Btn type="submit" disabled={actionBusy}>{actionBusy?"در حال بازگشایی…":"بازگشایی کارشناسی"}</Btn></div>
              </form>
              </AccessibleModal>
              </> : null}

        <CaseHistoryModal
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          csrfToken={csrfToken}
          caseId={activeCase.id}
          caseCode={activeCase.code}
        />
      </Shell>
    );
  }

  return (
    <Shell
      title="پرونده‌های ثبت ملک"
      subtitle="پیگیری سرنخ، مسئول پرونده، کارشناسی و پایان تأمین؛ مدیریت عرضه در املاک"
      error={error}
      loading={loading}
      onReload={reload}
      embedded={embedded}
    >
      {lastVisited ? (
        <div
          role="region"
          aria-label="آخرین بار اینجا بودید"
          className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3 text-xs"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-primary px-2.5 py-0.5 font-bold text-primary-foreground">
              آخرین بار اینجا بودید
            </span>
            <strong className="text-sm text-foreground">{lastVisited.title}</strong>
            <span className="font-mono text-muted-foreground">({lastVisited.code})</span>
            {lastVisited.stageLabel ? (
              <span className="text-muted-foreground">· مرحله: {lastVisited.stageLabel}</span>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Btn type="button" onClick={() => navigate("crm-property-cases", lastVisited.id)}>
              <span className="inline-flex items-center gap-1">
                ادامه از همین پرونده
                <ArrowLeft size="1rem" />
              </span>
            </Btn>
            <button
              type="button"
              onClick={() => {
                clearLastVisitedCase(userKey);
                setLastVisited(null);
              }}
              className="rounded-lg px-2 py-1 text-xs text-muted-foreground hover:bg-secondary"
            >
              بستن یادآور
            </button>
          </div>
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setStageFilter("")}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
              stageFilter === "" ? "border-primary bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-secondary"
            }`}
          >
            همه ({formatFaInt(listItems.length, "۰")})
          </button>
          {STAGE_ORDER.filter(stage => stage !== "closed" && (!workflowPolicy?.auto_accept_property_leads || !["reception", "assignment", "acceptance"].includes(stage))).map((stage) => (
            <button
              key={stage}
              type="button"
              onClick={() => setStageFilter(stage)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                stageFilter === stage ? "border-primary bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-secondary"
              }`}
            >
              {STAGE_LABELS_FA[stage]} ({formatFaInt(stageCounts[stage] || 0, "۰")})
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border bg-card p-0.5" role="group" aria-label="تغییر نمای نمایش">
            <button
              type="button"
              aria-pressed={viewMode === "cards"}
              onClick={() => setViewMode("cards")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                viewMode === "cards" ? "bg-secondary font-semibold text-foreground" : "text-muted-foreground"
              }`}
            >
              <LayoutGrid size="1rem" />
              کارت‌های مرحله‌ای
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "table"}
              onClick={() => setViewMode("table")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                viewMode === "table" ? "bg-secondary font-semibold text-foreground" : "text-muted-foreground"
              }`}
            >
              <List size="1rem" />
              جدول
            </button>
          </div>
          <Btn type="button" onClick={() => navigate("crm-property-register")}>
            <span className="inline-flex items-center gap-1">
              <Plus size="1rem" />
              ثبت پرونده جدید
            </span>
          </Btn>
        </div>
      </div>

      <SearchBar
        value={search}
        onChange={setSearch}
        placeholder="جست‌وجو بر اساس کد پرونده، نام شخص، عنوان ملک، محله یا مشاور مسئول…"
      />

      {!filteredItems.length ? (
        <Card>
          <EmptyState
            title="پرونده‌ای با این فیلتر یافت نشد"
            description="فیلتر مرحله یا عبارت جست‌وجو را تغییر دهید یا یک پروندهٔ جدید ثبت کنید."
          />
        </Card>
      ) : viewMode === "cards" ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filteredItems.map((item) => {
            const stall = computeStallInfo(item);
            const caseMeta = supplyStatusBadgeMeta("case", item.status);
            const pendingSupply = permissions !== null && can("listing.view") && can("case.view") && item.next_step?.canAct && ["create_supply", "price_supply"].includes(item.next_step?.key);
            return (
              <Card key={item.id} className="flex flex-col justify-between space-y-3">
                <div className="space-y-2">
                  <CaseCardHeader reserveTitleSpace={false} code={item.code} title={item.personal_name || item.property_title || item.description || item.contact_name || "بدون عنوان"} badges={<><Badge label={STAGE_LABELS_FA[item.stage] || "وضعیت نامشخص"} variant="teal" dot/>{stall.isStalled ? <Badge label="راکد" variant="danger"/> : null}</>}/>
                  <Badge label={pendingSupply ? item.next_step.headline : caseMeta.label} variant={pendingSupply ? "warning" : caseMeta.variant} />
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <div>مالک / متقاضی ثبت: {item.contact_name || "نامشخص"}</div>
                    <div>مشاور مسئول: {item.assigned_to_name || item.case_owner_name || "تعیین‌نشده"}</div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1">
                        <Clock size="1rem" />
                        انتظار: {formatFaInt(stall.waitingDays, "۰")} روز
                      </span>
                      <span>·</span>
                      <span>
                        مهلت: {item.due_at ? formatJalaliDateTime(item.due_at).full : "نامشخص"}
                        <AppraisalDeadline record={item} />
                      </span>
                    </div>
                  </div>
                </div>
                <div className="space-y-2 border-t border-border pt-2">
                  <div className="grid auto-cols-fr grid-flow-col gap-1.5 [&>button]:min-w-0 [&>button]:min-h-8 [&>button]:w-full [&>button]:whitespace-nowrap [&>button]:px-2 [&>button]:py-1.5 [&>button]:text-xs">
                    {pendingSupply ? <CaseReferralsModal caseId={Number(item.id)} caseInfo={item} closed={item.status !== "ACTIVE"} caseStatus={item.status} autoOpen={false} triggerLabel={item.next_step.key === "create_supply" ? "ساخت فایل عرضه" : "ثبت قیمت"} role={typedRole} currentUserId={currentUserId} csrfToken={csrfToken} onChanged={reload} navigate={navigate}/> : null}
                    <Btn type="button" color="light" onClick={() => navigate("crm-property-register", item.id)}>
                      ویزارد
                    </Btn>
                    <Btn type="button" onClick={() => navigate("crm-property-cases", item.id)}>
                      باز کردن پرونده
                    </Btn>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-right text-xs">
            <thead className="border-b bg-secondary/60 text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-semibold">کد پرونده</th>
                <th className="px-4 py-3 font-semibold">عنوان / شرح</th>
                <th className="px-4 py-3 font-semibold">شخص مرتبط</th>
                <th className="px-4 py-3 font-semibold">مرحله</th>
                <th className="px-4 py-3 font-semibold">مشاور مسئول</th>
                <th className="px-4 py-3 font-semibold">مهلت</th>
                <th className="px-4 py-3 font-semibold">انتظار</th>
                <th className="px-4 py-3 font-semibold">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredItems.map((item) => {
                const stall = computeStallInfo(item);
                return (
                  <tr key={item.id} className="hover:bg-secondary/40">
                    <td className="px-4 py-3 font-mono font-semibold">{item.code}</td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {item.property_title || item.description || "نامشخص"}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{item.contact_name || "نامشخص"}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1">
                        <Badge label={item.next_step?.canAct && ["create_supply", "price_supply"].includes(item.next_step?.key) && can("listing.view") ? item.next_step.headline : STAGE_LABELS_FA[item.stage] || "وضعیت نامشخص"} variant="teal" dot />
                        {stall.isStalled ? <Badge label="راکد" variant="danger" /> : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{item.assigned_to_name || item.case_owner_name || "تعیین‌نشده"}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {item.due_at ? formatJalaliDateTime(item.due_at).full : "نامشخص"}
                      <AppraisalDeadline record={item} />
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {stall.isStalled ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-destructive">
                          <AlertTriangle size="1rem" />
                          {formatFaInt(stall.waitingDays, "۰")} روز
                        </span>
                      ) : (
                        <span>{formatFaInt(stall.waitingDays, "۰")} روز</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 whitespace-nowrap [&>button]:min-h-8 [&>button]:px-2.5 [&>button]:py-1.5 [&>button]:text-xs">
                      {item.next_step?.canAct && ["create_supply", "price_supply"].includes(item.next_step?.key) && can("listing.view") ? <CaseReferralsModal caseId={Number(item.id)} caseInfo={item} closed={item.status !== "ACTIVE"} caseStatus={item.status} autoOpen={false} triggerLabel={item.next_step.key === "create_supply" ? "ساخت فایل عرضه" : "ثبت قیمت"} role={typedRole} currentUserId={currentUserId} csrfToken={csrfToken} onChanged={reload} navigate={navigate}/> : null}
                      <Btn type="button" color="light" onClick={() => navigate("crm-property-cases", item.id)}>
                        جزئیات
                      </Btn>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </Shell>
  );
}

export const PropertyCases = PropertyCasesPage;

