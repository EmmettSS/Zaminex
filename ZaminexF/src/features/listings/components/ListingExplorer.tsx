import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Badge } from "../../../shared/components/ui/Badge";
import { Btn } from "../../../shared/components/ui/Btn";
import { Card } from "../../../shared/components/ui/Card";
import { Pagination } from "../../../shared/components/Pagination";
import { ProfileAvatar } from "../../../shared/components/ui/ProfileAvatar";
import { useBasicsCatalog } from "../../../shared/lib/useAttributeSchema";
import { apiErrorMessage, apiFetch, readJson } from "../../../shared/lib/apiClient";
import { fmtShort, toPersianChannel, toPersianDeal } from "../../../shared/lib/utils";
import { formatJalaliDT } from "../../../shared/lib/jdate";
import {
  EMPTY_LISTING_EXPLORE_FILTERS,
  EMPTY_LISTING_INQUIRY,
  LISTING_CHANNEL_CODES,
  buildListingExploreParams,
  consultantInitials,
  buildListingInquiryPayload,
  listingInquiryValidationError,
  listingPriceLabel,
  listingPriceParts,
} from "../../../shared/lib/listingExplore";
import type {
  ListingExploreFilters,
  ListingInquiryDraft,
  ListingPriceSource,
} from "../../../shared/lib/listingExplore";
import {
  Building2,
  CheckCircle2,
  Compass,
  FileText,
  MapPin,
  Ruler,
  Search,
  Send,
  UserRound,
  X,
} from "lucide-react";

type ExploreListing = ListingPriceSource & {
  id: number;
  title: string;
  description: string;
  dealTypeId: number | null;
  dealTypeName: string | null;
  propertyTitle: string;
  propertyType: string;
  area: number;
  district: string;
  city: string;
  imageUrl: string | null;
  consultantId: number | null;
  consultantName: string;
  consultantAvatar: string | null;
  channel: string;
  channelDisplay: string;
  propertyId: number;
  isMine: boolean;
};

type ExploreAttribute = {
  name: string;
  displayName: string;
  unit: string | null;
  isFacility: boolean;
  value: unknown;
  displayValue: string | null;
};

type ExploreListingDetail = ExploreListing & {
  status: string;
  publishChannel: string;
  start_date: string | null;
  end_date: string | null;
  created_at: string;
  updated_at: string;
  is_featured: boolean;
  priority: string;
  assigned_to_detail: { id: number; name: string; mobile: string | null } | null;
  created_by_detail: { id: number; name: string } | null;
  property_detail: {
    id: number;
    title: string;
    district: string;
    price: string | null;
    area: number;
    floor: number | null;
    internal_code: string;
    image_url: string | null;
  } | null;
  attributeDetails: ExploreAttribute[];
};

const EXPLORE_PAGE_SIZE = 12;

const attributeText = (attribute: ExploreAttribute): string => {
  const raw = attribute.displayValue ?? attribute.value;
  const text = raw === null || raw === undefined ? "" : String(raw);
  return attribute.unit ? `${text} ${attribute.unit}`.trim() : text;
};

