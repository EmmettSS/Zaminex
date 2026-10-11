import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (relativePath: string): string =>
  readFileSync(path.resolve(process.cwd(), relativePath), "utf8");

const listingsPage = read("src/features/listings/pages/ListingsPage.tsx");
const listingExplorer = read("src/features/listings/components/ListingExplorer.tsx");
const sidebar = read("src/features/auth/Sidebar.tsx");

describe("staff listing explorer tab", () => {
  it("lives inside the listings page with the own listings tab as the default", () => {
    expect(listingsPage).toContain('useState<"mine" | "explore">("mine")');
    expect(listingsPage).toContain("آگهی‌های من");
    expect(listingsPage).toContain("اکسپلور آگهی‌ها");
    expect(listingsPage).toContain('role="tablist"');
    expect(listingsPage).toContain('role="tab"');
    expect(listingsPage).toContain('role="tabpanel"');
    expect(listingsPage).toContain("aria-selected={activeTab === tab.id}");
    expect(listingsPage).toContain("<ListingExplorer navigate={navigate} />");
  });

  it("keeps the explore tab independent from the own listings tab", () => {
    expect(listingsPage).toContain("{activeTab === \"mine\" && (");
    expect(listingsPage).toContain('{activeTab === "explore" ? (');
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
