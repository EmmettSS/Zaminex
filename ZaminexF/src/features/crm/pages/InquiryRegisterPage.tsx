import { useErrorState } from '../../../shared/lib/useErrorState';
import { toast } from '../../../shared/lib/utils';
import {StartNegotiationAction} from '../components/StartNegotiationAction';
import {IntroductionNeedGroups} from '../components/IntroductionDealGroups';
import {useSavedNeedsRouting} from '../components/useSavedNeedsRouting';
import {registrationDistricts, registrableTypes, type RegistrationOptions} from '../lib/registrationCoverage';
import {RangeRoutesButton} from "../components/RangeRoutesPanel";
import {NextStepPanel} from "../components/NextStepPanel";
import {CaseActionBar} from "../components/CaseActionBar";
import {InquiryDraftGuard} from "../components/InquiryDraftGuard";
import { AssignmentDeadlineForm } from "../components/AssignmentDeadlineForm";
import {AccessibleModal} from "../components/AccessibleModal";
import {InquiryDealResult} from "../components/InquiryDealResult";
import {useInquiryRelated} from "../lib/useInquiryRelated";
import {CrmActionError} from "../lib/crmApi";
import {useRef} from "react";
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
import {IntroductionsComparison} from "../components/IntroductionsComparison";
import {PropertyFileActivityCard} from "../components/PropertyFileActivityCard";
import {IntroductionActions} from "../components/IntroductionActions";
import {ViewingActions} from "../components/ViewingActions";
import { InquiryNeedsSummary } from "../components/InquiryNeedsSummary";
import { useContactChoice } from "../components/ContactChoice";
import { useEffect, useMemo, useState } from "react";
import { Check, Lock, ClipboardList, Plus, UserPlus, UserCheck, ListFilter, Send, CalendarDays, Handshake } from "lucide-react";
import { JalaliDateTimeInput } from "../../../shared/components/ui/JalaliDateTimeInput";
import { Badge } from "../../../shared/components/ui/Badge";
import { ContractContactPicker } from "../components/ContractContactPicker";
import { PropertyAppraiserPicker } from "../components/PropertyAppraiserPicker";
import { usePermissions, type Role } from "../../../shared/lib/permissions";
import { Btn, Card, Field, Shell, inputCls } from "../components/CrmUIKit";
import { prepareNeedsRows, NeedsEditor, emptyNeedsRow, preferenceToNeedsRow } from "../components/NeedsEditor";
import { IntroductionFilePicker } from "../components/IntroductionFilePicker";
import { IntroductionModal } from "../components/IntroductionModal";
import { post } from "../lib/crmApi";
import { buildAssignableStaffOptions, type AssignableStaffRow } from "../lib/staffDomain";
import { useLoad } from "../lib/useCrmLoad";
import { rangeLabel, formatFaNumber, INQUIRY_STEPS, clearInquiryDraft, clearLastInquiryCase, deriveInquiryStep, readInquiryDraft, readLastInquiryCase, saveLastInquiryCase, stepGuidance, stepIndex, writeInquiryDraft, type InquiryRecord, type MatchResult, type InquiryStepKey } from "../lib/commercialDomain";
import type { CrmNavigate, Row } from "../types";

type NeedsRow = ReturnType<typeof emptyNeedsRow>;

