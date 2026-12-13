import {sortFollowupWork} from '../followupWorkflow';
import {resolveTaskTarget, workTargetPath, openWorkPath} from "../../../shared/lib/notificationTarget";
import { useErrorState } from "../../../shared/lib/useErrorState";
import { FollowUpDialog, type FollowUpAction } from "../components/FollowUpDialog";
import { apiFetch, readJson, apiErrorMessage } from "../../../shared/lib/apiClient";
import { useLinkedRecord } from "../../../shared/lib/useLinkedRecord";
import { TaskRelatedLink } from "../../../shared/components/TaskRelatedLink";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cx } from "../../../shared/lib/utils";
import type { Page, Role, Property, ConsultantItem, FollowUp } from "../../../shared/lib/types";
import { toPersianFollowupType, isFollowUpOverdue } from "../../../shared/lib/utils";
import { Badge } from "../../../shared/components/ui/Badge";
import { Btn } from "../../../shared/components/ui/Btn";
import { Card } from "../../../shared/components/ui/Card";
import { EmptyState } from "../../../shared/components/ui/EmptyState";
import { PageHeader } from "../../../shared/components/ui/PageHeader";
import { formatJalaliDT } from "../../../shared/lib/jdate";
import { JalaliDateInput } from "../../../shared/components/ui/JalaliDateInput";
import { ConfirmModal } from "../../../shared/components/ConfirmModal";
import { ConsultantCombobox } from "../../../shared/components/ui/ConsultantCombobox";
import { PropertyCombobox } from "../../../shared/components/ui/PropertyCombobox";
import { statusBadge } from "../../../shared/components/ui/StatusBadge";
import { ActionMenu } from "../../../shared/components/ActionMenu";
import { BellRing, Phone, Users, Mail, MapPin, Edit2, Check, Archive, Trash2 } from "lucide-react";
import { usePermissions } from "../../../shared/lib/permissions";

type FollowUpRow = FollowUp & { linkedTaskId?: string | number | null; createdById?: string | null; creator?: string; origin?: string; canReschedule?: boolean; version?: number; next_action?: string; next_action_at?: string; nextAction?: string; nextActionAt?: string };

type FollowUpFilters = {
  origin?: string;
  status?: string;
  archived?: boolean;
  type?: string;
  consultantId?: string;
  propertyId?: string;
  scheduledDateFrom?: string;
  scheduledDateTo?: string;
};

