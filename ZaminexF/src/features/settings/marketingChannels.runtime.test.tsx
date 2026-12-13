import {ALL_PERMISSION_CODES} from "../../shared/lib/permissions";
// @vitest-environment jsdom
import React from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within } from "@testing-library/react";
const mocks = vi.hoisted(() => ({ fetch: vi.fn(), toast: vi.fn() }));
vi.mock("../../shared/lib/apiClient", () => ({ apiFetch: mocks.fetch, readJson: async (r: any) => r.json(), apiErrorMessage: (d: any, fallback: string) => d.detail || fallback }));
vi.mock("../../shared/lib/utils", () => ({ toast: mocks.toast, cx: (...v: any[]) => v.filter(Boolean).join(" ") }));
import { MarketingChannelsPage } from "./pages/MarketingChannelsPage";
import { refreshMarketingChannels, channelOptions } from "../../shared/lib/marketingChannels";
import { marketingChannelLabel } from "../../shared/lib/marketingChannelLabels";
import { buildAppPath, parseAppLocation } from "../../shared/lib/appRouting";
import { PermissionProvider, pageIsAllowed } from "../../shared/lib/permissions";
const rows = [
 {id: 1, code: "CH_P", label: "شیپور", kind: "publish", is_active: true, retired: false},
 {id: 2, code: "CH_I", label: "ورودی آزمایشی", kind: "incoming", is_active: true, retired: false},
 {id: 3, code: "OLD", label: "کانال قدیمی", kind: "publish", is_active: false, retired: true},
] as const;
const response = (data: any, ok = true) => ({ok, json: async () => data});
beforeEach(async () => {
 cleanup(); mocks.fetch.mockReset(); mocks.toast.mockReset();
 mocks.fetch.mockResolvedValue(response(rows));
 await refreshMarketingChannels();
});
it("separates incoming and publication and hides retired rows", () => {
 render(<PermissionProvider role="admin" permissions={ALL_PERMISSION_CODES}><MarketingChannelsPage csrfToken="" /></PermissionProvider>);
 expect(screen.queryByText("شیپور")).toBeNull();
 fireEvent.click(screen.getByRole("tab", {name:"کانال‌های انتشار"}));
 expect(screen.getByText("شیپور")).toBeTruthy();
 fireEvent.click(screen.getByRole("tab", {name:"منابع ورودی"}));
 expect(screen.getByText("ورودی آزمایشی")).toBeTruthy();
 expect(screen.queryByText("کانال قدیمی")).toBeNull();
 expect(marketingChannelLabel("OLD")).toBe("کانال قدیمی");
});
it("creates a channel with the correct kind and refreshes choices", async () => {
 mocks.fetch.mockImplementation(async (_url: string, options: any) => response(options?.method === "POST" ? {id: 4} : rows));
 render(<PermissionProvider role="admin" permissions={ALL_PERMISSION_CODES}><MarketingChannelsPage csrfToken="" /></PermissionProvider>);
 fireEvent.click(screen.getByRole("button", {name:"افزودن منبع ورودی"}));
 fireEvent.change(screen.getByLabelText("نام منبع ورودی"), {target:{value:" منبع تازه "}});
 fireEvent.click(screen.getByRole("button", {name:"افزودن"}));
 await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith("کانال اضافه شد.", "success"));
 const call = mocks.fetch.mock.calls.find(call => call[1]?.method === "POST")!;
 expect(JSON.parse(call[1].body)).toEqual({kind:"incoming", label:"منبع تازه"});
});
it("requires confirmation before deleting", async () => {
 mocks.fetch.mockImplementation(async (_url: string, options: any) => response(options?.method === "DELETE" ? null : rows));
 render(<PermissionProvider role="admin" permissions={ALL_PERMISSION_CODES}><MarketingChannelsPage csrfToken="" /></PermissionProvider>);
 fireEvent.click(screen.getByRole("tab", {name:"کانال‌های انتشار"}));
 fireEvent.click(screen.getByRole("button", {name:"حذف"}));
 expect(mocks.fetch.mock.calls.some(call => call[1]?.method === "DELETE")).toBe(false);
 fireEvent.click(screen.getByRole("button", {name:"تأیید حذف"}));
 await waitFor(() => expect(mocks.fetch.mock.calls.some(call => call[0].endsWith("/1/") && call[1]?.method === "DELETE")).toBe(true));
});
it("reports write failures", async () => {
 mocks.fetch.mockResolvedValue(response({detail:"ذخیره نشد"}, false));
 render(<PermissionProvider role="admin" permissions={ALL_PERMISSION_CODES}><MarketingChannelsPage csrfToken="" /></PermissionProvider>);
 fireEvent.click(screen.getByRole("tab", {name:"کانال‌های انتشار"}));
 fireEvent.click(screen.getByRole("button", {name:"افزودن کانال انتشار"}));
 fireEvent.change(screen.getByLabelText("نام کانال انتشار"), {target:{value:"آزمایشی"}});
 fireEvent.click(screen.getByRole("button", {name:"افزودن"}));
 await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith("ذخیره نشد", "error"));
});
it("keeps an old selected choice while excluding it from new choices", () => {
 expect(channelOptions([...rows], "publish").map(row=>row.code)).toEqual(["CH_P"]);
 expect(channelOptions([...rows], "publish", "OLD").map(row=>row.code)).toEqual(["CH_P", "OLD"]);
});
it("routes the page and requires base-data permission", () => {
 expect(buildAppPath("manage-channels")).toBe("/app/base-data/channels/");
 expect(parseAppLocation("/app/base-data/channels/", "", "admin-dashboard").page).toBe("manage-channels");
 expect(pageIsAllowed("manage-channels", "consultant", [])).toBe(false);
});

