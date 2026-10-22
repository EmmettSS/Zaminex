import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PropertyFilesPage } from "./pages/PropertyFilesPage";
import { buildAppPath, parseAppLocation } from "../../shared/lib/appRouting";

const read = (relativePath: string): string =>
  readFileSync(path.resolve(process.cwd(), relativePath), "utf8");

const propertyFilesPage = read("src/features/propertyFiles/pages/PropertyFilesPage.tsx");
const matchAssistant = read("src/features/propertyFiles/components/MatchAssistantDrawer.tsx");
const propertyFileExplorer = read("src/features/propertyFiles/components/PropertyFileExplorer.tsx");
const propertyFileDetailModal = read("src/features/propertyFiles/components/PropertyFileDetailModal.tsx");
const sidebar = read("src/features/auth/Sidebar.tsx");
const app = read("src/app/App.tsx");
const routing = read("src/shared/lib/appRouting.ts");

describe("staff propertyFile explorer routes", () => {
  it("defaults to mine and derives the visible section from the current route prop", () => {
    expect(propertyFilesPage).toContain('initialTab = "mine"');
    expect(propertyFilesPage).toContain('initialTab?: "mine" | "explore"');
    expect(propertyFilesPage).toContain("const activeTab = initialTab");
    expect(propertyFilesPage).toContain("فایل‌های من");
    expect(propertyFilesPage).toContain("اکسپلور فایل‌ها");
    expect(propertyFilesPage).toContain("<PropertyFileExplorer navigate={navigate} />");
    expect(propertyFilesPage).not.toContain('role="tablist"');
    expect(propertyFilesPage).not.toContain('role="tab"');
    expect(propertyFilesPage).not.toContain('role="tabpanel"');
    expect(propertyFileExplorer).toContain('role="region" aria-label="اکسپلور فایل‌ها"');
  });

  it("keeps the explorer independent from private propertyFile data", () => {
    expect(propertyFilesPage).toContain('{activeTab === "mine" && (');
    expect(propertyFilesPage).toContain('{activeTab === "explore" ? (');
    expect(propertyFilesPage).toContain('if (activeTab !== "mine") return;');
    expect(propertyFilesPage).toContain("[activeTab, fetchServerPropertyFiles]");
  });

  it("wires sidebar navigation and browser history to an independent explore route", () => {
    expect(app).toMatch(/case "property-files":\s*case "my-property-files":\s*case "property-files-explore":/);
    expect(app).toContain('initialTab={page === "property-files-explore" ? "explore" : "mine"}');
    expect(app).toContain("navigate={navigate}");
    expect(sidebar).toContain('page: "property-files-explore"');
    expect(sidebar).toContain("navigate(c.page)");
    expect(sidebar).toContain('["املاک", "فایل‌ها",');
    expect(routing).toContain('return "/app/property-files/explore/"');
    expect(app).toContain('window.history.pushState({ page: nextPage }, "", destination)');
    expect(app).toContain('window.addEventListener("popstate", handlePopState)');
    expect(app).toContain("setPage(nextRoute.page)");
  });

  it("removes the old website propertyFiles shortcut from the sidebar", () => {
    expect(sidebar).not.toContain("/property-files/explore/");
    expect(sidebar).not.toContain("فایل‌های وب‌سایت");
  });

  it("opens the matching assistant from the explore route only", () => {
    expect(propertyFilesPage).toContain('{activeTab === "explore" && (');
    expect(propertyFilesPage).toContain("دستیار تطبیقی");
    expect(propertyFilesPage).toContain("<MatchAssistantDrawer");
    expect(matchAssistant).toContain('role="dialog"');
    expect(matchAssistant).toContain("فقط فایل‌های خودم");
    expect(matchAssistant).toContain('const canFilterMine = role !== "admin";');
    expect(matchAssistant).toContain("const mineOnly = canFilterMine && onlyMine;");
    expect(matchAssistant).toContain("buildMatchEngineParams(");
    expect(matchAssistant).toContain("rankPropertyFileMatches(");
    expect(matchAssistant).toContain("property_file.consultantName");
    expect(matchAssistant).toContain("property_file.consultantAvatar");
  });

  it("keeps the assistant a suggestion surface without a lead form", () => {
    expect(matchAssistant).not.toContain("clientName");
    expect(matchAssistant).not.toContain("clientPhone");
    expect(matchAssistant).not.toContain("/tickets/api/");
    expect(matchAssistant).toContain("معرفی به مشتری");
  });
});