function FollowUpsPage({
  navigate,
  onArchive,
  onDelete,
  csrfToken,
  onChanged,
  onEdit,
  onLoad,
  refreshKey = 0,
  currentUserId,
  page,
  role,
  consultants = [],
  properties = [],
}: {
  navigate: (p: Page) => void;
  followups?: FollowUp[];
  loading?: boolean;
  error?: string | null;
  onArchive: (id: string) => void;
  onDelete: (id: string) => void;
  onComplete?: (id: string, outcome: string, probability: number) => void;
  csrfToken?: string;
  onChanged?: () => void;
  onEdit: (id: string) => void;
  onLoad: (filters: FollowUpFilters) => Promise<FollowUp[] | void>;
  refreshKey?: number;
  currentUserId?: string | null;
  page: Page;
  role: Role;
  consultants?: ConsultantItem[];
  properties?: Property[];
}) {
  const { can } = usePermissions();
  const linked = useLinkedRecord("/followups/api/followups/", "followup");
  const canManage = can("followup.manage");
  const lastOpenedId = useRef<string | null>(null);
  useEffect(() => {
    if (linked.id) lastOpenedId.current = linked.id;
    else if (lastOpenedId.current) { setSelectedRow(null); setInitialAction("view"); document.getElementById(`followup-open-${lastOpenedId.current}`)?.focus(); }
  }, [linked.id]);
  useEffect(() => { linked.reload?.(); }, [refreshKey]);
  const isAdminList = role !== "consultant" && page === "follow-ups";
  const isMyFollowupsList = page === "my-followups";

  const [lifecycle, setLifecycle] = useState("scheduled");
  const [originFilter, setOriginFilter] = useState("all");
  const [selectedRow, setSelectedRow] = useState<FollowUpRow | null>(null);
  const [initialAction, setInitialAction] = useState<FollowUpAction>("view");
  const [revision, setRevision] = useState(0);
  const [actionError, setActionError] = useErrorState("");
  const openCommand = (row: FollowUpRow, kind: FollowUpAction) => {
    setActionError(""); setInitialAction(kind); setSelectedRow(row); linked.open?.(String(row.id));
  };
  const closeDetail = () => { setSelectedRow(null); setInitialAction("view"); linked.close?.(); };
  const runCommand = async (row: FollowUpRow, action: string, payload: Record<string, unknown>) => {
    const response = await apiFetch(`/followups/api/followups/${row.id}/${action}/`, {method:"POST",body:JSON.stringify(payload)}, csrfToken);
    const data = await readJson(response);
    if (!response.ok) throw new Error(apiErrorMessage(data, "ذخیره انجام نشد؛ دوباره تلاش کنید."));
    setRevision(v => v + 1); linked.reload?.(); onChanged?.();
  };
  const [typeFilter, setTypeFilter] = useState("all");
  const [consultantFilter, setConsultantFilter] = useState("");
  const [propertyFilter, setPropertyFilter] = useState("");
  const [scheduledDateFrom, setScheduledDateFrom] = useState("");
  const [scheduledDateTo, setScheduledDateTo] = useState("");

  const [rows, setRows] = useState<FollowUp[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useErrorState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const rangeInvalid = Boolean(
    scheduledDateFrom && scheduledDateTo && scheduledDateFrom > scheduledDateTo
  );

  const hasDateFilter = Boolean(scheduledDateFrom || scheduledDateTo);
  const hasListFilters = Boolean(
    consultantFilter || propertyFilter || typeFilter !== "all" || hasDateFilter
  );

  const clearListFilters = () => {
    setTypeFilter("all");
    setConsultantFilter("");
    setPropertyFilter("");
    setScheduledDateFrom("");
    setScheduledDateTo("");
  };

  const filters: FollowUpFilters = useMemo(() => {
    const f: FollowUpFilters = {
      type: typeFilter,
      origin: isMyFollowupsList && originFilter !== "all" ? originFilter : undefined,
      archived: lifecycle === "archived",
      status: lifecycle === "archived" ? undefined : lifecycle,
      scheduledDateFrom: scheduledDateFrom || undefined,
      scheduledDateTo: scheduledDateTo || undefined,
    };
    if (isAdminList) {
      f.consultantId = consultantFilter || undefined;
      f.propertyId = propertyFilter || undefined;
    } else if (isMyFollowupsList && currentUserId) {
      f.consultantId = String(currentUserId);
    }
    return f;
  }, [
    typeFilter,
    lifecycle,
    originFilter,
    consultantFilter,
    propertyFilter,
    scheduledDateFrom,
    scheduledDateTo,
    isAdminList,
    isMyFollowupsList,
    currentUserId,
  ]);

  useEffect(() => {
    if (rangeInvalid) {
      setLoading(false);
      setRows([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    void onLoad(filters)
      .then((data) => {
        if (cancelled) return;
        setRows(Array.isArray(data) ? data : []);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : "خطا در بارگذاری پیگیری‌ها");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [onLoad, filters, rangeInvalid, refreshKey, revision]);

  const shown = useMemo(() => {
    return sortFollowupWork(rows.filter(row => originFilter === "all" || ((row as FollowUpRow).origin || "unknown") === originFilter));
  }, [rows, originFilter]);

  const fuActions = useCallback((fu: FollowUpRow) => canManage ? [
    ...(!fu.is_archived && fu.status === "scheduled" ? [
      {label:"ویرایش",icon:<Edit2 size="1rem"/>,onClick:()=>onEdit(fu.id)},
    ] : []),
    fu.is_archived
      ? {label:"بازگردانی از بایگانی",icon:<Archive size="1rem"/>,onClick:()=>{setActionError("");void runCommand(fu,"unarchive",{version:fu.version}).catch(error=>setActionError(error.message));}}
      : {label:"بایگانی",icon:<Archive size="1rem"/>,onClick:()=>onArchive(fu.id)},
    ...(!fu.linkedTaskId ? [{label:"حذف",icon:<Trash2 size="1rem"/>,onClick:()=>setConfirmDelete(fu.id),danger:true}] : []),
  ] : [], [canManage,onArchive,onEdit,csrfToken,onChanged]);

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <PageHeader
        title="هوش پیگیری"
        subtitle={`${shown
          .filter((f) => f.status === "scheduled")
          .length.toLocaleString("fa-IR")} زمان‌بندی‌شده · ${shown.length.toLocaleString("fa-IR")} یافت شده`}
        actions={canManage ? <Btn onClick={() => navigate("create-followup")}>زمان‌بندی پیگیری</Btn> : undefined}
      />
      <div className="flex gap-2 mb-4" aria-label="وضعیت پیگیری">
        {[["scheduled","زمان‌بندی‌شده"],["completed","تکمیل‌شده"],["cancelled","لغوشده"],["archived","بایگانی‌شده"]].map(([value,label])=><button type="button" key={value} className={cx("min-h-11 px-4 rounded-xl text-sm border border-border",lifecycle===value ? "bg-primary text-primary-foreground" : "bg-card")} onClick={()=>setLifecycle(value)} aria-pressed={lifecycle===value}>{label}</button>)}
      </div>
      {isMyFollowupsList ? <div className="flex flex-wrap gap-2 mb-4" aria-label="منشأ پیگیری">
        {[["all","همه"],["self","ثبت‌شده توسط خودم"],["assigned","ارجاع‌شده به من"],["unknown","ثبت‌کننده نامشخص"]].map(([value,label])=><button type="button" key={value} className={cx("min-h-11 px-4 rounded-xl text-sm border border-border",originFilter===value ? "bg-primary text-primary-foreground" : "bg-card")} onClick={()=>setOriginFilter(value)} aria-pressed={originFilter===value}>{label}</button>)}
      </div> : null}
      <div className="flex gap-1.5 mb-5 flex-wrap">
        {["all", "Call", "Meeting", "Email", "Site Visit"].map((t) => (
          <button
            key={t}
            onClick={() => setTypeFilter(t)}
            className={cx(
              "px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
              typeFilter === t
                ? "bg-primary text-primary-foreground shadow-sm"
                : "bg-card border border-border hover:bg-secondary"
            )}
          >
            {t === "all" ? "همه انواع" : toPersianFollowupType(t)}
          </button>
        ))}
      </div>

      {(isAdminList || isMyFollowupsList) && (
        <Card className="p-4 mb-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            {isAdminList && (
              <ConsultantCombobox
                label="کارشناس"
                value={consultantFilter}
                onChange={setConsultantFilter}
                consultants={consultants}
              />
            )}
            {isAdminList && (
              <PropertyCombobox
                label="ملک"
                value={propertyFilter}
                onChange={setPropertyFilter}
                properties={properties}
              />
            )}
            {isMyFollowupsList && (
              <JalaliDateInput
                label="از تاریخ پیگیری"
                value={scheduledDateFrom}
                onChange={setScheduledDateFrom}
              />
            )}
            {isMyFollowupsList && (
              <JalaliDateInput
                label="تا تاریخ پیگیری"
                value={scheduledDateTo}
                onChange={setScheduledDateTo}
              />
            )}
          </div>
          {rangeInvalid && (
            <p className="text-xs text-destructive mt-2">
              تاریخ شروع نمی‌تواند پس از تاریخ پایان باشد.
            </p>
          )}
          <div className="flex justify-end mt-3">
            <button
              type="button"
              onClick={clearListFilters}
              disabled={!hasListFilters}
              className={cx(
                "text-xs whitespace-nowrap transition-colors",
                hasListFilters
                  ? "text-destructive hover:underline"
                  : "text-muted-foreground/50 cursor-not-allowed"
              )}
            >
              پاک کردن فیلتر
            </button>
          </div>
        </Card>
      )}

      {(loadError || actionError) && (
        <div role="alert" className="mb-4 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
          {loadError || actionError}
        </div>
      )}

      {loading ? (
        <div className="p-6 text-center text-sm text-muted-foreground">در حال بارگذاری پیگیری‌ها…</div>
      ) : rangeInvalid ? (
        <EmptyState
          icon={<BellRing size="1.75rem" />}
          title="بازه تاریخ نامعتبر است"
          description="تاریخ شروع را پیش از تاریخ پایان انتخاب کنید."
        />
      ) : (
        <div className="relative">
          {shown.length > 0 && <div aria-hidden="true" className="absolute right-5 top-0 bottom-0 w-[0.0625rem] bg-border" />}
          <div className="space-y-4">
            {shown.length === 0 ? (
              <EmptyState
                icon={<BellRing size="1.75rem" />}
                title="پیگیری‌ای یافت نشد"
                description={lifecycle === "archived" ? "پیگیری بایگانی‌شده‌ای با این فیلترها وجود ندارد." : lifecycle === "completed" ? "هنوز نتیجه‌ای با این فیلترها ثبت نشده است." : "فیلترها را تغییر دهید یا یک پیگیری زمان‌بندی کنید."}
              />
            ) : (
              shown.map((fu) => (
                <div key={fu.id} className="flex gap-4">
                  <div className="relative z-10 flex-shrink-0">
                    <div
                      className={cx(
                        "w-10 h-10 rounded-xl flex items-center justify-center text-white",
                        fu.type === "Call"
                          ? "bg-blue-500"
                          : fu.type === "Meeting"
                          ? "bg-purple-500"
                          : fu.type === "Email"
                          ? "bg-slate-600"
                          : "bg-emerald-500"
                      )}
                    >
                      {fu.type === "Call" ? (
                        <Phone size="1rem" />
                      ) : fu.type === "Meeting" ? (
                        <Users size="1rem" />
                      ) : fu.type === "Email" ? (
                        <Mail size="1rem" />
                      ) : (
                        <MapPin size="1rem" />
                      )}
                    </div>
                  </div>
                  <Card className="relative group flex-1 min-w-0 p-4 hover:border-primary/50 transition-colors">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          {statusBadge(fu.type)}
                          {statusBadge(fu.status)}
                          {fu.is_archived ? <Badge label="بایگانی‌شده" variant="muted" /> : null}
                          {isFollowUpOverdue(fu) && <Badge label="از تاریخ گذشته" variant="danger" />}
                        </div>
                        <h3 className="text-sm font-semibold"><a
                          href={(() => { const target=fu.supplyFileId && can("property.view") && can("listing.view") ? resolveTaskTarget(fu) : null; if(target) return workTargetPath(target); const params = new URLSearchParams(window.location.search); params.set("followup", String(fu.id)); return `${window.location.pathname}?${params}`; })()}
                          id={`followup-open-${fu.id}`} aria-label={`مشاهده جزئیات ${fu.title}`}
                          className="after:absolute after:inset-0 after:rounded-2xl after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring group-hover:text-primary"
                          onClick={event => {
                            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                            event.preventDefault(); const target=fu.supplyFileId && can("property.view") && can("listing.view") ? resolveTaskTarget(fu) : null; if(target) openWorkPath(workTargetPath(target)); else openCommand(fu, "view");
                          }}
                        >{fu.title}</a></h3>
                        <p className="text-xs text-muted-foreground mt-1">
                          مخاطب: <strong>{fu.contact}</strong> · {fu.consultant} ·{" "}
                          {formatJalaliDT(fu.date)}
                        </p>
                        <p className="text-xs text-muted-foreground mt-2">ثبت‌کننده: {(fu as FollowUpRow).creator || "نامشخص (رکورد قدیمی)"}</p>
                        <div className="relative z-10 w-fit"><TaskRelatedLink task={fu} /></div>
                        {((fu as FollowUpRow).nextAction || (fu as FollowUpRow).next_action) ? <p className="text-xs mt-2">اقدام بعدی: {(fu as FollowUpRow).nextAction || (fu as FollowUpRow).next_action} · {formatJalaliDT((fu as FollowUpRow).nextActionAt || (fu as FollowUpRow).next_action_at || "")}</p> : null}
                        {fu.outcome && (
                          <div className="mt-2 px-3 py-2 bg-secondary rounded-xl text-xs">
                            <span className="font-medium">نتیجه:</span> {fu.outcome}
                          </div>
                        )}
                      </div>
                      {canManage && (
                        <div className="relative z-10 flex shrink-0 items-center gap-2">
                          {!fu.is_archived && fu.status === "scheduled" && !fu.managedByWorkflow ? <Btn size="sm" onClick={() => openCommand(fu, "complete")}>ثبت نتیجه</Btn> : null}
                          {!fu.is_archived && fu.status === "scheduled" && (fu as FollowUpRow).canReschedule === true ? <Btn size="sm" variant="secondary" onClick={() => openCommand(fu, "reschedule")}>تعویق</Btn> : null}
                          <ActionMenu actions={fuActions(fu)} />
                        </div>
                      )}
                    </div>
                  </Card>
                </div>
              ))
            )}
          </div>
        </div>
      )}
      {(linked.id || selectedRow) ? <FollowUpDialog
        key={`${linked.id || selectedRow?.id}-${initialAction}`}
        id={String(linked.id || selectedRow?.id)}
        record={linked.record || (selectedRow && (!linked.id || String(selectedRow.id) === linked.id) ? selectedRow : null)}
        loading={linked.loading && !selectedRow} error={linked.error} onRetry={linked.reload}
        onClose={closeDetail} initialAction={initialAction} csrfToken={csrfToken}
        onChanged={() => { setRevision(v => v + 1); linked.reload?.(); onChanged?.(); }}
      /> : null}
      <ConfirmModal
        open={!!confirmDelete}
        title="حذف پیگیری؟"
        danger
        message="این پیگیری برای همیشه حذف خواهد شد."
        onConfirm={() => {
          if (confirmDelete) onDelete(confirmDelete);
          setConfirmDelete(null);
        }}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}

export { FollowUpsPage };
