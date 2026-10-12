import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (relativePath: string): string =>
  readFileSync(path.resolve(process.cwd(), relativePath), "utf8");

const listingsPage = read("src/features/listings/pages/ListingsPage.tsx");
const listingExplorer = read("src/features/listings/components/ListingExplorer.tsx");
const sidebar = read("src/features/auth/Sidebar.tsx");
const app = read("src/app/App.tsx");
const routing = read("src/shared/lib/appRouting.ts");

describe("staff listing explorer routes", () => {
  it("defaults to mine and derives the visible section from the current route prop", () => {
    expect(listingsPage).toContain('initialTab = "mine"');
    expect(listingsPage).toContain('initialTab?: "mine" | "explore"');
    expect(listingsPage).toContain("const activeTab = initialTab");
    expect(listingsPage).toContain("آگهی‌های من");
    expect(listingsPage).toContain("اکسپلور آگهی‌ها");
    expect(listingsPage).toContain("<ListingExplorer navigate={navigate} />");
    expect(listingsPage).not.toContain('role="tablist"');
    expect(listingsPage).not.toContain('role="tab"');
    expect(listingsPage).not.toContain('role="tabpanel"');
    expect(listingExplorer).toContain('role="region" aria-label="اکسپلور آگهی‌ها"');
  });

  it("keeps the explorer independent from private listing data", () => {
    expect(listingsPage).toContain('{activeTab === "mine" && (');
    expect(listingsPage).toContain('{activeTab === "explore" ? (');
    expect(listingsPage).toContain('if (activeTab !== "mine") return;');
    expect(listingsPage).toContain("[activeTab, fetchServerListings]");
  });

  it("wires sidebar navigation and browser history to an independent explore route", () => {
    expect(app).toMatch(/case "listings":\s*case "my-listings":\s*case "listings-explore":/);
    expect(app).toContain('initialTab={page === "listings-explore" ? "explore" : "mine"}');
    expect(app).toContain("navigate={navigate}");
    expect(sidebar).toContain('page: "listings-explore"');
    expect(sidebar).toContain("navigate(c.page)");
    expect(sidebar).toContain('["املاک", "آگهی‌ها",');
    expect(routing).toContain('return "/app/listings/explore/"');
    expect(app).toContain('window.history.pushState({ page: nextPage }, "", destination)');
    expect(app).toContain('window.addEventListener("popstate", handlePopState)');
    expect(app).toContain("setPage(nextRoute.page)");
  });

  it("removes the old website listings shortcut from the sidebar", () => {
    expect(sidebar).not.toContain("/listings/explore/");
    expect(sidebar).not.toContain("آگهی‌های وب‌سایت");
  });

  it("defaults the customer matching panel to every consultant with an own listings switch", () => {
    expect(listingsPage).toContain("فقط آگهی‌های خودم");
    expect(listingsPage).toContain("useState(false)");
    expect(listingsPage).toContain("buildListingMatchParams(");
    expect(listingsPage).toContain("onlyMyListings");
    expect(listingsPage).toContain("listing.consultantName");
    expect(listingsPage).toContain("listing.consultantAvatar");
  });
});

describe("explore tab wiring", () => {
  it("reads the active listings of every consultant", () => {
    expect(listingExplorer).toContain("/listings/api/listings/explore/");
    expect(listingExplorer).toContain("/listings/api/listings/explore/${detailId}/");
    expect(listingExplorer).toContain("buildListingExploreParams(");
    expect(listingExplorer).toContain("LISTING_CHANNEL_CODES");
  });

  it("shows the responsible consultant of every listing", () => {
    expect(listingExplorer).toContain("listing.consultantName");
    expect(listingExplorer).toContain("listing.consultantAvatar");
    expect(listingExplorer).toContain("consultantInitials(");
    expect(listingExplorer).toContain("آگهی من");
  });

  it("introduces a customer through the ticket inquiry endpoint", () => {
    expect(listingExplorer).toContain("/tickets/api/listing-inquiries/");
    expect(listingExplorer).toContain("buildListingInquiryPayload(");
    expect(listingExplorer).toContain("listingInquiryValidationError(");
    expect(listingExplorer).toContain("معرفی به مشتری");
    expect(listingExplorer).toContain("ticketNumber");
    expect(listingExplorer).toContain("نام مشتری");
    expect(listingExplorer).toContain("شماره تماس مشتری");
  });
});
