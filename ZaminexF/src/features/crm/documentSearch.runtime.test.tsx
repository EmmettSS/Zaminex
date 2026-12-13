import React from "react";
import { JSDOM } from "jsdom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pageIsAllowed } from "../../shared/lib/permissions";
import { getNavigationGroups } from "../../shared/lib/navigation";
import { buildAppPath, parseAppLocation } from "../../shared/lib/appRouting";

const dom = new JSDOM("<html><body></body></html>", { url: "https://crm.test/app/documents/search/" });
Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true });
Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, HTMLInputElement: dom.window.HTMLInputElement, MutationObserver: dom.window.MutationObserver });
const { act, cleanup, fireEvent, render, waitFor } = await import("@testing-library/react");
const { default: DocumentSearchPage } = await import("./pages/DocumentSearchPage");
vi.mock("../../shared/components/CompanyName", () => ({ CompanyName: () => "زمینکس" }));
const result = { number: "ZF-1111", previous_number: "ZF_4242", type_label: "درخواست متقاضی", entity_type: "crm.inquiry", title: "متقاضی آزمایشی", target_page: "crm-inquiry-register", target_id: 72, available: true };
const response = (results = [result]) => new Response(JSON.stringify({ query: "ZF-1111", results }), { headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  window.history.replaceState({}, "", "/app/documents/search/");
  vi.stubGlobal("fetch", vi.fn(async () => response()));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const props = { role: "admin" as const, csrfToken: "csrf", navigate: vi.fn() };

describe("manager document lookup", () => {
  it("is a direct route and a destination for all staff roles", () => {
    expect(buildAppPath("document-search")).toBe("/app/documents/search/");
    expect(parseAppLocation("/app/documents/search/", "", "admin-dashboard").page).toBe("document-search");
    for (const role of ["consultant", "range_manager", "finance"] as const) {
      expect(pageIsAllowed("document-search", role, null)).toBe(true);
      expect(getNavigationGroups(role).flatMap(g => g.items).some(i => i.page === "document-search")).toBe(true);
    }
    expect(getNavigationGroups("admin").flatMap(g => g.items).some(i => i.page === "document-search")).toBe(true);
  });

  it("shows the type and navigates to the actual record", async () => {
    const navigate = vi.fn();
    const view = render(<DocumentSearchPage {...props} navigate={navigate} />);
    fireEvent.change(view.getByLabelText("شماره سند یا پرونده"), { target: { value: "ZF_4242" } });
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(view.getByRole("button", { name: "جستجو" }));
    const link = await view.findByRole("link", { name: "باز کردن درخواست متقاضی ZF-1111" });
    expect(view.getByText("متقاضی آزمایشی")).toBeTruthy();
    expect(link.getAttribute("href")).toBe("/app/inquiry-register/?id=72");
    expect(window.location.search).toBe("?q=ZF_4242");
    fireEvent.click(link);
    expect(navigate).toHaveBeenCalledWith("crm-inquiry-register", 72);
  });

  it("clears, aborts pending work and ignores an older response", async () => {
    let resolve!: (response: Response) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(done => { resolve = done; })));
    const view = render(<DocumentSearchPage {...props} />);
    const input = view.getByLabelText("شماره سند یا پرونده");
    fireEvent.change(input, { target: { value: "1111" } });
    fireEvent.click(view.getByRole("button", { name: "جستجو" }));
    const signal = vi.mocked(fetch).mock.calls[0][1]?.signal;
    fireEvent.click(view.getByRole("button", { name: "پاک کردن شماره" }));
    expect(signal?.aborted).toBe(true);
    expect((input as HTMLInputElement).value).toBe("");
    expect(document.activeElement).toBe(input);
    await act(async () => resolve(response()));
    expect(view.queryByText("متقاضی آزمایشی")).toBeNull();
    expect(window.location.search).toBe("");
  });

  it("has distinct not-found, error and deleted states", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response([])));
    const view = render(<DocumentSearchPage {...props} />);
    const input = view.getByLabelText("شماره سند یا پرونده");
    fireEvent.change(input, { target: { value: "9000" } });
    fireEvent.click(view.getByRole("button", { name: "جستجو" }));
    await view.findByText("سند یا پرونده‌ای با این شماره پیدا نشد.");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ detail: "دسترسی مجاز نیست." }), { status: 403, headers: { "Content-Type": "application/json" } })));
    fireEvent.click(view.getByRole("button", { name: "جستجو" }));
    await view.findByRole("alert");
    expect(view.getByRole("alert").textContent).toContain("دسترسی مجاز نیست.");
    vi.stubGlobal("fetch", vi.fn(async () => response([{ ...result, available: false, target_page: null } as unknown as typeof result])));
    fireEvent.click(view.getByRole("button", { name: "جستجو" }));
    await view.findByText("این رکورد حذف شده و قابل باز کردن نیست.");
    expect(view.queryByRole("link")).toBeNull();
  });

  it("shows a Persian recovery message on network failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    const view = render(<DocumentSearchPage {...props} />);
    fireEvent.change(view.getByLabelText("شماره سند یا پرونده"), { target: { value: "1111" } });
    fireEvent.click(view.getByRole("button", { name: "جستجو" }));
    await view.findByText("ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.");
  });

  it("restores the committed query when reopening its URL", async () => {
    window.history.replaceState({}, "", "/app/documents/search/?q=ZF-1111");
    const view = render(<DocumentSearchPage {...props} />);
    expect((view.getByLabelText("شماره سند یا پرونده") as HTMLInputElement).value).toBe("ZF-1111");
    await view.findByText("متقاضی آزمایشی");
    expect(vi.mocked(fetch).mock.calls[0][0]).toBe("/common/api/document-search/?q=ZF-1111");
  });

  it("allows consultants and waits while an IME submission is composing", async () => {
    const view = render(<DocumentSearchPage {...props} role="consultant" />);
    expect(fetch).not.toHaveBeenCalled();
    expect(view.getByLabelText("شماره سند یا پرونده")).toBeTruthy();
    view.rerender(<DocumentSearchPage {...props} />);
    const input = view.getByLabelText("شماره سند یا پرونده");
    fireEvent.change(input, { target: { value: "1111" } });
    fireEvent.compositionStart(input);
    fireEvent.submit(input.closest("form")!);
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.compositionEnd(input);
    fireEvent.submit(input.closest("form")!);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  });
});
