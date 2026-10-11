import React, { useState, useEffect, useCallback, useMemo } from "react";
import { cx } from "../../../shared/lib/utils";
import { Page, Role, Property, Listing, ConsultantItem } from "../../../shared/lib/types";
import { fmtShort, toPersianDeal, toPersianListingStatus, toPersianChannel, toast } from "../../../shared/lib/utils";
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
import { PriceRangeFilter } from "../../../shared/components/ui/PriceRangeFilter";
import { DealTypeCombobox } from "../../../shared/components/ui/DealTypeCombobox";
import { useBasicsCatalog } from "../../../shared/lib/useAttributeSchema";
import { apiFetch } from "../../../shared/lib/apiClient";
import { FileText, Eye, Search, SlidersHorizontal, LayoutGrid, List, Plus, CheckCircle2, Archive, Trash2, Edit2, RefreshCw, Check, Award, Layers, Sparkles, MapPin, Target, X, Compass } from "lucide-react";
import { StatusChangeModal } from "../components/StatusChangeModal";
import { ListingExplorer } from "../components/ListingExplorer";
import {
  EMPTY_LISTING_MATCH_CRITERIA,
  buildListingMatchParams,
  consultantInitials,
} from "../../../shared/lib/listingExplore";
import type { ListingMatchCriteria } from "../../../shared/lib/listingExplore";
type ListingRecommendation = {
  id: number;
  title: string;
  description: string;
  dealTypeId: number | null;
  dealTypeName: string | null;
  dealTypeDisplay: string | null;
  salePrice: string | null;
  deposit: string | null;
  monthlyRent: string | null;
  propertyTitle: string;
  propertyType: string;
  area: number;
  district: string;
  city: string;
  imageUrl: string | null;
  consultantName: string;
  consultantAvatar: string | null;
  isMine: boolean;
  channel: string;
  channelDisplay: string;
};


