import { ListingIntroductionButton } from "../components/ListingIntroductionButton";
import { propertyFilePriceParts } from "../../../shared/lib/propertyFileExplore";
import { SearchPanel } from "../../../shared/components/search/SearchPanel";
import type { SearchValues } from "../../../shared/lib/searchFilters";
import { usePropertyFileListState } from "../lib/propertyFileListState";
import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import { cx } from "../../../shared/lib/utils";
import {
  Page,
  Role,
  Property,
  PropertyFile,
  ConsultantItem,
} from "../../../shared/lib/types";
import {
  fmtShort,
  toPersianDeal,
  toPersianPropertyFileStatus,
  toPersianChannel,
  toast,
} from "../../../shared/lib/utils";
import { Badge } from "../../../shared/components/ui/Badge";
import { Btn } from "../../../shared/components/ui/Btn";
import { Card } from "../../../shared/components/ui/Card";
import { ProfileAvatar } from "../../../shared/components/ui/ProfileAvatar";
import { KpiCard } from "../../../shared/components/ui/KpiCard";
import { PageHeader } from "../../../shared/components/ui/PageHeader";
import { ConfirmModal } from "../../../shared/components/ConfirmModal";
import { ActionMenu } from "../../../shared/components/ActionMenu";
import { Pagination } from "../../../shared/components/Pagination";
import { BulkActionBar } from "../../../shared/components/BulkActionBar";
import { PropertyCombobox } from "../../../shared/components/ui/PropertyCombobox";
import { ConsultantCombobox } from "../../../shared/components/ui/ConsultantCombobox";
import { useBasicsCatalog } from "../../../shared/lib/useAttributeSchema";
import { apiFetch } from "../../../shared/lib/apiClient";
import {
  FileText,
  Eye,
  LayoutGrid,
  List,
  Plus,
  CheckCircle2,
  Archive,
  Trash2,
  Edit2,
  RefreshCw,
  Award,
  Layers,
  WandSparkles,
} from "lucide-react";
import { usePermissions } from "../../../shared/lib/permissions";
import { StatusChangeModal } from "../components/StatusChangeModal";
import { PropertyFileExplorer } from "../components/PropertyFileExplorer";
import { PropertyFileDetailModal } from "../components/PropertyFileDetailModal";
import { MatchAssistantDrawer } from "../components/MatchAssistantDrawer";
import { propertyFileCardTarget } from "../../../shared/lib/propertyFileCardTarget";
import type { PropertyFileExploreItem as PropertyFileRecommendation } from "../../../shared/lib/propertyFileExplore";

