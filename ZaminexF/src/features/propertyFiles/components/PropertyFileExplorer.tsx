import {ListingIntroductionButton} from "./ListingIntroductionButton";
import { SearchPanel } from "../../../shared/components/search/SearchPanel";
import { useSearchPanel } from "../../../shared/lib/useSearchPanel";
import { useMarketingChannels } from "../../../shared/lib/marketingChannels";
import {dealFinancialRanges,clearUnavailableFinancialRanges} from "../../../shared/lib/dealFinancialRanges";
import { useErrorState } from "../../../shared/lib/useErrorState";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import {Input} from "../../../shared/components/ui/Input";
import React, { useEffect, useMemo, useState } from "react";
import { Badge } from "../../../shared/components/ui/Badge";
import { Btn } from "../../../shared/components/ui/Btn";
import { Card } from "../../../shared/components/ui/Card";
import { PropertyFileDetailModal } from "./PropertyFileDetailModal";
import { propertyFileCardTarget } from "../../../shared/lib/propertyFileCardTarget";
import type { Page } from "../../../shared/lib/types";
import { Pagination } from "../../../shared/components/Pagination";
import { ProfileAvatar } from "../../../shared/components/ui/ProfileAvatar";
import { useBasicsCatalog } from "../../../shared/lib/useAttributeSchema";
import { apiErrorMessage, apiFetch, readJson } from "../../../shared/lib/apiClient";
import { toPersianChannel, toPersianDeal } from "../../../shared/lib/utils";
import {
  inquiryIntroductionLabel,
  EMPTY_PROPERTY_FILE_EXPLORE_FILTERS,
  buildPropertyFileExploreParams,
  consultantInitials,
  propertyFilePriceLabel,
} from "../../../shared/lib/propertyFileExplore";
import type {
  PropertyFileExploreFilters,
  PropertyFileExploreItem as ExplorePropertyFile,
} from "../../../shared/lib/propertyFileExplore";
import {
  Compass,
  FileText,
  MapPin,
  Ruler,
  Search,
  Send,
  SlidersHorizontal,
  X,
} from "lucide-react";

const EXPLORE_PAGE_SIZE = 12;