export function InquiryRegisterPage({
  csrfToken,
  navigate,
  role,
  currentUserId,
  recordId,
}: {
  csrfToken: string;
  navigate: CrmNavigate;
  role: Role;
  currentUserId?: string | null;
  recordId?: string | null;
}) {
  const workflowPolicy = useWorkflowPolicy();
  const { can } = usePermissions();
  const { chooseContact, choiceDialog } = useContactChoice(csrfToken);
  const [contactMode, setContactMode] = useState<"existing" | "new">("new");
  const [contactPickerOpen,setContactPickerOpen] = useState(false);
  const [pickedContact,setPickedContact] = useState<Row|null>(null);
  const [newContact, setNewContact] = useState({full_name:"",phone:""});
  const userKey = String(currentUserId || "guest");
  const inquiryId = recordId && /^[1-9]\d{0,19}$/.test(String(recordId)) ? String(recordId) : null;
  const baseUrls = useMemo(
    () => [
      "/crm/api/scopes/form-options/",
      "/crm/api/deal-types/?page_size=100",
      "/basics/api/districts/?page_size=300",
      "/basics/api/property-types/?page_size=100",
    ],
    [],
  );
  const inquiryUrl = inquiryId ? `/crm/api/inquiries/${inquiryId}/` : '';
  const { data, error, loading, reload } = useLoad(inquiryUrl ? [inquiryUrl] : [], csrfToken);
  const catalogLoad = useLoad(baseUrls, csrfToken);
  const catalogsReady = !catalogLoad.loading && !catalogLoad.error;
  const inquiry: InquiryRecord | null = inquiryId ? (data[inquiryUrl] as InquiryRecord | undefined) || null : null;
  const staffUrl = inquiryId ? `/crm/api/inquiries/${inquiryId}/assignable-staff/` : '';
  const staffAllowed = Boolean(inquiry && !inquiry.has_range_routes && inquiry.can_assign === true && can('case.assign'));
  const staffLoad = useLoad(staffAllowed ? [staffUrl] : [], csrfToken);
  const needsOperationAllowed = inquiryId ? can("inquiry.manage") : can("case.create");
  const registrationUrl = "/crm/api/scopes/registration-options/";
  const registrationLoad = useLoad(needsOperationAllowed ? [registrationUrl] : [], csrfToken);
  const rawRegistration = registrationLoad.data[registrationUrl];
  const registrationReady = rawRegistration && typeof rawRegistration.restricted === 'boolean' && Array.isArray(rawRegistration.ranges);
  const registration: RegistrationOptions = registrationReady ? rawRegistration : {restricted:true,ranges:[]};
  const scopes: Row[] = catalogLoad.data[baseUrls[0]] || [];
  const dealTypes: Row[] = catalogLoad.data[baseUrls[1]] || [];
  const districts: Row[] = catalogLoad.data[baseUrls[2]] || [];
  const propertyTypes: Row[] = catalogLoad.data[baseUrls[3]] || [];
  const selectableTypes = registrableTypes(dealTypes,registration);
  useEffect(()=>{
    if (!inquiryId && registrationReady && selectableTypes.length === 1) {
      setNeedsRows(current=>current.length === 1 && !current[0].deal_type ? [{...current[0],deal_type:String(selectableTypes[0].id)}] : current);
    }
  },[inquiryId,registrationReady,JSON.stringify(selectableTypes.map(type=>type.id))]);
  const downstreamReady = !!inquiry?.needs_confirmed_at && inquiry?.routing_ready === true;
  const related = useInquiryRelated(inquiryId,csrfToken,inquiry?.version,downstreamReady,{introductions:can("introduction.view"),viewings:can("viewing.view"),deals:can("deal.view"),contracts:can("contract.view")});
  const matches = related.matches.rows as MatchResult[];
  const introductions = related.introductions.rows;
  const viewings = related.viewings.rows;
  const deals = related.deals.rows;
  const contracts = related.contracts.rows;
  const [contractsOpen,setContractsOpen]=useState(false);
  const contractsAutoOpened=useRef(false);
  useEffect(()=>{contractsAutoOpened.current=false;setContractsOpen(false);},[inquiryId]);
  const hasContractContext=contracts.length>0 || deals.some(deal=>deal.stage === "AGREED" && !deal.result_only);
  useEffect(()=>{if(hasContractContext && !contractsAutoOpened.current){contractsAutoOpened.current=true;setContractsOpen(true);}},[inquiryId,hasContractContext]);
  // The endpoint is inquiry-scoped; an independent introduction error must not hide healthy viewings.
  const scopedViewings = viewings;
  const viewingFilter=useIntroductionStatus(sortViewings(scopedViewings),String(inquiryId||""),"viewing");


  const [busy, setBusy] = useState(false);
  const mutationInFlight = useRef(false);
  const [pendingIntroduction,setPendingIntroduction] = useState<MatchResult|null>(null);
  const [createdInquiryId,setCreatedInquiryId]=useState<number|null>(null);
  useEffect(()=>{
    if(createdInquiryId!==null&&!busy){
      setCreatedInquiryId(null);
      navigate("crm-inquiry-register",createdInquiryId);
    }
  },[createdInquiryId,busy,navigate]);
  const [confirmAction, setConfirmAction] = useState<null | { label: string; run: () => Promise<void> }>(null);
  const [createForm, setCreateForm] = useState<Record<string, string>>({ contact: "", sales_range: "", description: "" });
  const [assignForm, setAssignForm] = useState<Record<string, string>>({ assigned_to: "", due_at: "" });
  const [needsErrors,setNeedsErrors]=useState<string[]>([]);
  const needsErrorRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(needsErrors.length)needsErrorRef.current?.focus();},[needsErrors]);
  const [needsRows, setNeedsRows] = useState<NeedsRow[]>([emptyNeedsRow()]);
  const [viewingForm, setViewingForm] = useState<Record<string, string>>({ introduction: "", scheduled_at: "", notes: "" });
  const [dealBasis,setDealBasis]=useState("");
  const [resultDealId,setResultDealId]=useState<number|null>(null);
  const [conflict,setConflict]=useState(false);
  const [conflictReviewed,setConflictReviewed]=useState(false);
  const [conflictVersion,setConflictVersion]=useState<number|null>(null);
  const conflictTarget=useRef<{kind:'deal'|'inquiry';id:string;version:number}|null>(null);
  const [actionError,setActionError]=useErrorState('');
  const skipNeedsRefresh=useRef(false);
  const [needsDirty,setNeedsDirty]=useState(false);
  useEffect(()=>{skipNeedsRefresh.current=false;setNeedsDirty(false);setNeedsErrors([]);setDealBasis('');setResultDealId(null);setConflict(false);},[inquiryId]);
  const [introTarget, setIntroTarget] = useState<MatchResult | null>(null);
  const [introOpen, setIntroOpen] = useState(false);
  const [lastCase, setLastCase] = useState(() => readLastInquiryCase(userKey));

  const currentStep = inquiry ? deriveInquiryStep(inquiry) : "lead";
  const activeIndex = stepIndex(currentStep);
  const [viewedStep, setViewedStep] = useState<InquiryStepKey | null>(null);
  useEffect(() => { setViewedStep(null); setConfirmAction(null); }, [inquiry?.id, currentStep]);
  const routingLocked = currentStep === "routing";
  const step = routingLocked && viewedStep && stepIndex(viewedStep) > activeIndex ? currentStep : viewedStep || currentStep;
  const section = step === "matching" ? related.matches : step === "introductions" ? related.introductions : step === "viewings" ? related.viewings : step === "negotiation" ? related.deals : related.contracts;
  const optionalLoad = {error:section.error,loading:section.loading,reload:related.reload};
  const active = inquiry?.status === "ACTIVE";
  const canIntroduce = active && can("introduction.manage") && inquiry?.can_create_introduction === true;
  const canView = active && can("viewing.manage") && inquiry?.can_schedule_viewing === true;
  const canDeal = active && can("deal.manage") && inquiry?.can_create_deal === true;
  const canManageExistingDeal = active && can("deal.manage");
  const changeNeeds = (rows:NeedsRow[]) => {setNeedsDirty(true);setNeedsErrors([]);setNeedsRows(rows);};
  const reviewing = step !== currentStep;
  const guidance = stepGuidance(inquiry, role, currentUserId);
  const isManager = role === "admin" || role === "general_manager" || role === "internal_manager" || role === "range_manager";
  const isGeneralManager = role === "admin" || role === "general_manager";

  useEffect(() => {
    if (inquiryId) return;
    const draft = readInquiryDraft(userKey, "new");
    if (draft) {
      setCreateForm((current) => ({
        contact: "",
        sales_range: String(draft.fields.sales_range ?? current.sales_range),
        description: String(draft.fields.description ?? current.description),
      }));
    }
  }, [userKey, inquiryId]);

  useEffect(() => {
    if (!inquiry) return;
    if (skipNeedsRefresh.current || needsDirty) return;
    const existing = inquiry.preferences || [];
    setNeedsRows(existing.length ? existing.map((item) => preferenceToNeedsRow(item as Row)) : [emptyNeedsRow(dealTypes[0]?.id)]);
  }, [inquiry?.id, inquiry?.version, dealTypes.length, needsDirty]);

  useEffect(() => {
    const eligible = introductions.filter(item => item.status === "OPEN" && item.customer_interest === "INTERESTED");
    setViewingForm(current => {
      const introduction = eligible.some(item => String(item.id) === current.introduction) ? current.introduction : String(eligible[0]?.id || "");
      return introduction === current.introduction ? current : {...current, introduction};
    });
  }, [introductions]);

  useEffect(() => {
    if (!inquiry) return;
    saveLastInquiryCase(userKey, { id: inquiry.id, code: inquiry.code, contactName: inquiry.contact_name, stageLabel: inquiry.stage_label || "" });
  }, [inquiry?.id, inquiry?.version, inquiry?.stage, inquiry?.stage_label, userKey]);

  async function run(label: string, action: () => Promise<void | false>, refreshAffected?: () => Promise<void>) {
    if(mutationInFlight.current || (conflict && !conflictReviewed))return false;
    mutationInFlight.current=true;
    setBusy(true);setActionError('');
    try {
      const completed = await action();
      if (completed === false) return false;
      toast({type: 'success', message: label});
      setConfirmAction(null);
      setConflict(false);setConflictReviewed(false);
      // Independent resources refresh together; unrelated reads do not extend a mutation.
      if(refreshAffected)await Promise.all([reload(),refreshAffected()]);
      else {void related.reload();await reload();}
      return true;
    } catch (errorValue) {

      setActionError(errorValue instanceof Error ? errorValue.message : "عملیات ناموفق بود.");
      if(errorValue instanceof CrmActionError && errorValue.isVersionConflict){setConfirmAction(null);setConflict(true);setConflictVersion(conflictTarget.current?.version ?? inquiry?.version ?? null);setConflictReviewed(false);}
      return false;
    } finally {
      mutationInFlight.current=false;
      setBusy(false);
    }
  }

  function requestConfirm(label: string, action: () => Promise<void>) {
    if(!conflict || conflictReviewed)setConfirmAction({ label, run: action });
  }

  async function postAction(path: string, body: Row = {}): Promise<void> {
    try{await post(csrfToken,path,body);}
    catch(e){if(e instanceof CrmActionError && e.isVersionConflict){const dealId=path.match(/\/deals\/(\d+)\//)?.[1];conflictTarget.current={kind:dealId?'deal':'inquiry',id:dealId || String(inquiry?.id || ''),version:Number(body.version ?? inquiry?.version)};}throw e;}
  }

  function updateCreate(patch: Record<string, string>) {
    const next = { ...createForm, ...patch };
    setCreateForm(next);
    writeInquiryDraft(userKey, "new", next, null);
  }

  async function submitCreate() {
    const prepared=prepareNeedsRows(needsRows,{allowEmpty:false});
    const hasUncoveredDistricts = needsRows.some(row => {
      const covered = registrationDistricts(registration, row.deal_type);
      return row.districts.some(id => !covered.includes(Number(id)));
    });
    const errors = hasUncoveredDistricts ? [...prepared.errors, "محله‌های بدون رنج را در بخش «انتخاب‌شده‌ها» حذف یا جایگزین کنید."] : prepared.errors;
    setNeedsErrors(errors);
    if(errors.length)return false;
    let personPayload: Row = {contact:Number(createForm.contact)};
    if (contactMode === "new") {
      const choice = await chooseContact(newContact.phone.trim());
      if (choice === undefined) return false;
      personPayload = choice ? {contact:choice.id} : {new_contact:{full_name:newContact.full_name.trim(),phone:newContact.phone.trim()}};
    }
    const result = await post(csrfToken, "/crm/api/inquiries/", {
      ...personPayload,
      description: createForm.description,
      ...(prepared.payload.length ? { preferences: prepared.payload } : {}),
    });
    clearInquiryDraft(userKey, "new");
    setNewContact({full_name:"",phone:""});
    setPickedContact(null);
    setCreateForm({contact:"",sales_range:"",description:""});
    skipNeedsRefresh.current=false;
    setNeedsDirty(false);
    if (result?.id) setCreatedInquiryId(result.id);
    else await reload();
  }

  async function submitNeeds() {
    if (!inquiry) return;
    const prepared=prepareNeedsRows(needsRows);
    setNeedsErrors(prepared.errors);
    if(prepared.errors.length)return;
    const success = await run("نیاز و بودجه ثبت شد.", () =>
      postAction(`/crm/api/inquiries/${inquiry.id}/save_needs/`, { version: inquiry.version, preferences: prepared.payload }).then(()=>{skipNeedsRefresh.current=false;setNeedsDirty(false);}),
    );
    if (success) setViewedStep(null);
  }

  async function introduce(match: MatchResult) {
    if (!inquiry) return;
    if(!canIntroduce || mutationInFlight.current)return;
    setPendingIntroduction(match);
    const success = await run("فایل برای متقاضی معرفی شد.", () =>
      postAction(`/crm/api/inquiries/${inquiry.id}/introduce/`, { listing_id: match.property_file_id, ...(match.preference!=null?{preference:match.preference}:{}) }),
      async()=>{await Promise.all([related.matches.reload(),related.introductions.reload()]);},
    );
    setPendingIntroduction(null);
    if (success) { setIntroOpen(false); setIntroTarget(null);  setViewedStep("introductions"); }
  }

  const selectedIntro = introductions.find((item) => String(item.id) === String(viewingForm.introduction));
  const candidateUsers = buildAssignableStaffOptions(
    staffLoad.data[staffUrl] as AssignableStaffRow[] | undefined,
    currentUserId,
  );
  const activeScopes = scopes.filter(scope=>scope.is_active!==false);
  const selectedScopeId = activeScopes.some(scope=>String(scope.id)===createForm.sales_range) ? createForm.sales_range : String(activeScopes[0]?.id || "");
  const canEditNeeds = catalogsReady && needsOperationAllowed && registrationReady && (!inquiry || (inquiry.status === "ACTIVE" && inquiry.can_edit_needs === true));
  const routingDialog=useSavedNeedsRouting(csrfToken,inquiry,can("inquiry.view")&&(can("case.assign")||can("inquiry.manage")),
    new Map(dealTypes.map(item=>[Number(item.id),String(item.display_name||item.name||'نوع معامله')])),
    new Map(districts.map(item=>[Number(item.id),String(item.displayName||item.display_name||item.name||'محله')])),reload,canEditNeeds ? () => setViewedStep("lead") : undefined);
  useEffect(() => { if (!inquiry && selectedScopeId && createForm.sales_range!==selectedScopeId) setCreateForm(current => ({...current,sales_range:selectedScopeId})); }, [selectedScopeId, createForm.sales_range, inquiry?.id]);
  useEffect(() => { if (inquiry?.created_by && !inquiry.assigned_to && candidateUsers.some(person => String(person.id) === String(inquiry.created_by))) setAssignForm(current => current.assigned_to ? current : {...current,assigned_to:String(inquiry.created_by)}); }, [inquiry?.id, candidateUsers.map(person=>person.id).join(",")]);
  const createDisabled = (contactMode === "existing" ? !createForm.contact : !newContact.full_name.trim() || !newContact.phone.trim()) || busy || !catalogsReady || loading || Boolean(error) || !registrationReady || !selectableTypes.length;
  const showInitialAssignment = Boolean(inquiry && !inquiry.has_range_routes && inquiry.can_assign === true);
  const initialSectionNumber = (number:number) => number.toLocaleString("fa-IR");
  const hideReception = Boolean(workflowPolicy?.auto_accept_inquiries || inquiry?.lead_auto_accepted || isManager);
  const visibleSteps = INQUIRY_STEPS.filter(definition => (definition.key !== "reception" || !hideReception) && (definition.key !== "routing" || !inquiry || inquiry.has_range_routes));
  const stageSteps = visibleSteps.map((definition) => ({
    ...definition,
    state: !inquiry ? (definition.key === "lead" ? "current" : "next") : !active ? (["lead","reception"].includes(definition.key) && inquiry?.lead_status === "ACCEPTED" ? "done" : "next") : definition.key === "reception" && inquiry?.lead_status === "ACCEPTED" && inquiry?.routing_ready ? "done" : stepIndex(definition.key) < activeIndex ? "done" : stepIndex(definition.key) === activeIndex ? "current" : "next",
  }));

  return (
    <Shell
      title="ثبت درخواست متقاضی"
      subtitle="گردش درخواست از ثبت تا مذاکره؛ معرفی‌ها و مذاکرات هر فایل مستقل ادامه پیدا می‌کنند."
      error={error ? "اطلاعات درخواست دریافت نشد؛ دوباره تلاش کنید." : undefined}
      loading={Boolean(inquiryId) && loading && !inquiry}
      onReload={reload}
    >
      {catalogLoad.loading ? <p role="status">در حال دریافت گزینه‌های نیاز و بودجه…</p> : catalogLoad.error ? <div role="alert" className="mb-3 rounded-xl border p-3"><p>گزینه‌های نیاز و بودجه دریافت نشد؛ دوباره تلاش کنید.</p><Btn color="light" onClick={catalogLoad.reload}>تلاش دوباره دریافت گزینه‌ها</Btn></div> : null}
      {choiceDialog}
      {routingDialog}
      {lastCase && !inquiryId ? (
        <Card className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <strong>ادامهٔ پروندهٔ اخیر</strong>
            <p className="text-xs text-muted-foreground">{lastCase.code} · {lastCase.contactName} · {lastCase.stageLabel}</p>
          </div>
          <div className="flex gap-2">
            <Btn onClick={() => navigate("crm-inquiry-register", lastCase.id)}>ادامه</Btn>
            <Btn color="light" onClick={() => { clearLastInquiryCase(userKey); setLastCase(null); }}>بستن</Btn>
          </div>
        </Card>
      ) : null}
      {[{key:'introductions',label:'معرفی‌ها',needed:['viewings','negotiation'].includes(step),state:related.introductions},{key:'viewings',label:'بازدیدها',needed:step==='negotiation',state:related.viewings}].filter(item=>item.needed && item.state.error).map(item=><div key={item.key} role="alert" className="mb-3 rounded-xl border p-3"><p>دریافت {item.label} انجام نشد؛ اطلاعات سالم این بخش محفوظ است.</p><Btn onClick={item.state.reload}>تلاش دوباره دریافت {item.label}</Btn></div>)}
      {optionalLoad.loading && !["lead","reception","matching"].includes(step)?<p role="status">در حال دریافت اطلاعات این بخش…</p>:null}
      {inquiry && !active?<p role="status" className="mb-3 rounded-xl border p-3">وضعیت پرونده: {inquiry.status_display || inquiry.status}؛ فقط مشاهده سوابق مجاز است.</p>:null}
      {optionalLoad.error && !["lead","reception","matching"].includes(step) ? <div role="alert" className="mb-4 rounded-xl border p-3 bg-card"><p>اطلاعات مرتبط این مرحله دریافت نشد؛ دوباره تلاش کنید. اطلاعات اصلی درخواست محفوظ است.</p><Btn onClick={optionalLoad.reload}>تلاش دوباره دریافت اطلاعات این مرحله</Btn></div> : null}
      {inquiry && !inquiry.has_range_routes ? <AssignmentDeadlineForm key={`deadline-${inquiry.id}`} csrfToken={csrfToken} subject={inquiry as unknown as Row} resource="inquiries" enabled={isManager} onChanged={reload} /> : null}


      <nav aria-label="مراحل درخواست متقاضی" className={`mt-4 mb-5 grid gap-2 md:grid-cols-3 ${visibleSteps.length>6 ? "xl:grid-cols-7" : visibleSteps.length===6 ? "xl:grid-cols-6" : "xl:grid-cols-5"}`}>
        {stageSteps.map((definition, index) => {
          const presentation = {
            lead: {icon:UserPlus,description:"ثبت شخص، نیاز و بودجه متقاضی"},
            routing: {icon:UserCheck,description:"انتخاب رنج و کارشناس مسئول هر نیاز"},
            reception: {icon:UserCheck,description:"تأیید درخواست و تعیین مسئول پرونده"},
            matching: {icon:ListFilter,description:"بررسی فایل‌های متناسب با نیاز متقاضی"},
            introductions: {icon:Send,description:"معرفی فایل و ثبت نظر متقاضی"},
            viewings: {icon:CalendarDays,description:"هماهنگی بازدید و ثبت نتیجه"},
            negotiation: {icon:Handshake,description:"پیگیری مذاکره و ثبت توافق یا عدم توافق"},
          }[definition.key];
          const StepIcon = presentation.icon;
          return (
          <button type="button" key={definition.key} disabled={!inquiry || (routingLocked && stepIndex(definition.key) > activeIndex)} onClick={() => { setViewedStep(definition.key); setConfirmAction(null); }} aria-label={`مشاهده مرحله ${definition.label}`} aria-pressed={step === definition.key} aria-current={definition.state === "current" ? "step" : undefined} className={`min-w-0 flex flex-col items-start rounded-2xl border p-3 text-right text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${step === definition.key ? "ring-2 ring-primary/50" : ""} ${definition.state === "current" ? "border-primary bg-primary/10 text-foreground" : definition.state === "done" ? "border-emerald-500/40 bg-emerald-500/5 text-foreground hover:bg-emerald-500/10" : "border-border bg-card text-muted-foreground hover:bg-secondary"}`}>
            <div className="flex w-full items-center justify-between text-xs font-bold">
              <span className="inline-flex items-center gap-2"><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${definition.state === "current" ? "bg-primary text-primary-foreground" : definition.state === "done" ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : "bg-secondary text-muted-foreground"}`}><StepIcon size="1.125rem" aria-hidden="true"/></span><span>مرحله {(index + 1).toLocaleString("fa-IR")}</span></span>
              {definition.state === "done" ? <Check aria-label="مرحله انجام‌شده" role="img" size="1rem" className="text-emerald-600 dark:text-emerald-400"/> : definition.state === "current" ? <span aria-label="مرحله جاری" className="h-2 w-2 rounded-full bg-primary"/> : <Lock aria-label="مرحله بعدی" size="1rem" className="text-muted-foreground/70"/>}
            </div>
            <strong className="mt-1 text-xs font-bold text-foreground">{definition.label}</strong>
            <span className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{presentation.description}</span>
          </button>
          );
        })}
      </nav>
      {inquiry?.next_step ? <NextStepPanel guidance={inquiry.next_step} navigate={navigate} currentPage="crm-inquiry-register" currentId={inquiry.id}/> : (<div className="mb-5 rounded-2xl border border-primary/30 bg-primary/5 p-4">
        <span className="text-xs font-bold text-primary">الان چه کاری انجام بدهم؟</span>
        <h3 className="mt-0.5 text-sm font-bold text-foreground">{guidance.headline}</h3>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{guidance.body}</p>
      </div>)}
      {reviewing ? <div role="status" className="mb-4 rounded-xl border p-3 text-sm bg-card">در حال مشاهده بخش دیگری هستید؛ وضعیت پرونده تغییر نکرده است. اقدام‌های مجاز هر فایل مستقل‌اند.<Btn color="light" onClick={() => setViewedStep(null)}>بازگشت به مرحله جاری</Btn></div> : null}
      <div className="space-y-6">
        <div className="space-y-4">
          {inquiry ? <Card className="space-y-3">
            <div role="region" aria-label="خلاصه پرونده متقاضی" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
                <span className="text-sm font-semibold text-foreground">متقاضی: {inquiry.contact_name}</span>
                <span>کد: {inquiry.code}</span>
                {inquiry.personal_name?<span className="break-words">{inquiry.personal_name}</span>:null}
                <span>{inquiry.has_range_routes ? "مسئولیت‌ها بر اساس نیاز" : `مسئول: ${inquiry.assigned_to_name || "تعیین نشده"}`}</span>
                {inquiry.stage_responsible && inquiry.stage_responsible!==inquiry.assigned_to_name?<span>مسئول مرحله: {inquiry.stage_responsible}</span>:null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <PersonalCaseNameButton kind="inquiries" id={inquiry.id} name={inquiry.personal_name} code={inquiry.code} csrfToken={csrfToken} onChanged={reload}/>
                {can("inquiry.view") ? <RangeRoutesButton key={inquiry.id} csrfToken={csrfToken} inquiryId={inquiry.id} preferences={inquiry.preferences} onChanged={reload}/> : null}
                <Btn color="light" size="compact" onClick={()=>navigate("crm-inquiries",inquiry.id)}>فهرست درخواست‌ها</Btn>
              </div>
              {inquiry.description?.trim() ? <p className="basis-full whitespace-pre-wrap break-words text-sm text-muted-foreground">{inquiry.description}</p> : null}
            </div>
          </Card> : null}

          {inquiryId && !inquiry && !loading ? <Card>درخواست مورد نظر دریافت نشد؛ تلاش دوباره را بزنید یا به فهرست درخواست‌ها برگردید.<Btn color="light" onClick={()=>navigate("crm-inquiries")}>فهرست درخواست‌ها</Btn></Card> : null}
          {(!inquiryId || inquiry) && (step === "lead" || step === "reception") ? (
            <form id="inquiry-register-lead-form" noValidate className="space-y-6" onSubmit={event=>{event.preventDefault();if(!inquiry && !createDisabled)void run("",submitCreate);}}>
              <h3 className="flex items-center gap-3 text-lg font-bold text-foreground">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><ClipboardList className="h-6 w-6" aria-hidden="true" /></span>
                {inquiry ? "نیاز و بودجه متقاضی" : "مرحلهٔ ۱: اطلاعات اولیهٔ متقاضی"}
              </h3>
              {showInitialAssignment && inquiry && (!canEditNeeds || inquiry.lead_status === "PENDING") ? <InquiryNeedsSummary preferences={inquiry.preferences} dealTypes={dealTypes} districts={districts} propertyTypes={propertyTypes}/> : null}
              {showInitialAssignment && staffLoad.error ? <div role="alert"><p>فهرست مسئولان دریافت نشد؛ دوباره تلاش کنید.</p><Btn color="light" onClick={staffLoad.reload}>تلاش دوباره دریافت مسئولان</Btn></div> : null}
              {showInitialAssignment ? <section role="group" aria-labelledby="inquiry-initial-assignment-title" className="form-section grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))] items-start gap-x-4 gap-y-5 rounded-xl border border-border p-4 bg-card">
                <h4 id="inquiry-initial-assignment-title" className="col-span-full text-sm font-bold text-foreground"><span className="inline-flex items-center gap-2"><span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">۱</span>مسئول پرونده و مهلت</span></h4>
                {!reviewing && (!inquiry || inquiry.stage === "reception" || inquiry.stage === "assignment") ? <>
                  <PropertyAppraiserPicker personLabel="مسئول پرونده" label="مسئول پرونده" required consultants={candidateUsers} currentUserId={currentUserId} loading={staffLoad.loading} value={assignForm.assigned_to} onChange={assigned_to=>setAssignForm(current=>({...current,assigned_to}))}/>
                  <JalaliDateTimeInput compact name="due_at" label="مهلت پیگیری" value={assignForm.due_at} onChange={due_at=>setAssignForm(current=>({...current,due_at}))} required/>
                </> : <p className="col-span-full text-sm text-muted-foreground">{inquiry?.assigned_to_name ? `کارشناس مسئول: ${inquiry.assigned_to_name}` : "تعیین کارشناس و مهلت فقط توسط مدیر رنج انجام می‌شود؛ پس از پذیرش مدیر، ارجاع مستقیم و الزامی است."}</p>}
              </section> : null}
              {!inquiry ? <section role="group" aria-labelledby="inquiry-initial-contact-title" className="form-section min-w-0 space-y-4 rounded-xl border border-border p-5 bg-card">
                <h4 id="inquiry-initial-contact-title" className="text-sm font-bold text-foreground"><span className="inline-flex items-center gap-2"><span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">{initialSectionNumber(showInitialAssignment ? 2 : 1)}</span>اطلاعات متقاضی</span></h4>
                {!inquiry ? <>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={()=>setContactMode("new")} className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${contactMode === "new" ? "border-primary bg-primary text-primary-foreground" : "bg-card text-foreground"}`}>ثبت شخص جدید</button>
                    <button type="button" onClick={()=>setContactPickerOpen(true)} className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${contactMode === "existing" ? "border-primary bg-primary text-primary-foreground" : "bg-card text-foreground"}`}>انتخاب از اشخاص موجود</button>
                  </div>
                  {contactMode === "new" ? <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                    <Field label="نام کامل متقاضی"><input required autoComplete="name" placeholder="مانند رضا کریمی" value={newContact.full_name} onChange={event=>setNewContact(current=>({...current,full_name:event.target.value}))} className={inputCls}/></Field>
                    <Field label="شماره تماس متقاضی"><input required type="tel" autoComplete="tel" placeholder="09121234567" value={newContact.phone} onChange={event=>setNewContact(current=>({...current,phone:event.target.value}))} className={inputCls}/></Field>
                  </div> : pickedContact ? <div className="rounded-xl bg-secondary/50 p-3"><strong className="block text-sm">{pickedContact.full_name}</strong><span className="mt-1 block text-xs text-muted-foreground">{(pickedContact.phones || []).map((phone:Row)=>phone.phone).join("، ") || "شماره تماس ثبت نشده"}</span></div> : null}
                  <ContractContactPicker open={contactPickerOpen} csrfToken={csrfToken} subtitle="متقاضی را از اشخاص موجود انتخاب کنید؛ شخص تازه‌ای ساخته نمی‌شود." onClose={()=>setContactPickerOpen(false)} onSelect={person=>{setPickedContact(person);setContactMode("existing");updateCreate({contact:String(person.id)});setContactPickerOpen(false);}}/>

                </> : null}
              </section> : null}
              <section role="group" aria-labelledby="inquiry-initial-needs-title" className="form-section min-w-0 space-y-4 rounded-xl border border-border p-5 bg-card">
                <h4 id="inquiry-initial-needs-title" className="text-sm font-bold text-foreground"><span className="inline-flex items-center gap-2"><span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">{initialSectionNumber(inquiry ? (showInitialAssignment ? 2 : 1) : (showInitialAssignment ? 3 : 2))}</span>نیاز و بودجه</span></h4>
                {needsOperationAllowed && (!registrationReady || !selectableTypes.length) ? <div role="status" className="rounded-xl border p-3 text-sm">{registrationLoad.loading ? 'در حال بررسی محدودهٔ ثبت…' : registrationLoad.error || !registrationReady ? 'محدودهٔ ثبت دریافت نشد؛ دوباره تلاش کنید.' : 'رنج فعالی با نوع معامله و محلهٔ قابل ثبت برای شما تعریف نشده است.'}{!registrationLoad.loading ? <Btn color="light" onClick={()=>void registrationLoad.reload()}>تلاش دوباره</Btn> : null}</div> : null}
                {needsErrors.length ? <div ref={needsErrorRef} role="alert" tabIndex={-1} className="rounded-xl border border-destructive p-3 text-sm text-destructive"><p className="font-bold">نیاز و بودجه را اصلاح کنید</p><ul>{needsErrors.map(error=><li key={error}>{error}</li>)}</ul></div> : null}
                {inquiry && (!canEditNeeds || (inquiry.lead_status === "PENDING" && !inquiry.has_range_routes)) ? <div className="space-y-2 text-sm"><p>{inquiry.status !== "ACTIVE" ? "درخواست فعال نیست؛ نیاز و بودجه فقط قابل مشاهده است." : inquiry.lead_status === "PENDING" ? "درخواست در انتظار تأیید است؛ نیاز و بودجه فعلاً فقط قابل مشاهده است." : "نیاز و بودجه ثبت‌شده؛ ویرایش برای شما در وضعیت فعلی مجاز نیست."}</p>{!showInitialAssignment ? <InquiryNeedsSummary preferences={inquiry.preferences} dealTypes={dealTypes} districts={districts} propertyTypes={propertyTypes}/> : null}</div> : <>
                  <fieldset disabled={!canEditNeeds || busy} className="space-y-3"><NeedsEditor rows={needsRows} onChange={changeNeeds} dealTypes={dealTypes} districts={districts} propertyTypes={propertyTypes} coverage={registration}/></fieldset>
                  {!inquiry ? <details className="rounded-xl border p-3 bg-card"><summary className="cursor-pointer text-sm font-semibold">توضیحات بیشتر (اختیاری)</summary><div className="mt-3"><Field label="شرح اولیهٔ درخواست (اختیاری)"><textarea rows={3} value={createForm.description} onChange={event=>updateCreate({description:event.target.value})} className={`${inputCls} resize-none`}/></Field></div></details> : null}
                </>}
              </section>
              {!inquiry ? <p className="text-sm text-muted-foreground">بعد از ثبت، هر محله به رنج منطبق فرستاده می‌شود و مدیر همان رنج کارشناس را تعیین می‌کند.</p> : null}
              <CaseActionBar label="اقدام‌های ثبت متقاضی">
                {!inquiry ? <>
                <button form="inquiry-register-lead-form" type="submit" disabled={createDisabled} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"><Plus size="1.125rem" aria-hidden="true"/>{busy ? "در حال ثبت…" : "ثبت درخواست و ادامه"}</button>
                </> : showInitialAssignment && !reviewing && (inquiry.stage === "reception" || inquiry.stage === "assignment") ? <Btn disabled={busy || !staffAllowed || staffLoad.loading || Boolean(staffLoad.error) || !candidateUsers.some(person=>String(person.id)===assignForm.assigned_to) || !assignForm.assigned_to || !assignForm.due_at} onClick={()=>void run("درخواست تأیید و به کارشناس ارجاع شد.",()=>postAction(`/crm/api/inquiries/${inquiry.id}/${inquiry.lead_status === "PENDING" ? "accept_lead" : "assign"}/`,{version:inquiry.version,assigned_to:Number(assignForm.assigned_to),due_at:assignForm.due_at}))}>تأیید و ارجاع درخواست</Btn> : canEditNeeds ? <Btn disabled={busy} onClick={()=>void submitNeeds()}>ثبت نیاز و بودجه</Btn> : null}
                <Btn color="light" disabled={busy} onClick={()=>navigate("crm-inquiries",inquiry?.id)}>فهرست درخواست‌ها</Btn>
              </CaseActionBar>
            </form>
          ) : null}


          {step === "introductions" && inquiry && !can("introduction.view") ? <p role="status" className="rounded-xl border border-border bg-card p-4">مجوز مشاهده معرفی‌ها برای حساب شما فعال نیست.</p> : null}

          {step === "routing" ? <p role="status" className="rounded-xl border border-border p-4 text-sm">فایل‌های پیشنهادی پس از تکمیل ارجاع نیازها و تأیید درخواست در دسترس‌اند.</p> : null}
          {step === "viewings" && inquiry ? <IntroductionStatusFilter {...viewingFilter} kind="viewing"/> : null}
          <div className="space-y-4">
          {step === "matching" && inquiry ? (
            <div className="space-y-3">
              <Card className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong>تطبیق فایل‌ها</strong>
                  <p className="text-xs text-muted-foreground">تطبیق فقط خواندنی است و هیچ معرفی یا پرونده‌ای نمی‌سازد.</p>
                </div>
                {!optionalLoad.loading && !optionalLoad.error ? <Badge label={`${formatFaNumber(matches.length)} فایل بررسی شد`} variant="info" /> : null}
              </Card>
              <IntroductionFilePicker navigate={navigate} inquiryId={inquiry.id} preferences={inquiry.preferences} requestedNeeds={(inquiry.preferences || []).filter(preference=>preference.id!=null).map((preference,index)=>{const type=dealTypes.find(item=>Number(item.id)===Number(preference.deal_type));return {id:Number(preference.id),deal_type:Number(preference.deal_type),label:`نیاز ${(preference.need_number??index+1).toLocaleString('fa-IR')} · ${String(type?.inquiry_display_name || preference.deal_type_name || type?.display_name || type?.displayName || type?.name || 'نوع معامله')} · ${rangeLabel(preference.min_area,preference.max_area)}${preference.min_area!=null||preference.max_area!=null?' متر':''}`}})} csrfToken={csrfToken} matchesLoading={optionalLoad.loading} matchesError={optionalLoad.error} onReloadMatches={optionalLoad.reload}
                onEditNeeds={canEditNeeds ? () => setViewedStep("lead") : undefined}
                onContinueIntroduction={() => {setViewedStep("introductions");}}
                matches={matches}
                offerable={Boolean(canIntroduce)}
                blockedReason={!can("introduction.manage") ? "مجوز ثبت معرفی فایل برای حساب شما فعال نیست؛ از مدیر بخواهید دسترسی شما را بررسی کند." : inquiry.action_blocked_reasons?.can_create_introduction || undefined}
                onIntroduce={(match) => { setIntroTarget(match); setIntroOpen(true); }}
                busy={busy}
                pendingIntroduction={pendingIntroduction}
              />
            </div>
          ) : null}

          {step === "introductions" && inquiry && can("introduction.view") && !related.introductions.loading && !related.introductions.error ? <IntroductionNeedGroups inquiryId={inquiry.id} preferences={inquiry.preferences} rows={introductions} csrfToken={csrfToken}>{({rows:needIntroductions,filteredRows,filter})=><>
<fieldset disabled={!active || !can("introduction.manage")}><IntroductionsComparison introductions={needIntroductions} csrfToken={csrfToken} navigate={navigate} onChanged={async message=>{toast({type: 'success', message: message});await reload();await optionalLoad.reload();}}/></fieldset>
{filter}
<Card className="space-y-3">
            <h3 className="text-lg font-bold">معرفی‌شده‌ها</h3>
<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
{filteredRows.map(
            item => <div key={item.id} className="space-y-3"><PropertyFileActivityCard navigate={navigate} key={item.id} introductionState={item.introduction_state} availabilityMessage={item.availability_message} inquiryId={item.inquiry} file={item.property_file_card} title={item.property_file_title}>
              <Badge size="comfortable" label={`${item.status === "CLOSED" ? "بسته" : "باز"} · ${item.customer_interest === "INTERESTED" ? "علاقه‌مند" : item.customer_interest === "NOT_INTERESTED" ? "بدون علاقه" : "بی‌پاسخ"}`} variant={item.customer_interest === "NOT_INTERESTED" ? "danger" : item.customer_interest === "INTERESTED" ? "success" : "muted"}/>
              <IntroductionAdvisors introduction={item}/>
              {viewings.filter(viewing=>String(viewing.introduction)===String(item.id) && showIntroductionViewing(item,viewing)).map(viewing=><ViewingSummary key={viewing.id} viewing={viewing}/>)}
              <fieldset disabled={!active || !can("introduction.manage")}><IntroductionActions viewingBlocked={!canView || related.viewings.loading || Boolean(related.viewings.error)} introduction={item} csrfToken={csrfToken} currentUserId={currentUserId} hasViewing={viewings.some(viewing => viewing.result !== "CANCELLED" && needIntroductions.some(intro => String(intro.id) === String(viewing.introduction) && String(intro.property_file) === String(item.property_file)))} onChanged={async success => { toast({type: 'success', message: success}); await reload(); await optionalLoad.reload(); }}/></fieldset>
            </PropertyFileActivityCard>
              {item.status === "OPEN" && item.customer_interest === "INTERESTED" && (!item.introduction_state || ["AVAILABLE","NEGOTIATION"].includes(item.introduction_state)) ? <div className="space-y-2">
                <Btn color="light" disabled={!canDeal || busy || related.deals.loading || Boolean(related.deals.error)} aria-label={`${deals.some(deal=>String(deal.introduction)===String(item.id)) ? "ادامه مذاکره" : "رفتن به مذاکره"} برای ${item.property_file_title || "این فایل"}`} onClick={()=>{setDealBasis(`introduction:${item.id}`);setViewedStep("negotiation");}}>{deals.some(deal=>String(deal.introduction)===String(item.id)) ? "ادامه مذاکره" : "رفتن به مذاکره"}</Btn>
                <p className="text-xs text-muted-foreground">{!canDeal ? "مذاکره برای حساب شما در این پرونده مجاز نیست." : related.deals.loading ? "در حال دریافت مذاکره‌های این پرونده…" : related.deals.error ? "برای ادامه مذاکره، دریافت مذاکره‌ها را دوباره امتحان کنید." : "می‌توانید بدون ثبت بازدید به مذاکره بروید؛ شروع مذاکره در مرحله بعد تأیید می‌شود."}</p>
                {related.deals.error ? <Btn color="light" onClick={related.deals.reload}>تلاش دوباره دریافت مذاکره‌ها</Btn> : null}
                {related.viewings.error ? <Btn color="light" onClick={related.viewings.reload}>تلاش دوباره دریافت بازدیدها</Btn> : null}
                {!canView ? <p className="text-xs text-muted-foreground">ثبت بازدید برای حساب شما در این پرونده مجاز نیست.</p> : related.viewings.loading ? <p role="status" className="text-xs text-muted-foreground">در حال دریافت بازدیدهای این فایل…</p> : related.viewings.error ? <p className="text-xs text-muted-foreground">برای ثبت بازدید، دریافت بازدیدها را دوباره امتحان کنید.</p> : null}
              </div> : null}
            </div>)}
</div>
            {!needIntroductions.length ? <p className="text-sm text-muted-foreground">هنوز فایلی معرفی نشده است؛ فایل‌های پیشنهادی را بررسی کنید.</p> : null}
          </Card></>}</IntroductionNeedGroups> : null}

          {step === "viewings" && inquiry && !related.viewings.loading && !related.viewings.error ? (
            <Card className="space-y-3">
              <ViewingPrintSheet key={inquiry.id} viewings={scopedViewings} title={`${inquiry.code} · ${inquiry.contact_name}`}/>
              <section aria-label="برنامه‌ریزی بازدید" className="space-y-3 rounded-xl border p-4">
              <h3 className="font-bold">برنامه‌ریزی بازدید فایل</h3>
              {!canView ? <p className="text-sm text-muted-foreground">ثبت بازدید برای حساب شما در این پرونده مجاز نیست.</p> : null}
              {related.introductions.loading ? <p role="status">در حال دریافت معرفی‌ها برای انتخاب فایل…</p> : null}
              <Field label="معرفی مبنا">
                <UnifiedSelect aria-label="معرفی مبنا" disabled={!canView || busy || related.introductions.loading || Boolean(related.introductions.error)} value={viewingForm.introduction} onChange={(event) => setViewingForm({ ...viewingForm, introduction: event.target.value })} className={inputCls}>
                  <option value="">انتخاب معرفی</option>
                  {introductions.filter((item) => item.status === "OPEN" && item.customer_interest === "INTERESTED").map((item) => <option key={item.id} value={item.id}>{item.property_file_title}</option>)}
                </UnifiedSelect>
              </Field>
              {selectedIntro ? <p className="text-sm">فایل انتخاب‌شده: {selectedIntro.property_file_title || "فایل معرفی‌شده"}</p> : null}
              <fieldset disabled={!canView || busy || related.introductions.loading || Boolean(related.introductions.error)} className="space-y-3">
              <JalaliDateTimeInput name="scheduled_at" label="زمان بازدید" value={viewingForm.scheduled_at} onChange={(value) => setViewingForm((current) => ({ ...current, scheduled_at: value }))} required />
              <Field label="یادداشت بازدید (اختیاری)"><textarea value={viewingForm.notes} onChange={event=>setViewingForm(current=>({...current,notes:event.target.value}))} className={inputCls}/></Field>
              </fieldset>
              {selectedIntro?.status === "OPEN" && selectedIntro.customer_interest === "INTERESTED" ? <Btn
                disabled={!canView || !selectedIntro || !viewingForm.scheduled_at || busy || related.introductions.loading || Boolean(related.introductions.error) || viewings.some(viewing => viewing.result !== "CANCELLED" && introductions.some(intro => String(intro.id) === String(viewing.introduction) && String(intro.property_file) === String(selectedIntro.property_file)))}
                onClick={() => requestConfirm("ثبت بازدید", () => postAction("/crm/api/viewings/", { introduction: Number(viewingForm.introduction), scheduled_at: viewingForm.scheduled_at, notes: viewingForm.notes }))}
              >
                ثبت زمان بازدید
              </Btn> : <p className="text-sm text-muted-foreground">ابتدا علاقه‌مندی متقاضی به فایل را در معرفی ثبت کنید.</p>}
              {selectedIntro && viewings.some(viewing=>viewing.result !== "CANCELLED" && introductions.some(intro=>String(intro.id)===String(viewing.introduction) && String(intro.property_file)===String(selectedIntro.property_file))) ? <p className="text-sm text-muted-foreground">برای این فایل بازدید فعال ثبت شده است؛ از کارت بازدید موجود ادامه دهید.</p> : canView && selectedIntro && !viewingForm.scheduled_at ? <p className="text-sm text-muted-foreground">برای ثبت بازدید، زمان بازدید را وارد کنید؛ یادداشت اختیاری است.</p> : null}
              </section>
              <h3 className="font-bold">بازدیدهای ثبت‌شده</h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {viewingFilter.rows.map((viewing) => (
                  <PropertyFileActivityCard navigate={navigate} key={viewing.id} file={viewing.property_file_card} title={viewing.property_file_title}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>{formatJalaliDateTime(viewing.scheduled_at).full} · {viewing.result_display || "در انتظار نتیجه"}</span>
                      <Badge size="comfortable" {...viewingStatus(viewing)}/>
                    </div>
                    <fieldset disabled={!active || (!viewing.completed_at && !canView)}><ViewingActions viewing={viewing} csrfToken={csrfToken} onNegotiation={()=>{setDealBasis(`viewing:${viewing.id}`);setViewedStep("negotiation");}} existingDeal={deals.some(deal=>String(deal.viewing)===String(viewing.id))} onChanged={async()=>{await Promise.all([reload(),optionalLoad.reload()]);}}/></fieldset>
                  </PropertyFileActivityCard>
                ))}
                {!scopedViewings.length ? <p className="text-sm text-muted-foreground">برای این درخواست بازدیدی ثبت نشده است.</p> : null}
              </div>
            </Card>
          ) : null}

          {step === "negotiation" && inquiry && !related.deals.loading && !related.deals.error ? (
            <Card className="space-y-3">
              <h3 className="font-bold">شروع و پیگیری مذاکره</h3>
              {!canDeal ? <p className="text-sm text-muted-foreground">{inquiry.action_blocked_reasons?.can_create_deal || "شروع مذاکره تازه برای حساب شما در این پرونده مجاز نیست."}</p> : null}
              {!deals.length ? <p className="text-sm text-muted-foreground">هنوز مذاکره‌ای ثبت نشده است؛ یک معرفی علاقه‌مند یا بازدید انجام‌شده و مورد پسند را انتخاب کنید.</p> : null}
              {!related.introductions.loading && !related.introductions.error && !related.viewings.loading && !related.viewings.error && !introductions.some(item=>item.status === "OPEN" && item.customer_interest === "INTERESTED") && !scopedViewings.some(item=>item.completed_at && item.result === "INTERESTED") ? <p className="text-sm text-muted-foreground">مبنای آماده‌ای برای مذاکره وجود ندارد؛ ابتدا بازخورد علاقه‌مندی فایل را در معرفی‌ها ثبت کنید.</p> : null}
              <Field label="مبنای مذاکره">
                <UnifiedSelect aria-label="مبنای مذاکره" value={dealBasis} onChange={e=>setDealBasis(e.target.value)} className={inputCls} disabled={!canDeal || busy}>
                  <option value="">انتخاب معرفی یا بازدید</option>
                  {introductions.filter(item=>item.status === "OPEN" && item.customer_interest === "INTERESTED").map(item=><option key={`introduction:${item.id}`} value={`introduction:${item.id}`}>{item.property_file_title || "فایل"} · معرفی مستقیم (بدون الزام بازدید)</option>)}
                  {scopedViewings.filter(item=>item.completed_at && item.result === "INTERESTED").map(item=><option key={`viewing:${item.id}`} value={`viewing:${item.id}`}>{item.property_file_title || 'فایل'} · بازدید انجام‌شده {formatJalaliDateTime(item.completed_at).full}</option>)}
                </UnifiedSelect>
              </Field>
              <StartNegotiationAction disabled={!canDeal || !dealBasis || busy || (dealBasis.startsWith("introduction:") ? related.introductions.loading || Boolean(related.introductions.error) : related.viewings.loading || Boolean(related.viewings.error))} basis={dealBasis.startsWith('viewing:')?{viewing:Number(dealBasis.split(':')[1])}:{introduction:Number(dealBasis.split(':')[1])}} csrfToken={csrfToken} onChanged={async()=>{await Promise.all([reload(),optionalLoad.reload()]);}}/>
              <div className="space-y-2">
                {deals.map((deal) => (
                  <div key={deal.id} className="rounded-xl border p-3 text-sm bg-card">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>{deal.property_file_title} · {deal.stage_label || "مرحله نامشخص"}</span>
                      <div className="flex flex-wrap gap-2">
                        {canManageExistingDeal && !deal.result_only && deal.stage === "NEGOTIATION" ? <Btn color="light" onClick={() => requestConfirm("ثبت توافق", () => postAction(`/crm/api/deals/${deal.id}/succeed/`, { result_notes: "", version: deal.version, result_only: false }))}>ثبت توافق</Btn> : null}
                        {canManageExistingDeal && !deal.result_only && ["NEGOTIATION", "AGREED"].includes(deal.stage) ? <Btn color="light" onClick={() => setResultDealId(deal.id)}>ثبت عدم توافق</Btn> : null}
                      </div>
                    </div>
                    {deal.result_only && deal.result_notes?<p className="mt-2 whitespace-pre-wrap text-sm">نتیجه قرار: {deal.stage==="FINALIZED"?"موفق":"ناموفق"} · {deal.result_notes}</p>:null}
                    {!deal.result_only && deal.stage === "AGREED" ? <div className="mt-3 space-y-2"><p>توافق ثبت شده است؛ مرحله بعد تنظیم قرارداد توسط مسئول مجاز است.</p>{can("contract.manage") ? <Btn color="light" onClick={()=>navigate("crm-contracts")}>رفتن به قراردادها</Btn> : <p>برای تنظیم قرارداد با مدیر هماهنگ کنید.</p>}</div> : null}
                    <fieldset disabled={!canManageExistingDeal}><DealMeetingActions deal={deal} csrfToken={csrfToken} onChanged={async()=>{await Promise.all([reload(),optionalLoad.reload()]);}}>{canManageExistingDeal && deal.result_only && ["NEGOTIATION","AGREED"].includes(deal.stage)?<Btn color="light" onClick={()=>setResultDealId(deal.id)}>ثبت نتیجه</Btn>:null}</DealMeetingActions></fieldset>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}

          {inquiry && !can("contract.manage") ? <Card>مشاهده قراردادها برای حساب شما مجاز نیست؛ برای ادامه قرارداد با مسئول مجاز هماهنگ کنید.</Card> : null}
          {inquiry && can("contract.manage") ? (
            <Card className="space-y-3">
              <details open={contractsOpen} onToggle={event=>setContractsOpen(event.currentTarget.open)}><summary className="cursor-pointer font-bold">قراردادهای مرتبط ({related.contracts.loading ? "در حال دریافت" : related.contracts.error ? "دریافت نشد" : formatFaNumber(contracts.length)})</summary><div className="mt-3 space-y-3"><p className="text-sm">قرارداد مستقل از مراحل پرونده است؛ تنظیم و امضا توسط مسئول مجاز انجام می‌شود.</p>
              {related.contracts.loading?<p role="status">در حال دریافت قراردادها…</p>:null}
              {related.contracts.error?<div role="alert"><p>دریافت قراردادها انجام نشد؛ اطلاعات بخش‌های دیگر محفوظ است.</p><Btn onClick={related.contracts.reload}>تلاش دوباره دریافت قراردادها</Btn></div>:null}
              {contracts.map((contract) => (
                <div key={contract.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm bg-card">
                  <span>{contract.contract_number} · {contract.status_display || "وضعیت نامشخص"}</span>
                  <Btn color="light" onClick={() => navigate("crm-contracts", contract.id)} disabled={!isGeneralManager}>مشاهدهٔ قرارداد</Btn>
                </div>
              ))}
              {!related.contracts.loading && !related.contracts.error && !contracts.length && deals.some((deal) => deal.stage === "AGREED" && !deal.result_only) ? (
                <p className="text-xs text-muted-foreground">مذاکره در وضعیت توافق است؛ مسئول مجاز باید قرارداد را بسازد.</p>
              ) : null}
              {!related.contracts.loading && !related.contracts.error && !contracts.length && !deals.some((deal) => deal.stage === "AGREED" && !deal.result_only) ? <p className="text-xs text-muted-foreground">هنوز مذاکرهٔ توافق‌شده‌ای برای این درخواست ثبت نشده است.</p> : null}
              </div></details>
            </Card>
          ) : null}

          {!inquiry && step === "lead" ? null : null}
          </div>
        </div>

      </div>
      <InquiryDraftGuard dirty={!(resultDealId && deals.some(deal=>deal.id===resultDealId)) && (needsDirty || (!inquiryId && Boolean(newContact.full_name || newContact.phone || pickedContact || createForm.contact || createForm.description)))} busy={!resultDealId && busy}/>
      <InquiryDealResult deal={resultDealId ? deals.find(deal=>deal.id===resultDealId) || null : null} csrfToken={csrfToken} onClose={()=>setResultDealId(null)} externalDirty={needsDirty} onRefresh={related.deals.reload} onChanged={async()=>{await Promise.all([reload(),related.reload()]);toast({type: 'success', message: 'نتیجه مذاکره ثبت شد.'});}}/>
      <AccessibleModal open={Boolean(confirmAction)} title={confirmAction?.label || 'تأیید اقدام'} closeOnBackdrop={false} onClose={()=>{if(!busy)setConfirmAction(null);}}>
        <div className="space-y-4">{actionError?<p role="alert" className="text-destructive">{actionError}</p>:null}<p>«{confirmAction?.label}» برای همین پرونده ثبت می‌شود؛ سوابق حفظ می‌شوند.</p><div className="flex gap-2"><Btn disabled={busy} onClick={()=>{if(confirmAction)void run('انجام شد.',confirmAction.run);}}>{busy?'در حال ثبت…':'تأیید و ثبت'}</Btn><Btn color="light" disabled={busy} onClick={()=>setConfirmAction(null)}>انصراف</Btn></div></div>
      </AccessibleModal>
      {conflict?<div role="alert" className="rounded-xl border p-4 space-y-3"><p>اطلاعات تغییر کرده است. ورودی شما محفوظ است؛ وضعیت تازه را دریافت و پیش از اقدام دوباره بازبینی کنید.</p><Btn disabled={busy} onClick={async()=>{skipNeedsRefresh.current=true;await Promise.all([reload(),related.reload()]);}}>دریافت وضعیت تازه</Btn><label className="flex gap-2"><input type="checkbox" disabled={(conflictTarget.current?.kind === "deal" ? deals.find(item=>String(item.id)===conflictTarget.current?.id)?.version===conflictVersion || Boolean(related.deals.error) || related.deals.loading : inquiry?.version===conflictVersion || Boolean(error) || loading)} checked={conflictReviewed} onChange={e=>setConflictReviewed(e.target.checked)}/>وضعیت تازه و اثر اقدام را بازبینی کردم</label></div>:null}
      <IntroductionModal
        open={introOpen}
        match={introTarget}
        busy={busy}
        onClose={() => { if(!busy){setIntroOpen(false); setIntroTarget(null);} }}
        onConfirm={() => { if (introTarget) void introduce(introTarget); }}
      />
    </Shell>
  );
}
