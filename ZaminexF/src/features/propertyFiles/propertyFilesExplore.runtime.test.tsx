// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { PropertyFilesPage } from "./pages/PropertyFilesPage";
import type { PropertyFileExploreDetail, PropertyFileExploreItem } from "../../shared/lib/propertyFileExplore";

vi.mock("../../shared/lib/useAttributeSchema", () => ({
  useBasicsCatalog: () => ({ catalog: { dealTypes: [], propertyTypes: [] } }),
}));

const base: PropertyFileExploreItem = {
  id: 1, title: "فایل فروش تست", description: "", dealTypeId: 1,
  dealTypeDisplay: "فروش", propertyTitle: "ملک تست", propertyType: "آپارتمان",
  area: 100, district: "مرکز", city: "تهران", imageUrl: null,
  consultantId: 2, consultantName: "کارشناس تست", consultantAvatar: null,
  channel: "WEBSITE", channelDisplay: "وب‌سایت", propertyId: 10,
  isMine: false, salePrice: "9000000000",
};
const cases = [
  { name: "sale", item: base, label: "قیمت فروش ۹ میلیارد تومان" },
  { name: "rent", item: { ...base, id: 2, title: "فایل اجاره تست", salePrice: null,
    dealTypeDisplay: "اجاره", deposit: "500000000", monthlyRent: "30000000" },
    label: "اجاره ماهانه ۳۰ میلیون تومان · ودیعه ۵۰۰ میلیون تومان" },
  { name: "mortgage", item: { ...base, id: 3, title: "فایل رهن تست", salePrice: null,
    dealTypeDisplay: "رهن کامل", deposit: "2000000000" }, label: "برای رهن ۲ میلیارد تومان" },
  { name: "negotiable", item: { ...base, id: 4, title: "فایل توافقی تست", salePrice: null },
    label: "قیمت توافقی" },
];

const fetchMock = vi.fn<typeof fetch>();
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json" },
});
const mountExplore = (navigate = vi.fn()) => render(<PropertyFilesPage
  navigate={navigate} role="consultant" initialTab="explore" consultants={[]}
  properties={[]} propertyFiles={[]} onAction={vi.fn()} loading={false}
/>);

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("explore after API data arrives (rename regression)", () => {
  // SSR/empty-list tests never reached the price formatter that crashed the app.
  it("renders populated cards with every supported price shape", async () => {
    fetchMock.mockResolvedValue(json({ count: cases.length, results: cases.map(({ item }) => item) }));
    mountExplore();
    for (const { item, label } of cases) {
      expect(await screen.findByRole("heading", { name: item.title })).toBeTruthy();
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.getAllByText("کارشناس تست")).toHaveLength(cases.length);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toMatch(/^\/property-files\/api\/property-files\/explore\/\?/);
  });

  it.each(cases)("renders loaded $name details through the read-only endpoint", async ({ item, label }) => {
    const detail: PropertyFileExploreDetail = {
      ...item, status: "ACTIVE", publishChannel: item.channel, start_date: null,
      end_date: null, created_at: "2026-10-23T08:00:00Z", property_detail: null,
      attributeDetails: [],
    };
    fetchMock.mockImplementation(async (url) => {
      if (String(url) === `/property-files/api/property-files/explore/${item.id}/`) return json(detail);
      if (String(url).startsWith("/property-files/api/property-files/explore/?")) {
        return json({ count: 1, results: [item] });
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    const navigate = vi.fn();
    mountExplore(navigate);
    await screen.findByRole("heading", { name: item.title });
    fireEvent.click(screen.getByRole("button", { name: "جزئیات" }));
    const dialog = screen.getByRole("dialog");
    expect(await within(dialog).findByRole("heading", { name: item.title })).toBeTruthy();
    expect(within(dialog).getByText(label)).toBeTruthy();
    expect(within(dialog).getByText("فقط‌خواندنی")).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    fireEvent.click(within(dialog).getByRole("button", { name: "بستن جزئیات فایل" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("heading", { name: item.title })).toBeTruthy();
  });

  it("preserves the private detail target for an owned file", async () => {
    fetchMock.mockResolvedValue(json({ count: 1, results: [{ ...base, isMine: true }] }));
    const navigate = vi.fn();
    mountExplore(navigate);
    await screen.findByRole("heading", { name: base.title });
    fireEvent.click(screen.getByRole("button", { name: "جزئیات" }));
    expect(navigate).toHaveBeenCalledWith("property-file-detail", base.id);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows an actionable error rather than losing the page on a failed request", async () => {
    fetchMock.mockResolvedValue(json({ detail: "دریافت فایل‌ها انجام نشد." }, 500));
    mountExplore();
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("region", { name: "اکسپلور فایل‌ها" })).toBeTruthy();
  });
});
