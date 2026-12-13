import {VersionedTermsFields} from "../components/VersionedTermsFields";
import {buildAppraisalSupplies, buildAppraisalWorkspace, type AppraisalSupplyDraft} from "../lib/unrangedAppraisal";
import { AppraisalCompletionProgress } from "../components/AppraisalCompletionProgress";
import { InlineSupplyEditor } from "../components/InlineSupplyEditor";
import { isPropertyCompletionReady } from "../lib/completionState";
import {PropertyRequesterCard} from "../components/PropertyRequesterCard";
import {ClosePropertyCaseAction} from "../components/ClosePropertyCaseAction";
import {CaseReferralsModal,CaseSupplyManagementModal} from "../components/CaseReferralsModal";
import { useMarketingChannels, channelOptions } from "../../../shared/lib/marketingChannels";
import {CaseRangeField} from "../components/CaseRangeField";
import { UtmCoordinateInput } from "../../../shared/components/ui/UtmCoordinateInput";
import { replaceAppHistory } from "../../../shared/lib/appNavigationGuard";
import { PropertyAppraiserPicker, type NewAppraiser } from "../components/PropertyAppraiserPicker";
import { usePermissions } from "../../../shared/lib/permissions";
import { toast } from "../../../shared/lib/utils";
import { CaseActionBar } from "../components/CaseActionBar";
import { AssignmentDeadlineForm } from "../components/AssignmentDeadlineForm";
import { PropertyVideoUpload } from "../components/PropertyVideoUpload";
import { useWorkflowPolicy } from "../lib/workflowPolicy";
import { useErrorState } from "../../../shared/lib/useErrorState";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import {PersonalCaseNameButton} from "../components/PersonalCaseNameButton";
import { useAppraisalExpired } from "../components/AppraisalDeadline";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardList,
  UserPlus,
  UserCheck,
  House,
  GripVertical,
  Image as ImageIcon,
  Lock,
  MapPin,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Badge } from "../../../shared/components/ui/Badge";
import { EmptyState } from "../../../shared/components/ui/EmptyState";
import { LocationSelect, findLocationPath, useLocationTree } from "../../../shared/components/ui/LocationSelect";
import { useContactChoice } from "../components/ContactChoice";
import { ContractContactPicker } from "../components/ContractContactPicker";
import { DynamicAttributeFields } from "../../../shared/components/ui/DynamicAttributeFields";
import { Input } from "../../../shared/components/ui/Input";
import { FieldHint } from "../../../shared/components/ui/FieldHint";
import { JalaliDateTimeInput } from "../../../shared/components/ui/JalaliDateTimeInput";
import { PropertyMapPicker } from "../../../shared/components/ui/PropertyMapPicker";
import { apiErrorMessage, apiFetch, readJson } from "../../../shared/lib/apiClient";
import { useAttributeSchema, useBasicsCatalog } from "../../../shared/lib/useAttributeSchema";
import type { Role } from "../../../shared/lib/types";
import { AppraisalDetails } from "../components/AppraisalDetails";
import { AccessibleModal } from "../components/AccessibleModal";
import { Btn, Card, Field, Shell, inputCls } from "../components/CrmUIKit";
import { post, newIdempotencyKey } from "../lib/crmApi";
import { buildAssignableStaffOptions, type AssignableStaffRow } from "../lib/staffDomain";
import { useLoad } from "../lib/useCrmLoad";
import {
  DEFAULT_LEAD_SOURCE,
  STAGE_LABELS_FA,
  WIZARD_STEPS,
  clearSupplyDraft,
  computeStallInfo,
  deriveWizardStage,
  emitSupplyCountersRefresh,
  readSupplyDraft,
  stageGuidanceForRole,
  wizardStepIndex,
  writeSupplyDraft,
  type PropertyCaseRecord,
  type PropertyPartyRow,
  type WizardStepKey,
} from "../lib/supplyDomain";
import type { CrmPageProps, Row } from "../types";


type AppraisalDraftState = {
  contactMode: "new" | "existing";
  existingContactId: string;
  contactFullName: string;
  contactPhone: string;
  leadSource: string;
  leadSummary: string;
  salesRangeId: string;
  propertyTitle: string;
  districtId: string;
  provinceId: string;
  cityId: string;
  neighborhood: string;
  address: string;
  propertyType: string;
  propertyTypeRef: string;
  propertyUsageId: string;
  latitude: string;
  longitude: string;
  attributes: Record<string, unknown>;
  area: string;
  reportText: string;
  visitNotes: string;
  documentStatus: string;
  isComplete: boolean;
  parties: PropertyPartyRow[];
  ownershipVersion?: number;
};

const EMPTY_DRAFT: AppraisalDraftState = {
  contactMode: "new",
  existingContactId: "",
  contactFullName: "",
  contactPhone: "",
  leadSource: DEFAULT_LEAD_SOURCE,
  leadSummary: "",
  salesRangeId: "",
  propertyTitle: "",
  districtId: "",
  provinceId: "",
  cityId: "",
  neighborhood: "",
  address: "",
  propertyType: "APARTMENT",
  propertyTypeRef: "",
  propertyUsageId: "",
  latitude: "",
  longitude: "",
  attributes: {},
  area: "",
  reportText: "",
  visitNotes: "",
  documentStatus: "تک‌برگ",
  isComplete: true,
  parties: [{ fullName: "", phone: "", role: "OWNER", sharePercent: "100", isPrimary: true }],
};

function readInitialWizardUrlParams() {
  if (typeof window === "undefined") {
    return { caseId: "", reviewRequestId: "" };
  }
  const params = new URLSearchParams(window.location.search);
  return {
    caseId: params.get("id") || params.get("case") || params.get("reviewRequest") || "",
    reviewRequestId: params.get("reviewRequest") || "",
  };
}

function syncWizardUrlParams(caseId: string | number | null, opts?: { reviewRequest?: string | number | null }) {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams();
  if (caseId) params.set("id", String(caseId));
  if (opts?.reviewRequest) params.set("reviewRequest", String(opts.reviewRequest));
  const suffix = params.toString();
  replaceAppHistory({}, `/app/property-register/${suffix ? `?${suffix}` : ""}`);
}

