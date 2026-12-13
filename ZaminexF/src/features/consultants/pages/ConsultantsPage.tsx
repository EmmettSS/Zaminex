import { StaffUsernameModal } from "../components/StaffUsernameModal";
import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { cx } from "../../../shared/lib/utils";
import { fuzzyFilter } from "../../../shared/lib/fuzzySearch";
import { Page, Role, Property, PropertyFile, FollowUp, ConsultantItem, BadgeV } from "../../../shared/lib/types";
import { fmtShort, toPersianType, toPersianDeal, toPersianPropertyStatus, toPersianTaskStatus, toPersianTaskType, toPersianPriority, toPersianChannel, propertyStatusToUI, toPersianFollowupType, toPersianPropertyFileStatus } from "../../../shared/lib/utils";
import { Badge } from "../../../shared/components/ui/Badge";
import { Btn } from "../../../shared/components/ui/Btn";
import { Input } from "../../../shared/components/ui/Input";
import { Card } from "../../../shared/components/ui/Card";
import { SelectField } from "../../../shared/components/ui/SelectField";
import { ProfileAvatar } from "../../../shared/components/ui/ProfileAvatar";
import { KpiCard } from "../../../shared/components/ui/KpiCard";
import { EmptyState } from "../../../shared/components/ui/EmptyState";
import { PageHeader } from "../../../shared/components/ui/PageHeader";
import { ConfirmModal } from "../../../shared/components/ConfirmModal";
import { ActionMenu } from "../../../shared/components/ActionMenu";
import { Pagination } from "../../../shared/components/Pagination";
import { BulkActionBar } from "../../../shared/components/BulkActionBar";
import { PropertyCombobox } from "../../../shared/components/ui/PropertyCombobox";
import { ConsultantCombobox } from "../../../shared/components/ui/ConsultantCombobox";
import { DistrictCombobox } from "../../../shared/components/ui/DistrictCombobox";
import { MultiPropertyCombobox } from "../../../shared/components/ui/MultiPropertyCombobox";
import { MultiConsultantCombobox } from "../../../shared/components/ui/MultiConsultantCombobox";
import { apiFetch, readJson, apiErrorMessage, getCsrfToken } from "../../../shared/lib/apiClient";
import { toast } from "../../../shared/lib/utils";
import { usePermissions, userRoleLabel } from "../../../shared/lib/permissions";
import { Building2, LayoutDashboard, FileText, CheckSquare, Users, BarChart3, Settings, Bell, Search, LogOut, Plus, ChevronLeft, ChevronDown, ChevronRight, Clock, CheckCircle2, AlertCircle, MoreHorizontal, MapPin, Eye, Edit2, Trash2, Archive, Phone, Mail, Calendar, TrendingUp, Activity, Command, Star, List, LayoutGrid, Download, Shield, User, Lock, Key, RefreshCw, Circle, Zap, Target, Award, Upload, Check, AlertTriangle, Info, XCircle, Loader2, CircleCheck, TriangleAlert, Columns, Send, BellRing, X, ChevronUp, SlidersHorizontal, ArrowUpRight, Layers, GripVertical, MoreVertical, Building, History, Flame, Image, Filter } from "lucide-react";
import { AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell, ResponsiveContainer, CartesianGrid, XAxis, YAxis, Tooltip, Legend, RadarChart, Radar, PolarGrid, PolarAngleAxis, ReferenceLine, ScatterChart, Scatter, ZAxis, RadialBarChart, RadialBar } from "recharts";
import { AccessibleModal } from "../../../shared/components/ui/AccessibleModal";
import { StaffActivitySection } from "../components/StaffActivitySection";
import { ConsultantAnalyticsSection } from "../components/ConsultantAnalyticsSection";
import { AIAnalysis } from "../../../shared/components/ui/AIAnalysis";
import { AdminPasswordChangeModal } from "../../../shared/components/AdminPasswordChangeModal";
function ConsultantsPage({
  navigate,
  consultants,
  loading,
  error,
  onToggleActive,
  onDelete,
  onEdit,
  csrfToken,
  initialConsultantId,
}: {
  navigate: (p: Page) => void;
  consultants: any[];
  loading: boolean;
  error: string | null;
  onToggleActive: (id: string, active: boolean) => void;
  onDelete: (id: string) => void;
  onEdit: (id: string) => void;
  csrfToken?: string;
  initialConsultantId?: string | null;
}) {
  const { can } = usePermissions();
  const canManageConsultants = can("consultant.manage");
  const canChangeUsername = can("staff.username");
  const [usernameTarget, setUsernameTarget] = useState<any | null>(null);
  const [usernameOverrides, setUsernameOverrides] = useState<Record<string, string>>({});
  const canCreateStaff = can("staff.create");
  const canChangeStaffStatus = can("staff.status");
  const canDeleteStaff = can("staff.delete");
  const canViewConsultantAnalytics = can("consultant.analytics");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<any | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [showPasswordChange, setShowPasswordChange] = useState(false);
  const [historyTarget, setHistoryTarget] = useState<any | null>(null);
  const canViewHistory = can("staff.manage") && can("activity.view");
  useEffect(() => { if (!canViewHistory) setHistoryTarget(null); }, [canViewHistory]);
  const appliedFocusRef = useRef<string | null>(null);

  const filtered = useMemo(() => {
    return fuzzyFilter(consultants, search, (c) => `${c.full_name || ""} ${c.user?.role || ""} ${c.branch || ""}`);
  }, [consultants, search]);

  useEffect(() => {
    if (!consultants.length) {
      setSelected(null);
      return;
    }

    const focusId = initialConsultantId ? String(initialConsultantId) : null;
    if (focusId && appliedFocusRef.current !== focusId) {
      const match = consultants.find((c) =>
        String(c.user?.id ?? "") === focusId || String(c.id) === focusId
      );
      if (match) {
        appliedFocusRef.current = focusId;
        setSelected(match);
        return;
      }
    }

    setSelected((prev) => {
      if (!prev) return consultants[0];
      const updated = consultants.find((c) => String(c.id) === String(prev.id));
      return updated || consultants[0];
    });
  }, [consultants, initialConsultantId]);

  const selectedHasAIAnalysis = ["AGENT", "RANGE_MANAGER", "INTERNAL_MANAGER", "FINANCE"].includes(selected?.user?.role);

  const cActions = (c: any) => [
    ...(canViewHistory ? [{
      label: "مشاهده سوابق", icon: <History size="1rem" />, onClick: () => setHistoryTarget(c),
    }] : []),
    ...(canChangeUsername ? [{
      label: "تغییر نام کاربری",
      icon: <User size="1rem" />,
      onClick: () => setUsernameTarget(c),
    }] : []),
    ...(canManageConsultants
      ? [{
          label: "ویرایش کارمند",
          icon: <Edit2 size="1rem" />,
          onClick: () => onEdit(String(c.id)),
        }]
      : []),
    ...(canChangeStaffStatus
      ? [c.is_active
          ? {
              label: "بایگانی حساب",
              icon: <Archive size="1rem" />,
              onClick: () => onToggleActive(String(c.id), false),
            }
          : {
              label: "فعال کردن حساب",
              icon: <CheckCircle2 size="1rem" />,
              onClick: () => onToggleActive(String(c.id), true),
            }]
      : []),
    ...(canDeleteStaff
      ? [{
          label: "حذف حساب",
          icon: <Trash2 size="1rem" />,
          onClick: () => setConfirmDelete(String(c.id)),
          danger: true,
        }]
      : []),
  ];

  if (loading) return <div className="p-6 text-sm text-muted-foreground">در حال بارگذاری کارمندان…</div>;
  if (error) return <div className="p-6 text-sm text-red-600 dark:text-red-300">{error}</div>;

  return (
    <div className="flex h-full overflow-hidden">
      <div className="w-72 flex-shrink-0 border-r border-border bg-card flex flex-col">
        <div className="p-4 border-b border-border">
          <div className="flex items-center justify-between mb-3"><h2 className="text-sm font-bold">فضای کارمندان</h2>{canCreateStaff && <Btn variant="primary" size="xs" onClick={() => navigate("add-consultant")}><Plus size="1rem" />افزودن</Btn>}</div>
          <p className="text-xs text-muted-foreground mb-3">{consultants.filter((c) => c.is_active).length.toLocaleString("fa-IR")} فعال · {consultants.length.toLocaleString("fa-IR")} کل</p>
          <div className="relative"><Search size="1rem" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="جستجوی نام، نقش، شعبه…" className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-input bg-input-background outline-none focus:ring-2 focus:ring-ring" /></div>
        </div>
        <div className="flex-1 overflow-y-auto py-2" style={{ scrollbarWidth: "none" }}>
          {filtered.map((c) => (
            <div key={c.id} className={cx("w-full flex items-start text-right transition-colors hover:bg-secondary/50 group", selected?.id === c.id && "bg-primary/5 border-r-2 border-primary")}>
              <button type="button" aria-label={`انتخاب ${c.full_name}`} onClick={() => setSelected(c)} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-right">
                <div className="relative flex-shrink-0">{c.profile_image ? <img src={c.profile_image} alt={c.full_name} className="w-8 h-8 rounded-full object-cover" /> : <User size="2rem" />}<div className={cx("absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white", c.is_active ? "bg-emerald-400" : "bg-muted-foreground")} /></div>
                <div className="flex-1 min-w-0 text-right">
                  <p className="text-xs font-semibold truncate text-right">{c.full_name}</p>
                  <p className="text-xs text-muted-foreground truncate text-right">{userRoleLabel(c.user?.role)}</p>
                  <p className="text-xs text-muted-foreground truncate text-right">{c.branch}</p>
                </div>
              </button>
              <div className="py-3 pl-3">{cActions(c).length > 0 && <ActionMenu label={`عملیات ${c.full_name}`} actions={cActions(c)} />}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto bg-background p-6">
        {!selected ? (
          <div className="max-w-3xl mx-auto">
            <Card className="p-6">
              <p className="text-sm text-muted-foreground">
                کارمندی انتخاب نشده است.
              </p>
            </Card>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-5">
            <Card className="p-5">
              <div className="flex items-start gap-4">
                <div className="relative">{selected.profile_image ? <img src={selected.profile_image} alt={selected.full_name} className="w-12 h-12 rounded-full object-cover" /> : <User size="3rem"/>}<div className={cx("absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full border-2 border-white", selected?.is_active ? "bg-emerald-400" : "bg-muted-foreground")} /></div>
                <div className="flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold">{selected.full_name}</h2>
                      <p className="text-sm text-muted-foreground">{userRoleLabel(selected.user?.role)} · {selected.branch}</p>
                      <div className="flex items-center gap-2 mt-1"><Badge label={selected?.is_active ? "فعال" : "غیرفعال"} variant={selected?.is_active ? "success" : "muted"} dot /></div>
                    </div>
                    <div className="flex gap-2">
                      <Btn variant="secondary" size="sm" onClick={() => setShowPasswordChange(true)}><Key size="1rem" />تغییر رمز عبور</Btn>
                      {canManageConsultants && <Btn variant="secondary" size="sm" onClick={() => onEdit(String(selected.id))}><Edit2 size="1rem" />ویرایش</Btn>}
                      {canChangeStaffStatus && (selected?.is_active
                        ? <Btn variant="secondary" size="sm" onClick={() => onToggleActive(String(selected.id), false)}><Archive size="1rem" />بایگانی</Btn>
                        : <Btn variant="secondary" size="sm" onClick={() => onToggleActive(String(selected.id), true)}><CheckCircle2 size="1rem" />فعال کردن</Btn>)}
                      {canDeleteStaff && <Btn variant="danger" size="sm" onClick={() => setConfirmDelete(String(selected.id))}><Trash2 size="1rem" />حذف</Btn>}
                    </div>
                  </div>
                </div>
              </div>
            </Card>

            <Card className="p-5">
              <h3 className="text-sm font-semibold mb-3">اطلاعات تماس و شعبه</h3>
              <div className="grid grid-cols-2 gap-3 mb-3">
                <div className="flex items-center gap-2.5 p-3 bg-secondary rounded-xl"><User size="1rem" className="text-muted-foreground flex-shrink-0" /><div><p className="text-xs text-muted-foreground">نام کاربری</p><p className="text-xs font-medium">{usernameOverrides[String(selected.id)] || selected.user?.username || "—"}</p></div></div>
                <div className="flex items-center gap-2.5 p-3 bg-secondary rounded-xl"><Mail size="1rem" className="text-muted-foreground flex-shrink-0" /><div><p className="text-xs text-muted-foreground">ایمیل</p><p className="text-xs font-medium">{selected.user?.email}</p></div></div>
                <div className="flex items-center gap-2.5 p-3 bg-secondary rounded-xl"><Phone size="1rem" className="text-muted-foreground flex-shrink-0" /><div><p className="text-xs text-muted-foreground">موبایل</p><p className="text-xs font-medium">{selected.mobile || "—"}</p></div></div>
                <div className="flex items-center gap-2.5 p-3 bg-secondary rounded-xl"><Building size="1rem" className="text-muted-foreground flex-shrink-0" /><div><p className="text-xs text-muted-foreground">شعبه</p><p className="text-xs font-medium">{selected.branch}</p></div></div>
              </div>
            </Card>

            {selectedHasAIAnalysis && (
              <AIAnalysis
                key={selected.id}
                entity="staff"
                id={selected.id}
                csrfToken={csrfToken}
                title={`تحلیل کاربر ${selected.full_name} توسط هوش مصنوعی`}
              />
            )}

            {csrfToken && selected && canViewConsultantAnalytics && (
              <ConsultantAnalyticsSection consultantId={selected.id} csrfToken={csrfToken} />
            )}

            {canViewConsultantAnalytics && <Card className="p-5">
              <h3 className="text-sm font-semibold mb-3">شاخص‌های عملکرد</h3>
              <div className="grid grid-cols-2 gap-3">
                {[
                  ["سابقه کاری (روز)", selected.tenureDays == null ? "—" : selected.tenureDays.toLocaleString("fa-IR")],
                  ["وظایف تأخیردار", selected.tasksOverdueCount == null ? "—" : selected.tasksOverdueCount.toLocaleString("fa-IR")],
                  ["پیگیری‌های تأخیردار", selected.followupsOverdueCount == null ? "—" : selected.followupsOverdueCount.toLocaleString("fa-IR")],
                  ["معاملات بسته‌شده (۹۰ روز)", selected.closedDealsCount == null ? "—" : selected.closedDealsCount.toLocaleString("fa-IR")],
                  ["کارهای تکمیل‌شده (۳۰ روز)", selected.completedWorkCount == null ? "—" : selected.completedWorkCount.toLocaleString("fa-IR")],
                  ["شناسه کارمند", String(selected.agentId ?? selected.id)],
                ].map(([k, v]) => (
                  <div key={k as string} className="p-3 bg-secondary rounded-xl">
                    <p className="text-xs text-muted-foreground mb-1">{k}</p>
                    <p className="text-sm font-semibold">{v as string}</p>
                  </div>
                ))}
              </div>
            </Card>}

            <Card className="p-5">
              <h3 className="text-sm font-semibold mb-3">ملک‌های واگذارشده</h3>
              <p className="text-xs text-muted-foreground">برای مشاهده ملک‌های این کارمند به صفحه املاک بروید و فیلتر کارشناس را اعمال کنید.</p>
            </Card>
          </div>
        )}
      </div>
      {historyTarget && canViewHistory && <AccessibleModal open title="سوابق کارمند"
        subtitle={historyTarget.full_name} onClose={() => setHistoryTarget(null)} maxWidthClass="max-w-6xl">
        <StaffActivitySection key={historyTarget.id} consultantId={historyTarget.id} csrfToken={csrfToken} />
      </AccessibleModal>}
      {usernameTarget && canChangeUsername && <StaffUsernameModal key={String(usernameTarget.id)}
        staff={{ id: String(usernameTarget.id), name: usernameTarget.full_name, username: usernameOverrides[String(usernameTarget.id)] || usernameTarget.user?.username || "" }}
        csrfToken={csrfToken}
        onClose={() => setUsernameTarget(null)}
        onSaved={(username) => {
          setUsernameOverrides((previous) => ({ ...previous, [String(usernameTarget.id)]: username }));
          setUsernameTarget(null);
          toast({ type: "success", message: "نام کاربری با موفقیت تغییر کرد." });
        }}
      />}
      <ConfirmModal open={!!confirmDelete} title="حذف کارمند؟" danger message="حساب کارمند غیرفعال می‌شود؛ سوابق مرتبط حفظ می‌شوند." onConfirm={() => { if (confirmDelete) onDelete(confirmDelete); setConfirmDelete(null); }} onCancel={() => setConfirmDelete(null)} />
      
      <AdminPasswordChangeModal
        open={showPasswordChange}
        onClose={() => setShowPasswordChange(false)}
        userId={selected?.user?.id || selected?.id}
        userName={selected?.full_name || "نام و نام خانوادگی ثبت نشده"}
        onSuccess={() => {
          toast({ type: "success", message: "رمز عبور با موفقیت تغییر کرد" });
        }}
      />
    </div>
  );
}



export { ConsultantsPage };
