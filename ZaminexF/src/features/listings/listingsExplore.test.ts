import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ListingsPage } from "./pages/ListingsPage";
import { buildAppPath, parseAppLocation } from "../../shared/lib/appRouting";

const read = (relativePath: string): string =>
  readFileSync(path.resolve(process.cwd(), relativePath), "utf8");

const listingsPage = read("src/features/listings/pages/ListingsPage.tsx");
const matchAssistant = read("src/features/listings/components/MatchAssistantDrawer.tsx");
const listingExplorer = read("src/features/listings/components/ListingExplorer.tsx");
const listingDetailModal = read("src/features/listings/components/ListingDetailModal.tsx");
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

  it("opens the matching assistant from the explore route only", () => {
    expect(listingsPage).toContain('{activeTab === "explore" && (');
    expect(listingsPage).toContain("دستیار تطبیقی");
    expect(listingsPage).toContain("<MatchAssistantDrawer");
    expect(matchAssistant).toContain('role="dialog"');
    expect(matchAssistant).toContain("فقط آگهی‌های خودم");
    expect(matchAssistant).toContain('const canFilterMine = role !== "admin";');
    expect(matchAssistant).toContain("const mineOnly = canFilterMine && onlyMine;");
    expect(matchAssistant).toContain("buildMatchEngineParams(");
    expect(matchAssistant).toContain("rankListingMatches(");
    expect(matchAssistant).toContain("listing.consultantName");
    expect(matchAssistant).toContain("listing.consultantAvatar");
  });

  it("keeps the assistant a suggestion surface without a lead form", () => {
    expect(matchAssistant).not.toContain("clientName");
    expect(matchAssistant).not.toContain("clientPhone");
    expect(matchAssistant).not.toContain("/tickets/api/");
    expect(matchAssistant).toContain("معرفی به مشتری");
  });
});

describe("explore tab wiring", () => {
  it("reads the active listings of every consultant", () => {
    expect(listingExplorer).toContain("/listings/api/listings/explore/");
    expect(listingDetailModal).toContain("/listings/api/listings/explore/${listingId}/");
    expect(listingExplorer).toContain("<ListingDetailModal");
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
    expect(listingDetailModal).toContain("/tickets/api/listing-inquiries/");
    expect(listingDetailModal).toContain("buildListingInquiryPayload(");
    expect(listingDetailModal).toContain("listingInquiryValidationError(");
    expect(listingExplorer).toContain("معرفی به مشتری");
    expect(listingDetailModal).toContain("ticketNumber");
    expect(listingDetailModal).toContain("نام مشتری");
    expect(listingDetailModal).toContain("شماره تماس مشتری");
  });
});

describe("customer recommendation card targets", () => {
  it("uses ownership-aware targets instead of opening private details directly", () => {
    const results = matchAssistant.slice(
      matchAssistant.indexOf("{visibleResults.map((entry, index) => {"),
      matchAssistant.indexOf("</ul>"),
    );
    expect(results).toContain("onClick={() => onOpenListing(listing)}");
    expect(results).not.toContain('navigate("listing-detail"');
    expect(listingsPage).toContain("const target = listingCardTarget(listing)");
    expect(listingsPage).toContain('if (target.kind === "listing-detail") navigate("listing-detail", target.id)');
    expect(listingsPage).toContain("else setMatchListingId(target.id)");
    expect(results).toContain('listing.isMine ? "آگهی من" : "فقط‌خواندنی"');
  });

  it("shares the read-only modal and refreshes customer results on request", () => {
    expect(listingsPage).toContain("<ListingDetailModal");
    expect(listingsPage).toContain("listingId={matchListingId}");
    expect(listingsPage).toContain("onClose={() => setMatchListingId(null)}");
    expect(listingsPage).toContain("onRefresh={() => setMatchSearchRevision((revision) => revision + 1)}");
    expect(listingsPage).toContain("setMatchSearchRevision((revision) => revision + 1)");
    expect(listingExplorer).toContain("listingId={detailId}");
    expect(listingExplorer).toContain("setRevision((value) => value + 1)");
    expect(listingExplorer).not.toContain('role="dialog"');
  });

  it("uses the same ownership rule for explorer detail buttons", () => {
    expect(listingExplorer).toContain("onClick={() => openListing(listing)}");
    expect(listingExplorer).toContain("const target = listingCardTarget(listing)");
    expect(listingExplorer).toContain("else setDetailId(target.id)");
    expect(listingExplorer).toContain('listing.isMine ? "آگهی من" : "فقط‌خواندنی"');
  });
});

describe("listing route rendering", () => {
  const props = {
    navigate: () => {},
    role: "consultant" as const,
    consultants: [],
    properties: [],
    listings: [],
    onAction: () => {},
    loading: false,
  };

  it("renders the own listings section by default without in-page tabs", () => {
    const html = renderToStaticMarkup(createElement(ListingsPage, props));
    expect(html).toContain('role="region" aria-label="آگهی‌های من"');
    expect(html).not.toContain('role="tablist"');
    expect(html).not.toContain('aria-label="اکسپلور آگهی‌ها"');
  });

  it("shows the matching assistant trigger only on the explore route", () => {
    const mineHtml = renderToStaticMarkup(createElement(ListingsPage, props));
    expect(mineHtml).not.toContain("دستیار تطبیقی");
    const exploreHtml = renderToStaticMarkup(
      createElement(ListingsPage, { ...props, initialTab: "explore" })
    );
    expect(exploreHtml).toContain("دستیار تطبیقی");
    expect(exploreHtml).not.toContain('role="dialog"');
  });

  it("renders explore independently when its shareable route is selected", () => {
    const route = parseAppLocation(buildAppPath("listings-explore"), "", "consultant-dashboard");
    const html = renderToStaticMarkup(createElement(ListingsPage, {
      ...props,
      initialTab: route.page === "listings-explore" ? "explore" : "mine",
    }));
    expect(html).toContain('role="region" aria-label="اکسپلور آگهی‌ها"');
    expect(html).not.toContain('role="region" aria-label="آگهی‌های من"');
    expect(html).not.toContain('role="tablist"');
    expect(html).not.toContain("نمایش آگهی‌های فروخته‌شده");
  });
});