function ListingExplorer({
  navigate,
  onIntroduced,
}: {
  navigate: (p: any, id?: string | number) => void;
  onIntroduced?: (listingId: number) => void;
}) {
  const { catalog } = useBasicsCatalog();
  const [filters, setFilters] = useState<ListingExploreFilters>(EMPTY_LISTING_EXPLORE_FILTERS);
  const [applied, setApplied] = useState<ListingExploreFilters>(EMPTY_LISTING_EXPLORE_FILTERS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(EXPLORE_PAGE_SIZE);
  const [rows, setRows] = useState<ExploreListing[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [detail, setDetail] = useState<ExploreListingDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [inquiry, setInquiry] = useState<ListingInquiryDraft>(EMPTY_LISTING_INQUIRY);
  const [inquiryError, setInquiryError] = useState<string | null>(null);
  const [inquirySending, setInquirySending] = useState(false);
  const [ticketNumber, setTicketNumber] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const params = buildListingExploreParams(applied, page, pageSize);
    setLoading(true);
    setError(null);
    apiFetch(`/listings/api/listings/explore/?${params.toString()}`, {
      method: "GET",
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await readJson(response);
        if (!response.ok) {
          throw new Error(apiErrorMessage(data, "دریافت آگهی‌ها انجام نشد."));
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
        setError(reason?.message || "در دریافت آگهی‌ها خطایی رخ داد.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [applied, page, pageSize, revision]);

  const closeDetail = useCallback(() => {
    setDetailId(null);
    setDetail(null);
    setDetailError(null);
    setInquiry(EMPTY_LISTING_INQUIRY);
    setInquiryError(null);
    setTicketNumber(null);
  }, []);

  useEffect(() => {
    if (detailId === null) return;
    const controller = new AbortController();
    setDetailLoading(true);
    setDetailError(null);
    apiFetch(`/listings/api/listings/explore/${detailId}/`, {
      method: "GET",
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await readJson(response);
        if (!response.ok) {
          throw new Error(apiErrorMessage(data, "دریافت جزئیات آگهی انجام نشد."));
        }
        return data;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setDetail(data);
      })
      .catch((reason: any) => {
        if (controller.signal.aborted) return;
        setDetail(null);
        setDetailError(reason?.message || "در دریافت جزئیات آگهی خطایی رخ داد.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setDetailLoading(false);
      });
    return () => controller.abort();
  }, [detailId]);

  useEffect(() => {
    if (detailId === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeDetail();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [detailId, closeDetail]);

  const applyFilters = (next: ListingExploreFilters) => {
    setFilters(next);
    setApplied(next);
    setPage(1);
  };

  const setFilter = (key: keyof ListingExploreFilters, value: string) =>
    setFilters((current) => ({ ...current, [key]: value }));

  const hasFilters = useMemo(
    () => Object.values(applied).some((value) => String(value).trim().length > 0),
    [applied]
  );

  const openDetail = (listingId: number) => {
    setInquiry(EMPTY_LISTING_INQUIRY);
    setInquiryError(null);
    setTicketNumber(null);
    setDetailId(listingId);
  };

  const submitInquiry = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!detail || inquirySending) return;
    const validationError = listingInquiryValidationError(inquiry);
    if (validationError) {
      setInquiryError(validationError);
      return;
    }
    setInquirySending(true);
    setInquiryError(null);
    try {
      const response = await apiFetch("/tickets/api/listing-inquiries/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildListingInquiryPayload(detail.id, inquiry)),
      });
      const data = await readJson(response);
      if (!response.ok) {
        setInquiryError(apiErrorMessage(data, "ثبت معرفی به مشتری انجام نشد."));
        return;
      }
      setTicketNumber(String(data?.ticketNumber || ""));
      setInquiry(EMPTY_LISTING_INQUIRY);
      onIntroduced?.(detail.id);
    } catch {
      setInquiryError("در ارتباط با سامانه خطایی رخ داد. دوباره تلاش کنید.");
    } finally {
      setInquirySending(false);
    }
  };

  const detailPriceParts = detail ? listingPriceParts(detail) : [];
  const detailFacilities = (detail?.attributeDetails || []).filter(
    (attribute) => attribute.isFacility
  );
  const detailSpecs = (detail?.attributeDetails || []).filter(
    (attribute) => !attribute.isFacility && attributeText(attribute).length > 0
  );

  return (
    <div role="tabpanel" id="listings-panel-explore" aria-labelledby="listings-tab-explore">
      <Card className="mb-5 p-4">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            applyFilters({ ...filters });
          }}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <label className="text-xs font-medium text-muted-foreground sm:col-span-2">
            جست‌وجو در آگهی‌ها
            <span className="relative mt-1.5 block">
              <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                value={filters.q}
                onChange={(event) => setFilter("q", event.target.value)}
                placeholder="عنوان آگهی، ملک، شهر یا محله"
                className="w-full rounded-xl border border-border bg-card py-2.5 pl-3 pr-9 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
              />
            </span>
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            کانال انتشار
            <select
              value={filters.channel}
              onChange={(event) => applyFilters({ ...filters, channel: event.target.value })}
              className="mt-1.5 w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">همه کانال‌ها</option>
              {LISTING_CHANNEL_CODES.map((code) => (
                <option key={code} value={code}>{toPersianChannel(code)}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            نوع معامله
            <select
              value={filters.dealType}
              onChange={(event) => applyFilters({ ...filters, dealType: event.target.value })}
              className="mt-1.5 w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">همه انواع معامله</option>
              {(catalog?.dealTypes || []).map((dealType) => (
                <option key={dealType.id} value={String(dealType.id)}>{dealType.displayName}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            نوع ملک
            <select
              value={filters.propertyTypeRef}
              onChange={(event) => applyFilters({ ...filters, propertyTypeRef: event.target.value })}
              className="mt-1.5 w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">همه انواع ملک</option>
              {(catalog?.propertyTypes || []).map((propertyType) => (
                <option key={propertyType.id} value={String(propertyType.id)}>{propertyType.displayName}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            شهر
            <input
              value={filters.city}
              onChange={(event) => setFilter("city", event.target.value)}
              placeholder="نام شهر"
              className="mt-1.5 w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            محله
            <input
              value={filters.district}
              onChange={(event) => setFilter("district", event.target.value)}
              placeholder="نام محله"
              className="mt-1.5 w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-medium text-muted-foreground">
              حداقل متراژ
              <input
                type="number"
                min="0"
                inputMode="numeric"
                value={filters.areaMin}
                onChange={(event) => setFilter("areaMin", event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
            <label className="text-xs font-medium text-muted-foreground">
              حداکثر متراژ
              <input
                type="number"
                min="0"
                inputMode="numeric"
                value={filters.areaMax}
                onChange={(event) => setFilter("areaMax", event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-4">
            <Btn type="submit" size="sm" disabled={loading}>
              <Search size={13} />
              جست‌وجو
            </Btn>
            <Btn
              type="button"
              variant="secondary"
              size="sm"
              disabled={!hasFilters}
              onClick={() => applyFilters(EMPTY_LISTING_EXPLORE_FILTERS)}
            >
              <X size={13} />
              پاک کردن فیلترها
            </Btn>
            <span className="text-xs text-muted-foreground">
              {loading ? "در حال بررسی آگهی‌ها…" : `${total.toLocaleString("fa-IR")} آگهی فعال از همهٔ کارشناسان`}
            </span>
          </div>
        </form>
      </Card>

      {error && (
        <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 dark:border-red-500/35 bg-red-50 dark:bg-red-500/12 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          <span>{error}</span>
          <Btn variant="secondary" size="xs" onClick={() => setRevision((value) => value + 1)}>تلاش دوباره</Btn>
        </div>
      )}

      {loading ? (
        <div className="py-16 text-center text-sm text-muted-foreground">در حال بارگذاری آگهی‌ها…</div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border bg-card py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
            <Compass size={20} />
          </span>
          <p className="text-sm font-medium">آگهی فعالی با این مشخصات پیدا نشد</p>
          <p className="max-w-md text-xs text-muted-foreground">
            فقط آگهی‌های فعال که ملک آن‌ها آماده واگذاری یا رزرو شده است در این بخش دیده می‌شوند.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map((listing) => (
              <Card key={listing.id} className="flex flex-col overflow-hidden">
                <div
                  className="relative flex h-36 items-end bg-gradient-to-br from-slate-700 to-slate-900 p-3"
                  style={
                    listing.imageUrl
                      ? {
                          backgroundImage: `url(${listing.imageUrl})`,
                          backgroundSize: "cover",
                          backgroundPosition: "center",
                        }
                      : undefined
                  }
                >
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
                  <div className="relative z-10 flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-emerald-500/90 px-2 py-0.5 text-[10px] font-bold text-white">
                      فعال
                    </span>
                    <span className="rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-semibold text-white/90">
                      {toPersianChannel(listing.channel)}
                    </span>
                    {listing.isMine && (
                      <span className="rounded-full bg-card/90 px-2 py-0.5 text-[10px] font-bold text-foreground">
                        آگهی من
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <h3 className="truncate text-sm font-semibold">{listing.title}</h3>
                  <p className="mt-1 truncate text-xs text-muted-foreground">{listing.propertyTitle}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                    {(listing.city || listing.district) && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={11} />
                        {[listing.city, listing.district].filter(Boolean).join("، ")}
                      </span>
                    )}
                    {listing.area > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Ruler size={11} />
                        {listing.area.toLocaleString("fa-IR")} متر
                      </span>
                    )}
                    {listing.propertyType && <span>{listing.propertyType}</span>}
                  </div>
                  <p className="mt-2 text-xs font-bold text-primary">{listingPriceLabel(listing)}</p>
                  <div className="mt-3 flex items-center gap-2 border-t border-border pt-3">
                    <ProfileAvatar
                      imageUrl={listing.consultantAvatar}
                      initials={consultantInitials(listing.consultantName)}
                      size="xs"
                    />
                    <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                      {listing.consultantName || "مشاور ثبت نشده"}
                    </span>
                    <Badge label={listing.dealTypeDisplay || toPersianDeal(listing.dealTypeName) || "—"} variant="muted" />
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <Btn variant="secondary" size="sm" onClick={() => openDetail(listing.id)}>
                      <FileText size={13} />
                      جزئیات
                    </Btn>
                    <Btn variant="primary" size="sm" onClick={() => openDetail(listing.id)}>
                      <Send size={13} />
                      معرفی به مشتری
                    </Btn>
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
                setPageSize(size);
                setPage(1);
              }}
            />
          </div>
        </>
      )}

      {detailId !== null && (
        <div
          role="presentation"
          onClick={closeDetail}
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-3 backdrop-blur-sm sm:p-6"
        >
          <Card
            className="w-full max-w-3xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="جزئیات آگهی و معرفی به مشتری"
              className="flex max-h-[calc(100vh-3rem)] flex-col"
            >
              <div className="flex items-start justify-between gap-3 border-b border-border p-4">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-bold">{detail?.title || "جزئیات آگهی"}</h2>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {detail && (
                      <>
                        <span>{detail.channelDisplay || toPersianChannel(detail.publishChannel)}</span>
                        <span aria-hidden="true">•</span>
                        <span>{listingPriceLabel(detail)}</span>
                      </>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeDetail}
                  aria-label="بستن جزئیات آگهی"
                  className="rounded-lg p-2 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4">
                {detailLoading && (
                  <div className="py-10 text-center text-sm text-muted-foreground">در حال دریافت جزئیات…</div>
                )}
                {detailError && (
                  <div role="alert" className="rounded-xl border border-red-200 dark:border-red-500/35 bg-red-50 dark:bg-red-500/12 px-3 py-2 text-sm text-red-700 dark:text-red-300">
                    {detailError}
                  </div>
                )}
                {detail && !detailLoading && (
                  <div className="space-y-5">
                    {detail.property_detail?.image_url && (
                      <img
                        src={detail.property_detail.image_url}
                        alt=""
                        loading="lazy"
                        className="h-48 w-full rounded-2xl object-cover"
                      />
                    )}

                    <section className="rounded-2xl border border-border bg-secondary/20 p-4">
                      <h3 className="mb-3 flex items-center gap-2 text-sm font-bold">
                        <Building2 size={15} className="text-primary" />
                        ملک و قیمت
                      </h3>
                      <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                        <div>
                          <dt className="text-muted-foreground">کد ملک</dt>
                          <dd className="mt-1 font-semibold">{detail.property_detail?.internal_code || "—"}</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">متراژ</dt>
                          <dd className="mt-1 font-semibold">
                            {detail.area ? `${detail.area.toLocaleString("fa-IR")} متر` : "—"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">نوع ملک</dt>
                          <dd className="mt-1 font-semibold">{detail.propertyType || "—"}</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">طبقه</dt>
                          <dd className="mt-1 font-semibold">
                            {detail.property_detail?.floor ? detail.property_detail.floor.toLocaleString("fa-IR") : "—"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">محله / شهر</dt>
                          <dd className="mt-1 font-semibold">
                            {[detail.district, detail.city].filter(Boolean).join("، ") || "—"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">نوع معامله</dt>
                          <dd className="mt-1 font-semibold">
                            {detail.dealTypeDisplay || toPersianDeal(detail.dealTypeName) || "—"}
                          </dd>
                        </div>
                      </dl>
                      {detailPriceParts.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
                          {detailPriceParts.map((part) => (
                            <span key={part.label} className="rounded-full bg-card px-3 py-1 text-xs font-semibold">
                              {part.label}: {fmtShort(part.value)}
                            </span>
                          ))}
                        </div>
                      )}
                    </section>

                    {detailSpecs.length > 0 && (
                      <section>
                        <h3 className="mb-2 text-sm font-bold">مشخصات ثبت‌شده</h3>
                        <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                          {detailSpecs.map((attribute) => (
                            <div key={attribute.name} className="rounded-xl border border-border bg-card px-3 py-2">
                              <dt className="text-muted-foreground">{attribute.displayName}</dt>
                              <dd className="mt-1 font-semibold">{attributeText(attribute)}</dd>
                            </div>
                          ))}
                        </dl>
                      </section>
                    )}

                    {detailFacilities.length > 0 && (
                      <section>
                        <h3 className="mb-2 text-sm font-bold">امکانات</h3>
                        <div className="flex flex-wrap gap-1.5">
                          {detailFacilities.map((attribute) => (
                            <span key={attribute.name} className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                              {attribute.displayName}
                            </span>
                          ))}
                        </div>
                      </section>
                    )}

                    {detail.description && (
                      <section>
                        <h3 className="mb-2 text-sm font-bold">توضیحات آگهی</h3>
                        <p className="whitespace-pre-line text-xs leading-6 text-muted-foreground">{detail.description}</p>
                      </section>
                    )}

                    <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="flex items-center gap-2 rounded-2xl border border-border bg-card px-3 py-2">
                        <UserRound size={15} className="text-primary" />
                        <span className="min-w-0 flex-1 truncate text-xs font-semibold">
                          {detail.consultantName || "مشاور ثبت نشده"}
                        </span>
                        <span className="text-[11px] text-muted-foreground">مشاور مسئول</span>
                      </div>
                      <div className="rounded-2xl border border-border bg-card px-3 py-2 text-xs">
                        <span className="text-muted-foreground">انتشار: </span>
                        <span className="font-semibold">
                          {detail.start_date ? formatJalaliDT(detail.start_date) : formatJalaliDT(detail.created_at)}
                        </span>
                        {detail.end_date && (
                          <>
                            <span className="text-muted-foreground"> تا </span>
                            <span className="font-semibold">{formatJalaliDT(detail.end_date)}</span>
                          </>
                        )}
                      </div>
                    </section>

                    {ticketNumber ? (
                      <section className="rounded-2xl border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-500/12 p-4">
                        <div className="flex items-start gap-3">
                          <CheckCircle2 size={18} className="mt-0.5 text-emerald-700 dark:text-emerald-300" />
                          <div className="text-xs leading-6 text-emerald-900 dark:text-emerald-200">
                            <p className="text-sm font-bold">استعلام برای مشاور مسئول ثبت شد</p>
                            {ticketNumber && (
                              <p className="mt-1">
                                شماره پیگیری: <span className="font-mono font-semibold">{ticketNumber}</span>
                              </p>
                            )}
                            <p className="mt-1">پاسخ مشاور در بخش تیکت‌های شما نمایش داده می‌شود.</p>
                          </div>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <Btn variant="secondary" size="sm" onClick={() => navigate("tickets-sent")}>
                            <FileText size={13} />
                            مشاهده تیکت‌های ارسال‌شده
                          </Btn>
                          <Btn variant="secondary" size="sm" onClick={closeDetail}>بستن</Btn>
                        </div>
                      </section>
                    ) : (
                      <form onSubmit={submitInquiry} className="rounded-2xl border border-border bg-card p-4">
                        <h3 className="text-sm font-bold">معرفی / استعلام به مشتری</h3>
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">
                          مشخصات مشتری را وارد کنید؛ یک تیکت درخواست برای مشاور مسئول آگهی
                          ({detail.consultantName || "ثبت نشده"}) ساخته می‌شود.
                        </p>
                        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <label className="text-xs font-medium text-muted-foreground">
                            نام مشتری
                            <input
                              value={inquiry.clientName}
                              onChange={(event) => setInquiry((current) => ({ ...current, clientName: event.target.value }))}
                              maxLength={120}
                              placeholder="نام و نام خانوادگی مشتری"
                              className="mt-1.5 w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
                            />
                          </label>
                          <label className="text-xs font-medium text-muted-foreground">
                            شماره تماس مشتری
                            <input
                              value={inquiry.clientPhone}
                              onChange={(event) => setInquiry((current) => ({ ...current, clientPhone: event.target.value }))}
                              maxLength={40}
                              inputMode="tel"
                              placeholder="۰۹۱۲…"
                              className="mt-1.5 w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
                            />
                          </label>
                        </div>
                        <label className="mt-3 block text-xs font-medium text-muted-foreground">
                          یادداشت برای مشاور مسئول
                          <textarea
                            value={inquiry.message}
                            onChange={(event) => setInquiry((current) => ({ ...current, message: event.target.value }))}
                            rows={3}
                            placeholder="نیاز مشتری، زمان پیشنهادی بازدید یا هر توضیح لازم"
                            className="mt-1.5 w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
                          />
                        </label>
                        {inquiryError && (
                          <div role="alert" className="mt-3 rounded-xl border border-red-200 dark:border-red-500/35 bg-red-50 dark:bg-red-500/12 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                            {inquiryError}
                          </div>
                        )}
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <Btn type="submit" size="sm" disabled={inquirySending}>
                            <Send size={13} />
                            {inquirySending ? "در حال ارسال…" : "ثبت و ارسال به مشاور"}
                          </Btn>
                          {detail.isMine && (
                            <Btn variant="secondary" size="sm" onClick={() => navigate("listing-detail", detail.id)}>
                              <FileText size={13} />
                              صفحه آگهی من
                            </Btn>
                          )}
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

export { ListingExplorer };