it("edits only the selected name and preserves identifiers", async () => {
 mocks.fetch.mockImplementation(async (_url: string, options: any) => response(options?.method === "PATCH" ? {...rows[1], label:"نام تازه"} : rows.map(row=>row.id===2 ? {...row,label:"نام تازه"} : row)));
 render(<PermissionProvider role="admin" permissions={ALL_PERMISSION_CODES}><MarketingChannelsPage csrfToken="" /></PermissionProvider>);
 fireEvent.click(screen.getByRole("button", {name:"ویرایش"}));
 const dialog = screen.getByRole("dialog", {name:"ویرایش منبع ورودی"});
 expect((within(dialog).getByLabelText("نام منبع ورودی") as HTMLInputElement).value).toBe("ورودی آزمایشی");
 fireEvent.change(within(dialog).getByLabelText("نام منبع ورودی"), {target:{value:" نام تازه "}});
 fireEvent.click(within(dialog).getByRole("button", {name:"ذخیره تغییرات"}));
 await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
 const call=mocks.fetch.mock.calls.find(call=>call[1]?.method==="PATCH")!;
 expect(call[0]).toBe("/basics/api/marketing-channels/2/");
 expect(JSON.parse(call[1].body)).toEqual({label:"نام تازه"});
 expect(screen.getByText("نام تازه")).toBeTruthy();
});
it("keeps a failed edit open with the entered value and an inline error", async () => {
 mocks.fetch.mockResolvedValue(response({detail:"نام تکراری است"}, false));
 render(<PermissionProvider role="admin" permissions={ALL_PERMISSION_CODES}><MarketingChannelsPage csrfToken="" /></PermissionProvider>);
 fireEvent.click(screen.getByRole("button", {name:"ویرایش"}));
 fireEvent.change(screen.getByLabelText("نام منبع ورودی"), {target:{value:"نام تکراری"}});
 fireEvent.click(screen.getByRole("button", {name:"ذخیره تغییرات"}));
 await waitFor(()=>expect(within(screen.getByRole("dialog")).getByRole("alert").textContent).toContain("نام تکراری است"));
 expect((screen.getByLabelText("نام منبع ورودی") as HTMLInputElement).value).toBe("نام تکراری");
});
it("changes tabs with the keyboard and cancels without a write", () => {
 render(<PermissionProvider role="admin" permissions={ALL_PERMISSION_CODES}><MarketingChannelsPage csrfToken="" /></PermissionProvider>);
 fireEvent.keyDown(screen.getByRole("tab", {name:"منابع ورودی"}), {key:"ArrowLeft"});
 expect(screen.getByRole("tab", {name:"کانال‌های انتشار"}).getAttribute("aria-selected")).toBe("true");
 fireEvent.click(screen.getByRole("button", {name:"افزودن کانال انتشار"}));
 fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", {name:"انصراف"}));
 expect(screen.queryByRole("dialog")).toBeNull();
 expect(mocks.fetch.mock.calls.some(call=>call[1]?.method)).toBe(false);
});

it("blocks duplicate writes and closing while a save is pending", async () => {
 let finish!: (value: unknown) => void;
 mocks.fetch.mockImplementation(async (_url: string, options: any) => options?.method === "POST" ? new Promise(resolve=>{finish=resolve;}) : response(rows));
 render(<PermissionProvider role="admin" permissions={ALL_PERMISSION_CODES}><MarketingChannelsPage csrfToken="" /></PermissionProvider>);
 fireEvent.click(screen.getByRole("button", {name:"افزودن منبع ورودی"}));
 fireEvent.change(screen.getByLabelText("نام منبع ورودی"), {target:{value:"آزمایشی"}});
 fireEvent.click(screen.getByRole("button", {name:"افزودن"}));
 fireEvent.submit(screen.getByLabelText("نام منبع ورودی").closest("form")!);
 fireEvent.keyDown(screen.getByRole("dialog"), {key:"Escape"});
 expect(screen.getByRole("dialog")).toBeTruthy();
 expect(mocks.fetch.mock.calls.filter(call=>call[1]?.method==="POST")).toHaveLength(1);
 finish(response({id:4}));
 await waitFor(()=>expect(screen.queryByRole("dialog")).toBeNull());
});