function ListingsPage({
  navigate,
  role,
  currentConsultantId,
  consultants,
  properties,
  onAction,
  loading: initialLoading,
}: {
  navigate: (p: any, id?: string | number) => void;
  role?: Role;
  currentConsultantId?: string | null;
  consultants: ConsultantItem[];
  properties: Property[];
  listings: Listing[];
  onAction: (action: any, id: string | number, status?: string, reason?: string) => void | Promise<any>;
  loading: boolean;
}) {
  const isAdmin = role === "admin";
  const [activeTab, setActiveTab] = useState<"mine" | "explore">("mine");
  const [view, setView] = useState<"table" | "card">("card");
  const [search, setSearch] = useState("");
  const [showSoldOnly, setShowSoldOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({
    status: "",
    consultant: "",
    property: "",
    dealType: "",
    rentMin: "",
    rentMax: "",
    depositMin: "",
    depositMax: "",
    saleMin: "",
    saleMax: "",
  });
  const { catalog } = useBasicsCatalog();
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [statusModal, setStatusModal] = useState<Listing | null>(null);

  const [serverListings, setServerListings] = useState<Listing[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [activeCount, setActiveCount] = useState(0);
  const [serverLoading, setServerLoading] = useState(false);
  const [showCustomerMatches, setShowCustomerMatches] = useState(false);
  const [matchCriteria, setMatchCriteria] = useState<ListingMatchCriteria>(EMPTY_LISTING_MATCH_CRITERIA);
  const [submittedMatchCriteria, setSubmittedMatchCriteria] = useState<ListingMatchCriteria | null>(null);
  const [onlyMyListings, setOnlyMyListings] = useState(false);
  const [matchSearchRevision, setMatchSearchRevision] = useState(0);
  const [matchPage, setMatchPage] = useState(1);
  const [matchResults, setMatchResults] = useState<ListingRecommendation[]>([]);
  const [matchCount, setMatchCount] = useState(0);
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);

  useEffect(() => {
    if (!submittedMatchCriteria) return;
    const controller = new AbortController();
    const params = buildListingMatchParams(
      submittedMatchCriteria,
      matchPage,
      12,
      onlyMyListings
    );

    setMatchLoading(true);
    setMatchError(null);
    apiFetch(`/listings/api/listings/recommendations/?${params.toString()}`, {
      method: "GET",
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data?.detail || "دریافت پیشنهادها انجام نشد.");
        return data;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setMatchResults(Array.isArray(data.results) ? data.results : []);
        setMatchCount(Number(data.count || 0));
      })
      .catch((error: any) => {
        if (controller.signal.aborted) return;
        setMatchResults([]);
        setMatchCount(0);
        setMatchError(error?.message || "در دریافت پیشنهادها خطایی رخ داد.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setMatchLoading(false);
      });

    return () => controller.abort();
  }, [submittedMatchCriteria, matchPage, matchSearchRevision, onlyMyListings]);

  const setFilter = (k: string, v: string) => {
    setFilters((p) => ({ ...p, [k]: v }));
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

  const fetchServerListings = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setServerLoading(true);
    try {
      const params = new URLSearchParams();
      params.append("page", String(currentPage));
      params.append("page_size", String(pageSize));
      if (search.trim()) params.append("q", search.trim());
      
      if (showSoldOnly) {
        params.append("status", "SOLD");
        params.append("show_sold", "true");
      } else if (filters.status) {
        params.append("status", filters.status);
      }

      if (filters.consultant) params.append("consultant", filters.consultant);
      if (filters.property) params.append("property", filters.property);
      if (filters.dealType) params.append("dealType", filters.dealType);
      if (filters.rentMin) params.append("rentMin", filters.rentMin);
      if (filters.rentMax) params.append("rentMax", filters.rentMax);
      if (filters.depositMin) params.append("depositMin", filters.depositMin);
      if (filters.depositMax) params.append("depositMax", filters.depositMax);
      if (filters.saleMin) params.append("saleMin", filters.saleMin);
      if (filters.saleMax) params.append("saleMax", filters.saleMax);

      const url = `/listings/api/listings/?${params.toString()}`;
      const res = await apiFetch(url, { method: "GET" });
      if (!res.ok) throw new Error("خطا در دریافت آگهی‌ها");
      const data = await res.json();
      const rows = Array.isArray(data) ? data : (data.results ?? []);
      const count = Array.isArray(data) ? data.length : (data.count ?? rows.length);
      setServerListings(rows);
      setTotalCount(count);

      if (showSoldOnly || (filters.status && filters.status !== "ACTIVE")) {
        setActiveCount(rows.filter((l: Listing) => l.status === "ACTIVE").length);
      } else if (filters.status === "ACTIVE") {
        setActiveCount(count);
      } else {
        const activeParams = new URLSearchParams(params);
        activeParams.set("status", "ACTIVE");
        activeParams.set("page", "1");
        activeParams.set("page_size", "1");
        const activeRes = await apiFetch(`/listings/api/listings/?${activeParams.toString()}`, { method: "GET" });
        if (activeRes.ok) {
          const activeData = await activeRes.json();
          const activeRows = Array.isArray(activeData) ? activeData : (activeData.results ?? []);
          setActiveCount(Array.isArray(activeData) ? activeData.length : (activeData.count ?? activeRows.length));
        } else {
          setActiveCount(rows.filter((l: Listing) => l.status === "ACTIVE").length);
        }
      }
    } catch (e) {
      console.error(e);
      setServerListings([]);
      setTotalCount(0);
      setActiveCount(0);
    } finally {
      if (!opts?.silent) setServerLoading(false);
    }
  }, [currentPage, pageSize, search, filters, showSoldOnly]);

  useEffect(() => {
    fetchServerListings();
  }, [fetchServerListings]);

  const runAction = useCallback(
    (action: any, id: string | number, status?: string, reason?: string) => {
      return Promise.resolve(onAction(action, id, status, reason)).finally(() => {
        void fetchServerListings({ silent: true });
      });
    },
    [onAction, fetchServerListings]
  );

  const hasAdvancedFilters = !!(
    filters.consultant ||
    filters.property ||
    filters.dealType ||
    filters.rentMin ||
    filters.rentMax ||
    filters.depositMin ||
    filters.depositMax ||
    filters.saleMin ||
    filters.saleMax
  );
  const advancedCount = [
    filters.consultant,
    filters.property,
    filters.dealType,
    filters.rentMin,
    filters.rentMax,
    filters.depositMin,
    filters.depositMax,
    filters.saleMin,
    filters.saleMax,
  ].filter(Boolean).length;

  const sorted = useMemo(() => {
    const arr = [...serverListings];
    if (!sortCol) return arr;
    return arr.sort((a, b) => {
      const av = (a as any)[sortCol];
      const bv = (b as any)[sortCol];
      if (typeof av === "number") return sortDir === "asc" ? av - bv : bv - av;
      return sortDir === "asc" ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
    });
  }, [serverListings, sortCol, sortDir]);

  const paginated = sorted;

  const toggleSelect = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const toggleAll = () =>
    setSelected((s) => (s.size === paginated.length ? new Set() : new Set(paginated.map((l) => String(l.id)))));

  const rowActions = (l: Listing) => [
    { label: "مشاهده جزئیات", icon: <Eye size={12} />, onClick: () => navigate("listing-detail", l.id) },
    { label: "ویرایش آگهی", icon: <Edit2 size={12} />, onClick: () => navigate("edit-listing", l.id) },
    ...(l.status === "DRAFT"
      ? isAdmin ? [{ label: "بازبینی وضعیت", icon: <RefreshCw size={12} />, onClick: () => setStatusModal(l) }] : []
      : [
          { label: "تغییر وضعیت", icon: <RefreshCw size={12} />, onClick: () => setStatusModal(l) },
          { label: "ثبت واگذاری / فروش", icon: <CheckCircle2 size={12} />, onClick: () => runAction("sold", l.id) },
          l.status === "ARCHIVED"
            ? { label: "فعال کردن", icon: <CheckCircle2 size={12} />, onClick: () => runAction("unarchive", l.id) }
            : { label: "بایگانی", icon: <Archive size={12} />, onClick: () => runAction("archive", l.id) },
        ]),
    { label: "حذف", icon: <Trash2 size={12} />, onClick: () => setConfirmDelete(String(l.id)), danger: true },
  ];

  const currentListings = serverListings;

  const totalViews = useMemo(() => {
    return currentListings.reduce((sum, l) => {
      const v = (l as any).views ?? (l as any).engagementHeatScore ?? 0;
      return sum + (typeof v === "number" ? v : Number(v) || 0);
    }, 0);
  }, [currentListings]);

  const formattedTotalViews = useMemo(() => {
    if (totalViews >= 10000) {
      return `${(totalViews / 1000).toLocaleString("fa-IR", { maximumFractionDigits: 1 })}K`;
    }
    return totalViews.toLocaleString("fa-IR");
  }, [totalViews]);

  const avgQualityScore = useMemo(() => {
    if (currentListings.length === 0) return 0;
    
    const totalScore = currentListings.reduce((sum, l) => {
      let score = (l as any).score;
      if (score == null) {
        const richness = (l as any).contentRichnessScore;
        if (richness != null) score = Math.round((richness / 5) * 100);
      }
      if (score == null) score = 70;
      return sum + (typeof score === "number" ? score : Number(score) || 70);
    }, 0);

    return Math.round(totalScore / currentListings.length);
  }, [currentListings]);

  const statusBadge = (st: string) => {
    const map: Record<string, string> = {
      ACTIVE: "bg-emerald-100 dark:bg-emerald-500/18 text-emerald-800 dark:text-emerald-300",
      DRAFT: "bg-surface-muted text-foreground",
      PAUSED: "bg-amber-100 dark:bg-amber-500/18 text-amber-800 dark:text-amber-300",
      SOLD: "bg-purple-100 dark:bg-purple-500/18 text-purple-800 dark:text-purple-300",
      EXPIRED: "bg-red-100 dark:bg-red-500/18 text-red-800 dark:text-red-300",
      ARCHIVED: "bg-blue-100 dark:bg-blue-500/18 text-blue-800 dark:text-blue-300",
    };
    return <span className={`px-2 py-0.5 rounded text-xs font-semibold ${map[st] || "bg-surface-muted"}`}>{toPersianListingStatus(st)}</span>;
  };

  const isLoading = initialLoading || serverLoading;

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <PageHeader
        title="مرکز آگهی‌ها"
        subtitle={`${activeCount.toLocaleString("fa-IR")} فعال · ${totalCount.toLocaleString("fa-IR")} یافت شده`}
        actions={
          <div className="flex items-center gap-3">
            <Btn
              variant={showCustomerMatches ? "outline" : "secondary"}
              size="sm"
              onClick={() => setShowCustomerMatches((visible) => !visible)}
            >
              <Sparkles size={13} />
              جست‌وجو برای مشتری
            </Btn>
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
                  <span>نمایش آگهی‌های فروخته‌شده</span>
                </label>
                <Btn variant="primary" size="sm" onClick={() => navigate("create-listing")}>
                  <Plus size={13} />
                  آگهی جدید
                </Btn>
              </>
            )}
          </div>
        }
      />

      <div
        role="tablist"
        aria-label="بخش آگهی‌ها"
        className="mb-5 inline-flex items-center gap-1 rounded-xl border border-border bg-card p-1"
      >
        {[
          { id: "mine" as const, label: "آگهی‌های من", icon: <FileText size={14} /> },
          { id: "explore" as const, label: "اکسپلور آگهی‌ها", icon: <Compass size={14} /> },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`listings-tab-${tab.id}`}
            aria-selected={activeTab === tab.id}
            aria-controls={`listings-panel-${tab.id}`}
            onClick={() => setActiveTab(tab.id)}
            className={cx(
              "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors",
              activeTab === tab.id
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            )}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {showCustomerMatches && (
        <Card className="mb-5 overflow-hidden border-primary/20">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setSubmittedMatchCriteria({ ...matchCriteria });
              setMatchPage(1);
              setMatchSearchRevision((revision) => revision + 1);
            }}
            className="p-4 sm:p-5"
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Target size={18} />
                </span>
                <div>
                  <h2 className="text-sm font-bold">پیشنهاد آگهی بر اساس نیاز مشتری</h2>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    آگهی‌های فعال همهٔ کارشناسان بررسی می‌شوند؛ نوع معامله از خود آگهی خوانده می‌شود و کانال انتشار محدودکننده نیست.
                    برای دیدن آگهی‌های خودتان گزینهٔ «فقط آگهی‌های خودم» را روشن کنید.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer rounded-xl border border-border bg-card px-3 py-1.5 transition-colors select-none">
                  <input
                    type="checkbox"
                    checked={onlyMyListings}
                    onChange={(event) => {
                      setOnlyMyListings(event.target.checked);
                      setMatchPage(1);
                      setMatchSearchRevision((revision) => revision + 1);
                    }}
                    className="w-3.5 h-3.5 rounded"
                  />
                  <span>فقط آگهی‌های خودم</span>
                </label>
              <button
                type="button"
                onClick={() => setShowCustomerMatches(false)}
                aria-label="بستن جست‌وجوی مشتری"
                className="rounded-lg p-2 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
              >
                <X size={16} />
              </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs font-medium text-muted-foreground">
                عبارت جست‌وجو
                <input
                  value={matchCriteria.q}
                  onChange={(event) => setMatchCriteria((criteria) => ({ ...criteria, q: event.target.value }))}
                  placeholder="عنوان، شهر یا محله"
                  className="mt-1.5 w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
                />
              </label>
              <label className="text-xs font-medium text-muted-foreground">
                نوع معامله آگهی
                <select
                  value={matchCriteria.dealType}
                  onChange={(event) => setMatchCriteria((criteria) => ({ ...criteria, dealType: event.target.value }))}
                  className="mt-1.5 w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">همه انواع معامله</option>
                  {(catalog?.dealTypes || []).map((dealType) => (
                    <option key={dealType.id} value={String(dealType.id)}>{dealType.displayName}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-muted-foreground">
                شهر
                <input
                  value={matchCriteria.city}
                  onChange={(event) => setMatchCriteria((criteria) => ({ ...criteria, city: event.target.value }))}
                  placeholder="نام شهر"
                  className="mt-1.5 w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
                />
              </label>
              <label className="text-xs font-medium text-muted-foreground">
                محله
                <input
                  value={matchCriteria.district}
                  onChange={(event) => setMatchCriteria((criteria) => ({ ...criteria, district: event.target.value }))}
                  placeholder="نام محله"
                  className="mt-1.5 w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
                />
              </label>
              <label className="text-xs font-medium text-muted-foreground">
                نوع ملک
                <select
                  value={matchCriteria.propertyTypeRef}
                  onChange={(event) => setMatchCriteria((criteria) => ({ ...criteria, propertyTypeRef: event.target.value }))}
                  className="mt-1.5 w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">همه انواع ملک</option>
                  {(catalog?.propertyTypes || []).map((propertyType) => (
                    <option key={propertyType.id} value={String(propertyType.id)}>{propertyType.displayName}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-muted-foreground">
                حداقل مساحت (متر مربع)
                <input
                  type="number"
                  min="0"
                  value={matchCriteria.areaMin}
                  onChange={(event) => setMatchCriteria((criteria) => ({ ...criteria, areaMin: event.target.value }))}
                  className="mt-1.5 w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
                />
              </label>
              <label className="text-xs font-medium text-muted-foreground">
                حداکثر مساحت (متر مربع)
                <input
                  type="number"
                  min="0"
                  value={matchCriteria.areaMax}
                  onChange={(event) => setMatchCriteria((criteria) => ({ ...criteria, areaMax: event.target.value }))}
                  className="mt-1.5 w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
                />
              </label>
              <div className="flex items-end">
                <Btn type="submit" size="md" fullWidth disabled={matchLoading}>
                  <Search size={14} />
                  {matchLoading ? "در حال جست‌وجو…" : "پیدا کردن آگهی‌های مناسب"}
                </Btn>
              </div>
            </div>
          </form>

          {submittedMatchCriteria && (
            <div className="border-t border-border bg-secondary/20 p-4 sm:p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold">آگهی‌های پیشنهادی</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {matchLoading ? "در حال بررسی آگهی‌ها…" : `${matchCount.toLocaleString("fa-IR")} آگهی فعال با معیارهای انتخاب‌شده`}
                  </p>
                </div>
              </div>
              {matchError && <div role="alert" className="mb-4 rounded-xl border border-red-200 dark:border-red-500/35 bg-red-50 dark:bg-red-500/12 px-3 py-2 text-sm text-red-700 dark:text-red-300">{matchError}</div>}
              {matchLoading ? (
                <div className="py-8 text-center text-sm text-muted-foreground">در حال دریافت پیشنهادها…</div>
              ) : matchResults.length ? (
                <>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {matchResults.map((listing) => {
                      const salePrice = Number(listing.salePrice || 0);
                      const deposit = Number(listing.deposit || 0);
                      const monthlyRent = Number(listing.monthlyRent || 0);
                      const price = salePrice > 0
                        ? fmtShort(salePrice)
                        : deposit > 0 || monthlyRent > 0
                          ? [deposit > 0 ? `ودیعه ${fmtShort(deposit)}` : null, monthlyRent > 0 ? `اجاره ماهانه ${fmtShort(monthlyRent)}` : null].filter(Boolean).join(" · ")
                          : "قیمت توافقی";
                      return (
                        <button
                          key={listing.id}
                          type="button"
                          onClick={() => navigate("listing-detail", listing.id)}
                          className="group flex min-w-0 gap-3 rounded-2xl border border-border bg-card p-3 text-right transition hover:border-primary/40 hover:shadow-sm"
                        >
                          {listing.imageUrl ? (
                            <img src={listing.imageUrl} alt="" loading="lazy" className="h-20 w-20 shrink-0 rounded-xl object-cover" />
                          ) : (
                            <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-secondary text-muted-foreground"><FileText size={20} /></span>
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="flex items-start justify-between gap-2">
                              <span className="line-clamp-2 text-sm font-semibold text-foreground">{listing.title}</span>
                              <span className="shrink-0 rounded-full bg-primary/10 px-2 py-1 text-[10px] font-semibold text-primary">
                                {listing.dealTypeDisplay || listing.dealTypeName || "نوع معامله نامشخص"}
                              </span>
                            </span>
                            <span className="mt-1 block truncate text-xs text-muted-foreground">{listing.propertyTitle}</span>
                            <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                              {(listing.city || listing.district) && <span className="inline-flex items-center gap-1"><MapPin size={11} />{[listing.city, listing.district].filter(Boolean).join("، ")}</span>}
                              {listing.area > 0 && <span>{listing.area.toLocaleString("fa-IR")} متر</span>}
                              {listing.propertyType && <span>{listing.propertyType}</span>}
                            </span>
                            <span className="mt-2 block truncate text-xs font-bold text-primary">{price}</span>
                            <span className="mt-2 flex items-center gap-2 border-t border-border pt-2 text-[11px] text-muted-foreground">
                              <ProfileAvatar
                                imageUrl={listing.consultantAvatar}
                                initials={consultantInitials(listing.consultantName)}
                                size="xs"
                              />
                              <span className="min-w-0 flex-1 truncate">
                                {listing.consultantName || "مشاور ثبت نشده"}
                              </span>
                              {listing.isMine && (
                                <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                                  آگهی من
                                </span>
                              )}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {Math.ceil(matchCount / 12) > 1 && (
                    <div className="mt-4 flex items-center justify-center gap-3">
                      <Btn variant="secondary" size="xs" disabled={matchPage <= 1 || matchLoading} onClick={() => setMatchPage((page) => Math.max(1, page - 1))}>قبلی</Btn>
                      <span className="text-xs text-muted-foreground">صفحه {matchPage.toLocaleString("fa-IR")} از {Math.ceil(matchCount / 12).toLocaleString("fa-IR")}</span>
                      <Btn variant="secondary" size="xs" disabled={matchPage >= Math.ceil(matchCount / 12) || matchLoading} onClick={() => setMatchPage((page) => page + 1)}>بعدی</Btn>
                    </div>
                  )}
                </>
              ) : (
                <div className="rounded-xl border border-dashed border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
                  آگهی فعالی با این مشخصات پیدا نشد.
                </div>
              )}
            </div>
          )}
        </Card>
      )}

      {activeTab === "explore" ? (
        <ListingExplorer navigate={navigate} />
      ) : (
        <div role="tabpanel" id="listings-panel-mine" aria-labelledby="listings-tab-mine">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <div className="relative min-w-48 flex-1 max-w-64">
              <Search size={13} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="جستجوی آگهی…"
                className="w-full pl-10 pr-3 py-2 text-sm rounded-xl border border-border bg-card outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="flex gap-1 flex-wrap">
              {["", "ACTIVE", "DRAFT", "PAUSED", "ARCHIVED"].map((s) => (
                <button
                  key={s || "all"}
                  onClick={() => setFilter("status", s)}
                  className={cx(
                    "px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1",
                    filters.status === s ? "bg-primary text-primary-foreground shadow-sm" : "bg-card border border-border hover:bg-secondary"
                  )}
                >
                  {s ? toPersianListingStatus(s) : "همه"}
                </button>
              ))}
            </div>
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={cx(
                "flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition-colors",
                showFilters || hasAdvancedFilters ? "border-primary bg-primary/5 text-primary" : "border-border bg-card hover:bg-secondary"
              )}
            >
              <SlidersHorizontal size={12} />
              فیلترها
              {advancedCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center">{advancedCount}</span>
              )}
            </button>
            <button
              onClick={() => {
                setFilters((prev: any) => ({
                  ...prev,
                  consultant: "",
                  property: "",
                  dealType: "",
                  rentMin: "",
                  rentMax: "",
                  depositMin: "",
                  depositMax: "",
                  saleMin: "",
                  saleMax: "",
                }));
                setCurrentPage(1);
                setSelected(new Set());
              }}
              disabled={!hasAdvancedFilters}
              className={cx(
                "text-xs whitespace-nowrap transition-colors",
                hasAdvancedFilters ? "text-destructive hover:underline" : "text-muted-foreground/50 cursor-not-allowed"
              )}
            >
              پاک کردن فیلتر
            </button>
            <div className="ml-auto flex items-center border border-border rounded-xl overflow-hidden bg-card">
              <button
                onClick={() => setView("table")}
                className={cx("px-2.5 py-1.5 transition-colors", view === "table" ? "bg-primary text-primary-foreground" : "hover:bg-secondary text-muted-foreground")}
                title="نمای جدولی"
              >
                <List size={14} />
              </button>
              <button
                onClick={() => setView("card")}
                className={cx("px-2.5 py-1.5 transition-colors", view === "card" ? "bg-primary text-primary-foreground" : "hover:bg-secondary text-muted-foreground")}
                title="نمای کارتی"
              >
                <LayoutGrid size={14} />
              </button>
            </div>
          </div>

          {showFilters && (
            <Card className="p-4 mb-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 items-end">
                {isAdmin && <ConsultantCombobox value={filters.consultant} onChange={(v) => setFilter("consultant", v)} consultants={consultants} />}
                <PropertyCombobox value={filters.property} onChange={(v) => setFilter("property", v)} properties={properties} />
                <DealTypeCombobox
                  value={filters.dealType}
                  onChange={(v) => setFilter("dealType", v)}
                  dealTypes={(catalog?.dealTypes || []).map((d: any) => ({ id: d.id, displayName: d.displayName, name: d.name }))}
                />
                <PriceRangeFilter
                  label="قیمت اجاره"
                  placeholder="قیمت اجاره"
                  value={{ min: filters.rentMin, max: filters.rentMax }}
                  onChange={(v) => {
                    setFilters((prev: any) => ({ ...prev, rentMin: v.min, rentMax: v.max }));
                    setCurrentPage(1);
                  }}
                />
                <PriceRangeFilter
                  label="قیمت ودیعه"
                  placeholder="قیمت ودیعه"
                  value={{ min: filters.depositMin, max: filters.depositMax }}
                  onChange={(v) => {
                    setFilters((prev: any) => ({ ...prev, depositMin: v.min, depositMax: v.max }));
                    setCurrentPage(1);
                  }}
                />
                <PriceRangeFilter
                  label="قیمت فروش/رهن"
                  placeholder="قیمت فروش/رهن"
                  value={{ min: filters.saleMin, max: filters.saleMax }}
                  onChange={(v) => {
                    setFilters((prev: any) => ({ ...prev, saleMin: v.min, saleMax: v.max }));
                    setCurrentPage(1);
                  }}
                />
              </div>
            </Card>
          )}

          {selected.size > 0 && (
            <div className="mb-3">
              <BulkActionBar
                count={selected.size}
                onArchive={() => {
                  const rows = currentListings.filter((row) => selected.has(String(row.id)));
                  const archiveable = rows.filter((row) => row.status !== "DRAFT");
                  const skipped = rows.length - archiveable.length;
                  archiveable.forEach((row) => runAction("archive", row.id));
                  if (skipped > 0) {
                    toast({
                      type: "error",
                      message: "آگهی پیش‌نویس تا تأیید مدیر قابل بایگانی نیست و از این عملیات کنار گذاشته شد.",
                    });
                  }
                  setSelected(new Set());
                }}
                onDelete={() => {
                  selected.forEach((id) => runAction("delete", id));
                  setSelected(new Set());
                }}
                onClear={() => setSelected(new Set())}
              />
            </div>
          )}

          {isLoading ? (
            <div className="text-center py-12 text-sm text-muted-foreground">در حال بارگذاری آگهی‌ها…</div>
          ) : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
                <KpiCard
                  label="آگهی‌های فعال"
                  value={activeCount.toLocaleString("fa-IR")}
                  icon={<FileText size={16} />}
                  color="bg-primary/10 text-primary"
                />
                <KpiCard
                  label="کل بازدیدها"
                  value={formattedTotalViews}
                  sub={`${totalViews.toLocaleString("fa-IR")} بازدید ثبت‌شده`}
                  icon={<Eye size={16} />}
                  color="bg-blue-50 dark:bg-blue-500/12 text-blue-600 dark:text-blue-300"
                />
                <KpiCard
                  label="میانگین امتیاز کیفیت"
                  value={`${avgQualityScore.toLocaleString("fa-IR")}/۱۰۰`}
                  sub="سنجش هوشمند محتوا و تصاویر"
                  icon={<Award size={16} />}
                  color="bg-purple-50 dark:bg-purple-500/12 text-purple-600 dark:text-purple-300"
                />
                <KpiCard
                  label="کل آگهی‌ها"
                  value={totalCount.toLocaleString("fa-IR")}
                  icon={<Layers size={16} />}
                  color="bg-emerald-50 dark:bg-emerald-500/12 text-emerald-600 dark:text-emerald-300"
                />
              </div>

              {/* Card view */}
              {view === "card" && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {paginated.length === 0 ? (
                      <div className="col-span-full py-16 text-center flex flex-col items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-secondary flex items-center justify-center">
                          <FileText size={20} className="text-muted-foreground" />
                        </div>
                        <p className="text-sm font-medium">آگهی‌ای یافت نشد</p>
                        <Btn variant="primary" size="sm" onClick={() => navigate("create-listing")}>
                          <Plus size={13} />
                          اولین آگهی را بسازید
                        </Btn>
                      </div>
                    ) : (
                      paginated.map((l) => {
                        const consultantName = l.assigned_to_detail?.name || "نامشخص";
                        return (
                          <Card key={l.id} hover onClick={() => navigate("listing-detail", l.id)} className="overflow-hidden">
                            <div
                              className="h-28 relative flex items-end p-4 bg-gradient-to-br from-slate-400 to-slate-600"
                              style={
                                l.property_detail?.image_url
                                  ? { backgroundImage: `url(${l.property_detail.image_url})`, backgroundSize: "cover", backgroundPosition: "center" }
                                  : undefined
                              }
                            >
                              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />
                              <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5 flex-wrap">
                                {statusBadge(l.status)}
                                <Badge label={(l as any).dealTypeDisplay || toPersianDeal((l as any).dealTypeName) || "—"} variant="muted" />
                              </div>
                              <div className="absolute top-3 right-3 z-10" onClick={(e) => e.stopPropagation()}>
                                <ActionMenu actions={rowActions(l)} />
                              </div>
                            </div>
                            <div className="p-4">
                              <h3 className="text-sm font-semibold mb-1 truncate">{l.title}</h3>
                              <p className="text-xs text-muted-foreground mb-2">
                                کد: {l.id} | ملک: {l.property_detail?.title || "—"}
                              </p>
                              <div className="flex flex-wrap gap-1 mb-3">
                                {l.channels.map((c) => (
                                  <Badge key={c} label={toPersianChannel(c)} variant="muted" />
                                ))}
                              </div>
                              <div className="space-y-1.5">
                                {(() => {
                                  const salePrice = (l as any).salePrice ?? (l as any).sale_price;
                                  const deposit = (l as any).deposit;
                                  const monthlyRent = (l as any).monthlyRent ?? (l as any).monthly_rent;
                                  const dealDisplay = (l as any).dealTypeDisplay || toPersianDeal((l as any).dealTypeName) || "";
                                  const rows: { label: string; value: any }[] = [];
                                  if (monthlyRent != null) {
                                    rows.push({ label: "اجاره ماهانه", value: monthlyRent });
                                  }
                                  if (deposit != null) {
                                    let label = "ودیعه";
                                    if (dealDisplay.includes("رهن") && !dealDisplay.includes("اجاره")) {
                                      label = "برای رهن";
                                    } else if (monthlyRent != null) {
                                      label = "ودیعه";
                                    } else {
                                      label = dealDisplay ? `برای ${dealDisplay}` : "ودیعه";
                                    }
                                    rows.push({ label, value: deposit });
                                  }
                                  if (salePrice != null) {
                                    let label = "قیمت فروش";
                                    if (dealDisplay.includes("فروش")) label = "قیمت فروش";
                                    else if (dealDisplay.includes("پیش")) label = "پیش‌فروش";
                                    else if (dealDisplay) label = `برای ${dealDisplay}`;
                                    else label = "قیمت";
                                    rows.push({ label, value: salePrice });
                                  }
                                  if (rows.length === 0) {
                                    return <span className="text-xs text-muted-foreground">بدون قیمت • توافقی</span>;
                                  }
                                  return rows.map((r, idx) => (
                                    <div key={idx} className="flex justify-between items-center text-xs">
                                      <span className="text-muted-foreground">{r.label}</span>
                                      <span className="font-semibold font-mono">{fmtShort(Number(r.value) || 0)}</span>
                                    </div>
                                  ));
                                })()}
                              </div>
                              <div className="flex items-center gap-2 mt-3 pt-3 border-t border-border">
                                <ProfileAvatar
                                  imageUrl={consultants.find((c) => String(c.user?.id || c.id) === String(l.assigned_to))?.profile_image}
                                  initials={consultantName
                                    .split(" ")
                                    .map((w) => w[0])
                                    .join("")}
                                  size="xs"
                                />
                                <span className="text-xs text-muted-foreground truncate flex-1">{consultantName}</span>
                                {l.status === "DRAFT" && isAdmin && (
                                  <Btn
                                    variant="primary"
                                    size="xs"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      runAction("approve", l.id);
                                    }}
                                  >
                                    <Check size={11} />
                                    تایید
                                  </Btn>
                                )}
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
                              checked={paginated.length > 0 && paginated.every((l) => selected.has(String(l.id)))}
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
                            ["consultant", "مشاور"],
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
                          <th className="px-4 py-3 text-xs font-semibold text-muted-foreground">عملیات</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {paginated.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="px-4 py-16 text-center">
                              <div className="flex flex-col items-center gap-3">
                                <div className="w-12 h-12 rounded-xl bg-secondary flex items-center justify-center">
                                  <FileText size={20} className="text-muted-foreground" />
                                </div>
                                <p className="text-sm font-medium">آگهی‌ای یافت نشد</p>
                                <Btn variant="primary" size="sm" onClick={() => navigate("create-listing")}>
                                  <Plus size={13} />
                                  اولین آگهی را بسازید
                                </Btn>
                              </div>
                            </td>
                          </tr>
                        ) : (
                          paginated.map((l) => {
                            const consultantName = l.assigned_to_detail?.name || "—";
                            return (
                              <tr key={l.id} className={cx("hover:bg-secondary/30 transition-colors", selected.has(String(l.id)) && "bg-primary/5")}>
                                <td className="px-4 py-3">
                                  <input type="checkbox" checked={selected.has(String(l.id))} onChange={() => toggleSelect(String(l.id))} className="rounded" />
                                </td>
                                <td className="px-4 py-3">{statusBadge(l.status)}</td>
                                <td className="px-4 py-3">
                                  <p className="text-xs font-semibold max-w-44 truncate">{l.title}</p>
                                  <p className="text-xs text-muted-foreground">ملک: {l.property_detail?.title || "—"}</p>
                                </td>
                                <td className="px-4 py-3">
                                  <Badge label={(l as any).dealTypeDisplay || toPersianDeal((l as any).dealTypeName) || "—"} variant="muted" />
                                </td>
                                <td className="px-4 py-3">
                                  <div className="flex flex-wrap gap-1">
                                    {l.channels.map((c) => (
                                      <Badge key={c} label={toPersianChannel(c)} variant="muted" />
                                    ))}
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-xs text-muted-foreground font-mono">{new Date(l.created_at).toLocaleDateString("fa-IR")}</td>
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-2">
                                    <ProfileAvatar
                                      imageUrl={consultants.find((c) => String(c.user?.id || c.id) === String(l.assigned_to))?.profile_image}
                                      initials={consultantName
                                        .split(" ")
                                        .map((w) => w[0])
                                        .join("")}
                                      size="xs"
                                    />
                                    <span className="text-xs">{consultantName}</span>
                                  </div>
                                </td>
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-0.5">
                                    {l.status === "DRAFT" && isAdmin && (
                                      <Btn variant="primary" size="xs" onClick={() => runAction("approve", l.id)}>
                                        <Check size={11} />
                                        تایید
                                      </Btn>
                                    )}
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

      <ConfirmModal
        open={!!confirmDelete}
        title="حذف آگهی؟"
        danger
        message="این آگهی برای همیشه حذف خواهد شد."
        onConfirm={() => {
          if (confirmDelete) runAction("delete", confirmDelete);
          setConfirmDelete(null);
        }}
        onCancel={() => setConfirmDelete(null)}
      />
      {statusModal && (
        <StatusChangeModal
          listing={statusModal}
          onClose={() => setStatusModal(null)}
          canReject={isAdmin}
          onApply={(newSt, reason) => {
            if (newSt === "ACTIVE") {
              if (statusModal.status === "DRAFT") runAction("approve", statusModal.id);
              else if (statusModal.status === "ARCHIVED") runAction("unarchive", statusModal.id);
              else runAction("set_status", statusModal.id, newSt);
            } else if (newSt === "DRAFT") {
              runAction("reject", statusModal.id, undefined, reason);
            } else if (newSt === "PAUSED" && statusModal.status !== "PAUSED") runAction("pause", statusModal.id);
            else if (newSt === "ARCHIVED" && statusModal.status !== "ARCHIVED") runAction("archive", statusModal.id);
            else if (newSt === "SOLD") runAction("sold", statusModal.id);
          }}
        />
      )}
    </div>
  );
}

export { ListingsPage };
