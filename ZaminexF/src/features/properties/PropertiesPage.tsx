import {PropertySupplyResponsibilities} from "../propertyFiles/components/PropertySupplyResponsibilities";
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { cx } from "../../shared/lib/utils";
import { Page, Role, Property, PropertiesPageProps } from "../../shared/lib/types";
import { toPersianType, toPersianDeal, toPersianPropertyStatus } from "../../shared/lib/utils";
import { Btn } from "../../shared/components/ui/Btn";
import { Card } from "../../shared/components/ui/Card";
import { SelectField } from "../../shared/components/ui/SelectField";
import { ProfileAvatar } from "../../shared/components/ui/ProfileAvatar";
import { EmptyState } from "../../shared/components/ui/EmptyState";
import { PageHeader } from "../../shared/components/ui/PageHeader";
import { ConfirmModal } from "../../shared/components/ConfirmModal";
import { ActionMenu } from "../../shared/components/ActionMenu";
import { Pagination } from "../../shared/components/Pagination";
import { BulkActionBar } from "../../shared/components/BulkActionBar";
import { ConsultantCombobox } from "../../shared/components/ui/ConsultantCombobox";
import { DistrictCombobox } from "../../shared/components/ui/DistrictCombobox";
import { CityCombobox } from "../../shared/components/ui/CityCombobox";
import { useLocationTree } from "../../shared/components/ui/LocationSelect";
import { usePermissions } from "../../shared/lib/permissions";
import { apiFetch } from "../../shared/lib/apiClient";
import { consultantLabel } from "../../shared/lib/utils";
import { Building2, Eye, Edit2, Trash2, Archive, MapPin, Search, SlidersHorizontal, LayoutGrid, List, Plus } from "lucide-react";
import { TRANSACTION_TYPES, PROPERTY_STATUSES } from "../../shared/lib/constants";
import { SearchPanel } from "../../shared/components/search/SearchPanel";
import { useSearchPanel } from "../../shared/lib/useSearchPanel";
import { useBasicsCatalog } from "../../shared/lib/useAttributeSchema";
import { statusBadge } from "../../shared/components/ui/StatusBadge";

