import { describe, expect, it } from "vitest";
import {
  EMPTY_LISTING_EXPLORE_FILTERS,
  EMPTY_LISTING_INQUIRY,
  LISTING_CHANNEL_CODES,
  buildListingExploreParams,
  buildListingInquiryPayload,
  buildListingMatchParams,
  consultantInitials,
  listingInquiryValidationError,
  listingPriceLabel,
  listingPriceParts,
} from "./listingExplore";
import { toPersianChannel } from "./utils";

describe("buildListingExploreParams", () => {
  it("always carries pagination", () => {
    const params = buildListingExploreParams(EMPTY_LISTING_EXPLORE_FILTERS, 0, 0);
    expect(params.get("page")).toBe("1");
    expect(params.get("page_size")).toBe("1");
    expect([...params.keys()]).toEqual(["page", "page_size"]);
  });

  it("drops blank filters and trims the rest", () => {
    const params = buildListingExploreParams(
      {
        ...EMPTY_LISTING_EXPLORE_FILTERS,
        q: "  آپارتمان  ",
        channel: "INSTAGRAM",
        dealType: "3",
        propertyTypeRef: "",
        city: "تهران",
        district: "   ",
        areaMin: "80",
        areaMax: "",
      },
      2,
      12
    );
    expect(params.get("page")).toBe("2");
    expect(params.get("page_size")).toBe("12");
    expect(params.get("q")).toBe("آپارتمان");
    expect(params.get("channel")).toBe("INSTAGRAM");
    expect(params.get("dealType")).toBe("3");
    expect(params.get("city")).toBe("تهران");
    expect(params.get("areaMin")).toBe("80");
    expect(params.has("propertyTypeRef")).toBe(false);
    expect(params.has("district")).toBe(false);
    expect(params.has("areaMax")).toBe(false);
  });

  it("keeps an explicit zero area bound", () => {
    const params = buildListingExploreParams(
      { ...EMPTY_LISTING_EXPLORE_FILTERS, areaMin: "0" },
      1,
      20
    );
    expect(params.get("areaMin")).toBe("0");
  });
});

describe("buildListingMatchParams", () => {
  const criteria = { ...EMPTY_LISTING_EXPLORE_FILTERS };

  it("searches every consultant by default", () => {
    const params = buildListingMatchParams(criteria, 1, 12, false);
    expect(params.has("scope")).toBe(false);
    expect(params.has("channel")).toBe(false);
  });

  it("narrows to the signed in consultant on demand", () => {
    const params = buildListingMatchParams({ ...criteria, dealType: "2" }, 1, 12, true);
    expect(params.get("scope")).toBe("mine");
    expect(params.get("dealType")).toBe("2");
  });
});

describe("listingPriceParts", () => {
  it("returns an empty list for a negotiable listing", () => {
    expect(listingPriceParts({})).toEqual([]);
    expect(listingPriceLabel({})).toBe("قیمت توافقی");
    expect(listingPriceLabel({ salePrice: "0", deposit: "0", monthlyRent: null })).toBe("قیمت توافقی");
  });

  it("labels mortgage only deals", () => {
    expect(listingPriceParts({ deposit: "2000000000", dealTypeDisplay: "رهن کامل" })).toEqual([
      { label: "برای رهن", value: 2000000000 },
    ]);
  });

  it("labels rent deals with rent first", () => {
    expect(
      listingPriceParts({
        deposit: "500000000",
        monthlyRent: "30000000",
        dealTypeDisplay: "اجاره",
      })
    ).toEqual([
      { label: "اجاره ماهانه", value: 30000000 },
      { label: "ودیعه", value: 500000000 },
    ]);
  });

  it("labels sale and pre sale deals", () => {
    expect(listingPriceParts({ salePrice: "9000000000", dealTypeDisplay: "فروش" })).toEqual([
      { label: "قیمت فروش", value: 9000000000 },
    ]);
    expect(listingPriceParts({ salePrice: "9000000000", dealTypeDisplay: "پیش‌فروش" })).toEqual([
      { label: "پیش‌فروش", value: 9000000000 },
    ]);
    expect(listingPriceParts({ salePrice: "9000000000", dealTypeName: "sale" })).toEqual([
      { label: "قیمت فروش", value: 9000000000 },
    ]);
  });
});

describe("listingInquiryValidationError", () => {
  it("accepts a client name without a note", () => {
    expect(
      listingInquiryValidationError({ ...EMPTY_LISTING_INQUIRY, clientName: "سارا احمدی" })
    ).toBeNull();
  });

  it("accepts a note without a client name", () => {
    expect(
      listingInquiryValidationError({ ...EMPTY_LISTING_INQUIRY, message: "هماهنگی بازدید" })
    ).toBeNull();
  });

  it("rejects whitespace only input", () => {
    expect(listingInquiryValidationError({ clientName: "  ", clientPhone: "0912", message: "\n " })).toBe(
      "نام مشتری یا متن یادداشت را وارد کنید."
    );
    expect(listingInquiryValidationError(EMPTY_LISTING_INQUIRY)).toBe(
      "نام مشتری یا متن یادداشت را وارد کنید."
    );
  });
});

describe("buildListingInquiryPayload", () => {
  it("trims every field for the ticket endpoint", () => {
    expect(
      buildListingInquiryPayload(42, {
        clientName: "  سارا احمدی ",
        clientPhone: " 09121112233 ",
        message: " برای بازدید حضوری هماهنگ کنید. ",
      })
    ).toEqual({
      listingId: 42,
      clientName: "سارا احمدی",
      clientPhone: "09121112233",
      message: "برای بازدید حضوری هماهنگ کنید.",
    });
  });

  it("keeps the listing id untouched", () => {
    expect(buildListingInquiryPayload("17", EMPTY_LISTING_INQUIRY).listingId).toBe("17");
  });
});

describe("consultantInitials", () => {
  it("builds up to two letters from the consultant name", () => {
    expect(consultantInitials("مینا کریمی")).toBe("مک");
    expect(consultantInitials("رضا مرادی پور")).toBe("رم");
    expect(consultantInitials("سارا")).toBe("س");
  });

  it("falls back for missing names", () => {
    expect(consultantInitials("")).toBe("؟");
    expect(consultantInitials(null)).toBe("؟");
    expect(consultantInitials("   ")).toBe("؟");
  });
});

describe("listing channel labels", () => {
  it("covers every publish channel", () => {
    LISTING_CHANNEL_CODES.forEach((code) => {
      const label = toPersianChannel(code);
      expect(label).toBeTruthy();
      expect(label).not.toBe(code);
      expect(label).not.toBe("—");
    });
  });

  it("ignores an unknown channel", () => {
    expect(toPersianChannel("")).toBe("—");
    expect(toPersianChannel(null)).toBe("—");
  });
});
