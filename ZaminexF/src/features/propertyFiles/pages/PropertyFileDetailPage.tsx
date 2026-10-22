import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { cx } from "../../../shared/lib/utils";
import { Page, Role, Property, PropertyFile, FollowUp, ConsultantItem, BadgeV } from "../../../shared/lib/types";
import { fmtShort, toPersianType, toPersianDeal, toPersianPropertyStatus, toPersianTaskStatus, toPersianTaskType, toPersianPriority, toPersianChannel, propertyStatusToUI, toPersianFollowupType, toPersianPropertyFileStatus } from "../../../shared/lib/utils";
import { Badge } from "../../../shared/components/ui/Badge";
import { Btn } from "../../../shared/components/ui/Btn";
import { usePermissions } from "../../../shared/lib/permissions";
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
import { toast, delegationLabel } from "../../../shared/lib/utils";
import { Building2, LayoutDashboard, FileText, CheckSquare, Users, BarChart3, Settings, Bell, Search, LogOut, Plus, ChevronLeft, ChevronDown, ChevronRight, Clock, CheckCircle2, AlertCircle, MoreHorizontal, MapPin, Eye, Edit2, Trash2, Archive, Phone, Mail, Calendar, TrendingUp, Activity, Command, Star, List, LayoutGrid, Download, Shield, User, Lock, Key, RefreshCw, Circle, Zap, Target, Award, Upload, Check, AlertTriangle, Info, XCircle, Loader2, CircleCheck, TriangleAlert, Columns, Send, BellRing, X, ChevronUp, SlidersHorizontal, ArrowUpRight, Layers, MessageSquare, Sparkles, GripVertical, MoreVertical, Building, History, Flame, Image, Filter } from "lucide-react";
import { AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell, ResponsiveContainer, CartesianGrid, XAxis, YAxis, Tooltip, Legend, RadarChart, Radar, PolarGrid, PolarAngleAxis, ReferenceLine, ScatterChart, Scatter, ZAxis, RadialBarChart, RadialBar } from "recharts";
import { StatusChangeModal } from "../components/StatusChangeModal";
function PropertyFileDetailPage({ 
  navigate, 
  role,
  propertyFile,
  onAction
}: { 
  navigate: (p: any, id?: string | number) => void; 
  role: Role;
  propertyFile?: PropertyFile;
  onAction: (action: any, id: string | number, status?: string, reason?: string) => void;
}) {
  if (!propertyFile) {
    return <div className="p-6 text-center text-sm text-muted-foreground">در حال بارگذاری جزئیات…</div>;
  }

  const { can } = usePermissions();
  const canEditPropertyFile = can("property_file.edit");
  const canReviewPropertyFile = can("property_file.review");
  const canChangeStatus = can("property_file.status");
  const [statusModal, setStatusModal] = useState(false);
  const consultantName = property_file.assigned_to_detail?.name || "واگذار نشده";

  const statusBadge = (st: string) => {
    const map: Record<string, string> = {
      "ACTIVE": "bg-emerald-100 dark:bg-emerald-500/18 text-emerald-800 dark:text-emerald-300",
      "DRAFT": "bg-surface-muted text-foreground",
      "PAUSED": "bg-amber-100 dark:bg-amber-500/18 text-amber-800 dark:text-amber-300",
      "SOLD": "bg-purple-100 dark:bg-purple-500/18 text-purple-800 dark:text-purple-300",
      "EXPIRED": "bg-red-100 dark:bg-red-500/18 text-red-800 dark:text-red-300",
      "ARCHIVED": "bg-blue-100 dark:bg-blue-500/18 text-blue-800 dark:text-blue-300",
    };
    return <span className={`px-2 py-0.5 rounded text-xs font-semibold ${map[st] || "bg-surface-muted"}`}>{toPersianPropertyFileStatus(st)}</span>;
  };

  return (
    <div className="flex flex-col h-full">
      <div className="border-b border-border bg-card px-6 py-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-xs text-muted-foreground">
              <button onClick={() => navigate("property-files")} className="hover:text-foreground">فایل‌ها</button>
              <ChevronRight size={12} /><span className="text-foreground font-medium">{property_file.id}</span>
            </div>
            <h1 className="text-lg font-bold">{property_file.title}</h1>
            <div className="flex items-center gap-2 mt-1">
              {statusBadge(property_file.status)}
              <span className="text-xs text-muted-foreground">کانال: {toPersianChannel(property_file.publishChannel)}</span>
            </div>
          </div>
          <div className="flex gap-2 flex-shrink-0">
            {canEditPropertyFile && <Btn variant="secondary" size="sm" onClick={() => navigate("edit-property-file", property_file.id)}><Edit2 size={13} />ویرایش</Btn>}
            {canChangeStatus && <Btn variant="outline" size="sm" onClick={() => setStatusModal(true)} disabled={property_file.status === "DRAFT" && !canReviewPropertyFile}><RefreshCw size={13} />تغییر وضعیت</Btn>}
            {canEditPropertyFile && <Btn variant="danger" size="sm" onClick={() => onAction("delete", property_file.id)}><Trash2 size={13} />حذف</Btn>}
          </div>
        </div>
      </div>

      {property_file.status === "DRAFT" && property_file.rejectionReason && !canReviewPropertyFile && (
        <div className="border-b border-amber-200 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-500/12 px-6 py-3 text-sm text-amber-900 dark:text-amber-300" role="status">
          <span className="font-semibold">برای اصلاح بازگردانده شده:</span> {property_file.rejectionReason}
        </div>
      )}
      <div className="flex-1 overflow-y-auto p-6 bg-background">
        <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-5">
            {property_file.property_detail && (
              <Card className="p-5 overflow-hidden">
                <h3 className="text-sm font-semibold mb-3">ملک مرتبط</h3>
                <div className="flex gap-4 items-start">
                  {property_file.property_detail.image_url ? (
                    <div className="w-28 h-20 flex-shrink-0 rounded-xl overflow-hidden bg-secondary">
                      <img src={property_file.property_detail.image_url} alt={property_file.property_detail.title || 'ملک'} className="w-full h-full object-cover" />
                    </div>
                  ) : null}
                  <div className="flex-1 min-w-0">
                    <h4 className="text-base font-bold truncate">{property_file.property_detail.title || 'عنوان نامشخص'}</h4>
                    <div className="flex flex-wrap gap-2 mt-2 text-xs text-muted-foreground">
                      {property_file.property_detail.internal_code && <span>کد: {property_file.property_detail.internal_code}</span>}
                      {property_file.property_detail.district && <span>· {property_file.property_detail.district}</span>}
                      {property_file.property_detail.area != null && <span>· مساحت: {(property_file.property_detail.area as number).toLocaleString("fa-IR")} متر</span>}
                      {property_file.property_detail.floor != null && <span>· طبقه: {property_file.property_detail.floor}</span>}
                    </div>
                    <Btn variant="secondary" size="xs" className="mt-3" onClick={() => navigate("property-detail", property_file.property_detail.id)}>
                      مشاهده جزئیات ملک
                    </Btn>
                  </div>
                </div>
              </Card>
            )}

            <Card className="p-5">
              <h3 className="text-sm font-semibold mb-3">اطلاعات پایه فایل</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  ["شناسه فایل", property_file.id != null ? String(property_file.id) : null],
                  ["نوع معامله", (property_file.deal_type || property_file.transactionType) ? toPersianDeal(property_file.deal_type || property_file.transactionType) : null],
                  ["اولویت", property_file.priority != null ? toPersianPriority(String(property_file.priority)) : null],
                  ["فایل ویژه", property_file.is_featured === true ? "بله" : null],
                  ["وضعیت", property_file.status ? toPersianPropertyFileStatus(property_file.status) : null],
                  ["کانال انتشار", property_file.publishChannel ? toPersianChannel(property_file.publishChannel) : null],
                  ["کارشناس", consultantName || null],
                ].filter(([, v]) => v !== null && v !== '').map(([k, v]) => (
                  <div key={k} className="p-3 bg-secondary rounded-xl"><p className="text-xs text-muted-foreground mb-1">{k}</p><p className="text-sm font-semibold">{v}</p></div>
                ))}
              </div>
            </Card>

            {property_file.description && (
              <Card className="p-5">
                <h3 className="text-sm font-semibold mb-3">توضیحات</h3>
                <p className="text-sm text-foreground whitespace-pre-line leading-relaxed">{property_file.description}</p>
              </Card>
            )}

            {(() => {
              const salePrice = (propertyFile as any).salePrice ?? (propertyFile as any).sale_price;
              const deposit = (propertyFile as any).deposit;
              const monthlyRent = (propertyFile as any).monthlyRent ?? (propertyFile as any).monthly_rent;
              const dealDisplay = (propertyFile as any).dealTypeDisplay || toPersianDeal((propertyFile as any).dealTypeName || (propertyFile as any).deal_type) || "—";
              const hasPrice = salePrice != null || deposit != null || monthlyRent != null;
              if (!hasPrice && !dealDisplay) return null;
              
              const priceRows: { label: string; value: string; hint?: string }[] = [];
              
              if (monthlyRent != null && monthlyRent !== '') {
                priceRows.push({ 
                  label: "اجاره ماهانه", 
                  value: fmtShort(Number(monthlyRent) || 0),
                  hint: "برای اجاره"
                });
              }
              if (deposit != null && deposit !== '') {
                const isRahnOnly = dealDisplay.includes("رهن") && !dealDisplay.includes("اجاره");
                const label = isRahnOnly ? "قیمت رهن" : (monthlyRent != null ? "ودیعه" : (dealDisplay.includes("رهن") ? "رهن" : "ودیعه"));
                const hint = isRahnOnly ? "برای رهن کامل" : (monthlyRent != null ? "ودیعه اولیه" : `برای ${dealDisplay}`);
                priceRows.push({ label, value: fmtShort(Number(deposit) || 0), hint });
              }
              if (salePrice != null && salePrice !== '') {
                let label = "قیمت فروش";
                let hint = `برای ${dealDisplay}`;
                if (dealDisplay.includes("فروش")) {
                  label = "قیمت فروش";
                  hint = "برای خرید";
                } else if (dealDisplay.includes("پیش")) {
                  label = "قیمت پیش‌فروش";
                  hint = "پیش‌فروش";
                } else if (dealDisplay) {
                  label = `قیمت ${dealDisplay}`;
                  hint = `برای ${dealDisplay}`;
                }
                priceRows.push({ label, value: fmtShort(Number(salePrice) || 0), hint });
              }

              return (
                <Card className="p-5">
                  <h3 className="text-sm font-semibold mb-3">اطلاعات قیمت و معامله</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 bg-secondary rounded-xl">
                      <p className="text-xs text-muted-foreground mb-1">نوع معامله</p>
                      <p className="text-sm font-semibold">{dealDisplay}</p>
                    </div>
                    {priceRows.map((row, idx) => (
                      <div key={idx} className="p-3 bg-secondary rounded-xl">
                        <p className="text-xs text-muted-foreground mb-1">{row.label}</p>
                        <p className="text-sm font-semibold">{row.value}</p>
                        {row.hint && <p className="text-xs text-muted-foreground mt-1">{row.hint}</p>}
                      </div>
                    ))}
                    {priceRows.length === 0 && (
                      <div className="p-3 bg-secondary rounded-xl">
                        <p className="text-xs text-muted-foreground mb-1">مبلغ</p>
                        <p className="text-sm font-semibold">توافقی</p>
                      </div>
                    )}
                    {(propertyFile as any).priceDetails && typeof (propertyFile as any).priceDetails === 'object' && Object.keys((propertyFile as any).priceDetails || {}).length > 0 && (
                      <div className="p-3 bg-secondary rounded-xl col-span-1 sm:col-span-2">
                        <p className="text-xs text-muted-foreground mb-1">جزئیات پرداخت</p>
                        <p className="text-sm font-mono">{JSON.stringify((propertyFile as any).priceDetails)}</p>
                      </div>
                    )}
                    {(propertyFile as any).price_details && typeof (propertyFile as any).price_details === 'object' && Object.keys((propertyFile as any).price_details || {}).length > 0 && !(propertyFile as any).priceDetails && (
                      <div className="p-3 bg-secondary rounded-xl col-span-1 sm:col-span-2">
                        <p className="text-xs text-muted-foreground mb-1">جزئیات پرداخت</p>
                        <p className="text-sm font-mono">{JSON.stringify((propertyFile as any).price_details)}</p>
                      </div>
                    )}
                  </div>
                </Card>
              );
            })()}

            {(property_file.attributes && Object.values(property_file.attributes).some((v) => v !== null && v !== undefined && v !== '')) && (
              <Card className="p-5">
                <h3 className="text-sm font-semibold mb-3">ویژگی‌های تکمیلی فایل</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {Object.entries(property_file.attributes || {})
                    .map(([k, v]) => {
                      if (v === null || v === undefined || v === '') return null;
                      const display = v === true || v === 'true' ? 'بله' : v === false || v === 'false' ? 'خیر' : String(v);
                      return [k, display];
                    })
                    .filter((item) => item !== null)
                    .map(([k, v]) => (
                      <div key={k} className="p-3 bg-secondary rounded-xl"><p className="text-xs text-muted-foreground mb-1">{k}</p><p className="text-sm font-semibold">{v}</p></div>
                    ))}
                </div>
              </Card>
            )}

            <Card className="p-5">
              <h3 className="text-sm font-semibold mb-3">جزئیات انتشار</h3>
              <div className="grid grid-cols-2 gap-4">
                {[
                  ["تاریخ شروع", property_file.start_date ? new Date(property_file.start_date).toLocaleDateString("fa-IR", { year: 'numeric', month: 'long', day: 'numeric' }) : null],
                  ["تاریخ پایان", property_file.end_date ? new Date(property_file.end_date).toLocaleDateString("fa-IR", { year: 'numeric', month: 'long', day: 'numeric' }) : null],
                  ["کانال", property_file.publishChannel ? toPersianChannel(property_file.publishChannel) : null],
                  ["کارشناس", consultantName || null],
                  ["تاریخ ایجاد فایل", property_file.created_at ? new Date(property_file.created_at).toLocaleDateString("fa-IR", { year: 'numeric', month: 'long', day: 'numeric' }) : null],
                ].filter(([, v]) => v !== null && v !== '').map(([k, v]) => (
                  <div key={k} className="p-3 bg-secondary rounded-xl"><p className="text-xs text-muted-foreground mb-1">{k}</p><p className="text-sm font-semibold">{v}</p></div>
                ))}
              </div>
            </Card>

            {((property_file.effectiveExposureDays != null && property_file.effectiveExposureDays > 0) || (property_file.delegationIndicator != null && property_file.delegationIndicator !== '') || (property_file.generatedHighProbLeads != null && property_file.generatedHighProbLeads > 0) || (property_file.contentRichnessScore != null && property_file.contentRichnessScore > 0) || property_file.isBurnedPropertyFile === true) && (
              <Card className="p-5">
                <h3 className="text-sm font-semibold mb-3">گزارش تحلیلی فایل</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  {[
                    ["امتیاز کیفیت", property_file.score != null ? `${property_file.score}/۱۰۰` : null],
                    ["امتیاز تقاضا (حرارت تعامل)", property_file.views != null ? (property_file.views ?? 0).toLocaleString("fa-IR") : null],
                    ["روزهای نمایش مؤثر", property_file.effectiveExposureDays != null ? `${property_file.effectiveExposureDays.toLocaleString("fa-IR")} روز` : null],
                    ["شاخص تفویض", property_file.delegationIndicator ? delegationLabel(property_file.delegationIndicator) : null],
                    ["سرنخ‌های باکیفیت (≥۷۰٪)", (property_file.generatedHighProbLeads ?? 0) > 0 ? (property_file.generatedHighProbLeads ?? 0).toLocaleString("fa-IR") : null],
                    ["غنای محتوا", (property_file.contentRichnessScore ?? 0) > 0 ? `${property_file.contentRichnessScore}/۵` : null],
                    ["وضعیت اتلاف", property_file.isBurnedPropertyFile === true ? "بله" : null],
                  ].filter(([, v]) => v !== null && v !== '').map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3 p-3 bg-secondary rounded-xl">
                      <span className="text-xs text-muted-foreground">{k}</span>
                      <span className="text-xs font-semibold">{v}</span>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>

          <div className="space-y-4">
            <Card className="p-4">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">عملیات سریع</h3>
              <div className="space-y-2">
                {canReviewPropertyFile && property_file.status === "DRAFT" && <Btn variant="primary" size="sm" fullWidth onClick={() => onAction("approve", property_file.id)}><Check size={13} />تایید و انتشار</Btn>}
                {property_file.status === "ARCHIVED"
                  ? <Btn variant="secondary" size="sm" fullWidth onClick={() => onAction("unarchive", property_file.id)}><CheckCircle2 size={13} />فعال کردن فایل</Btn>
                  : <Btn variant="secondary" size="sm" fullWidth disabled={property_file.status === "DRAFT"} onClick={() => onAction("archive", property_file.id)}><Archive size={13} />بایگانی فایل</Btn>}
              </div>
            </Card>
          </div>
        </div>
      </div>

      {statusModal && (
        <StatusChangeModal
          propertyFile={propertyFile}
          canReject={canReviewPropertyFile}
          onClose={() => setStatusModal(false)}
          onApply={(newSt, reason) => {
            if (newSt === "DRAFT" && canReviewPropertyFile) onAction("reject", property_file.id, undefined, reason);
            else if (newSt === "ACTIVE" && property_file.status === "DRAFT" && canReviewPropertyFile) onAction("approve", property_file.id);
            else if (newSt === "PAUSED" && property_file.status === "ACTIVE") onAction("pause", property_file.id);
            else if (newSt === "ACTIVE" && property_file.status === "PAUSED") onAction("set_status", property_file.id, newSt);
            else if (newSt === "ACTIVE" && property_file.status === "ARCHIVED") onAction("unarchive", property_file.id);
            else if (newSt === "ARCHIVED") onAction("archive", property_file.id);
            else if (newSt === "SOLD") onAction("sold", property_file.id);
          }}
        />
      )}
    </div>
  );
}


export { PropertyFileDetailPage };