function PropertiesPage({
  navigate,
  role,
  properties: initialProperties,
  loading: initialLoading,
  openPropertyDetail,
  openPropertyEdit,
  onArchive,
  onDelete,
  consultants,
  districtsList = [],
  csrfToken,
}: PropertiesPageProps) {
  const { can } = usePermissions();
  const canCreateProperty = can("property.create");
  const canEditProperty = can("property.edit");
  const canArchiveProperty = can("property.archive");
  const canDeleteProperty = can("property.delete");
  const isStaff = can("property_file.assign");
  const [responsibilityScope, setResponsibilityScope] = useState<"mine" | "range" | "all">(
    can("property_file.assign") ? "all" : "mine",
  );
  const [view, setView] = useState<"card" | "table">("card");
  const { catalog } = useBasicsCatalog(csrfToken);
  const searchPanel = useSearchPanel("zx-property-search", {});
  const applied = searchPanel.applied;
  const currentPage = Math.max(1, Math.min(100000, Number(applied._page) || 1));
  const pageSize = [12, 20, 50, 100].includes(Number(applied._size)) ? Number(applied._size) : 20;
  const setCurrentPage = (value: number | ((page: number) => number)) => searchPanel.apply({...applied, _page: String(typeof value === 'function' ? value(currentPage) : value)});
  const setPageSize = (size: number) => searchPanel.apply({...applied, _size: String(size), _page: '1'});
  const [requestError, setRequestError] = useState('');
  const [refreshVersion, setRefreshVersion] = useState(0);
  const requestVersion = React.useRef(0);
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmArchive, setConfirmArchive] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const [serverProperties, setServerProperties] = useState<Property[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [serverLoading, setServerLoading] = useState(false);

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

  const toggleSelect = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const fetchServerProperties = useCallback(async () => {
    const version = ++requestVersion.current;
    setServerLoading(true);
    setRequestError('');
    try {
      const params = new URLSearchParams();
      params.append("page", String(currentPage));
      params.append("page_size", String(pageSize));
      params.append("responsibility", responsibilityScope);
      for (const [key, value] of Object.entries(applied)) {
        if (value && !key.startsWith('_')) params.set(key, value.trim());
      }
      const url = `/properties/api/properties/?${params.toString()}`
      const res = await apiFetch(url, { method: "GET", cache: "no-store" }, csrfToken);
      if (!res.ok) throw new Error("خطا در دریافت املاک");
      const data = await res.json();
      if (version !== requestVersion.current) return;
      if (Array.isArray(data)) {
        setServerProperties(data);
        setTotalCount(data.length);
      } else {
        const results = data.results ?? [];
        const count = data.count ?? results.length;
        setServerProperties(results);
        setTotalCount(count);
      }
    } catch {
      if (version === requestVersion.current) { setRequestError('دریافت نتایج انجام نشد؛ دوباره تلاش کنید.'); setServerProperties([]); setTotalCount(0); }
    } finally {
      if (version === requestVersion.current) setServerLoading(false);
    }
  }, [currentPage, pageSize, responsibilityScope, applied, csrfToken, refreshVersion]);

  useEffect(() => {
    fetchServerProperties();
    return () => { requestVersion.current += 1; };
  }, [fetchServerProperties]);

  const applyLocalRemoval = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      const removedOnThisPage = serverProperties.filter((p) => idSet.has(String(p.id))).length;
      setServerProperties((prev) => prev.filter((p) => !idSet.has(String(p.id))));
      setTotalCount((t) => Math.max(0, t - ids.length));
      setSelected((s) => {
        const next = new Set(s);
        ids.forEach((id) => next.delete(id));
        return next;
      });
      if (removedOnThisPage > 0 && removedOnThisPage >= serverProperties.length && currentPage > 1) {
        setCurrentPage((pg) => pg - 1);
      } else {
        fetchServerProperties();
      }
    },
    [serverProperties, currentPage, fetchServerProperties]
  );

  const sorted = useMemo(() => {
    const arr = [...serverProperties];
    if (!sortCol) return arr;
    return arr.sort((a, b) => {
      const av = (a as any)[sortCol];
      const bv = (b as any)[sortCol];
      const an = av == null || av === "" ? null : Number(av);
      const bn = bv == null || bv === "" ? null : Number(bv);
      if (an != null && bn != null && !Number.isNaN(an) && !Number.isNaN(bn)) {
        return sortDir === "asc" ? an - bn : bn - an;
      }
      return sortDir === "asc" ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
    });
  }, [serverProperties, sortCol, sortDir]);

  const paginated = sorted;

  const toggleAll = () =>
    setSelected((s) => (s.size === paginated.length ? new Set() : new Set(paginated.map((p) => String(p.id)))));



  const rowActions = (p: Property) => [
    {
      label: "مشاهده جزئیات",
      icon: <Eye size="1rem" />,
      onClick: () => openPropertyDetail(String(p.id)),
    },
    ...(canEditProperty && p.can_edit_appraisal === true ? [{
      label: "ویرایش ملک",
      icon: <Edit2 size="1rem" />,
      onClick: () => openPropertyEdit(String(p.id)),
    }] : []),
    ...(canArchiveProperty ? [{ label: "بایگانی", icon: <Archive size="1rem" />, onClick: () => setConfirmArchive(String(p.id)) }] : []),
    ...(canDeleteProperty ? [{ label: "حذف", icon: <Trash2 size="1rem" />, onClick: () => setConfirmDelete(String(p.id)), danger: true }] : []),
  ];

  const isLoading = initialLoading || serverLoading;

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <PageHeader
        title="مرکز املاک"
        subtitle={`${totalCount.toLocaleString("fa-IR")} ملک یافت شد`}
        actions={
          canCreateProperty ? (
            <Btn variant="primary" size="sm" onClick={() => navigate("crm-property-register")}>
              <Plus size="1rem" />
              ثبت ملک در جریان تأمین
            </Btn>
          ) : undefined
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="دامنه مسئولیت املاک">
        {([
          ["mine", "مسئول من"],
          ...(isStaff ? ([["range", "همهٔ رنج"]] as const) : []),
          ...(isStaff ? ([["all", "همهٔ محدودهٔ مجاز"]] as const) : []),
        ] as ReadonlyArray<readonly ["mine" | "range" | "all", string]>).map(([scopeVal, label]) => (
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
      <SearchPanel mode="properties" catalog={catalog} applied={applied}
        onApply={next => { searchPanel.apply({...next, _size: String(pageSize), _page: '1'}); setSelected(new Set()); }}
        csrfToken={csrfToken} busy={serverLoading} total={requestError ? undefined : totalCount}
        extras={[
          ...(isStaff ? [{key: 'consultantId', label: 'کارشناس', options: consultants.map(c=>({value:String(c.id),label:consultantLabel(c)}))}] : []),
          {key:'propertyStatus',label:'وضعیت ملک',options:PROPERTY_STATUSES.map(status=>({value:status,label:toPersianPropertyStatus(status)}))},
        ]}
        toolbar={<div className="flex overflow-hidden rounded-xl border border-border bg-card" role="group" aria-label="نمایش نتایج">
          <button type="button" aria-label="نمای کارتی" aria-pressed={view==='card'} onClick={()=>setView('card')} className={cx('cursor-pointer px-3 py-2 hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring',view==='card'&&'bg-primary text-primary-foreground')}><LayoutGrid size="1rem"/></button>
          <button type="button" aria-label="نمای جدولی" aria-pressed={view==='table'} onClick={()=>setView('table')} className={cx('cursor-pointer px-3 py-2 hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring',view==='table'&&'bg-primary text-primary-foreground')}><List size="1rem"/></button>
        </div>}
      />
      {requestError && <div role="alert" className="mb-4 flex items-center gap-3 text-sm text-destructive">{requestError}<Btn variant="secondary" size="xs" onClick={()=>setRefreshVersion(n=>n+1)}>تلاش دوباره</Btn></div>}

      {requestError ? null : isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-12 bg-muted rounded-xl animate-pulse" />
          ))}
        </div>
      ) : view === "card" ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {paginated.length === 0 ? (
              <Card className="col-span-full">
                <EmptyState
                  icon={<Building2 size="1.75rem" />}
                  title="ملکی یافت نشد"
                  description="با فیلترهای فعلی هیچ ملکی پیدا نشد. فیلترها را تغییر دهید یا ملک جدیدی اضافه کنید."
                />
              </Card>
            ) : (
              paginated.map((p) => {
                const cover = p.imageUrl || p.images?.[0]?.url;
                return (
                <Card key={p.id} hover onClick={() => openPropertyDetail(String(p.id))} className="overflow-hidden">
                  <div
                    className={cx("h-36 relative flex items-end p-4", !cover && "from-primary/70 to-primary")}
                    style={cover ? { backgroundImage: `url(${cover})`, backgroundSize: "contain", backgroundRepeat: "no-repeat", backgroundPosition: "center" } : undefined}
                  >
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />
                    <div className="absolute top-3 left-3 flex gap-1.5 flex-wrap z-10">
                      {statusBadge(p.propertyStatus || "available")}
                    </div>
                    <div className="absolute top-3 right-3 z-10" onClick={(e) => e.stopPropagation()}>
                      <ActionMenu actions={rowActions(p)} />
                    </div>
                    <div className="relative z-10">
                      <div className="text-white/90 text-xs flex items-center gap-1">
                        <MapPin size="1rem" />
                        {p.locationPath || [p.provinceName, p.cityName, p.district].filter(Boolean).join(" / ") || p.district || "—"}
                      </div>
                    </div>
                  </div>
                  <div className="p-4">
                    <p className="text-xs text-muted-foreground font-mono mb-0.5">{p.internalCode}</p>
                    <h3 className="text-sm font-semibold mb-2 line-clamp-1">{p.title}</h3><PropertySupplyResponsibilities property={p} navigate={navigate} compact/>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <div className="flex items-center gap-3">
                        {(p.beds ?? 0) > 0 && <span>{p.beds} خواب</span>}
                        <span>{p.area ? p.area.toLocaleString("fa-IR") : 0} متر</span>
                        <span>طبقه {p.floor}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 mt-3 pt-3 border-t border-border">
                      <ProfileAvatar
                        imageUrl={consultants.find((c) => String(c.user?.id || c.id) === String(p.consultantId ?? p.consultant ?? ""))?.profile_image}
                        initials={consultantLabel(p).split(" ").map((w: string) => w[0]).join("") || "U"}
                        size="xs"
                      />
                      <span className="text-xs text-muted-foreground truncate flex-1">{consultantLabel(p)}</span>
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
                }}
              />
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-col">
          {selected.size > 0 && (canArchiveProperty || canDeleteProperty) && (
            <div className="mb-3">
              <BulkActionBar
                count={selected.size}
                onArchive={() => {
                  selected.forEach((id) => onArchive(id));
                  setSelected(new Set());
                }}
                onDelete={() => {
                  const ids = Array.from(selected);
                  setSelected(new Set());
                  void (async () => {
                    const results = await Promise.all(ids.map((id) => onDelete(id)));
                    const okIds = ids.filter((_, i) => results[i]);
                    if (okIds.length > 0) applyLocalRemoval(okIds);
                  })();
                }}
                onClear={() => setSelected(new Set())}
              />
            </div>
          )}
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-border bg-secondary/50 sticky top-0 z-10">
                  <tr>
                    <th className="px-4 py-3 w-10">
                      <input
                        type="checkbox"
                        checked={paginated.length > 0 && paginated.every((p) => selected.has(String(p.id)))}
                        onChange={toggleAll}
                        className="rounded"
                      />
                    </th>
                    {[
                      ["internalCode", "کد"],
                      ["title", "ملک"],
                      ["type", "نوع"],
                      ["district", "محله"],
                      ["floor", "طبقه"],
                      ["constructionYear", "سال ساخت"],
                      ["propertyStatus", "وضعیت"],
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
                    <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paginated.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="px-4 py-12 text-center text-sm text-muted-foreground">
                        ملکی با فیلترهای فعلی پیدا نشد.
                      </td>
                    </tr>
                  ) : (
                    paginated.map((p) => (
                      <tr key={p.id} className={cx("hover:bg-secondary/30 transition-colors", selected.has(String(p.id)) && "bg-primary/5")}>
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={selected.has(String(p.id))}
                            onChange={() => toggleSelect(String(p.id))}
                            className="rounded"
                            onClick={(e) => e.stopPropagation()}
                          />
                        </td>
                        <td className="px-4 py-3 text-xs font-mono text-muted-foreground">{p.internalCode}</td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-xs max-w-40 truncate">{p.title}</p><PropertySupplyResponsibilities property={p} navigate={navigate} compact/>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">{toPersianType(p.type)}</td>
                        <td className="px-4 py-3 text-xs">
                          <span className="flex items-center gap-1">
                            <MapPin size="1rem" className="text-muted-foreground" />
                            {p.district}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">{p.floor}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">{p.constructionYear}</td>
                        <td className="px-4 py-3">{statusBadge(p.propertyStatus || "available")}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <ProfileAvatar
                              imageUrl={consultants.find((c) => String(c.user?.id || c.id) === String(p.consultantId ?? p.consultant ?? ""))?.profile_image}
                              initials={consultantLabel(p).split(" ").map((w: string) => w[0]).join("") || "U"}
                              size="xs"
                            />
                            <span className="text-xs">{consultantLabel(p).split(" ")[0] || "—"}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-0.5">
                            <button onClick={() => openPropertyDetail(String(p.id))} className="p-1.5 hover:bg-secondary rounded-lg transition-colors" title="مشاهده">
                              <Eye size="1rem" className="text-muted-foreground" />
                            </button>
                            {canEditProperty && p.can_edit_appraisal === true && (
                              <button onClick={() => openPropertyEdit(String(p.id))} className="p-1.5 hover:bg-secondary rounded-lg transition-colors" title="ویرایش">
                                <Edit2 size="1rem" className="text-muted-foreground" />
                              </button>
                            )}
                            {canArchiveProperty && (
                              <button onClick={() => setConfirmArchive(String(p.id))} className="p-1.5 hover:bg-amber-50 dark:hover:bg-amber-500/12 rounded-lg transition-colors" title="بایگانی">
                                <Archive size="1rem" className="text-muted-foreground" />
                              </button>
                            )}
                            {canDeleteProperty && (
                              <button onClick={() => setConfirmDelete(String(p.id))} className="p-1.5 hover:bg-red-50 dark:hover:bg-red-500/12 rounded-lg transition-colors" title="حذف">
                                <Trash2 size="1rem" className="text-muted-foreground" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-3 border-t border-border bg-card sticky bottom-0">
              <Pagination
                page={currentPage}
                total={totalCount}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onPageSizeChange={(s) => {
                  setPageSize(s);
                }}
              />
            </div>
          </Card>
        </div>
      )}
      <ConfirmModal
        open={!!confirmArchive}
        title="بایگانی ملک؟"
        message="این ملک بایگانی شده و از فایل‌های فعال مخفی می‌شود. بعداً توسط مدیر قابل بازیابی است."
        onConfirm={() => {
          if (confirmArchive) onArchive(confirmArchive);
          setConfirmArchive(null);
        }}
        onCancel={() => setConfirmArchive(null)}
      />
      <ConfirmModal
        open={!!confirmDelete}
        title="حذف ملک؟"
        danger
        message="این ملک و تمام داده‌های مرتبط با آن برای همیشه حذف خواهند شد. این عملیات غیرقابل بازگشت است."
        onConfirm={() => {
          if (!confirmDelete) {
            setConfirmDelete(null);
            return;
          }
          const id = confirmDelete;
          setConfirmDelete(null);
          void (async () => {
            const ok = await onDelete(id);
            if (ok) applyLocalRemoval([id]);
          })();
        }}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}

export { PropertiesPage };