export function PropertyRegisterPage({
  csrfToken,
  role,
  currentUserId,
  recordId,
  navigate,
  embedded,
}: CrmPageProps) {
  const typedRole = (role || "consultant") as Role;
  const { can, permissions } = usePermissions();
  const canAssignCase = permissions !== null && can("case.assign");
  const [appraisalDealTypeIds, setAppraisalDealTypeIds] = useState<number[]>([]);
  const [appraisalSupplies, setAppraisalSupplies] = useState<Record<number,AppraisalSupplyDraft>>({});
  const missionSaving = useRef(false);
  const missionRequest = useRef<{signature:string;key:string}|null>(null);
  const missionFileIds = useRef(new WeakMap<File,string>());
  const [missionSavedId, setMissionSavedId] = useState<number|null>(null);
  const canManageIntake = canAssignCase && can("case.accept_lead");
  const canViewContacts = permissions !== null && can("contact.view");
  const userKey = `${typedRole}:${currentUserId || "self"}`;

  const urlInit = useMemo(() => readInitialWizardUrlParams(), []);
  const [selectedCaseId, setSelectedCaseId] = useState<string>(recordId || urlInit.caseId || "");
  const [reviewSummaryOpen, setReviewSummaryOpen] = useState<boolean>(Boolean(urlInit.reviewRequestId));
  const [supplyFlowConfirmed, setSupplyFlowConfirmed] = useState(false);
  const [completionStage, setCompletionStage] = useState<number|null>(null);
  const [completedSupply, setCompletedSupply] = useState<{listing:number;deal_type_name:string} | null>(null);
  const [supplyEditorOpen, setSupplyEditorOpen] = useState(false);
  const [supplySummaryRevision, setSupplySummaryRevision] = useState(0);

  const [viewedStepOverride, setViewedStepOverride] = useState<WizardStepKey | null>(null);
  const [draft, setDraft] = useState<AppraisalDraftState>(EMPTY_DRAFT);
  const [restoredDraftAt, setRestoredDraftAt] = useState<string>("");
  const [gallery, setGallery] = useState<File[]>([]);
  const [videoFiles, setVideoFiles] = useState<File[]>([]);
  const [galleryError, setGalleryError] = useErrorState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageUploadKeys = useRef(new WeakMap<File, string>());
  const [galleryPreviews, setGalleryPreviews] = useState<Array<{ file: File; url: string }>>([]);
  const galleryPreviewUrls = useRef(new Map<File, string>());
  // Drag bookkeeping for the upload queue: which photo is being carried and which slot it is over.
  const [queueDragIndex, setQueueDragIndex] = useState<number | null>(null);
  const [queueDropIndex, setQueueDropIndex] = useState<number | null>(null);

  const [assigneeId, setAssigneeId] = useState("");
  const [contactPickerOpen, setContactPickerOpen] = useState(false);
  const [pickedContact, setPickedContact] = useState<Row | null>(null);
  function actionBar(children: React.ReactNode) {
    return <CaseActionBar label="اقدام‌های ثبت ملک">{children}</CaseActionBar>;
  }
  const receptionDefaultCase = useRef<number | null>(null);
  const [dueAt, setDueAt] = useState("");

  const channelState = useMarketingChannels(csrfToken);
  useEffect(() => {
    if (channelState.loading || channelState.error || selectedCaseId) return;
    const choices = channelOptions(channelState.rows, "incoming");
    if (!choices.some(row => row.code === draft.leadSource)) {
      const fallback = choices.find(row => row.code === DEFAULT_LEAD_SOURCE)?.code || choices[0]?.code || "";
      if (draft.leadSource !== fallback) setDraft(previous => ({ ...previous, leadSource: fallback }));
    }
  }, [channelState, selectedCaseId, draft.leadSource]);
  const { chooseContact, choiceDialog } = useContactChoice(csrfToken);
  const [busy, setBusy] = useState(false);

  const [formError, setFormError] = useErrorState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const actionSession = useRef(0);
  const previousCaseId = useRef(selectedCaseId);
  const permissionKey = permissions === null ? "unknown" : [...permissions].sort().join("|");
  useEffect(() => {
    actionSession.current += 1;
    missionSaving.current = false;
    missionRequest.current = null;
    setAppraisalSupplies({});
    setBusy(false);
    setCompletionStage(null);
    if (previousCaseId.current !== selectedCaseId) {
      previousCaseId.current = selectedCaseId;
      setReviewSummaryOpen(false);
      setSupplyFlowConfirmed(false);
      setCompletedSupply(null);
      setSupplyEditorOpen(false);
    }
    return () => { actionSession.current += 1; };
  }, [selectedCaseId, recordId, userKey, permissionKey]);


  const { tree: allLocations, loading: rawLocationLoading, resolveDistrict } = useLocationTree(csrfToken);
  // Appraisal location is independent of commercial range coverage.
  const locationTree = allLocations;
  const locationLoading = rawLocationLoading;
  const { catalog, loading: catalogLoading } = useBasicsCatalog(csrfToken);
  const selectedPropertyType = catalog?.propertyTypes.find(
    (item) => String(item.id) === draft.propertyTypeRef,
  );
  const selectedLocationNames = useMemo(() => {
    const province = locationTree.find((item) => String(item.id) === draft.provinceId);
    const city = province?.cities.find((item) => String(item.id) === draft.cityId);
    const district = city?.districts.find((item) => String(item.id) === draft.districtId);
    return {
      provinceName: province?.displayName,
      cityName: city?.displayName,
      districtName: district?.displayName,
    };
  }, [locationTree, draft.provinceId, draft.cityId, draft.districtId]);
  const mapPoint = useMemo<[number, number] | null>(() => {
    if (!draft.latitude.trim() || !draft.longitude.trim()) return null;
    const latitude = Number(draft.latitude);
    const longitude = Number(draft.longitude);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) return null;
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return null;
    return [latitude, longitude];
  }, [draft.latitude, draft.longitude]);

  // One object URL per queued photo, kept across re-renders: recreating them on every reorder made
  // the previews reload (and flicker) while a photo was being dragged.
  useEffect(() => {
    // Release the object URL of every photo that left the queue.
    for (const [file, url] of galleryPreviewUrls.current) {
      if (!gallery.includes(file)) {
        URL.revokeObjectURL(url);
        galleryPreviewUrls.current.delete(file);
      }
    }
    setGalleryPreviews(
      gallery.map((file) => {
        let url = galleryPreviewUrls.current.get(file);
        if (!url) {
          url = URL.createObjectURL(file);
          galleryPreviewUrls.current.set(file, url);
        }
        return { file, url };
      }),
    );
  }, [gallery]);

  useEffect(
    () => () => {
      for (const url of galleryPreviewUrls.current.values()) URL.revokeObjectURL(url);
      galleryPreviewUrls.current.clear();
    },
    [],
  );

  useEffect(() => {
    if (!draft.propertyTypeRef && catalog?.propertyTypes.length) {
      const first = catalog.propertyTypes[0];
      setDraft((previous) => ({
        ...previous,
        propertyTypeRef: String(first.id),
        propertyUsageId: String(first.propertyUsage ?? ""),
      }));
    }
  }, [catalog, draft.propertyTypeRef]);

  useEffect(() => {
    if (selectedPropertyType?.propertyUsage != null) {
      setDraft((previous) =>
        previous.propertyUsageId === String(selectedPropertyType.propertyUsage)
          ? previous
          : { ...previous, propertyUsageId: String(selectedPropertyType.propertyUsage) },
      );
    }
  }, [selectedPropertyType]);

  useEffect(() => {
    if (recordId && recordId !== selectedCaseId) {
      setSelectedCaseId(recordId);
    }
  }, [recordId]);

  const caseDetailUrl = selectedCaseId ? `/crm/api/property-cases/${selectedCaseId}/` : "";
  const assignableStaffUrl = selectedCaseId ? `/crm/api/property-cases/${selectedCaseId}/assignable-staff/` : "";
  const baseUrls = [
    ...(canViewContacts ? ["/crm/api/contacts/"] : []),
    // The ranges this user may work in, so a consultant without an assignment is told before
    // filling the whole lead form instead of losing it to a 400 at the last click.
    "/crm/api/scopes/form-options/",
    ...(caseDetailUrl ? [caseDetailUrl] : []),
    // Only a range manager (or a general manager) may read the candidate list, and only they see
    // the assignment form, so the request is scoped to them to keep the page error-free otherwise.
    ...(assignableStaffUrl && canAssignCase ? [assignableStaffUrl] : []),
  ];
  const { data, error, loading, reload } = useLoad(baseUrls, csrfToken, [selectedCaseId, canAssignCase]);

  const activeCase = caseDetailUrl ? ((data[caseDetailUrl] || null) as PropertyCaseRecord | null) : null;
  const rangedAppraiserCompletion = Boolean(activeCase?.sales_range && currentUserId && String(activeCase.assigned_to) === String(currentUserId) && isPropertyCompletionReady(activeCase));
  const showSupplyManagement = (supplyFlowConfirmed || rangedAppraiserCompletion) && permissions !== null && can("case.view") && can("listing.view");
  const appraisalExpired = useAppraisalExpired(activeCase);
  const contacts = (canViewContacts ? data["/crm/api/contacts/"] || [] : []) as Row[];
  const selectedExistingContact = canViewContacts ? contacts.find(person => String(person.id) === draft.existingContactId) || (String(pickedContact?.id) === draft.existingContactId ? pickedContact : null) : null;
  const activeScopes = ((data["/crm/api/scopes/form-options/"] || []) as Array<{ id: number; name: string; is_active?: boolean }>).filter(
    (scope) => scope.is_active !== false,
  );


  const propId = activeCase?.resulting_property ?? null;
  const propDetailUrl = propId ? `/properties/api/properties/${propId}/` : "";
  const canLoadProperty = Boolean(propId && !(reviewSummaryOpen && activeCase?.status !== "COMPLETED") && (activeCase?.status !== "COMPLETED" || activeCase.can_view_property || activeCase.can_edit_appraisal === true));
  const propLoad = useLoad(
    canLoadProperty ? [propDetailUrl] : [],
    csrfToken,
    [propId, activeCase?.version, canLoadProperty],
  );
  const loadedProperty = propId ? (propLoad.data[propDetailUrl] as Row | undefined) : undefined;
  const existingImages = Array.isArray(loadedProperty?.images) ? loadedProperty.images as Array<{ id: number; url: string }> : [];
  const existingImageCount = existingImages.length;

  const serverStep = deriveWizardStage(activeCase);
  const currentStep = viewedStepOverride || serverStep;
  const activeStepRef = useRef<HTMLButtonElement | null>(null);
  const isAssignee = currentUserId != null && activeCase?.assigned_to != null && String(activeCase.assigned_to) === String(currentUserId);
  const canFinalizeAppraisal = can("case.appraise") && Boolean(activeCase?.status === "ACTIVE" && (activeCase.can_finalize ?? (isAssignee && !appraisalExpired)));
  const missionInstruction = activeCase?.unranged_appraisal;
  const mission = missionInstruction && !missionInstruction.submitted_at && isAssignee ? missionInstruction : null;
  const missionLocked = Boolean(missionInstruction && (isAssignee || String(missionInstruction.submitted_by) === String(currentUserId)) && (missionInstruction.submitted_at || missionSavedId === activeCase?.id));
  const canEditAppraisal = !missionLocked && can("case.appraise") && (activeCase?.can_edit_appraisal ?? canFinalizeAppraisal);
  const { schema: propertySchema, loading: schemaLoading } = useAttributeSchema(
    "property", canEditAppraisal ? draft.propertyTypeRef : loadedProperty?.propertyTypeRef, csrfToken,
  );
  const policy = useWorkflowPolicy();
  const serverIndex = wizardStepIndex(serverStep);
  const currentIndex = wizardStepIndex(currentStep);
  useEffect(() => {
    activeStepRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [currentStep]);
  const isViewingPast = currentIndex < serverIndex;
  const isViewingFuture = currentIndex > serverIndex;
  const guidance = stageGuidanceForRole(activeCase, typedRole, currentUserId);
  const activeScopeIds = activeScopes.map((scope) => String(scope.id));
  const canCreateAppraisalSupplies = canManageIntake && can("listing.create") && can("property_file.assign");
  const missionTypesLoad = useLoad(!selectedCaseId && canCreateAppraisalSupplies ? ["/crm/api/deal-types/"] : [], csrfToken);
  const missionTypes = ((missionTypesLoad.data["/crm/api/deal-types/"] || []) as Row[]).filter(item=>item.is_active !== false && item.published_version);
  const allowUnrangedCase = can("case.assign") && can("case.accept_lead");
  const selectedScopeId = activeScopeIds.includes(draft.salesRangeId) ? draft.salesRangeId : !allowUnrangedCase && activeScopes.length === 1 ? String(activeScopes[0].id) : "";
  const selectedScope = activeScopes.find((scope) => String(scope.id) === selectedScopeId) ?? null;
  const skipsReception = activeCase ? Boolean(activeCase.lead_auto_accepted) : canManageIntake || !selectedScopeId || policy?.auto_accept_property_leads === true;
  const visibleSteps = WIZARD_STEPS.filter(step => step.key !== "reception" || !skipsReception);
  const firstStepStaffUrl = !activeCase && !loading && canManageIntake && can("case.assign")
    ? selectedScope ? `/crm/api/scopes/${selectedScope.id}/assignable-staff/`
      : "/crm/api/scopes/assignable-staff/"
    : "";
  const firstStepStaffLoad = useLoad(firstStepStaffUrl ? [firstStepStaffUrl] : [], csrfToken);
  const assignableStaff = buildAssignableStaffOptions(
    (activeCase ? data[assignableStaffUrl] : firstStepStaffLoad.data[firstStepStaffUrl]) as AssignableStaffRow[] | undefined,
    currentUserId,
  );
  const canAssignToSelf = assignableStaff.some(person => String(person.id) === String(currentUserId));
  const createAppraiser = async (payload: NewAppraiser) => {
    if (typedRole !== "admin" || !can("consultant.manage")) throw new Error("ساخت مسئول پرونده فقط برای مدیرکل مجاز است.");
    const response = await apiFetch("/accounts/staff/", {method: "POST", body: JSON.stringify({...payload, role: "AGENT", full_name: `${payload.first_name} ${payload.last_name}`, is_active: true})}, csrfToken);
    const person = await readJson(response);
    if (!response.ok) throw new Error(apiErrorMessage(person, "ساخت مسئول پرونده انجام نشد."));
    if (!person?.user?.id) throw new Error("حساب ساخته شد اما شناسه حساب در پاسخ موجود نیست؛ از فهرست مسئولان پرونده بررسی کنید.");
    void firstStepStaffLoad.reload();
    return {id: person.user.id, full_name: person.full_name, role: person.user.role};
  };
  const staffLoading = activeCase ? loading && !assignableStaff.length : firstStepStaffLoad.loading;
  const staffAvailabilityError = canManageIntake && !activeCase && !loading && !staffLoading
    ? firstStepStaffLoad.error || (!firstStepStaffUrl
      ? "فهرست مسئولان پرونده در دسترس نیست؛ رنج فعالی برای دریافت فهرست مشخص نشده است."
      : !assignableStaff.length ? "کارشناس فعالی برای این ارجاع در دسترس نیست." : "")
    : "";
  useEffect(() => { if (!activeCase) setAssigneeId(""); }, [selectedScopeId]);
  const staffIds = assignableStaff.map(person => String(person.id)).join(",");
  useEffect(() => {
    if (!activeCase || activeCase.stage !== "reception" && activeCase.stage !== "assignment") return;
    const creatorId = String(activeCase.created_by || "");
    if (!staffIds) { setAssigneeId(""); return; }
    const isNewCase = receptionDefaultCase.current !== activeCase.id;
    receptionDefaultCase.current = activeCase.id;
    setAssigneeId(current => !isNewCase && staffIds.split(",").includes(current) ? current : staffIds.split(",").includes(creatorId) ? creatorId : "");
  }, [activeCase?.id, activeCase?.created_by, staffIds]);

  useEffect(() => {
    setViewedStepOverride(null);
    setGallery([]);
    setVideoFiles([]);
    setGalleryError("");
  }, [serverStep, selectedCaseId]);

  // Restore after the initial tree load; merging a newly added district must not reset the active draft.
  useEffect(() => {
    const leadPhone = activeCase?.contact_phone || activeCase?.contact_phones?.[0] || "";
    const fillLeadPhone = (parties: PropertyPartyRow[]) => parties.map(party =>
      activeCase?.contact != null && party.contactId != null && String(party.contactId) === String(activeCase.contact) && !party.phone?.trim()
        ? { ...party, phone: leadPhone }
        : party,
    );
    const saved = readSupplyDraft<AppraisalDraftState>(userKey, selectedCaseId || null);
    if (saved && (!activeCase || activeCase.stage === "appraisal" || activeCase.stage === "acceptance")) {
      setDraft({
        ...EMPTY_DRAFT,
        ...saved.fields,
        parties: fillLeadPhone(saved.fields.parties || EMPTY_DRAFT.parties),
        leadSource: String((saved.fields as Partial<AppraisalDraftState>).leadSource || DEFAULT_LEAD_SOURCE),
        salesRangeId: String((saved.fields as Partial<AppraisalDraftState>).salesRangeId ?? ""),
        ...findLocationPath(locationTree, (saved.fields as Partial<AppraisalDraftState>).districtId),
      });
      setRestoredDraftAt(saved.savedAt);
      return;
    }
    setRestoredDraftAt("");
    if (activeCase) {
      const propParties = Array.isArray(loadedProperty?.parties) && loadedProperty.parties.length
        ? (loadedProperty.parties as PropertyPartyRow[])
        : [
            {
              contactId: activeCase.contact,
              fullName: activeCase.contact_name || "",
              phone: leadPhone,
              role: "OWNER" as const,
              sharePercent: "100",
              isPrimary: true,
            },
          ];
      setDraft({
        ...EMPTY_DRAFT,
        propertyTitle: activeCase.property_title || "",
        districtId: loadedProperty?.districtId ? String(loadedProperty.districtId) : "",
        ...findLocationPath(locationTree, loadedProperty?.districtId),
        neighborhood: String(loadedProperty?.neighborhood || ""),
        address: String(loadedProperty?.address || loadedProperty?.fullAddress || ""),
        propertyType: String(loadedProperty?.type || "APARTMENT"),
        propertyTypeRef: loadedProperty?.propertyTypeRef ? String(loadedProperty.propertyTypeRef) : "",
        propertyUsageId: loadedProperty?.propertyUsage ? String(loadedProperty.propertyUsage) : "",
        latitude: loadedProperty?.latitude != null ? String(loadedProperty.latitude) : "",
        longitude: loadedProperty?.longitude != null ? String(loadedProperty.longitude) : "",
        attributes: (loadedProperty?.attributes && typeof loadedProperty.attributes === "object"
          ? loadedProperty.attributes
          : {}) as Record<string, unknown>,
        area: loadedProperty?.area ? String(loadedProperty.area) : "",
        reportText: activeCase.appraisal?.report_text || "",
        visitNotes: activeCase.appraisal?.visit_notes || "",
        documentStatus: String(activeCase.appraisal?.findings?.document_status || "تک‌برگ"),
        isComplete: activeCase.appraisal?.is_complete ?? true,
        parties: fillLeadPhone(propParties),
        ownershipVersion: Number(loadedProperty?.ownershipVersion||0),
      });
    } else {
      setDraft(EMPTY_DRAFT);
    }
  }, [userKey, selectedCaseId, activeCase?.id, activeCase?.version, activeCase?.contact_phone, loadedProperty, locationLoading]);

  useEffect(() => {
    if (canViewContacts) return;
    setContactPickerOpen(false);setPickedContact(null);
    if (selectedCaseId) return;
    setDraft(previous => {
      if (previous.contactMode !== "existing" && !previous.existingContactId) return previous;
      const sanitized = {...previous, existingContactId: "", ...(previous.contactMode === "existing" ? {contactFullName: "", contactPhone: ""} : {})};
      writeSupplyDraft(userKey, null, sanitized as unknown as Record<string, unknown>, null);
      return sanitized;
    });
  }, [canViewContacts, selectedCaseId, userKey]);

  function updateDraft<K extends keyof AppraisalDraftState>(key: K, value: AppraisalDraftState[K]) {
    setDraft((prev) => {
      const next = { ...prev, [key]: value };
      writeSupplyDraft(
        userKey,
        selectedCaseId || null,
        next as unknown as Record<string, unknown>,
        activeCase?.version ?? null,
      );
      return next;
    });
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }
  }

  function updateAttribute(name: string, value: unknown) {
    updateDraft("attributes", { ...draft.attributes, [name]: value });
    setFieldErrors((previous) => {
      if (!(name in previous)) return previous;
      const next = { ...previous };
      delete next[name];
      return next;
    });
  }

  function addMediaFiles(files: File[]) {
    const videos = files.filter(file => file.type.startsWith("video/") || /\.(mp4|webm|mov|avi|mkv)$/i.test(file.name));
    const photos = files.filter(file => !videos.includes(file));
    if (photos.length) addGalleryFiles(photos);
    if (videos.length) {
      const count = Array.isArray(loadedProperty?.videos) ? loadedProperty.videos.length : 0;
      const accepted = [...videoFiles]; const errors: string[] = [];
      for (const file of videos) {
        if (!/\.(mp4|webm)$/i.test(file.name) || !file.size || file.size > 50 * 1024 * 1024) {errors.push(`${file.name}: ویدئو باید MP4 یا WebM و حداکثر ۵۰ مگابایت باشد.`);continue;}
        if (accepted.some(item => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified)) continue;
        if (count + accepted.length >= 3) {errors.push("حداکثر سه ویدئو برای هر ملک مجاز است.");break;}
        accepted.push(file);
      }
      setVideoFiles(accepted);
      if (errors.length) setGalleryError(errors.join(" "));
    }
  }

  function addGalleryFiles(files: File[]) {
    setGalleryError("");
    const existingKeys = new Set(gallery.map((file) => `${file.name}:${file.size}:${file.lastModified}`));
    const accepted: File[] = [];
    const errors: string[] = [];
    for (const file of files) {
      const extOk = /\.(jpe?g|png|webp)$/i.test(file.name);
      const mimeOk = !file.type || ["image/jpeg", "image/png", "image/webp"].includes(file.type);
      if (!extOk || !mimeOk) {
        errors.push(`«${file.name}» فرمت مجاز ندارد.`);
      } else if (file.size > 5 * 1024 * 1024) {
        errors.push(`«${file.name}» بیش از ۵ مگابایت است.`);
      } else if (existingKeys.has(`${file.name}:${file.size}:${file.lastModified}`)) {
        errors.push(`«${file.name}» تکراری است.`);
      } else {
        existingKeys.add(`${file.name}:${file.size}:${file.lastModified}`);
        accepted.push(file);
      }
    }
    const remaining = Math.max(0, 30 - existingImageCount - gallery.length);
    if (accepted.length > remaining) errors.push(`برای این ملک حداکثر ${remaining} تصویر دیگر مجاز است.`);
    const clipped = accepted.slice(0, remaining);
    if (clipped.length) setGallery((previous) => [...previous, ...clipped]);
    if (errors.length) setGalleryError(errors.join(" "));
  }

  function moveGalleryItem(from: number, to: number) {
    if (from === to) return;
    // Both bounds are clamped so a drop outside the strip can never drop the photo.
    const target = Math.max(0, Math.min(to, gallery.length - 1));
    if (from < 0 || from >= gallery.length) return;
    setGallery((previous) => {
      const next = [...previous];
      const [moved] = next.splice(from, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }

  function validateDynamicAttributes() {
    const errors: Record<string, string> = {};
    const fields = [...(propertySchema?.fields || []), ...(propertySchema?.facilities || [])];
    for (const field of fields) {
      if (field.isCore || !field.isRequired) continue;
      const value = draft.attributes[field.name];
      if (value == null || value === "" || (Array.isArray(value) && value.length === 0)) {
        errors[field.name] = `تکمیل «${field.displayName}» الزامی است.`;
      }
    }
    return errors;
  }

  async function handleCreateLead(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !can("case.create")) return;
    const session = actionSession.current;
    setFormError("");

    const errs: Record<string, string> = {};
    if (channelState.loading || channelState.error || !channelOptions(channelState.rows, "incoming").some(row => row.code === draft.leadSource)) {
      setFormError(channelState.error || "یک منبع ورودی فعال انتخاب کنید.");
      return;
    }
    if (draft.contactMode === "existing") {
      if (!canViewContacts) errs.existingContactId = "مجوز انتخاب اشخاص موجود را ندارید؛ برای ثبت شخص تازه، گزینهٔ ثبت شخص جدید را صریحاً انتخاب کنید.";
      else if (!draft.existingContactId) errs.existingContactId = "یک شخص موجود از فهرست انتخاب کنید.";
    } else {
      if (!draft.contactFullName.trim()) errs.contactFullName = "نام کامل مالک یا متقاضی ثبت الزامی است.";
      if (!draft.contactPhone.trim()) errs.contactPhone = "ثبت حداقل یک شماره تماس معتبر الزامی است.";
    }
    if (!allowUnrangedCase && !selectedScopeId) errs.salesRangeId = activeScopes.length ? "رنج پرونده را انتخاب کنید." : "برای ثبت پرونده باید عضو یک رنج فعال باشید.";
    if (!draft.leadSummary.trim()) errs.leadSummary = "خلاصهٔ اولیهٔ ملک را وارد کنید.";
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    if (canManageIntake && can("case.assign") && !assigneeId && !canAssignToSelf) {
      setFormError("مسئول پرونده را از فهرست افراد مجاز انتخاب کنید.");
      return;
    }
    setBusy(true);
    try {
      const payload: Row = {
        lead_source: draft.leadSource,
        description: draft.leadSummary.trim(),
      };
      payload.sales_range = selectedScope?.id ?? null;
      if (!selectedScopeId && canManageIntake && !canCreateAppraisalSupplies) throw new Error("برای ثبت کارشناسی بدون رنج، مجوز ایجاد عرضه و تعیین مسئول عرضه لازم است؛ یک رنج انتخاب کنید یا با مدیر سیستم تماس بگیرید.");
      if (!selectedScopeId && canCreateAppraisalSupplies) {
        if (!appraisalDealTypeIds.length) throw new Error("نوع‌های عرضهٔ موردنیاز کارشناسی را انتخاب کنید.");
        payload.appraisal_deal_type_ids = appraisalDealTypeIds;
      }
      if (canManageIntake && assigneeId) {
        if (!dueAt || !Number.isFinite(new Date(dueAt).getTime()) || new Date(dueAt).getTime() <= Date.now()) throw new Error("مهلت آینده برای مسئول پرونده الزامی است.");
        payload.case_owner = Number(assigneeId);
        payload.assigned_to = Number(assigneeId);
        if (dueAt) payload.due_at = new Date(dueAt).toISOString();
      }
      if (draft.contactMode === "existing") {
        payload.contact = Number(draft.existingContactId);
      } else {
        const choice = canViewContacts ? await chooseContact(draft.contactPhone.trim()) : null;
        if (actionSession.current !== session || choice === undefined) return;
        if (choice) payload.contact = Number(choice.id);
        else {
          payload.contact_full_name = draft.contactFullName.trim();
          payload.contact_phone = draft.contactPhone.trim();
        }
      }
      const created = (await post(csrfToken, "/crm/api/property-cases/", payload)) as PropertyCaseRecord;
      if (actionSession.current !== session) return;
      clearSupplyDraft(userKey, null);
      setSelectedCaseId(String(created.id));
      syncWizardUrlParams(created.id);
      emitSupplyCountersRefresh();
      toast({type: 'success', message: `پرونده ${created.code} ایجاد شد و به مرحلهٔ «${STAGE_LABELS_FA[created.stage]}» وارد گردید.`});
      reload();
    } catch (err) {
      if (actionSession.current === session) setFormError(err instanceof Error ? err.message : "ثبت اولیهٔ پرونده ناموفق بود.");
    } finally {
      if (actionSession.current === session) setBusy(false);
    }
  }

  async function handleSaveAppraisal(submitAfterSave: boolean) {
    if (missionSaving.current || busy || !activeCase || !canEditAppraisal || (submitAfterSave && !canFinalizeAppraisal)) return;
    const session = actionSession.current;
    if (propId && !loadedProperty) { setFormError("ابتدا اطلاعات ملک باید دریافت شود؛ دوباره تلاش کنید."); return; }
    setFormError("");

    const errs: Record<string, string> = {};
    if (channelState.loading || channelState.error || !channelOptions(channelState.rows, "incoming").some(row => row.code === draft.leadSource)) {
      setFormError(channelState.error || "یک منبع ورودی فعال انتخاب کنید.");
      return;
    }
    if (submitAfterSave) {
      if (!draft.address.trim()) errs.address = "نشانی دقیق ملک الزامی است.";
      if (!draft.provinceId) errs.provinceId = "انتخاب استان الزامی است.";
      if (!draft.cityId) errs.cityId = "انتخاب شهر الزامی است.";
      if (!draft.districtId) errs.districtId = "انتخاب محله الزامی است.";
      if (catalog?.propertyTypes.length && !draft.propertyTypeRef) errs.propertyTypeRef = "انتخاب نوع مرجع ملک الزامی است.";
      if (!draft.area || Number(draft.area) <= 0) errs.area = "متراژ ملک باید عددی بزرگ‌تر از صفر باشد.";
      if (!draft.reportText.trim()) errs.reportText = "متن گزارش کارشناسی الزامی است.";
      if (schemaLoading) errs.attributes = "لطفاً تا بارگذاری ویژگی‌های نوع ملک صبر کنید.";
      Object.assign(errs, validateDynamicAttributes());
    }
    const hasLatitude = draft.latitude.trim() !== "";
    const hasLongitude = draft.longitude.trim() !== "";
    if (hasLatitude !== hasLongitude) {
      errs.latitude = "برای ثبت موقعیت، هر دو مختصات عرض و طول را وارد کنید.";
    } else if (hasLatitude && hasLongitude) {
      const latitude = Number(draft.latitude);
      const longitude = Number(draft.longitude);
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) errs.latitude = "عرض جغرافیایی معتبر نیست.";
      if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) errs.longitude = "طول جغرافیایی معتبر نیست.";
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setFormError(`لطفاً خطاهای فرم را اصلاح کنید: ${Object.values(errs).join(" ")}`);
      return;
    }
    setGalleryError("");

    if (mission) missionSaving.current = true;
    setBusy(true);
    try {
      const validParties: Row[] = [];
      for (const party of draft.parties.filter((p) => p.fullName.trim())) {
        let contactId = party.contactId;
        if (!contactId && party.phone.trim()) {
          const choice = canViewContacts ? await chooseContact(party.phone.trim()) : null;
          if (actionSession.current !== session || choice === undefined) return;
          contactId = choice ? Number(choice.id) : undefined;
        }
        validParties.push({
          ...(contactId ? { contact: contactId } : {}),
          full_name: party.fullName.trim(), phone: party.phone.trim(), role: party.role,
          share_percent: party.sharePercent ? Number(party.sharePercent) : null,
          is_primary: Boolean(party.isPrimary),
        });
      }
      if (submitAfterSave) setCompletionStage(0);
      const workspaceBody: Row = {
        address: draft.address.trim(),
        neighborhood: draft.neighborhood.trim(),
        district: draft.districtId ? Number(draft.districtId) : null,
        property_type: draft.propertyType,
        property_type_ref: draft.propertyTypeRef ? Number(draft.propertyTypeRef) : null,
        property_usage: draft.propertyUsageId ? Number(draft.propertyUsageId) : null,
        latitude: draft.latitude.trim() ? Number(draft.latitude) : null,
        longitude: draft.longitude.trim() ? Number(draft.longitude) : null,
        attributes: draft.attributes,
        area: draft.area ? Number(draft.area) : 0,
        report_text: draft.reportText.trim(),
        visit_notes: draft.visitNotes.trim(),
        findings: { document_status: draft.documentStatus },
        is_complete: submitAfterSave ? true : draft.isComplete,
        parties: validParties,
        ownership_version: draft.ownershipVersion||0,
        version: activeCase.version,
      };
      const workspaceUrl = `/crm/api/property-cases/${activeCase.id}/save_workspace/`;
      let saved: PropertyCaseRecord;
      if (mission) {
        workspaceBody.is_complete = true;
        workspaceBody.appraisal_supplies = buildAppraisalSupplies(mission.requirements, appraisalSupplies);
        const signature = JSON.stringify([session,workspaceUrl,workspaceBody,[gallery,videoFiles].map(files=>files.map(file=>{
          let identity=missionFileIds.current.get(file);
          if (!identity) {identity=newIdempotencyKey();missionFileIds.current.set(file,identity);}
          return [identity,file.name,file.type,file.size,file.lastModified];
        }))]);
        if (missionRequest.current?.signature !== signature) missionRequest.current={signature,key:newIdempotencyKey()};
        const response = await apiFetch(workspaceUrl, {method:"POST",body:buildAppraisalWorkspace(workspaceBody,gallery,videoFiles),headers:{"Idempotency-Key":missionRequest.current.key}}, csrfToken);
        const data = await readJson(response);
        if (!response.ok) throw new Error(apiErrorMessage(data,"ثبت یکپارچهٔ کارشناسی ناموفق بود."));
        saved = data as PropertyCaseRecord;
      } else saved = await post(csrfToken,workspaceUrl,workspaceBody) as PropertyCaseRecord;
      if (actionSession.current !== session) return;

      if (mission) {
        setMissionSavedId(activeCase.id);
        setGallery([]); setVideoFiles([]);
        clearSupplyDraft(userKey, activeCase.id);
        emitSupplyCountersRefresh(); reload(); propLoad.reload();
        toast({type:'success',message:'کارشناسی و عرضه‌ها ثبت شدند؛ ویرایش کارشناسی قفل شد. مسئولیت عرضه‌ها با مدیر ثبت‌کننده است.'});
        return;
      }
      if (submitAfterSave) setCompletionStage(1);
      if (gallery.length > 0 || videoFiles.length > 0) {
        const propertyId = String(saved.property_id ?? saved.resulting_property ?? "");
        if (!propertyId) {
          setFormError("ملک ذخیره شد اما شناسهٔ آن برای بارگذاری تصویر دریافت نشد؛ پرونده برای بررسی ارسال نشد.");
          reload();
          return;
        }
        for (const file of [...gallery, ...videoFiles]) {
          if (actionSession.current !== session) return;
          const isVideo = videoFiles.includes(file);
          const formData = new FormData();
          formData.append(isVideo ? "videos" : "images", file);
          let idempotencyKey = imageUploadKeys.current.get(file);
          if (!idempotencyKey) {
            idempotencyKey = typeof crypto !== "undefined" && "randomUUID" in crypto
              ? crypto.randomUUID()
              : `${file.name}:${file.size}:${file.lastModified}:${Math.random().toString(36).slice(2)}`;
            imageUploadKeys.current.set(file, idempotencyKey);
          }
          try {
            const response = await apiFetch(
              `/properties/api/properties/${propertyId}/${isVideo ? "videos" : "images"}/`,
              { method: "POST", body: formData, headers: { "Idempotency-Key": idempotencyKey } },
              csrfToken,
            );
            const responseData = await readJson(response);
            if (actionSession.current !== session) return;
            if (!response.ok) throw new Error(apiErrorMessage(responseData, "بارگذاری رسانه ناموفق بود."));
            if (isVideo) setVideoFiles(previous => previous.filter(queued => queued !== file));
            else setGallery((previous) => previous.filter((queued) => queued !== file));
          } catch (err) {
            if (actionSession.current !== session) return;
            setGalleryError(err instanceof Error ? err.message : "بارگذاری تصاویر و ویدئوها کامل نشد.");
            toast({type: 'warning', message: "اطلاعات کارشناسی ذخیره شد، اما همهٔ تصاویر و ویدئوها بارگذاری نشدند. فایل‌های باقی‌مانده را دوباره بارگذاری کنید؛ تأیید خودکار هنوز انجام نشده است."});
            reload();
            propLoad.reload();
            return;
          }
        }
      }

      if (submitAfterSave) {
        setCompletionStage(2);
        const reviewResp = (await post(
          csrfToken,
          `/crm/api/property-cases/${activeCase.id}/finalize-appraisal/`,
          { version: saved.version },
        )) as { version?: number; completion?: {status:string;property_id:number;supply_flow?:boolean;supplies:Array<{listing:number;deal_type_name:string;can_edit_supply?:boolean}>} };
        if (actionSession.current !== session) return;
        if (reviewResp.completion?.status !== "COMPLETED" || !reviewResp.completion.property_id) {
          throw new Error("تأیید نهایی ساخت ملک دریافت نشد؛ اطلاعات پرونده را تازه کنید.");
        }
        const readySupplies = reviewResp.completion.supplies.filter(item => item.can_edit_supply && Number(item.listing)>0);
        setSupplyFlowConfirmed(reviewResp.completion.supply_flow === true);
        setCompletedSupply(readySupplies.length===1 ? readySupplies[0] : null);
        setSupplyEditorOpen(readySupplies.length===1);
        clearSupplyDraft(userKey, activeCase.id);
        setReviewSummaryOpen(true);
        syncWizardUrlParams(activeCase.id, { reviewRequest: activeCase.id });
        emitSupplyCountersRefresh();
        toast({type: 'success', message: "کارشناسی تکمیل و پرونده بسته شد. عرضه‌های مجاز را در پنجرهٔ پایان بررسی کنید."});
      } else {
        toast({type: 'success', message: "اطلاعات ملک و گزارش کارشناسی ذخیره شد (بدون ایجاد فایل عرضه)."});
      }
      reload();
      if (!submitAfterSave) propLoad.reload();
    } catch (err) {
      if (actionSession.current === session) setFormError(err instanceof Error ? err.message : "ذخیرهٔ اطلاعات کارشناسی ناموفق بود.");
    } finally {
      missionSaving.current = false;
      if (actionSession.current === session) {
        setCompletionStage(null);
        setBusy(false);
      }
    }
  }

  if (!selectedCaseId && (!can("case.create") || loading || error)) {
    return (
      <Shell title="ثبت ملک" embedded={embedded} loading={loading} error={error} onReload={reload}>
        {!can("case.create") ? <Card><p role="alert">شما مجوز ثبت سرنخ و ایجاد پرونده را ندارید.</p></Card>
          : null}
      </Shell>
    );
  }

  if (typedRole === "finance") {
    return (
      <Shell title="ثبت و جریان تأمین ملک" embedded={embedded}>
        <Card className="py-10 text-center">
          <p className="text-sm font-bold text-foreground">عدم دسترسی به جریان عملیاتی تأمین ملک</p>
          <p className="mt-1 text-xs text-muted-foreground">نقش مالی مجاز به ایجاد پرونده یا کارشناسی ملک نیست.</p>
        </Card>
      </Shell>
    );
  }

  return (
    <Shell
      title="ثبت ملک"
      subtitle="ثبت سرنخ، تعیین مسئول پرونده و تکمیل کارشناسی ملک"
      error={error}
      loading={loading}
      onReload={reload}
      embedded={embedded}
    >
      {choiceDialog}
      <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {selectedCaseId ? (
            <Btn
              type="button"
              color="light"
              disabled={busy}
              onClick={() => {
                if (busy) return;
                setSelectedCaseId("");
                setViewedStepOverride(null);
                syncWizardUrlParams(null);
              }}
            >
              <span className="inline-flex items-center gap-1.5">
                <Plus size="1rem" />
                شروع پروندهٔ جدید
              </span>
            </Btn>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {activeCase ? <ClosePropertyCaseAction record={activeCase} csrfToken={csrfToken} onChanged={reload}/> : null}
          {activeCase ? <><span className="self-center text-sm font-semibold">{activeCase.personal_name}</span><PersonalCaseNameButton kind="property-cases" id={activeCase.id} name={activeCase.personal_name} code={activeCase.code} csrfToken={csrfToken} onChanged={reload}/></> : null}
          {activeCase ? (
            <Btn type="button" color="light" onClick={() => navigate("crm-property-cases", activeCase.id)}>
              نمای کامل پرونده ({activeCase.code})
            </Btn>
          ) : null}
          {activeCase ? <CaseReferralsModal key={`referrals-${activeCase.id}`} caseId={Number(activeCase.id)} caseInfo={activeCase} closed={activeCase.status !== "ACTIVE"} caseStatus={activeCase.status} role={typedRole} currentUserId={currentUserId} autoOpen={false} csrfToken={csrfToken} onChanged={reload} navigate={navigate}/> : null}
          <Btn type="button" color="light" onClick={() => navigate("crm-property-cases")}>
            فهرست پرونده‌ها
          </Btn>
        </div>
      </div>

      <nav aria-label="مراحل تأمین ملک" className="mb-5 grid w-full grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-2">
        {visibleSteps.map((step, visibleIndex) => {
          const StepIcon = ({ lead: UserPlus, reception: UserCheck, appraisal: House, completed: CheckCircle2 })[step.key as "lead" | "reception" | "appraisal" | "completed"] || ClipboardList;
          const isCompleted = step.index < serverIndex;
          const isServerCurrent = step.index === serverIndex;
          const isSelected = step.key === currentStep;
          return (
            <button
              key={step.key}
              ref={isSelected ? activeStepRef : undefined}
              type="button"
              aria-label={`مشاهده مرحله ${step.label}`}
              aria-pressed={isSelected}
              aria-current={isServerCurrent ? "step" : undefined}
              onClick={() => setViewedStepOverride(step.key === serverStep ? null : step.key)}
              className={`min-w-0 flex flex-col items-start rounded-2xl border p-3 text-right text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${isSelected ? "ring-2 ring-primary/50" : ""} ${
                isServerCurrent
                  ? "border-primary bg-primary/10 text-foreground"
                  : isCompleted
                    ? "border-emerald-500/40 bg-emerald-500/5 text-foreground hover:bg-emerald-500/10"
                    : "border-border bg-card text-muted-foreground hover:bg-secondary"
              }`}
            >
              <div className="flex w-full items-center justify-between text-xs font-bold">
                <span className="inline-flex items-center gap-2"><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${isServerCurrent ? "bg-primary text-primary-foreground" : isCompleted ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : "bg-secondary text-muted-foreground"}`}><StepIcon size="1.125rem" aria-hidden="true" /></span><span>مرحله {(visibleIndex + 1).toLocaleString("fa-IR")}</span></span>
                {isCompleted ? (
                  <Check aria-label="مرحله انجام‌شده" role="img" size="1rem" className="text-emerald-600 dark:text-emerald-400" />
                ) : isServerCurrent ? (
                  <span className="h-2 w-2 rounded-full bg-primary" />
                ) : (
                  <Lock size="1rem" className="text-muted-foreground/70" />
                )}
              </div>
              <strong className="mt-1 text-xs font-bold text-foreground">{step.label}</strong>
              <span className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{step.shortDesc}</span>
            </button>
          );
        })}
      </nav>

      {activeCase && !loading && !error ? <PropertyRequesterCard key={`${activeCase.id}:${activeCase.contact}`} name={activeCase.contact_name} phone={activeCase.contact_phone || activeCase.contact_phones?.[0]} /> : null}

      {activeCase?.next_step ? (
        viewedStepOverride ? <div className="mb-5 flex justify-start"><Btn color="light" onClick={()=>setViewedStepOverride(null)}>بازگشت به مرحله جاری</Btn></div> : null
      ) : (<div className="mb-5 rounded-2xl border border-primary/30 bg-primary/5 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-primary"><CheckCircle2 size="1rem" aria-hidden="true" />الان چه کاری انجام بدهم؟</span>
            <h2 className="mt-1 text-base font-bold text-foreground">{guidance.headline}</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{guidance.body}</p>
          </div>
          {viewedStepOverride ? (
            <Btn type="button" color="light" onClick={() => setViewedStepOverride(null)}>
              بازگشت به مرحلهٔ جاری ({WIZARD_STEPS[serverIndex]?.label})
            </Btn>
          ) : null}
        </div>
      </div>)}

      {activeCase?.status === "COMPLETED" && activeCase.resulting_property && activeCase.can_edit_title === true && can("property.edit") ? (
        <Card className="mb-5 space-y-4">
          <h3 className="text-sm font-bold">تغییر عنوان ملک</h3>
            <form id="property-register-title" className="space-y-5" onSubmit={async (event) => {
              event.preventDefault();
              if (!draft.propertyTitle.trim()) {
                setFormError("عنوان ملک نمی‌تواند خالی باشد.");
                return;
              }
              setBusy(true);
              setFormError("");
              try {
                await post(csrfToken, `/crm/api/property-cases/${activeCase.id}/set_property_title/`, {
                  property_title: draft.propertyTitle.trim(), version: activeCase.version,
                });
                toast({type: 'success', message: "عنوان ملک ذخیره شد."});
                reload();
                propLoad.reload();
              } catch (err) {
                setFormError(err instanceof Error ? err.message : "ذخیره عنوان ملک ناموفق بود.");
              } finally {
                setBusy(false);
              }
            }}>
              <Field label="عنوان ملک">
                <input value={draft.propertyTitle} onChange={(e) => updateDraft("propertyTitle", e.target.value)} className={inputCls} />
              </Field>

              <Btn type="submit" disabled={busy}>ذخیره عنوان ملک</Btn>
            </form>
        </Card>
      ) : null}

      {restoredDraftAt ? (
        <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-secondary/70 px-4 py-2.5 text-xs">
          <span>
            پیش‌نویس ذخیره‌شدهٔ مرورگر برای حساب شما بازیابی شد ({new Date(restoredDraftAt).toLocaleTimeString("fa-IR")}).
          </span>
          <button
            type="button"
            onClick={() => {
              clearSupplyDraft(userKey, selectedCaseId || null);
              setRestoredDraftAt("");
              setDraft(EMPTY_DRAFT);
            }}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-normal text-muted-foreground hover:text-destructive hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
          >
            <RotateCcw size="0.875rem" />
            پاک کردن پیش‌نویس محلی
          </button>
        </div>
      ) : null}

      </>


      {formError ? (
        <div role="alert" className="mb-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {formError}
        </div>
      ) : null}

      {isViewingFuture && !(currentStep === "appraisal" && canEditAppraisal) ? (
        <Card className="space-y-3 py-8 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-secondary text-muted-foreground">
            <Lock size="1.25rem" />
          </div>
          <h3 className="text-base font-bold text-foreground">
            مرحلهٔ «{WIZARD_STEPS[currentIndex]?.label}» هنوز فعال نشده است
          </h3>
          <p className="mx-auto max-w-lg text-xs leading-relaxed text-muted-foreground">
            {guidance.futureLockReason}
          </p>
          <div>
            <Btn type="button" onClick={() => setViewedStepOverride(null)}>
              بازگشت به مرحلهٔ فعال پرونده
            </Btn>
          </div>
        </Card>
      ) : activeCase && currentStep === "appraisal" && !canEditAppraisal ? (
        <Card>
          {appraisalExpired ? <p role="alert" className="mb-3 text-sm text-destructive">مهلت کارشناسی گذشته است؛ ثبت و تکمیل کارشناسی قفل است. برای تمدید یا تغییر مسئول پرونده با مدیر رنج تماس بگیرید.</p> : null}
          {!isAssignee && <p className="mb-3 text-sm text-muted-foreground">ثبت و تکمیل کارشناسی فقط توسط مسئول تعیین‌شدهٔ این پرونده مجاز است.</p>}
          {propLoad.error ? <div role="alert" className="space-y-3"><p>{propLoad.error}</p><Btn onClick={propLoad.reload}>تلاش دوباره</Btn></div>
            : !loadedProperty ? <p role="status">{propId ? "در حال دریافت جزئیات کارشناسی…" : "هنوز اطلاعات کارشناسی ثبت نشده است."}</p>
            : <AppraisalDetails inProgress={serverStep === "appraisal"} record={activeCase} property={loadedProperty} schema={propertySchema} schemaLoading={schemaLoading} />}
        </Card>
      ) : isViewingPast && activeCase && currentStep !== "review" && !(currentStep === "appraisal" && canEditAppraisal) ? (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
            <div>
              <Badge label="مرحلهٔ تکمیل‌شده (فقط‌خواندنی)" variant="success" dot />
              <h3 className="mt-1 text-sm font-bold text-foreground">
                خلاصهٔ ثبت‌شده در مرحلهٔ «{WIZARD_STEPS[currentIndex]?.label}»
              </h3>
            </div>
            <Btn type="button" onClick={() => setViewedStepOverride(null)}>
              ادامه در مرحلهٔ جاری
            </Btn>
          </div>
          <div className="grid gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-xl bg-secondary p-3">
              <span className="text-muted-foreground">کد پرونده و شخص</span><span className="block">{activeCase.personal_name}</span>
              <strong className="mt-1 block text-foreground">
                {activeCase.code} · {activeCase.contact_name}
              </strong>
            </div>
            <div className="rounded-xl bg-secondary p-3">
              <span className="text-muted-foreground">رنج و مشاور مسئول</span>
              <strong className="mt-1 block text-foreground">
                {activeCase.scope_name} · {activeCase.assigned_to_name || "تعیین‌نشده"}
              </strong>
            </div>
            <div className="rounded-xl bg-secondary p-3">
              <span className="text-muted-foreground">شرح اولیه</span>
              <strong className="mt-1 block text-foreground">{activeCase.description || "نامشخص"}</strong>
            </div>
          </div>
        </Card>
      ) : currentStep === "lead" ? (
        <div>
          <form id="property-register-lead-form" onSubmit={handleCreateLead} className="space-y-6">
            <h3 className="flex items-center gap-3 text-lg font-bold text-foreground">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <ClipboardList className="h-6 w-6" aria-hidden="true" />
              </span>
              مرحلهٔ ۱: اطلاعات اولیه
            </h3>
            <section role="group" aria-labelledby="initial-range-title" className="form-section min-w-0 space-y-4 rounded-xl border border-border p-5 bg-card">
              <h4 id="initial-range-title" className="text-sm font-bold text-foreground"><span className="inline-flex items-center gap-2"><span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">۱</span>رنج پرونده</span></h4>
              <CaseRangeField ranges={activeScopes} value={selectedScopeId} onChange={value=>updateDraft("salesRangeId",value)} allowWithoutRange={allowUnrangedCase} optional={allowUnrangedCase}/>
            </section>
            {!selectedScopeId && canCreateAppraisalSupplies ? <section aria-labelledby="appraisal-supply-types-title" className="form-section space-y-4 rounded-xl border border-border bg-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 id="appraisal-supply-types-title" className="text-sm font-bold text-foreground">عرضه‌های موردنیاز کارشناسی <span className="font-normal text-muted-foreground">(الزامی)</span></h4>
                <span aria-live="polite" className="text-xs text-muted-foreground">{appraisalDealTypeIds.length ? `${appraisalDealTypeIds.length.toLocaleString("fa-IR")} مورد انتخاب شده` : "امکان انتخاب چند مورد"}</span>
              </div>
              <p className="text-sm leading-6 text-muted-foreground">کارشناس عرضه‌های انتخابی را تکمیل می‌کند؛ مسئولیت آن‌ها برای شما می‌ماند.</p>
              {missionTypesLoad.loading ? <p role="status" className="text-sm text-muted-foreground">در حال دریافت نوع‌های معامله…</p> : missionTypesLoad.error ? <p role="alert" className="text-sm text-destructive">دریافت نوع‌های معامله ناموفق بود.</p> : <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                {missionTypes.map(item => {
                  const selected = appraisalDealTypeIds.includes(Number(item.id));
                  return <label key={item.id} className={`relative flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border px-4 py-4 text-sm transition-colors focus-within:outline-none focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2 focus-within:ring-offset-card ${selected ? "border-primary bg-primary/10 text-foreground" : "border-border bg-background text-foreground hover:border-primary/50 hover:bg-muted/50"}`}>
                    <input type="checkbox" className="peer sr-only" checked={selected} onChange={event => setAppraisalDealTypeIds(previous => event.target.checked ? [...previous, Number(item.id)] : previous.filter(id => id !== Number(item.id)))} />
                    <span aria-hidden="true" className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${selected ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/50 bg-card"}`}>
                      {selected ? <Check size="0.875rem" strokeWidth={3} /> : null}
                    </span>
                    <span className="min-w-0 break-words font-semibold leading-6">{item.display_name || item.name}</span>
                  </label>;
                })}
              </div>}
            </section> : null}
            {!canManageIntake && policy?.auto_accept_property_leads ? <p className="text-sm text-muted-foreground">پذیرش خودکار فعال است؛ پرونده مستقیم به خودتان ارجاع می‌شود و مهلت پیش‌فرض گردش کار اعمال می‌شود.</p> : null}
            {canManageIntake ? <section role="group" aria-labelledby="initial-assignment-title" data-assignment-picker="initial" className="form-section grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))] items-start gap-x-4 gap-y-5 rounded-xl border border-border p-4 bg-card">
              <p className="col-span-full text-xs text-muted-foreground">{canAssignToSelf ? "اگر مسئول دیگری انتخاب نکنید، خودتان مسئول پرونده و انجام کارشناسی می‌شوید؛ پرونده مستقیم وارد کارشناسی خواهد شد." : "مسئول پرونده را از فهرست افراد مجاز انتخاب کنید."}</p>
              <h4 id="initial-assignment-title" className="col-span-full text-sm font-bold text-foreground"><span className="inline-flex items-center gap-2"><span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">{"۲"}</span>مسئول پرونده و مهلت</span></h4>
              <PropertyAppraiserPicker personLabel="مسئول پرونده" label="مسئول پرونده" consultants={assignableStaff} currentUserId={currentUserId} loading={staffLoading} value={assigneeId} onChange={setAssigneeId} availabilityMessage={staffAvailabilityError} onCreate={typedRole === "admin" && can("consultant.manage") ? createAppraiser : undefined} />
              <JalaliDateTimeInput compact name="initial_due_at" label="مهلت کارشناسی" value={dueAt} onChange={setDueAt} required={Boolean(assigneeId)} />

            </section> : null}
            <section role="group" aria-labelledby="initial-contact-title" className="form-section min-w-0 space-y-4 rounded-xl border border-border p-5 bg-card">
              <h4 id="initial-contact-title" className="col-span-full text-sm font-bold text-foreground"><span className="inline-flex items-center gap-2"><span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">{canManageIntake ? "۳" : "۲"}</span>اطلاعات مالک یا معرف</span></h4>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => updateDraft("contactMode", "new")}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                  draft.contactMode === "new" ? "border-primary bg-primary text-primary-foreground" : "bg-card text-foreground"
                }`}
              >
                ثبت شخص جدید
              </button>
              {canViewContacts ? <button
                type="button"
                onClick={() => setContactPickerOpen(true)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                  draft.contactMode === "existing" ? "border-primary bg-primary text-primary-foreground" : "bg-card text-foreground"
                }`}
              >
                انتخاب از اشخاص موجود
              </button> : null}
            </div>

            {draft.contactMode === "new" ? (
              <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                <Field label="نام کامل مالک / معرف (الزامی)">
                  <input
                    aria-invalid={Boolean(fieldErrors.contactFullName)} aria-describedby={fieldErrors.contactFullName ? "property-register-contactFullName-error" : undefined} value={draft.contactFullName}
                    onChange={(e) => updateDraft("contactFullName", e.target.value)}
                    placeholder="مانند رضا کریمی"
                    className={inputCls}
                  />
                  {fieldErrors.contactFullName ? (
                    <span id="property-register-contactFullName-error" className="mt-1 block text-xs text-destructive">{fieldErrors.contactFullName}</span>
                  ) : null}
                </Field>
                <Field label="شماره تماس (الزامی)">
                  <input
                    aria-invalid={Boolean(fieldErrors.contactPhone)} aria-describedby={fieldErrors.contactPhone ? "property-register-contactPhone-error" : undefined} value={draft.contactPhone}
                    onChange={(e) => updateDraft("contactPhone", e.target.value)}
                    placeholder="09121234567"
                    className={inputCls}
                  />
                  {fieldErrors.contactPhone ? (
                    <span id="property-register-contactPhone-error" className="mt-1 block text-xs text-destructive">{fieldErrors.contactPhone}</span>
                  ) : null}
                </Field>
              </div>
            ) : (
              <div className="space-y-2">

                {!canViewContacts ? <p className="text-sm text-muted-foreground">انتخاب قبلی شخص پاک شد؛ برای ثبت شخص تازه، گزینهٔ ثبت شخص جدید را انتخاب و اطلاعات را وارد کنید.</p> : null}
                {selectedExistingContact ? <div className="rounded-xl bg-secondary/50 p-3"><strong className="block text-sm">{selectedExistingContact.full_name}</strong><span className="mt-1 block text-xs text-muted-foreground">{(selectedExistingContact.phones || []).map((phone: Row) => phone.phone).join("، ") || "شماره تماس ثبت نشده"}</span></div> : null}
                {fieldErrors.existingContactId ? <p id="property-register-contact-error" role="alert" className="text-xs text-destructive">{fieldErrors.existingContactId}</p> : null}

              </div>
            )}

                {canViewContacts ? <ContractContactPicker open={contactPickerOpen} csrfToken={csrfToken} subtitle="مالک یا معرف را از اشخاص موجود انتخاب کنید؛ شخص تازه‌ای ساخته نمی‌شود." onClose={() => setContactPickerOpen(false)} onSelect={person => { if (!canViewContacts) return; setPickedContact(person); updateDraft("contactMode", "existing"); updateDraft("existingContactId", String(person.id)); setContactPickerOpen(false); }} /> : null}
            </section>
            <section role="group" aria-labelledby="initial-property-title" className="form-section min-w-0 space-y-4 rounded-xl border border-border p-5 bg-card">
              <h4 id="initial-property-title" className="col-span-full text-sm font-bold text-foreground"><span className="inline-flex items-center gap-2"><span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">{canManageIntake ? "۴" : "۳"}</span>مشخصات اولیهٔ ملک</span></h4>
            <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
              <Field label="منبع سرنخ">
                {channelState.error && <p role="alert" className="text-xs text-destructive">{channelState.error}</p>}
                <UnifiedSelect
                  value={draft.leadSource}
                  onChange={(e) => updateDraft("leadSource", e.target.value)}
                  className={inputCls}
                >
                  <option value="">منبع ورودی را انتخاب کنید</option>
                  {channelOptions(channelState.rows, "incoming", selectedCaseId ? draft.leadSource : null).map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </UnifiedSelect>
              </Field>

            </div>

            <Field label="خلاصهٔ اولیهٔ ملک و توضیحات سرنخ (الزامی)">
              <textarea
                rows={3}
                aria-invalid={Boolean(fieldErrors.leadSummary)} aria-describedby={fieldErrors.leadSummary ? "property-register-leadSummary-error" : undefined} value={draft.leadSummary}
                onChange={(e) => updateDraft("leadSummary", e.target.value)}
                placeholder="محدودهٔ تقریبی، نوع ملک، متراژ تقریبی و توضیحات اولیهٔ ملک"
                className={inputCls}
              />
              {fieldErrors.leadSummary ? (
                <span id="property-register-leadSummary-error" className="mt-1 block text-xs text-destructive">{fieldErrors.leadSummary}</span>
              ) : null}
            </Field>

            </section>
            {actionBar(<button form="property-register-lead-form" type="submit" disabled={busy} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"><Plus size="1.125rem" aria-hidden="true" />{busy ? "در حال ثبت…" : "ثبت سرنخ و ایجاد پرونده"}</button>)}
          </form>
        </div>
      ) : activeCase && currentStep === "reception" ? (
        <Card className="space-y-4">
          <h3 className="text-base font-bold text-foreground"><UserCheck className="inline-block align-middle text-primary me-2" size="1.25rem" aria-hidden="true" />مرحلهٔ ۲: تأیید سرنخ و تعیین مسئول پرونده</h3>
          <p className="text-xs text-muted-foreground">
            پرونده <strong>{activeCase.code}</strong> برای <strong>{activeCase.contact_name}</strong> ثبت شده است.
          </p>
          {canManageIntake ? (
            <div className="space-y-3">
              <FieldHint>اگر ثبت‌کننده هنوز مشاور مجاز همین رنج باشد، پیش‌فرض انتخاب می‌شود؛ می‌توانید آن را تغییر دهید.</FieldHint>
              <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                <PropertyAppraiserPicker personLabel="مسئول پرونده" label="مسئول پرونده" required consultants={assignableStaff} currentUserId={currentUserId} loading={staffLoading} value={assigneeId} onChange={setAssigneeId} />
                <JalaliDateTimeInput name="reception_due_at" label="مهلت کارشناسی (الزامی)" value={dueAt} onChange={setDueAt} required />
              </div>
              {actionBar(<Btn disabled={busy} onClick={async () => {
                if (!assigneeId || !dueAt || !Number.isFinite(new Date(dueAt).getTime()) || new Date(dueAt).getTime() <= Date.now()) { setFormError("انتخاب مسئول پرونده و مهلت کارشناسی برای تأیید سرنخ الزامی است."); return; }
                setBusy(true);
                setFormError("");
                try {
                  await post(csrfToken, `/crm/api/property-cases/${activeCase.id}/accept_lead/`, {
                    version: activeCase.version, case_owner: Number(assigneeId), assigned_to: Number(assigneeId), due_at: new Date(dueAt).toISOString(),
                  });
                  emitSupplyCountersRefresh();
                  toast({type: 'success', message: "سرنخ تأیید و مسئول پرونده تعیین شد؛ کارشناسی فعال است."});
                  reload();
                } catch (err) { setFormError(err instanceof Error ? err.message : "تأیید و ارجاع سرنخ ناموفق بود."); }
                finally { setBusy(false); }
              }}>تأیید سرنخ و تعیین مسئول پرونده</Btn>)}
            </div>
          ) : (
            <div className="rounded-xl bg-secondary p-4 text-xs text-muted-foreground">
              سرنخ در انتظار بررسی و پذیرش مدیر رنج است. به محض پذیرش و ارجاع، اعلان برای شما ارسال می‌شود.
            </div>
          )}
        </Card>
      ) : activeCase && currentStep === "appraisal" ? (
        <Card className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
            <div>
              <h3 className="text-base font-bold text-foreground"><House className="inline-block align-middle text-primary me-2" size="1.25rem" aria-hidden="true" />مرحلهٔ {skipsReception ? "۲" : "۳"}: تکمیل مشخصات ملک، مالکان و گزارش کارشناسی</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                با تکمیل معتبر کارشناسی، پرونده بسته می‌شود و ملک در بخش املاک در دسترس می‌ماند.
              </p>
            </div>
            <div className="shrink-0"><AssignmentDeadlineForm key={`deadline-${activeCase.id}`} csrfToken={csrfToken} subject={activeCase as unknown as Row} resource="property-cases" enabled={canAssignCase} onChanged={reload} /></div>
          </div>

          <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="عنوان خودکار ملک">
              <input
                value={draft.propertyTitle}
                readOnly
                placeholder="پس از ذخیره، از نوع ملک، متراژ و محله ساخته می‌شود"
                className={inputCls}
              />
            </Field>
            <Field label="نوع مرجع ملک">
              <UnifiedSelect
                aria-invalid={Boolean(fieldErrors.propertyTypeRef)} aria-describedby={fieldErrors.propertyTypeRef ? "property-register-propertyTypeRef-error" : undefined} value={draft.propertyTypeRef}
                disabled={catalogLoading || !catalog?.propertyTypes.length}
                onChange={(e) => {
                  const type = catalog?.propertyTypes.find((item) => String(item.id) === e.target.value);
                  updateDraft("propertyTypeRef", e.target.value);
                  updateDraft("propertyUsageId", String(type?.propertyUsage ?? ""));
                  updateDraft("attributes", {});
                  setFieldErrors((previous) => {
                    const next = { ...previous };
                    delete next.propertyTypeRef;
                    delete next.attributes;
                    for (const field of [...(propertySchema?.fields || []), ...(propertySchema?.facilities || [])]) {
                      delete next[field.name];
                    }
                    return next;
                  });
                }}
                className={inputCls}
              >
                <option value="">{catalogLoading ? "در حال بارگذاری انواع ملک…" : "انتخاب نوع ملک"}</option>
                {(catalog?.propertyTypes || []).map((type) => (
                  <option key={type.id} value={String(type.id)}>{type.displayName}</option>
                ))}
              </UnifiedSelect>
              {fieldErrors.propertyTypeRef ? <span id="property-register-propertyTypeRef-error" className="mt-1 block text-xs text-destructive">{fieldErrors.propertyTypeRef}</span> : null}
            </Field>
            <Field label="کاربری">
              <input
                readOnly
                value={selectedPropertyType?.propertyUsageName || catalog?.usages.find((item) => String(item.id) === draft.propertyUsageId)?.displayName || ""}
                placeholder="بر اساس نوع ملک تعیین می‌شود"
                className={`${inputCls} opacity-80`}
              />
            </Field>
          </div>

          <div className="space-y-3 rounded-xl border border-border p-3.5 bg-card">
            <div>
              <h4 className="text-sm font-bold text-foreground">ویژگی‌های ملک</h4>
              <FieldHint>متراژ برای همهٔ انواع ملک مشترک است؛ سایر ویژگی‌ها بر اساس نوع مرجع انتخاب‌شده بارگذاری می‌شوند.</FieldHint>
            </div>
            <Field label="متراژ به متر مربع (الزامی)">
              <input
                type="number"
                min={1}
                aria-invalid={Boolean(fieldErrors.area)} aria-describedby={fieldErrors.area ? "property-register-area-error" : undefined} value={draft.area}
                onChange={(e) => updateDraft("area", e.target.value)}
                className={inputCls}
              />
              {fieldErrors.area ? <span id="property-register-area-error" className="mt-1 block text-xs text-destructive">{fieldErrors.area}</span> : null}
            </Field>
            <DynamicAttributeFields
              schema={propertySchema}
              values={draft.attributes}
              onChange={updateAttribute}
              errors={fieldErrors}
              loading={schemaLoading}
            />
            {fieldErrors.attributes ? <span className="block text-xs text-destructive">{fieldErrors.attributes}</span> : null}
          </div>

          <div role="separator" aria-hidden="true" className="border-t border-border" />

          <div className="space-y-2">
            <span className="block text-sm text-muted-foreground">موقعیت سلسله‌مراتبی ملک (استان، شهر و محله)</span>
            <LocationSelect
              tree={locationTree}
              provinceId={draft.provinceId}
              cityId={draft.cityId}
              districtId={draft.districtId}
              onProvinceChange={(value) => {
                updateDraft("provinceId", value);
                updateDraft("cityId", "");
                updateDraft("districtId", "");
                updateDraft("neighborhood", "");
              }}
              onCityChange={(value) => {
                updateDraft("cityId", value);
                updateDraft("districtId", "");
                updateDraft("neighborhood", "");
              }}
              onDistrictCreate={can("basics.manage") ? (name) => resolveDistrict(name, draft.cityId, draft.provinceId) : undefined}
              onDistrictChange={(value, created) => {
                const province = locationTree.find((item) => String(item.id) === draft.provinceId);
                const city = province?.cities.find((item) => String(item.id) === draft.cityId);
                const district = created || city?.districts.find((item) => String(item.id) === value);
                updateDraft("districtId", value);
                updateDraft("neighborhood", district?.displayName || "");
              }}
              errors={fieldErrors}
              required
            />
            {locationLoading ? <span className="text-xs text-muted-foreground">در حال بارگذاری درخت مکان…</span> : null}
          </div>

          <Field label="نشانی دقیق ملک (محرمانه در سامانهٔ داخلی — الزامی)">
            <input
              aria-invalid={Boolean(fieldErrors.address)} aria-describedby={fieldErrors.address ? "property-register-address-error" : undefined} value={draft.address}
              onChange={(e) => updateDraft("address", e.target.value)}
              placeholder="خیابان، کوچه، پلاک و واحد"
              className={inputCls}
            />
            {fieldErrors.address ? <span id="property-register-address-error" className="mt-1 block text-xs text-destructive">{fieldErrors.address}</span> : null}
          </Field>

          <section className="space-y-3 rounded-xl border border-border p-3.5 bg-card">
            <div className="flex items-start gap-2">
              <MapPin size="1rem" className="mt-0.5 text-primary" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-3"><h4 className="text-sm font-bold text-foreground">مختصات دقیق روی نقشه (اختیاری)</h4><UtmCoordinateInput onApply={point=>{updateDraft("latitude",String(point[0]));updateDraft("longitude",String(point[1]));}} /></div>
                <FieldHint>نقطه را روی نقشه انتخاب کنید یا مختصات را وارد کنید. نشانی و مختصات دقیق فقط برای کاربران مجاز داخلی است.</FieldHint>
              </div>
            </div>
            <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
              <Field label="عرض جغرافیایی">
                <input aria-invalid={Boolean(fieldErrors.latitude)} aria-describedby={fieldErrors.latitude ? "property-register-latitude-error" : undefined} value={draft.latitude} onChange={(e) => updateDraft("latitude", e.target.value)} inputMode="decimal" placeholder="مثال: 35.7219" className={inputCls} />
                {fieldErrors.latitude ? <span id="property-register-latitude-error" className="mt-1 block text-xs text-destructive">{fieldErrors.latitude}</span> : null}
              </Field>
              <Field label="طول جغرافیایی">
                <input aria-invalid={Boolean(fieldErrors.longitude)} aria-describedby={fieldErrors.longitude ? "property-register-longitude-error" : undefined} value={draft.longitude} onChange={(e) => updateDraft("longitude", e.target.value)} inputMode="decimal" placeholder="مثال: 51.3347" className={inputCls} />
                {fieldErrors.longitude ? <span id="property-register-longitude-error" className="mt-1 block text-xs text-destructive">{fieldErrors.longitude}</span> : null}
              </Field>
            </div>
            <PropertyMapPicker
              showUtmEntry={false}
              value={mapPoint}
              onChange={(point) => {
                updateDraft("latitude", String(point[0]));
                updateDraft("longitude", String(point[1]));
              }}
              provinceName={selectedLocationNames.provinceName}
              cityName={selectedLocationNames.cityName}
              districtName={selectedLocationNames.districtName}
              csrfToken={csrfToken}
            />
          </section>

          <div role="separator" aria-hidden="true" className="border-t border-border" />

          <section className="space-y-3 rounded-xl border border-border p-3.5 bg-card">
            <div className="flex items-start gap-2">
              <ImageIcon size="1rem" className="mt-0.5 text-primary" />
              <div>
                <h4 className="text-sm font-bold text-foreground">عکس و ویدئو</h4>
                <FieldHint>JPEG، PNG یا WebP؛ حداکثر ۵ مگابایت برای هر تصویر و ۳۰ تصویر برای هر ملک. تصاویر پیش از تکمیل کارشناسی و بستن پرونده بارگذاری می‌شوند.</FieldHint>
              </div>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,.mp4,.webm"
              multiple
              className="hidden"
              onChange={(event) => {
                addMediaFiles(Array.from(event.target.files || []));
                event.currentTarget.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => { event.preventDefault(); addMediaFiles(Array.from(event.dataTransfer.files || [])); }}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border px-4 py-5 text-sm font-semibold hover:border-primary hover:bg-primary/5"
            >
              <Upload size="1rem" /> افزودن عکس و ویدئو
            </button>
            {galleryError ? <p role="alert" className="text-xs text-destructive">{galleryError}</p> : null}
            {existingImages.length ? (
              <div>
                <p className="mb-2 text-xs font-semibold text-muted-foreground">تصاویر ذخیره‌شدهٔ ملک ({existingImages.length})</p>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {existingImages.map((image) => (
                    <a key={image.id} href={image.url} target="_blank" rel="noreferrer" className="block aspect-square overflow-hidden rounded-lg bg-secondary">
                      <img src={image.url} alt={`تصویر ذخیره‌شدهٔ ملک ${image.id}`} className="h-full w-full object-contain" />
                    </a>
                  ))}
                </div>
              </div>
            ) : null}
            {galleryPreviews.length ? (
              <div data-testid="gallery-queue" className="flex flex-nowrap gap-2 overflow-x-auto pb-1">
                {galleryPreviews.map(({ file, url }, index) => {
                  const key = `${file.name}:${file.size}:${file.lastModified}`;
                  const isDragging = queueDragIndex === index;
                  const isDropTarget = queueDropIndex === index && queueDragIndex !== index;
                  return (
                    <div
                      key={key}
                      draggable
                      onDragStart={(event) => {
                        setQueueDragIndex(index);
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData("text/plain", String(index));
                      }}
                      onDragOver={(event) => {
                        event.preventDefault();
                        event.dataTransfer.dropEffect = "move";
                        setQueueDropIndex(index);
                      }}
                      onDragLeave={() => setQueueDropIndex((current) => (current === index ? null : current))}
                      onDrop={(event) => {
                        event.preventDefault();
                        const from = queueDragIndex ?? Number(event.dataTransfer.getData("text/plain"));
                        setQueueDropIndex(null);
                        setQueueDragIndex(null);
                        moveGalleryItem(Number.isFinite(from) ? from : index, index);
                      }}
                      onDragEnd={() => {
                        setQueueDragIndex(null);
                        setQueueDropIndex(null);
                      }}
                      className={`group relative aspect-square w-24 flex-shrink-0 overflow-hidden rounded-lg bg-secondary transition-all ${
                        isDragging ? "opacity-40" : ""
                      } ${isDropTarget ? "ring-2 ring-primary ring-offset-2" : ""}`}
                    >
                      <img
                        src={url}
                        alt={`پیش‌نمایش ${(index + 1).toLocaleString("fa-IR")}`}
                        className="pointer-events-none h-full w-full object-contain"
                      />
                      {/* Delete sits top-right, the reorder handle top-left, like the gallery tab. */}
                      <button
                        type="button"
                        aria-label={`حذف ${file.name}`}
                        onClick={() => setGallery((previous) => previous.filter((item) => item !== file))}
                        className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-background/90 text-destructive"
                      >
                        <X size="1rem" />
                      </button>
                      <span
                        aria-hidden="true"
                        title="جابه‌جایی با کشیدن"
                        className="absolute left-1 top-1 flex h-6 w-6 cursor-grab items-center justify-center rounded-full bg-background/90 text-muted-foreground active:cursor-grabbing"
                      >
                        <GripVertical size="1rem" />
                      </span>
                      <span className="absolute bottom-1 left-1 rounded bg-black/50 px-1.5 py-0.5 font-mono text-[0.875rem] text-white">
                        {(index + 1).toLocaleString("fa-IR")}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : null}
            <p className="text-xs text-muted-foreground">
              در صف بارگذاری: {gallery.length.toLocaleString("fa-IR")} تصویر؛ تصاویر به همین ترتیب ثبت می‌شوند و
              بارگذاری موفق از صف حذف می‌شود تا در تلاش مجدد دوباره ثبت نشود. برای جابه‌جایی، هر تصویر را بکشید.
            </p>
          </section>

          <PropertyVideoUpload files={videoFiles} onChange={setVideoFiles} existing={Array.isArray(loadedProperty?.videos) ? loadedProperty.videos as Array<{id: number; url: string}> : []} disabled={busy} onDelete={async id => {
            if (!propId || busy) return;
            setBusy(true); setGalleryError("");
            try {
              const response = await apiFetch(`/properties/api/properties/${propId}/videos/${id}/`, {method: "DELETE"}, csrfToken);
              if (!response.ok) throw new Error(apiErrorMessage(await readJson(response), "حذف ویدئو انجام نشد."));
              await propLoad.reload();
            } catch (err) {setGalleryError(err instanceof Error ? err.message : "حذف ویدئو انجام نشد.");}
            finally {setBusy(false);}
          }} />

          <div role="separator" aria-hidden="true" className="border-t border-border" />

          <div className="space-y-2 rounded-xl border border-border p-3.5 bg-card">
            <div className="flex items-center justify-between">
              <strong className="text-xs font-bold text-foreground">مالکان و نمایندگان قانونی ملک</strong>
              <button
                type="button"
                onClick={() =>
                  updateDraft("parties", [
                    ...draft.parties,
                    { fullName: "", phone: "", role: "OWNER_REPRESENTATIVE", sharePercent: "", isPrimary: false },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold hover:bg-secondary"
              >
                <Plus size="1rem" />
                افزودن مالک / نماینده
              </button>
            </div>
            {draft.parties.map((party, idx) => (
              <div key={idx} className="grid gap-2 sm:grid-cols-5">
                <input
                  value={party.fullName}
                  onChange={(e) => {
                    const next = [...draft.parties];
                    next[idx] = { ...next[idx], contactId: undefined, fullName: e.target.value };
                    updateDraft("parties", next);
                  }}
                  placeholder="نام کامل"
                  className={inputCls}
                />
                <input
                  value={party.phone}
                  onChange={(e) => {
                    const next = [...draft.parties];
                    next[idx] = { ...next[idx], contactId: undefined, phone: e.target.value };
                    updateDraft("parties", next);
                  }}
                  placeholder="شماره تماس"
                  className={inputCls}
                />
                <UnifiedSelect
                  value={party.role}
                  onChange={(e) => {
                    const next = [...draft.parties];
                    next[idx] = { ...next[idx], role: e.target.value as PropertyPartyRow["role"] };
                    updateDraft("parties", next);
                  }}
                  className={inputCls}
                >
                  <option value="OWNER">مالک</option>
                  <option value="OWNER_REPRESENTATIVE">نماینده مالک</option>
                </UnifiedSelect>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={party.sharePercent ?? ""}
                  onChange={(e) => {
                    const next = [...draft.parties];
                    next[idx] = { ...next[idx], sharePercent: e.target.value };
                    updateDraft("parties", next);
                  }}
                  placeholder="سهم (٪)"
                  className={inputCls}
                />
                <div className="flex items-center justify-end">
                  {draft.parties.length > 1 ? (
                    <button
                      type="button"
                      aria-label="حذف ردیف شخص"
                      onClick={() => updateDraft("parties", draft.parties.filter((_, i) => i !== idx))}
                      className="rounded-lg p-2 text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 size="1rem" />
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>

          <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
            <Field label="متن کامل گزارش کارشناسی (الزامی)">
              <textarea
                rows={4}
                aria-invalid={Boolean(fieldErrors.reportText)} aria-describedby={fieldErrors.reportText ? "property-register-reportText-error" : undefined} value={draft.reportText}
                onChange={(e) => updateDraft("reportText", e.target.value)}
                placeholder="کیفیت ساخت، نورگیری، وضعیت مشاعات، وضعیت سند و ارزیابی کارشناسی"
                className={inputCls}
              />
              {fieldErrors.reportText ? (
                <span id="property-register-reportText-error" className="mt-1 block text-xs text-destructive">{fieldErrors.reportText}</span>
              ) : null}
            </Field>
            <Field label="یادداشت‌های داخلی بازدید و هماهنگی کلید">
              <textarea
                rows={4}
                value={draft.visitNotes}
                onChange={(e) => updateDraft("visitNotes", e.target.value)}
                placeholder="نکات هماهنگی بازدید (محرمانه و غیرقابل نمایش در اکسپلور عمومی)"
                className={inputCls}
              />
            </Field>
          </div>

          {mission ? <section className="space-y-4 rounded-xl border border-border p-4">
            <h4 className="font-bold">عرضه‌های خواسته‌شدهٔ مدیر</h4>
            <p className="text-sm text-muted-foreground">مسئول عرضه‌ها: {mission.owner_name}. همهٔ اطلاعات و رسانه‌ها با یک ثبت ذخیره می‌شوند؛ پس از اولین ذخیرهٔ موفق امکان ویرایش ندارید. عرضه‌ها پیش‌نویس می‌مانند.</p>
            {mission.requirements.map(requirement=>{
              const value=appraisalSupplies[requirement.deal_type_id] || {terms:{}};
              const update=(patch:Partial<AppraisalSupplyDraft>)=>setAppraisalSupplies(previous=>({...previous,[requirement.deal_type_id]:{...value,...patch}}));
              return <section key={requirement.deal_type_id} className="space-y-3 rounded-xl border border-border p-4"><h5 className="font-semibold">{requirement.deal_type_name}</h5>
                {requirement.ranges.length===1 ? <p className="text-sm">رنج عرضه: {requirement.ranges[0].name}</p> : <Field label={`رنج عرضهٔ ${requirement.deal_type_name}`}><UnifiedSelect aria-label={`رنج عرضهٔ ${requirement.deal_type_name}`} value={String(value.sales_range_id || '')} onChange={event=>update({sales_range_id:Number(event.target.value)})}><option value="">انتخاب کنید</option>{requirement.ranges.map(range=><option key={range.id} value={range.id}>{range.name}</option>)}</UnifiedSelect></Field>}
                <VersionedTermsFields fields={requirement.terms_schema.fields} values={value.terms} onChange={(key,term)=>update({terms:{...value.terms,[key]:term}})}/>
                <Field label={`توضیحات عرضهٔ ${requirement.deal_type_name}`}><textarea className={inputCls} value={value.description || ''} onChange={event=>update({description:event.target.value})}/></Field>
              </section>;
            })}
          </section> : null}
          {actionBar(<>
            {canFinalizeAppraisal ? <Btn type="button" disabled={busy} onClick={() => void handleSaveAppraisal(true)}>
              {mission ? "ثبت یکپارچه و قفل کارشناسی" : "تکمیل کارشناسی و بستن پرونده"}
            </Btn> : null}
            {!mission ? <Btn type="button" color="light" disabled={busy || Boolean(propId && !loadedProperty)} onClick={() => void handleSaveAppraisal(false)}>
              {canFinalizeAppraisal ? "ذخیره پیش‌نویس کارشناسی" : "ذخیره اصلاحات کارشناسی"}
            </Btn> : null}
          </>)}
        </Card>
      ) : activeCase && currentStep === "review" ? (
        <Card className="space-y-4">
          <h3 className="text-base font-bold text-foreground"><CheckCircle2 className="inline-block align-middle text-primary me-2" size="1.25rem" aria-hidden="true" />مرحلهٔ {skipsReception ? "۳" : "۴"}: تأیید خودکار ملک</h3>
          <div className="rounded-xl bg-secondary/70 p-4 text-xs leading-relaxed">
            <strong>گزارش کارشناسی ارسالی:</strong>
            <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
              {activeCase.appraisal?.report_text || "گزارش ثبت نشده است."}
            </p>
          </div>
          <p className="rounded-xl bg-secondary p-4 text-xs text-muted-foreground">
            {serverIndex > wizardStepIndex("review")
              ? "ملک به‌صورت خودکار تأیید شده است."
              : "با تکمیل معتبر کارشناسی، تأیید ملک به‌صورت خودکار ثبت می‌شود."}
          </p>
          <p className="text-sm">عنوان ملک: {activeCase.property_title}</p>
          {serverStep === "review" && canFinalizeAppraisal ? actionBar(<>
          {serverStep === "review" && canFinalizeAppraisal ? (
            <Btn type="button" disabled={busy} onClick={async () => {
              if (busy || !canFinalizeAppraisal) return;
              const session = actionSession.current;
              setBusy(true);
              setFormError("");
              try {
                setCompletionStage(2);
                const result = await post(csrfToken, `/crm/api/property-cases/${activeCase.id}/finalize-appraisal/`, { version: activeCase.version });
                if (actionSession.current !== session) return;
                if (result.completion?.status !== "COMPLETED" || !result.completion.property_id) throw new Error("تأیید نهایی ساخت ملک دریافت نشد؛ اطلاعات پرونده را تازه کنید.");
                const supplies = (result.completion.supplies || []).filter((item: {listing:number;can_edit_supply?:boolean})=>item.can_edit_supply && Number(item.listing)>0);
                setSupplyFlowConfirmed(result.completion.supply_flow === true);
                setCompletedSupply(supplies.length===1 ? supplies[0] : null);
                setSupplyEditorOpen(supplies.length===1);
                setReviewSummaryOpen(true);
                syncWizardUrlParams(activeCase.id,{reviewRequest:activeCase.id});
                toast({type: 'success', message: "کارشناسی تکمیل شد و ملک ثبت و تأیید شد."});
                emitSupplyCountersRefresh();
                reload();
              } catch (err) {
                if (actionSession.current === session) setFormError(err instanceof Error ? err.message : "تأیید خودکار ناموفق بود.");
              } finally { if (actionSession.current === session) {setCompletionStage(null); setBusy(false);} }
            }}>تکمیل تأیید خودکار پرونده قبلی</Btn>
          ) : null}
          </>) : null}

        </Card>
      ) : activeCase ? (
        <Card className="space-y-4">
          <h3 className="text-base font-bold">پایان پرونده تأمین</h3>
          <p className="text-sm text-muted-foreground">پروندهٔ کارشناسی تکمیل و بسته شده است. ارجاع و مدیریت مستقل عرضه‌های فروش یا اجاره از بخش املاک انجام می‌شود.</p>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt>مشاور مسئول پرونده</dt><dd>{activeCase.assigned_to_name || activeCase.case_owner_name || "تعیین نشده"}</dd></div>
            <div><dt>زمان تکمیل</dt><dd>{activeCase.completed_at ? new Date(activeCase.completed_at).toLocaleString("fa-IR",{timeZone:"Asia/Tehran"}) : "در سابقهٔ قدیمی ثبت نشده"}</dd></div>
          </dl>
          {propId && activeCase.can_view_property ? actionBar(<Btn onClick={()=>navigate("property-detail",String(propId))}>مشاهده ملک</Btn>) : null}
          {loadedProperty ? <AppraisalDetails record={activeCase} property={loadedProperty} schema={propertySchema} schemaLoading={schemaLoading}/> : null}
        </Card>
      ) : null}

      <AppraisalCompletionProgress stage={completionStage}/>
      {showSupplyManagement && activeCase ? <CaseSupplyManagementModal
        open={reviewSummaryOpen && (Boolean(completedSupply) || isPropertyCompletionReady(activeCase))}
        onClose={() => {setReviewSummaryOpen(false);syncWizardUrlParams(activeCase.id);}}
        caseId={Number(activeCase.id)}
        caseInfo={activeCase}
        caseStatus="COMPLETED"
        closed
        csrfToken={csrfToken}
        onChanged={emitSupplyCountersRefresh}
        navigate={navigate}
        role={typedRole}
        currentUserId={currentUserId}
        autoOpenSupply={false}
        completionRangeId={activeCase.sales_range ? Number(activeCase.sales_range) : null}
        panelRevision={supplySummaryRevision}
      /> : null}
      <AccessibleModal
        open={!showSupplyManagement && reviewSummaryOpen && (Boolean(completedSupply) || isPropertyCompletionReady(activeCase))}
        closeOnBackdrop={false}
        onClose={() => {
          setReviewSummaryOpen(false);
          syncWizardUrlParams(activeCase?.id || null);
        }}
        title="کارشناسی تکمیل و پرونده بسته شد"
        subtitle={activeCase?.can_view_property ? "ملک در بخش املاک در دسترس است" : "کارشناسی ثبت شد؛ ادامهٔ عرضه به مجوز و ارجاع معتبر نیاز دارد"}
        maxWidthClass={permissions !== null && can("case.view") && can("listing.view") ? "max-w-4xl" : "max-w-lg"}
      >
        {activeCase ? (
          <div className="space-y-3 text-xs">
            <div className="rounded-xl bg-secondary p-3.5 space-y-1.5">
              <div>کد پرونده: <strong>{activeCase.code}</strong></div>
              <div>شخص مرتبط: <strong>{activeCase.contact_name}</strong></div>
              <div>وضعیت کنونی: <strong>تکمیل و بسته‌شده</strong></div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Btn
                type="button"
                color="light"
                onClick={() => {
                  setReviewSummaryOpen(false);
                  navigate("crm-property-cases", activeCase.id);
                }}
              >
                مشاهده پرونده
              </Btn>
              {activeCase.can_view_property ? <Btn
                type="button"
                onClick={() => {
                  setReviewSummaryOpen(false);
                  navigate("property-detail",String(activeCase.resulting_property));
                }}
              >
                مشاهده ملک
              </Btn> : null}
            </div>
          </div>
        ) : null}
      </AccessibleModal>
      {completedSupply && can("listing.view") && can("listing.edit") ? <AccessibleModal
        open={reviewSummaryOpen && supplyEditorOpen}
        title={`ثبت ${completedSupply.deal_type_name}`}
        closeOnBackdrop={false}
        maxWidthClass="max-w-2xl"
        onClose={() => setSupplyEditorOpen(false)}
      >
        <InlineSupplyEditor
          key={completedSupply.listing}
          listingId={completedSupply.listing}
          dealName={completedSupply.deal_type_name}
          csrfToken={csrfToken}
          onSaved={() => {
            setSupplyEditorOpen(false);
            setSupplySummaryRevision(value => value + 1);
            emitSupplyCountersRefresh();
            reload();
          }}
        />
      </AccessibleModal> : null}
    </Shell>
  );
}

export const PropertyRegister = PropertyRegisterPage;