describe("explore tab wiring", () => {
  it("reads the active propertyFiles of every consultant", () => {
    expect(propertyFileExplorer).toContain("/property-files/api/property-files/explore/");
    expect(propertyFileDetailModal).toContain("/property-files/api/property-files/explore/${propertyFileId}/");
    expect(propertyFileExplorer).toContain("<PropertyFileDetailModal");
    expect(propertyFileExplorer).toContain("buildPropertyFileExploreParams(");
    expect(propertyFileExplorer).toContain("PROPERTY_FILE_CHANNEL_CODES");
  });

  it("shows the responsible consultant of every propertyFile", () => {
    expect(propertyFileExplorer).toContain("property_file.consultantName");
    expect(propertyFileExplorer).toContain("property_file.consultantAvatar");
    expect(propertyFileExplorer).toContain("consultantInitials(");
    expect(propertyFileExplorer).toContain("فایل من");
  });

  it("introduces a customer through the ticket inquiry endpoint", () => {
    expect(propertyFileDetailModal).toContain("/tickets/api/property-file-inquiries/");
    expect(propertyFileDetailModal).toContain("buildPropertyFileInquiryPayload(");
    expect(propertyFileDetailModal).toContain("propertyFileInquiryValidationError(");
    expect(propertyFileExplorer).toContain("معرفی به مشتری");
    expect(propertyFileDetailModal).toContain("ticketNumber");
    expect(propertyFileDetailModal).toContain("نام مشتری");
    expect(propertyFileDetailModal).toContain("شماره تماس مشتری");
  });
});

describe("customer recommendation card targets", () => {
  it("uses ownership-aware targets instead of opening private details directly", () => {
    const results = matchAssistant.slice(
      matchAssistant.indexOf("{visibleResults.map((entry, index) => {"),
      matchAssistant.indexOf("</ul>"),
    );
    expect(results).toContain("onClick={() => onOpenPropertyFile(propertyFile)}");
    expect(results).not.toContain('navigate("property-file-detail"');
    expect(propertyFilesPage).toContain("const target = propertyFileCardTarget(propertyFile)");
    expect(propertyFilesPage).toContain('if (target.kind === "property-file-detail") navigate("property-file-detail", target.id)');
    expect(propertyFilesPage).toContain("else setMatchPropertyFileId(target.id)");
    expect(results).toContain('property_file.isMine ? "فایل من" : "فقط‌خواندنی"');
  });

  it("shares the read-only modal and refreshes customer results on request", () => {
    expect(propertyFilesPage).toContain("<PropertyFileDetailModal");
    expect(propertyFilesPage).toContain("propertyFileId={matchPropertyFileId}");
    expect(propertyFilesPage).toContain("onClose={() => setMatchPropertyFileId(null)}");
    expect(propertyFilesPage).toContain("onRefresh={() => setMatchSearchRevision((revision) => revision + 1)}");
    expect(propertyFilesPage).toContain("setMatchSearchRevision((revision) => revision + 1)");
    expect(propertyFileExplorer).toContain("propertyFileId={detailId}");
    expect(propertyFileExplorer).toContain("setRevision((value) => value + 1)");
    expect(propertyFileExplorer).not.toContain('role="dialog"');
  });

  it("uses the same ownership rule for explorer detail buttons", () => {
    expect(propertyFileExplorer).toContain("onClick={() => openPropertyFile(propertyFile)}");
    expect(propertyFileExplorer).toContain("const target = propertyFileCardTarget(propertyFile)");
    expect(propertyFileExplorer).toContain("else setDetailId(target.id)");
    expect(propertyFileExplorer).toContain('property_file.isMine ? "فایل من" : "فقط‌خواندنی"');
  });
});

describe("propertyFile route rendering", () => {
  const props = {
    navigate: () => {},
    role: "consultant" as const,
    consultants: [],
    properties: [],
    propertyFiles: [],
    onAction: () => {},
    loading: false,
  };

  it("renders the own propertyFiles section by default without in-page tabs", () => {
    const html = renderToStaticMarkup(createElement(PropertyFilesPage, props));
    expect(html).toContain('role="region" aria-label="فایل‌های من"');
    expect(html).not.toContain('role="tablist"');
    expect(html).not.toContain('aria-label="اکسپلور فایل‌ها"');
  });

  it("shows the matching assistant trigger only on the explore route", () => {
    const mineHtml = renderToStaticMarkup(createElement(PropertyFilesPage, props));
    expect(mineHtml).not.toContain("دستیار تطبیقی");
    const exploreHtml = renderToStaticMarkup(
      createElement(PropertyFilesPage, { ...props, initialTab: "explore" })
    );
    expect(exploreHtml).toContain("دستیار تطبیقی");
    expect(exploreHtml).not.toContain('role="dialog"');
  });

  it("renders explore independently when its shareable route is selected", () => {
    const route = parseAppLocation(buildAppPath("property-files-explore"), "", "consultant-dashboard");
    const html = renderToStaticMarkup(createElement(PropertyFilesPage, {
      ...props,
      initialTab: route.page === "property-files-explore" ? "explore" : "mine",
    }));
    expect(html).toContain('role="region" aria-label="اکسپلور فایل‌ها"');
    expect(html).not.toContain('role="region" aria-label="فایل‌های من"');
    expect(html).not.toContain('role="tablist"');
    expect(html).not.toContain("نمایش فایل‌های فروخته‌شده");
  });
});