function PropertyFilesPage({
  navigate,
  role,
  currentConsultantId,
  consultants,
  properties,
  onAction,
  loading: initialLoading,
  initialTab = "mine",
}: {
  navigate: (p: Page, id?: string | number) => void;
  role?: Role;
  currentConsultantId?: string | null;
  consultants: ConsultantItem[];
  properties: Property[];
  propertyFiles: PropertyFile[];
  onAction: (
    action: any,
    id: string | number,
    status?: string,
    reason?: string,
  ) => void | Promise<any>;
  loading: boolean;
  initialTab?: "mine" | "explore";
}) {
  const { can } = usePermissions();
  const isStaff = can("property_file.assign");
  const canChangeStatus = can("property_file.status");
  const canEditPropertyFile = can("property_file.edit");
  const activeTab = initialTab;
  const {
    responsibilityScope,
    setResponsibilityScope,
    view,
    setView,
    search,
    setSearch,
    showSoldOnly,
    setShowSoldOnly,
    filters,
    setFilters,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    sortCol,
    setSortCol,
    sortDir,
    setSortDir,
  } = usePropertyFileListState(role, isStaff);
  const { catalog } = useBasicsCatalog();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [statusModal, setStatusModal] = useState<PropertyFile | null>(null);

  const [serverPropertyFiles, setServerPropertyFiles] = useState<
    PropertyFile[]
  >([]);
  const [totalCount, setTotalCount] = useState(0);
  const [activeCount, setActiveCount] = useState(0);
  const [serverLoading, setServerLoading] = useState(false);
  const [serverError, setServerError] = useState("");
  const requestVersion = useRef(0);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [matchPropertyFileId, setMatchPropertyFileId] = useState<
    string | number | null
  >(null);
  const [matchSearchRevision, setMatchSearchRevision] = useState(0);

  useEffect(() => {
    setMatchPropertyFileId(null);
    setAssistantOpen(false);
  }, [initialTab]);

  const openMatchPropertyFile = (propertyFile: PropertyFileRecommendation) => {
    const target = propertyFileCardTarget(propertyFile);
    if (target.kind === "property-file-detail") {
      setAssistantOpen(false);
      navigate("property-file-detail", target.id);
    } else {
      setMatchPropertyFileId(target.id);
    }
  };

  const appliedSearch = useMemo(
    () => ({ ...filters, q: search }),
    [filters, search],
  );
  const applySearch = (values: SearchValues) => {
    const { q = "", ...nextFilters } = values;
    setFilters(nextFilters);
    setSearch(q);
    setCurrentPage(1);
    setSelected(new Set());
  };
  const setFilter = (key: string, value: string) => {
    setFilters((previous) => ({ ...previous, [key]: value }));
    setCurrentPage(1);
    setSelected(new Set());
  };

  const toggleSort = (col: string) => {
    if (sortCol === col) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortCol(col);
      setSortDir("asc");
    }
  };
  const SortIcon = ({ col }: { col: string }) =>
    sortCol !== col ? (
      <span className="text-muted-foreground/30 mr-1">↕</span>
    ) : sortDir === "asc" ? (
      <span className="text-primary mr-1">↑</span>
    ) : (
      <span className="text-primary mr-1">↓</span>
    );

  const fetchServerPropertyFiles = useCallback(
    async (opts?: { silent?: boolean }) => {
      const version = ++requestVersion.current;
      const isCurrent = () => version === requestVersion.current;
      if (!opts?.silent) setServerLoading(true);
      setServerError("");
      try {
        const params = new URLSearchParams();
        params.append("page", String(currentPage));
        params.append("page_size", String(pageSize));
        params.append("responsibility", responsibilityScope);
        if (search.trim()) params.append("q", search.trim());

        if (showSoldOnly) {
          params.append("status", "SOLD");
          params.append("show_sold", "true");
        } else if (filters.status) {
          params.append("status", filters.status);
        }

        for (const [key, value] of Object.entries(filters)) {
          if (key !== "status" && value) params.set(key, value);
        }

        const url = `/property-files/api/property-files/?${params.toString()}`;
        const res = await apiFetch(url, { method: "GET" });
        if (!res.ok) throw new Error("خطا در دریافت فایل‌ها");
        const data = await res.json();
        if (!isCurrent()) return;
        const rows = Array.isArray(data) ? data : (data.results ?? []);
        const count = Array.isArray(data)
          ? data.length
          : (data.count ?? rows.length);
        setServerPropertyFiles(rows);
        setTotalCount(count);

        if (showSoldOnly || (filters.status && filters.status !== "ACTIVE")) {
          setActiveCount(
            rows.filter((l: PropertyFile) => l.status === "ACTIVE").length,
          );
        } else if (filters.status === "ACTIVE") {
          setActiveCount(count);
        } else {
          const activeParams = new URLSearchParams(params);
          activeParams.set("status", "ACTIVE");
          activeParams.set("page", "1");
          activeParams.set("page_size", "1");
          const activeRes = await apiFetch(
            `/property-files/api/property-files/?${activeParams.toString()}`,
            { method: "GET" },
          );
          if (!isCurrent()) return;
          if (activeRes.ok) {
            const activeData = await activeRes.json();
            if (!isCurrent()) return;
            const activeRows = Array.isArray(activeData)
              ? activeData
              : (activeData.results ?? []);
            setActiveCount(
              Array.isArray(activeData)
                ? activeData.length
                : (activeData.count ?? activeRows.length),
            );
          } else {
            setActiveCount(
              rows.filter((l: PropertyFile) => l.status === "ACTIVE").length,
            );
          }
        }
      } catch {
        if (!isCurrent()) return;
        setServerError("دریافت فایل‌ها انجام نشد؛ دوباره تلاش کنید.");
        setServerPropertyFiles([]);
        setTotalCount(0);
        setActiveCount(0);
      } finally {
        if (isCurrent()) setServerLoading(false);
      }
    },
    [currentPage, pageSize, responsibilityScope, search, filters, showSoldOnly],
  );

  useEffect(() => {
    if (activeTab !== "mine") return;
    void fetchServerPropertyFiles();
    return () => {
      requestVersion.current += 1;
    };
  }, [activeTab, fetchServerPropertyFiles]);

  const latestFetch = useRef(fetchServerPropertyFiles);
  latestFetch.current = fetchServerPropertyFiles;

  const runAction = useCallback(
    (action: any, id: string | number, status?: string, reason?: string) => {
      const row = serverPropertyFiles.find(item=>String(item.id)===String(id));
      const allowed = action === "delete" ? canEditPropertyFile && row?.can_delete_supply === true : canChangeStatus && row?.can_change_supply_status === true;
      if (!allowed) return Promise.resolve();
      return Promise.resolve(onAction(action, id, status, reason)).finally(
        () => {
          void latestFetch.current({ silent: true });
        },
      );
    },
    [onAction, serverPropertyFiles, canEditPropertyFile, canChangeStatus],
  );

  const sorted = useMemo(() => {
    const arr = [...serverPropertyFiles];
    if (!sortCol) return arr;
    return arr.sort((a, b) => {
      const av = (a as any)[sortCol];
      const bv = (b as any)[sortCol];
      if (typeof av === "number") return sortDir === "asc" ? av - bv : bv - av;
      return sortDir === "asc"
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
  }, [serverPropertyFiles, sortCol, sortDir]);

  const paginated = sorted;

  const toggleSelect = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const toggleAll = () =>
    setSelected((s) =>
      s.size === paginated.length
        ? new Set()
        : new Set(paginated.map((l) => String(l.id))),
    );

  const rowActions = (l: PropertyFile) => [
    {
      label: "مشاهده جزئیات",
      icon: <Eye size="1rem" />,
      onClick: () => navigate("property-file-detail", l.id),
    },
    ...(canEditPropertyFile && l.can_edit_supply === true
      ? [
          {
            label: "ویرایش فایل",
            icon: <Edit2 size="1rem" />,
            onClick: () => navigate("edit-property-file", l.id),
          },
        ]
      : []),
    ...(canChangeStatus && l.can_change_supply_status === true && !l.supply_period_ended
      ? l.status === "DRAFT"
        ? [
            {
              label: "بازبینی وضعیت",
              icon: <RefreshCw size="1rem" />,
              onClick: () => setStatusModal(l),
            },
          ]
        : [
            {
              label: "تغییر وضعیت",
              icon: <RefreshCw size="1rem" />,
              onClick: () => setStatusModal(l),
            },
            {
              label: "ثبت واگذاری / فروش",
              icon: <CheckCircle2 size="1rem" />,
              onClick: () => runAction("sold", l.id),
            },
            l.status === "ARCHIVED"
              ? {
                  label: "فعال کردن",
                  icon: <CheckCircle2 size="1rem" />,
                  onClick: () => runAction("unarchive", l.id),
                }
              : {
                  label: "بایگانی",
                  icon: <Archive size="1rem" />,
                  onClick: () => runAction("archive", l.id),
                },
          ]
      : []),
    ...(canEditPropertyFile && l.can_delete_supply === true
      ? [
          {
            label: "حذف",
            icon: <Trash2 size="1rem" />,
            onClick: () => setConfirmDelete(String(l.id)),
            danger: true,
          },
        ]
      : []),
  ];

  const currentPropertyFiles = serverPropertyFiles;
  const currentStatusFile = statusModal ? serverPropertyFiles.find(row=>String(row.id)===String(statusModal.id)) : undefined;

  const totalViews = useMemo(() => {
    return currentPropertyFiles.reduce((sum, l) => {
      const v = (l as any).views ?? (l as any).engagementHeatScore ?? 0;
      return sum + (typeof v === "number" ? v : Number(v) || 0);
    }, 0);
  }, [currentPropertyFiles]);

  const formattedTotalViews = useMemo(() => {
    if (totalViews >= 10000) {
      return `${(totalViews / 1000).toLocaleString("fa-IR", { maximumFractionDigits: 1 })}K`;
    }
    return totalViews.toLocaleString("fa-IR");
  }, [totalViews]);

  const avgQualityScore = useMemo(() => {
    if (currentPropertyFiles.length === 0) return 0;

    const totalScore = currentPropertyFiles.reduce((sum, l) => {
      let score = (l as any).score;
      if (score == null) {
        const richness = (l as any).contentRichnessScore;
        if (richness != null) score = Math.round((richness / 5) * 100);
      }
      if (score == null) score = 70;
      return sum + (typeof score === "number" ? score : Number(score) || 70);
    }, 0);

    return Math.round(totalScore / currentPropertyFiles.length);
  }, [currentPropertyFiles]);

  const statusBadge = (st: string, hold?: string, ended?: boolean) => {
    const map: Record<string, string> = {
      ACTIVE: "bg-primary text-primary-foreground",
      DRAFT: "bg-surface-muted text-foreground",
      PAUSED:
        "bg-amber-100 dark:bg-amber-500/18 text-amber-800 dark:text-amber-300",
      SOLD: "bg-secondary text-foreground",
      EXPIRED: "bg-red-100 dark:bg-red-500/18 text-red-800 dark:text-red-300",
      ARCHIVED: "bg-muted text-muted-foreground",
    };
    return (
      <span
        className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${map[st] || "bg-surface-muted"}`}
      >
        {ended
          ? "دورهٔ عرضه پایان یافته؛ فایل تازه بسازید"
          : hold && st === "PAUSED"
            ? hold === "NEGOTIATION"
              ? "توقف عرضه · در حال مذاکره"
              : "توقف عرضه · قرارداد"
            : st === "ACTIVE"
              ? "فعال"
              : toPersianPropertyFileStatus(st)}
      </span>
    );
  };

  const isLoading = initialLoading || serverLoading;

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <PageHeader
        title={
          activeTab === "explore"
            ? "جست‌وجوی فایل‌های عرضه"
            : isStaff
              ? "همه فایل‌ها"
              : "فایل‌های من"
        }
        subtitle={
          activeTab === "explore"
            ? "فایل‌های فعال همهٔ کارشناسان"
            : `${activeCount.toLocaleString("fa-IR")} فعال · ${totalCount.toLocaleString("fa-IR")} یافت شده`
        }
        actions={
          <div className="flex items-center gap-3">
            {activeTab === "explore" && (
              <button
                type="button"
                onClick={() => setAssistantOpen(true)}
                className="group relative inline-flex items-center gap-2 overflow-hidden rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground shadow-sm transition hover:opacity-90"
              >
                <span className="absolute inset-0 -translate-x-full bg-white/15 transition-transform duration-500 group-hover:translate-x-full" />
                <WandSparkles size="1rem" />
                دستیار تطبیقی
              </button>
            )}
            {activeTab === "mine" && (
              <>
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer bg-amber-50 dark:bg-amber-500/12 hover:bg-amber-100/80 dark:hover:bg-amber-500/20 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-500/35 px-3 py-1.5 rounded-xl transition-colors select-none">
                  <input
                    type="checkbox"
                    checked={showSoldOnly}
                    onChange={(e) => {
                      setShowSoldOnly(e.target.checked);
                      setCurrentPage(1);
                      setSelected(new Set());
                    }}
                    className="w-3.5 h-3.5 rounded text-amber-600 dark:text-amber-300 focus:ring-amber-500 border-amber-300 dark:border-amber-500/35"
                  />
                  <span>نمایش فایل‌های موفق‌شده</span>
                </label>
              </>
            )}
          </div>
        }
      />

      {activeTab === "explore" ? (
        <PropertyFileExplorer navigate={navigate} />
      ) : (
        <div role="region" aria-label={isStaff ? "همه فایل‌ها" : "فایل‌های من"}>
          <div
            className="mb-3 flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="دامنه مسئولیت فایل‌های عرضه"
          >
            {(
              [
                ["mine", "مسئول من"],
                ...(isStaff ? ([["range", "همهٔ رنج"]] as const) : []),
                ...(isStaff
                  ? ([["all", "همه"]] as const)
                  : []),
              ] as ReadonlyArray<readonly ["mine" | "range" | "all", string]>
            ).map(([scopeVal, label]) => (
              <button
                key={scopeVal}
                type="button"
                onClick={() => {
                  setResponsibilityScope(scopeVal);
                  setCurrentPage(1);
                }}
                className={cx(
                  "rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors",
                  responsibilityScope === scopeVal
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground hover:bg-secondary",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <div
            className="mb-3 flex flex-wrap gap-1"
            role="group"
            aria-label="وضعیت فایل عرضه"
          >
            {["", "ACTIVE", "DRAFT", "PAUSED", "ARCHIVED"].map((status) => (
              <button
                key={status || "all"}
                type="button"
                onClick={() => setFilter("status", status)}
                className={cx(
                  "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                  filters.status === status
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card hover:bg-secondary",
                )}
              >
                {status ? toPersianPropertyFileStatus(status) : "همه"}
              </button>
            ))}
          </div>
          <SearchPanel
            mode="files"
            catalog={catalog}
            applied={appliedSearch}
            onApply={applySearch}
            busy={serverLoading}
            total={totalCount}
            extras={[
              ...(isStaff
                ? [
                    {
                      key: "consultant",
                      label: "کارشناس",
                      options: consultants.map((consultant) => ({
                        value: String(consultant.user?.id || consultant.id),
                        label:
                          consultant.full_name?.trim() ||
                          `${consultant.user?.first_name || ""} ${consultant.user?.last_name || ""}`.trim() ||
                          "کارشناس",
                      })),
                      render: (
                        value: string,
                        onChange: (value: string) => void,
                      ) => (
                        <ConsultantCombobox
                          value={value}
                          onChange={onChange}
                          consultants={consultants}
                        />
                      ),
                    },
                  ]
                : []),
              {
                key: "property",
                label: "ملک مشخص",
                options: properties.map((property) => ({
                  value: String(property.id),
                  label:
                    property.title ||
                    property.internalCode ||
                    String(property.id),
                })),
                render: (value, onChange) => (
                  <PropertyCombobox
                    value={value}
                    onChange={onChange}
                    properties={properties}
                  />
                ),
              },
              {
                key: "status",
                label: "وضعیت فایل",
                options: [
                  "ACTIVE",
                  "DRAFT",
                  "PAUSED",
                  "SOLD",
                  "EXPIRED",
                  "ARCHIVED",
                ].map((status) => ({
                  value: status,
                  label: toPersianPropertyFileStatus(status),
                })),
              },
            ]}
            toolbar={
              <div className="flex overflow-hidden rounded-xl border border-border bg-card">
                <button
                  type="button"
                  onClick={() => setView("table")}
                  className={cx(
                    "px-2.5 py-1.5 transition-colors",
                    view === "table"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-secondary",
                  )}
                  title="نمای جدولی"
                >
                  <List size="1rem" />
                </button>
                <button
                  type="button"
                  onClick={() => setView("card")}
                  className={cx(
                    "px-2.5 py-1.5 transition-colors",
                    view === "card"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-secondary",
                  )}
                  title="نمای کارتی"
                >
                  <LayoutGrid size="1rem" />
                </button>
              </div>
            }
          />

          {selected.size > 0 && (
            <div className="mb-3">
              <BulkActionBar
                count={selected.size}
                showExport={false}
                canArchive={canChangeStatus && currentPropertyFiles.some(row=>selected.has(String(row.id)) && row.can_change_supply_status === true && !row.supply_period_ended && row.status!=="DRAFT")}
                canDelete={canEditPropertyFile && currentPropertyFiles.some(row=>selected.has(String(row.id)) && row.can_delete_supply === true)}
                onArchive={() => {
                  const rows = currentPropertyFiles.filter((row) =>
                    selected.has(String(row.id)),
                  );
                  const archiveable = rows.filter(
                    (row) => canChangeStatus && row.can_change_supply_status === true && !row.supply_period_ended && row.status !== "DRAFT",
                  );
                  const skipped = rows.length - archiveable.length;
                  archiveable.forEach((row) => runAction("archive", row.id));
                  if (skipped > 0) {
                    toast({
                      type: "error",
                      message:
                        "فایل پیش‌نویس تا تأیید مدیر قابل بایگانی نیست و از این عملیات کنار گذاشته شد.",
                    });
                  }
                  setSelected(new Set());
                }}
                onDelete={() => {
                  currentPropertyFiles.filter(row=>canEditPropertyFile && row.can_delete_supply === true && selected.has(String(row.id))).forEach(row=>runAction("delete",row.id));
                  setSelected(new Set());
                }}
                onClear={() => setSelected(new Set())}
              />
            </div>
          )}

          {isLoading ? (
            <div className="text-center py-12 text-sm text-muted-foreground">
              در حال بارگذاری فایل‌ها…
            </div>
          ) : serverError ? (
            <div
              role="alert"
              className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm"
            >
              <p>{serverError}</p>
              <Btn
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => void fetchServerPropertyFiles()}
              >
                تلاش دوباره
              </Btn>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
                <KpiCard
                  label="فایل‌های فعال"
                  value={activeCount.toLocaleString("fa-IR")}
                  icon={<FileText size="1rem" />}
                  color="bg-primary/10 text-primary"
                />
                <KpiCard
                  label="کل بازدیدها"
                  value={formattedTotalViews}
                  sub={`${totalViews.toLocaleString("fa-IR")} بازدید ثبت‌شده`}
                  icon={<Eye size="1rem" />}
                  color="bg-primary/10 text-primary"
                />
                <KpiCard
                  label="میانگین امتیاز کیفیت"
                  value={`${avgQualityScore.toLocaleString("fa-IR")}/۱۰۰`}
                  sub="سنجش هوشمند محتوا و تصاویر"
                  icon={<Award size="1rem" />}
                  color="bg-primary/10 text-primary"
                />
                <KpiCard
                  label="کل فایل‌ها"
                  value={totalCount.toLocaleString("fa-IR")}
                  icon={<Layers size="1rem" />}
                  color="bg-primary/10 text-primary"
                />
              </div>

              {view === "card" && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {paginated.length === 0 ? (
                      <div className="col-span-full py-16 text-center flex flex-col items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-secondary flex items-center justify-center">
                          <FileText
                            size="1.25rem"
                            className="text-muted-foreground"
                          />
                        </div>
                        <p className="text-sm font-medium">فایل‌ای یافت نشد</p>
                      </div>
                    ) : (
                      paginated.map((l) => {
                        const consultantName =
                          l.assigned_to_detail?.name || "نامشخص";
                        return (
                          <Card
                            key={l.id}
                            hover
                            onClick={() =>
                              navigate("property-file-detail", l.id)
                            }
                            className="flex h-full min-w-0 flex-col overflow-hidden"
                          >
                            <div
                              className="aspect-[3/2] w-full shrink-0 relative flex items-end p-4 bg-gradient-to-br from-slate-400 to-slate-600"
                              style={
                                l.property_detail?.image_url
                                  ? {
                                      backgroundImage: `url(${l.property_detail.image_url})`,
                                      backgroundSize: "cover",
                                      backgroundRepeat: "no-repeat",
                                      backgroundPosition: "center",
                                    }
                                  : undefined
                              }
                            >
                              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />
                              <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5 flex-wrap">
                                {statusBadge(
                                  l.status,
                                  l.supply_hold_reason,
                                  l.supply_period_ended,
                                )}
                                <Badge
                                  label={
                                    (l as any).dealTypeDisplay ||
                                    toPersianDeal((l as any).dealTypeName) ||
                                    "—"
                                  }
                                  variant="muted"
                                />
                              </div>
                              <div
                                className="absolute top-3 right-3 z-10"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <ActionMenu actions={rowActions(l)} />
                              </div>
                            </div>
                            <div className="flex min-w-0 flex-1 flex-col p-4">
                              <h3 className="text-sm font-semibold mb-1 truncate">
                                {l.title}
                              </h3>
                              <p className="text-xs text-muted-foreground mb-2">
                                کد: {l.id} | ملک:{" "}
                                {l.property_detail?.title || "—"}
                              </p>
                              <div className="flex flex-wrap gap-1 mb-3">
                                {l.channels.map((c) => (
                                  <Badge
                                    key={c}
                                    label={toPersianChannel(c)}
                                    variant="muted"
                                  />
                                ))}
                              </div>
                              <div className="mt-auto flex min-h-12 flex-col justify-end gap-1.5">
                                {(() => {
                                  const rows = propertyFilePriceParts(l);
                                  if (rows.length === 0) {
                                    return (
                                      <span className="text-xs text-muted-foreground">
                                        بدون قیمت • توافقی
                                      </span>
                                    );
                                  }
                                  return rows.map((r, idx) => (
                                    <div
                                      key={idx}
                                      className="flex justify-between items-center text-xs"
                                    >
                                      <span className="text-muted-foreground">
                                        {r.label}
                                      </span>
                                      <span className="font-semibold font-mono">
                                        {fmtShort(Number(r.value) || 0)}
                                      </span>
                                    </div>
                                  ));
                                })()}
                              </div>
                              {l.status === "ACTIVE" ? (
                                <div className="mt-3">
                                  <ListingIntroductionButton
                                    propertyFileId={l.id}
                                    title={l.title}
                                  />
                                </div>
                              ) : null}
                              <div className="mt-3 flex min-h-14 items-center gap-2 border-t border-border pt-3">
                                <ProfileAvatar
                                  imageUrl={
                                    consultants.find(
                                      (c) =>
                                        String(c.user?.id || c.id) ===
                                        String(l.assigned_to),
                                    )?.profile_image
                                  }
                                  initials={consultantName
                                    .split(" ")
                                    .map((w) => w[0])
                                    .join("")}
                                  size="xs"
                                />
                                <span className="text-xs text-muted-foreground truncate flex-1">
                                  {consultantName}
                                </span>
                              </div>
                            </div>
                          </Card>
                        );
                      })
                    )}
                  </div>
                  {paginated.length > 0 && (
                    <div className="mt-4 px-1">
                      <Pagination
                        page={currentPage}
                        total={totalCount}
                        pageSize={pageSize}
                        onPageChange={setCurrentPage}
                        onPageSizeChange={(s) => {
                          setPageSize(s);
                          setCurrentPage(1);
                        }}
                      />
                    </div>
                  )}
                </>
              )}

              {view === "table" && (
                <Card className="overflow-hidden">
                  <div className="overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="border-b border-border bg-secondary/50 sticky top-0 z-10">
                        <tr>
                          <th className="px-4 py-3 w-10">
                            <input
                              type="checkbox"
                              checked={
                                paginated.length > 0 &&
                                paginated.every((l) =>
                                  selected.has(String(l.id)),
                                )
                              }
                              onChange={toggleAll}
                              className="rounded"
                            />
                          </th>
                          {[
                            ["status", "وضعیت"],
                            ["title", "عنوان"],
                            ["dealType", "نوع معامله"],
                            ["channels", "کانال‌ها"],
                            ["created_at", "تاریخ ایجاد"],
                            ["consultant", "کارشناس"],
                          ].map(([col, label]) => (
                            <th
                              key={col}
                              className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground whitespace-nowrap cursor-pointer hover:text-foreground select-none"
                              onClick={() => toggleSort(col)}
                            >
                              {label}
                              <SortIcon col={col} />
                            </th>
                          ))}
                          <th className="px-4 py-3 text-xs font-semibold text-muted-foreground">
                            عملیات
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {paginated.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="px-4 py-16 text-center">
                              <div className="flex flex-col items-center gap-3">
                                <div className="w-12 h-12 rounded-xl bg-secondary flex items-center justify-center">
                                  <FileText
                                    size="1.25rem"
                                    className="text-muted-foreground"
                                  />
                                </div>
                                <p className="text-sm font-medium">
                                  فایل‌ای یافت نشد
                                </p>
                              </div>
                            </td>
                          </tr>
                        ) : (
                          paginated.map((l) => {
                            const consultantName =
                              l.assigned_to_detail?.name || "—";
                            return (
                              <tr
                                key={l.id}
                                className={cx(
                                  "hover:bg-secondary/30 transition-colors",
                                  selected.has(String(l.id)) && "bg-primary/5",
                                )}
                              >
                                <td className="px-4 py-3">
                                  <input
                                    type="checkbox"
                                    checked={selected.has(String(l.id))}
                                    onChange={() => toggleSelect(String(l.id))}
                                    className="rounded"
                                  />
                                </td>
                                <td className="px-4 py-3">
                                  {statusBadge(
                                    l.status,
                                    l.supply_hold_reason,
                                    l.supply_period_ended,
                                  )}
                                </td>
                                <td className="px-4 py-3">
                                  <p className="text-xs font-semibold max-w-44 truncate">
                                    {l.title}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    ملک: {l.property_detail?.title || "—"}
                                  </p>
                                </td>
                                <td className="px-4 py-3">
                                  <Badge
                                    label={
                                      (l as any).dealTypeDisplay ||
                                      toPersianDeal((l as any).dealTypeName) ||
                                      "—"
                                    }
                                    variant="muted"
                                  />
                                </td>
                                <td className="px-4 py-3">
                                  <div className="flex flex-wrap gap-1">
                                    {l.channels.map((c) => (
                                      <Badge
                                        key={c}
                                        label={toPersianChannel(c)}
                                        variant="muted"
                                      />
                                    ))}
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-xs text-muted-foreground font-mono">
                                  {new Date(l.created_at).toLocaleDateString(
                                    "fa-IR",
                                  )}
                                </td>
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-2">
                                    <ProfileAvatar
                                      imageUrl={
                                        consultants.find(
                                          (c) =>
                                            String(c.user?.id || c.id) ===
                                            String(l.assigned_to),
                                        )?.profile_image
                                      }
                                      initials={consultantName
                                        .split(" ")
                                        .map((w) => w[0])
                                        .join("")}
                                      size="xs"
                                    />
                                    <span className="text-xs">
                                      {consultantName}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-0.5">
                                    {l.status === "ACTIVE" ? (
                                      <ListingIntroductionButton
                                        propertyFileId={l.id}
                                        title={l.title}
                                      />
                                    ) : null}
                                    <ActionMenu actions={rowActions(l)} />
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                  <div className="px-4 py-3 border-t border-border bg-card">
                    <Pagination
                      page={currentPage}
                      total={totalCount}
                      pageSize={pageSize}
                      onPageChange={setCurrentPage}
                      onPageSizeChange={(s) => {
                        setPageSize(s);
                        setCurrentPage(1);
                      }}
                    />
                  </div>
                </Card>
              )}
            </>
          )}
        </div>
      )}
      <MatchAssistantDrawer
        open={assistantOpen && activeTab === "explore"}
        onClose={() => setAssistantOpen(false)}
        onOpenPropertyFile={openMatchPropertyFile}
        catalog={catalog}
        role={role}
        refreshKey={matchSearchRevision}
        suspended={matchPropertyFileId !== null}
      />
      {matchPropertyFileId !== null && (
        <PropertyFileDetailModal
          key={matchPropertyFileId}
          propertyFileId={matchPropertyFileId}
          onClose={() => setMatchPropertyFileId(null)}
          navigate={navigate}
          onRefresh={() => setMatchSearchRevision((revision) => revision + 1)}
        />
      )}
      <ConfirmModal
        open={!!confirmDelete}
        title="حذف فایل؟"
        danger
        message="این فایل برای همیشه حذف خواهد شد."
        onConfirm={() => {
          if (confirmDelete) runAction("delete", confirmDelete);
          setConfirmDelete(null);
        }}
        onCancel={() => setConfirmDelete(null)}
      />
      {currentStatusFile && canChangeStatus && currentStatusFile.can_change_supply_status === true && (
        <StatusChangeModal
          propertyFile={currentStatusFile}
          onClose={() => setStatusModal(null)}
          canReject={false}
          onApply={(newSt) => {
            if (newSt === "ACTIVE") {
              if (currentStatusFile.status === "DRAFT")
                runAction("set_status", currentStatusFile.id, newSt);
              else if (currentStatusFile.status === "ARCHIVED")
                runAction("unarchive", currentStatusFile.id);
              else runAction("set_status", currentStatusFile.id, newSt);
            } else if (newSt === "PAUSED" && currentStatusFile.status !== "PAUSED")
              runAction("pause", currentStatusFile.id);
            else if (newSt === "ARCHIVED" && currentStatusFile.status !== "ARCHIVED")
              runAction("archive", currentStatusFile.id);
            else if (newSt === "SOLD") runAction("sold", currentStatusFile.id);
          }}
        />
      )}
    </div>
  );
}

export { PropertyFilesPage };
