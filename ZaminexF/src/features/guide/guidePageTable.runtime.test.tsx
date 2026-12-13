// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import GuidePage from "./GuidePage";
import { PermissionProvider, ALL_PERMISSION_CODES } from "../../shared/lib/permissions";
import type { Role } from "../../shared/lib/types";
import { GUIDE_PAGES } from "./guideContent";

function renderGuide(role: "admin" | "consultant") {
  window.history.replaceState({}, "", "/app/guide/?tab=pages");
  const navigate = vi.fn();
  render(<GuidePage role={role} navigate={navigate} />);
  return { navigate };
}

function nameCells(): HTMLTableCellElement[] {
  const table = screen.getByRole("table", { name: "راهنمای صفحه‌به‌صفحه" });
  return Array.from(table.querySelectorAll("tbody tr")).map((row) => row.children[0] as HTMLTableCellElement);
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("guide page table", () => {
  it("starts from the exact five columns of the page-by-page guide", () => {
    const table = (renderGuide("admin"), screen.getByRole("table", { name: "راهنمای صفحه‌به‌صفحه" }));
    const headers = Array.from(table.querySelectorAll("thead th")).map((th) => th.textContent);
    expect(headers).toEqual(["صفحه", "مالک", "جریان", "معیار پذیرش", "مسیر کد"]);
    expect(table.querySelectorAll("tbody tr")).toHaveLength(GUIDE_PAGES.length);
    for (const row of Array.from(table.querySelectorAll("tbody tr"))) {
      expect(row.children).toHaveLength(5);
    }
  });

  it("anchors every page name to the right edge of the column", () => {
    renderGuide("admin");
    const cells = nameCells();
    expect(cells).toHaveLength(GUIDE_PAGES.length);
    for (const cell of cells) {
      const classes = cell.className.split(/\s+/);
      // The cell declares the alignment itself instead of relying on an inherited default…
      expect(classes).toContain("text-right");
      expect(classes).not.toContain("text-center");
      expect(classes).not.toContain("text-left");
      // …and the name keeps one line, so no row can break into a second, shifted line.
      expect(classes).toContain("whitespace-nowrap");
    }
    // Every name cell carries the very same alignment, so the column has one shared text edge.
    const shapes = new Set(cells.map((cell) => cell.className.split(/\s+/).sort().join(" ")));
    expect(shapes.size).toBe(1);
  });

  it("right-aligns the name link itself, so the user-agent centring never applies", () => {
    const { navigate } = renderGuide("admin");
    const cells = nameCells();
    cells.forEach((cell, index) => {
      const button = within(cell).getByRole("button");
      expect(button.textContent).toBe(GUIDE_PAGES[index].label);
      const classes = button.className.split(/\s+/);
      expect(classes).toContain("text-right");
      expect(classes).not.toContain("text-center");
      expect(classes).not.toContain("block");
    });

    fireEvent.click(within(cells[0]).getByRole("button"));
    expect(navigate).toHaveBeenCalledWith(GUIDE_PAGES[0].page);
  });

  it("keeps the column header on the same right edge as its cells", () => {
    renderGuide("admin");
    const table = screen.getByRole("table", { name: "راهنمای صفحه‌به‌صفحه" });
    const header = table.querySelector("thead th") as HTMLTableCellElement;
    expect(header.className.split(/\s+/)).toContain("text-right");
    expect(header.className.split(/\s+/)).toContain("whitespace-nowrap");
  });

  it("gives consultants a usage guide without technical structure", () => {
    renderGuide("consultant");
    expect(screen.getByRole("heading", { name: /راهنمای استفاده/ })).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByText("مسیر کد")).toBeNull();
    expect(screen.getByRole("button", { name: "تغییر رمز خودم" })).toBeTruthy();
  });

  it("hides intake without its grant and uses personal destinations", () => {
    const navigate = vi.fn();
    render(<PermissionProvider role="consultant" permissions={["property.view","followup.view","followup.manage"]}><GuidePage role="consultant" navigate={navigate} /></PermissionProvider>);
    expect(screen.queryByRole("button", { name: "کارتابل پذیرش" })).toBeNull();
    expect(screen.queryByRole("button", { name: "نمای مراحل کار" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "املاک من" }));
    expect(navigate).toHaveBeenLastCalledWith("my-properties");
    fireEvent.click(screen.getByRole("button", { name: "پیگیری‌های من" }));
    expect(navigate).toHaveBeenLastCalledWith("my-followups");
  });

  it.each<Role>(["general_manager", "internal_manager", "range_manager"])("keeps permitted intake for %s and responds to revocation", role => {
    const view = render(<PermissionProvider role={role} permissions={["case.view"]}><GuidePage role={role} navigate={vi.fn()} /></PermissionProvider>);
    expect(screen.getByRole("button", { name: "کارتابل پذیرش" })).toBeTruthy();
    view.rerender(<PermissionProvider role={role} permissions={[]}><GuidePage role={role} navigate={vi.fn()} /></PermissionProvider>);
    expect(screen.queryByRole("button", { name: "کارتابل پذیرش" })).toBeNull();
  });

  it("limits finance guidance to its actual destinations", () => {
    render(<PermissionProvider role="finance" permissions={["finance.view","contract.view"]}><GuidePage role="finance" navigate={vi.fn()} /></PermissionProvider>);
    expect(screen.queryByRole("button", { name: "کارتابل پذیرش" })).toBeNull();
    expect(screen.queryByRole("button", { name: "املاک" })).toBeNull();
    expect(screen.getByRole("button", { name: "کمیسیون و وجوه" })).toBeTruthy();
  });

  it("keeps the hidden caption inside its own scroll panel", () => {
    // The caption is a `.sr-only` box, i.e. absolutely positioned. The panel must therefore be its
    // containing block: on a static panel the caption escaped the panel and the shell's scroll
    // container, grew the document and added a second scrollbar under the app on short viewports.
    renderGuide("admin");
    const table = screen.getByRole("table", { name: "راهنمای صفحه‌به‌صفحه" });
    const panel = table.parentElement as HTMLElement;
    const classes = panel.className.split(/\s+/);
    expect(classes).toContain("overflow-x-auto");
    expect(classes).toContain("relative");
    const caption = table.querySelector(".sr-only");
    expect(caption).not.toBeNull();
    expect(caption?.parentElement).toBe(table);
  });

  it("closes the tab list with the page-by-page tab selected from the address", () => {
    renderGuide("admin");
    expect(screen.getByRole("tab", { name: "راهنمای صفحه‌به‌صفحه" }).getAttribute("aria-selected")).toBe("true");
    expect(window.location.search).toContain("tab=pages");
  });
});
