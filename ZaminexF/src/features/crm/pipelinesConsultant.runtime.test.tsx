import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {cleanup, fireEvent, screen, waitFor, within} from '@testing-library/react';
import { Pipelines } from "./pages/PipelinesPage";
import { PermissionProvider } from "../../shared/lib/permissions";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function card(id: number, title: string) {
  return {
    id,
    code: `LD-${id}`,
    title,
    subtitle: "",
    stage: "in_progress",
    stage_label: "در جریان",
    owner: "کارشناس نمونه",
    due_at: null,
    stage_entered_at: null,
    days_in_stage: 2,
    stalled: false,
    record_page: "crm-inbox",
    warnings: [],
    transitions: [],
  };
}

// Managerial case flows; task execution has its own workspace.
const AVAILABLE = [
  { kind: "leads", label: "سرنخ و ارجاع" },
  { kind: "listings", label: "فایل عرضه" },
  { kind: "inquiries", label: "درخواست متقاضی" },
  { kind: "deals", label: "مذاکره" },
  { kind: "contracts", label: "قرارداد" },
];

function board(overrides: Record<string, unknown> = {}) {
  return {
    kind: "leads",
    requested_kind: "leads",
    label: "سرنخ و ارجاع",
    stages: [
      { code: "new", label: "جدید", count: 0, cards: [] },
      { code: "in_progress", label: "در جریان", count: 1, cards: [card(7, "پرونده خود من")] },
    ],
    total: 1,
    stalled: 0,
    stall_threshold_days: 7,
    available: AVAILABLE,
    filters: {},
    filter_options: { staff: [{ id: 1, name: "مسئول مجاز یک" }, { id: 2, name: "مسئول مجاز دو" }], ranges: [], deal_types: [] },
    ...overrides,
  };
}

describe("managerial operations pipeline", () => {
  const originalFetch = globalThis.fetch;
  let requested: string[];
  let payloads: Record<string, unknown>;

  beforeEach(() => {
    requested = [];
    payloads = {};
    window.history.replaceState({}, "", "/app/crm/pipelines/");
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      requested.push(url);
      if (url.includes("/crm/api/pipelines/")) {
        const kind = url.split("/crm/api/pipelines/")[1]?.split("/")[0] || "leads";
        return jsonResponse(payloads[kind] ?? board({ kind, requested_kind: kind }));
      }
      if (url.includes("/crm/api/staff/")) return jsonResponse({results: []});
      return jsonResponse({ results: [] });
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
    window.history.replaceState({}, "", "/");
  });

  function renderBoard(role: "admin" | "range_manager" | "consultant" | "finance") {
    const navigate = vi.fn();
    render(<PermissionProvider permissions={["case.view", "pipeline.view", "staff.manage"]}><Pipelines csrfToken="token" navigate={navigate} role={role}/></PermissionProvider>);
    return navigate;
  }

  it("loads a range manager board without requesting staff management data", async () => {
    render(<PermissionProvider permissions={["pipeline.view"]}><Pipelines csrfToken="token" navigate={vi.fn()} role="range_manager" /></PermissionProvider>);
    await screen.findByText("پرونده خود من");
    expect(requested.some(url => url.includes("/crm/api/staff/"))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "من", exact: true }));
    await waitFor(() => expect(requested.some(url => url.includes("mine=1"))).toBe(true));
    fireEvent.click(screen.getByRole("button", { name: "تیم", exact: true }));
    expect(screen.getByRole("button", { name: "تیم", exact: true }).getAttribute("aria-pressed")).toBe("true");
  });

  it.each(["consultant", "finance"] as const)("blocks direct component access for %s without fetching case data", role => {
    const navigate = vi.fn();
    render(<PermissionProvider permissions={[]}><Pipelines csrfToken="token" navigate={navigate} role={role}/></PermissionProvider>);
    expect(screen.getByText("مجوز مشاهده نمای مراحل کار را ندارید")).toBeTruthy();
    expect(requested.filter(url => url.startsWith("/crm/api/"))).toEqual([]);
    fireEvent.click(screen.getByRole("button", {name:"کارهای من"}));
    expect(navigate).toHaveBeenCalledWith("my-tasks");
  });

  it.each(["consultant", "finance"] as const)("loads explicitly delegated board access for %s", async role => {
    renderBoard(role);
    expect(await screen.findByText("پرونده خود من")).toBeTruthy();
    expect(requested.some(url=>url.includes("/crm/api/pipelines/"))).toBe(true);
  });

  it.each(["admin", "range_manager"] as const)("shows five server-owned case flows for %s without duplicate tasks", async role => {
    renderBoard(role);
    const tablist = await screen.findByRole("tablist", {name:"انتخاب کاریز"});
    await waitFor(() => expect(within(tablist).getAllByRole("tab")).toHaveLength(5));
    expect(within(tablist).getAllByRole("tab").map(tab => tab.textContent)).toEqual(["سرنخ و ارجاع","فایل عرضه","درخواست متقاضی","مذاکره","قرارداد"]);
    expect(screen.queryByRole("tab", {name:"وظایف"})).toBeNull();
  });

  it.each(["admin", "range_manager"] as const)("keeps owner and team controls available to %s", async role => {
    renderBoard(role);
    expect(await screen.findByRole("group", {name:"نمای کاریز"})).toBeTruthy();
    await screen.findByText("پرونده خود من");
    expect(requested.some(url => url.includes("/crm/api/staff/"))).toBe(false);
    fireEvent.click(screen.getByRole("button", {name:"فیلترها"}));
    expect(screen.getByText("مسئول")).toBeTruthy();
  });

  it("distinguishes an empty manager board from a load error", async () => {
    payloads.leads = board({stages:[{code:"new",label:"جدید",count:0,cards:[]}],total:0});
    renderBoard("range_manager");
    expect(await screen.findByText("رکوردی در این مرحله نیست")).toBeTruthy();
    expect(screen.queryByText("کاریز بارگذاری نشد")).toBeNull();
    expect(screen.getByText(/۰ رکورد/)).toBeTruthy();
  });

  it("explains the separation of managerial cases and daily tasks", async () => {
    renderBoard("admin");
    expect(await screen.findByText("پرونده خود من")).toBeTruthy();
    expect(document.body.textContent).toContain("برای انجام وظایف روزانه از کارهای من استفاده کنید");
  });
});