function PropertyFileExplorer({
  navigate,
  onIntroduced,
  onSelectForInquiry,
  selectionDisabled = false,
  inquiryId,
}: {
  navigate: (p: Page, id?: string | number) => void;
  onIntroduced?: (propertyFileId: number) => void;
  onSelectForInquiry?: (propertyFileId: number) => void;
  selectionDisabled?: boolean;
  inquiryId?: number;
}) {
  const channelState = useMarketingChannels();
  const { catalog } = useBasicsCatalog();
  const searchPanel = useSearchPanel('zx-file-search', EMPTY_PROPERTY_FILE_EXPLORE_FILTERS, Boolean(inquiryId || onSelectForInquiry));
  const applied = searchPanel.applied;
  const page = Math.max(1, Math.min(100000, Number(applied._page) || 1));
  const pageSize = [12,20,50,100].includes(Number(applied._size)) ? Number(applied._size) : EXPLORE_PAGE_SIZE;
  const setPage = (value: number) => searchPanel.apply({...applied, _page:String(value)});
  const [rows, setRows] = useState<ExplorePropertyFile[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useErrorState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [detailId, setDetailId] = useState<string | number | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const params = buildPropertyFileExploreParams(applied as PropertyFileExploreFilters, page, pageSize);
    if (inquiryId) params.set("inquiry_id", String(inquiryId));
    setLoading(true);
    setError(null);
    apiFetch(`/property-files/api/property-files/explore/?${params.toString()}`, {
      method: "GET",
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await readJson(response);
        if (!response.ok) {
          throw new Error(apiErrorMessage(data, "دریافت فایل‌ها انجام نشد."));
        }
        return data;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setRows(Array.isArray(data?.results) ? data.results : []);
        setTotal(Number(data?.count || 0));
      })
      .catch((reason: any) => {
        if (controller.signal.aborted) return;
        setRows([]);
        setTotal(0);
        setError(reason?.message || "در دریافت فایل‌ها خطایی رخ داد.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [applied, page, pageSize, revision, inquiryId]);

  const openDetail = (propertyFileId: number) => setDetailId(propertyFileId);

  const openPropertyFile = (propertyFile: ExplorePropertyFile) => {
    if (onSelectForInquiry) { setDetailId(propertyFile.id); return; }
    const target = propertyFileCardTarget(propertyFile);
    if (target.kind === "property-file-detail") navigate("property-file-detail", target.id);
    else setDetailId(target.id);
  };

  return (
    <div role="region" aria-label="اکسپلور فایل‌ها">
      <SearchPanel mode="files" catalog={catalog} applied={applied} total={error ? undefined : total} busy={loading}
        onApply={next=>searchPanel.apply({...next,_size:String(pageSize),_page:'1'})}
        extras={[{key:'channel',label:'کانال انتشار',options:channelState.rows.filter(row=>row.kind==='publish').map(row=>({value:row.code,label:row.label}))}]}
      />

      {error && (
        <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 dark:border-red-500/35 bg-red-50 dark:bg-red-500/12 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          <span>{error}</span>
          <Btn variant="secondary" size="xs" onClick={() => setRevision((value) => value + 1)}>تلاش دوباره</Btn>
        </div>
      )}

      {error ? null : loading ? (
        <div className="py-16 text-center text-sm text-muted-foreground">در حال بارگذاری فایل‌ها…</div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border bg-card py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
            <Compass size="1.25rem" />
          </span>
          <p className="text-sm font-medium">فایل فعالی با این مشخصات پیدا نشد</p>
          <p className="max-w-md text-xs text-muted-foreground">
            فقط فایل‌های فعال که ملک آن‌ها آماده واگذاری یا رزرو شده است در این بخش دیده می‌شوند.
          </p>
        </div>
      ) : (
        <>
          <div className={`grid grid-cols-1 gap-4 md:grid-cols-2${inquiryId ? "" : " xl:grid-cols-3"}`}>
            {rows.map((propertyFile) => (
              <Card key={propertyFile.id} className="flex flex-col overflow-hidden">
                <div
                  className="relative flex h-44 w-full shrink-0 items-end overflow-hidden bg-gradient-to-br from-slate-700 to-slate-900 p-3"
                  style={
                    propertyFile.imageUrl
                      ? {
                          backgroundImage: `url(${propertyFile.imageUrl})`,
                          backgroundSize: "contain",
                          backgroundRepeat: "no-repeat",
                          backgroundPosition: "center",
                        }
                      : undefined
                  }
                >
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
                  <div className="relative z-10 flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-primary px-2 py-0.5 text-[0.875rem] font-bold text-primary-foreground">
                      فعال
                    </span>
                    <span className="rounded-full bg-black/45 px-2 py-0.5 text-[0.875rem] font-semibold text-white/90">
                      {toPersianChannel(propertyFile.channel)}
                    </span>
                    <span className="rounded-full bg-card/90 px-2 py-0.5 text-[0.875rem] font-bold text-foreground">
                      {propertyFile.isMine ? "فایل من" : "فقط‌خواندنی"}
                    </span>
                  </div>
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <h3 className="truncate text-sm font-semibold">{propertyFile.title}</h3>
                  <p className="mt-1 truncate text-xs text-muted-foreground">{propertyFile.propertyTitle}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.875rem] text-muted-foreground">
                    {(propertyFile.city || propertyFile.district) && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin size="1rem" />
                        {[propertyFile.city, propertyFile.district].filter(Boolean).join("، ")}
                      </span>
                    )}
                    {propertyFile.area > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Ruler size="1rem" />
                        {propertyFile.area.toLocaleString("fa-IR")} متر
                      </span>
                    )}
                    {propertyFile.propertyType && <span>{propertyFile.propertyType}</span>}
                  </div>
                  <p className="mt-auto pt-2 text-xs font-bold text-primary">{propertyFilePriceLabel(propertyFile)}</p>
                  <div className="mt-3 flex items-center gap-2 border-t border-border pt-3">
                    <ProfileAvatar
                      imageUrl={propertyFile.consultantAvatar}
                      initials={consultantInitials(propertyFile.consultantName)}
                      size="xs"
                    />
                    <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                      {propertyFile.consultantName || "کارشناس ثبت نشده"}
                    </span>
                    <Badge label={propertyFile.dealTypeDisplay || toPersianDeal(propertyFile.dealTypeName) || "—"} variant="muted" />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Btn variant="secondary" size="sm" onClick={() => openPropertyFile(propertyFile)}>
                      <FileText size="1rem" />
                      جزئیات
                    </Btn>
                    {!onSelectForInquiry ? <ListingIntroductionButton propertyFileId={propertyFile.id} title={propertyFile.title} onIntroduced={() => onIntroduced?.(propertyFile.id)}/> : null}
                    {!onSelectForInquiry && (propertyFile.isMine || propertyFile.isCreator) ? (
                      <Badge label="فایل عرضهٔ من" variant="success" />
                    ) : <Btn variant="primary" size="sm" disabled={Boolean(onSelectForInquiry) && (selectionDisabled || propertyFile.already_introduced === true)} onClick={() => onSelectForInquiry ? onSelectForInquiry(propertyFile.id) : openDetail(propertyFile.id)}>
                      <Send size="1rem" />
                      {onSelectForInquiry ? inquiryIntroductionLabel(propertyFile) : "استعلام فایل برای مشتری"}
                    </Btn>}
                  </div>
                </div>
              </Card>
            ))}
          </div>
          <div className="mt-4 px-1">
            <Pagination
              page={page}
              total={total}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                searchPanel.apply({...applied,_size:String(size),_page:'1'});
              }}
            />
          </div>
        </>
      )}

      {detailId !== null && (
        <PropertyFileDetailModal
          key={detailId}
          propertyFileId={detailId}
          onClose={() => setDetailId(null)}
          navigate={navigate}
          onIntroduced={onIntroduced}
          onSelectForInquiry={onSelectForInquiry ? id => { setDetailId(null); onSelectForInquiry(id); } : undefined}
          introductionState={rows.find(item => item.id === detailId)}
          selectionDisabled={selectionDisabled}
          onRefresh={() => {
            setPage(1);
            setRevision((value) => value + 1);
          }}
        />
      )}
    </div>
  );
}

export { PropertyFileExplorer };
