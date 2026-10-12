import { fmtShort } from "./utils";

const LISTING_CHANNEL_CODES = ["WEBSITE", "INSTAGRAM", "TELEGRAM", "OTHER"] as const;

type ListingExploreFilters = {
  q: string;
  channel: string;
  dealType: string;
  propertyTypeRef: string;
  city: string;
  district: string;
  areaMin: string;
  areaMax: string;
};

type ListingMatchCriteria = Omit<ListingExploreFilters, "channel">;

const EMPTY_LISTING_EXPLORE_FILTERS: ListingExploreFilters = {
  q: "",
  channel: "",
  dealType: "",
  propertyTypeRef: "",
  city: "",
  district: "",
  areaMin: "",
  areaMax: "",
};

const EMPTY_LISTING_MATCH_CRITERIA: ListingMatchCriteria = {
  q: "",
  dealType: "",
  propertyTypeRef: "",
  city: "",
  district: "",
  areaMin: "",
  areaMax: "",
};

type ListingInquiryDraft = {
  clientName: string;
  clientPhone: string;
  message: string;
};

const EMPTY_LISTING_INQUIRY: ListingInquiryDraft = {
  clientName: "",
  clientPhone: "",
  message: "",
};

type ListingPriceSource = {
  salePrice?: string | number | null;
  deposit?: string | number | null;
  monthlyRent?: string | number | null;
  dealTypeDisplay?: string | null;
  dealTypeName?: string | null;
};

type ListingExploreItem = ListingPriceSource & {
  id: number;
  title: string;
  description: string;
  dealTypeId: number | null;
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

type ListingExploreAttribute = {
  name: string;
  displayName: string;
  unit: string | null;
  isFacility: boolean;
  value: unknown;
  displayValue: string | null;
};

type ListingExploreDetail = ListingPriceSource & {
  id: number;
  title: string;
  description: string;
  status: string;
  publishChannel: string;
  channelDisplay: string;
  start_date: string | null;
  end_date: string | null;
  created_at: string;
  area: number;
  propertyType: string;
  district: string;
  city: string;
  consultantName: string;
  isMine: boolean;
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
  attributeDetails: ListingExploreAttribute[];
};

type ListingPricePart = { label: string; value: number };

const consultantInitials = (name?: string | null): string => {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "؟";
  return parts
    .slice(0, 2)
    .map((part) => part[0])
    .join("");
};

const asAmount = (value: string | number | null | undefined): number => {
  const amount = Number(value || 0);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
};

const filledEntries = (source: Record<string, string>): [string, string][] =>
  Object.entries(source)
    .map(([key, value]) => [key, String(value ?? "").trim()] as [string, string])
    .filter(([, value]) => value.length > 0);

const buildPagedParams = (
  source: Record<string, string>,
  page: number,
  pageSize: number
): URLSearchParams => {
  const params = new URLSearchParams({
    page: String(Math.max(1, page)),
    page_size: String(Math.max(1, pageSize)),
  });
  filledEntries(source).forEach(([key, value]) => params.set(key, value));
  return params;
};

const buildListingExploreParams = (
  filters: ListingExploreFilters,
  page: number,
  pageSize: number
): URLSearchParams => buildPagedParams({ ...filters }, page, pageSize);

const buildListingMatchParams = (
  criteria: ListingMatchCriteria,
  page: number,
  pageSize: number,
  onlyMine: boolean
): URLSearchParams => {
  const params = buildPagedParams({ ...criteria }, page, pageSize);
  if (onlyMine) params.set("scope", "mine");
  return params;
};

const listingPriceParts = (listing: ListingPriceSource): ListingPricePart[] => {
  const dealDisplay = String(listing.dealTypeDisplay || listing.dealTypeName || "");
  const salePrice = asAmount(listing.salePrice);
  const deposit = asAmount(listing.deposit);
  const monthlyRent = asAmount(listing.monthlyRent);
  const parts: ListingPricePart[] = [];

  if (monthlyRent > 0) parts.push({ label: "اجاره ماهانه", value: monthlyRent });
  if (deposit > 0) {
    const rentOnly = dealDisplay.includes("رهن") && !dealDisplay.includes("اجاره");
    parts.push({ label: rentOnly ? "برای رهن" : "ودیعه", value: deposit });
  }
  if (salePrice > 0) {
    const label = dealDisplay.includes("پیش") ? "پیش‌فروش" : "قیمت فروش";
    parts.push({ label, value: salePrice });
  }
  return parts;
};

const listingPriceLabel = (listing: ListingPriceSource): string => {
  const parts = listingPriceParts(listing);
  if (!parts.length) return "قیمت توافقی";
  return parts.map((part) => `${part.label} ${fmtShort(part.value)}`).join(" · ");
};

const listingInquiryValidationError = (draft: ListingInquiryDraft): string | null => {
  if (!draft.clientName.trim() && !draft.message.trim()) {
    return "نام مشتری یا متن یادداشت را وارد کنید.";
  }
  return null;
};

const buildListingInquiryPayload = (
  listingId: number | string,
  draft: ListingInquiryDraft
): { listingId: number | string; clientName: string; clientPhone: string; message: string } => ({
  listingId,
  clientName: draft.clientName.trim(),
  clientPhone: draft.clientPhone.trim(),
  message: draft.message.trim(),
});

export {
  LISTING_CHANNEL_CODES,
  EMPTY_LISTING_EXPLORE_FILTERS,
  EMPTY_LISTING_MATCH_CRITERIA,
  EMPTY_LISTING_INQUIRY,
  consultantInitials,
  buildListingExploreParams,
  buildListingMatchParams,
  listingPriceParts,
  listingPriceLabel,
  listingInquiryValidationError,
  buildListingInquiryPayload,
};

export type {
  ListingExploreFilters,
  ListingMatchCriteria,
  ListingInquiryDraft,
  ListingPriceSource,
  ListingPricePart,
  ListingExploreItem,
  ListingExploreAttribute,
  ListingExploreDetail,
};
