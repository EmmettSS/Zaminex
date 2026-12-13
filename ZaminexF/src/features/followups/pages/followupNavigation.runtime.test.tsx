// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FollowUpsPage } from "./FollowUpsPage";
import { apiFetch } from "../../../shared/lib/apiClient";
vi.mock("../../../shared/lib/apiClient", async importOriginal => ({...await importOriginal<object>(), apiFetch: vi.fn()}));
vi.mock("../../../shared/lib/permissions", () => ({usePermissions: () => ({can: () => true})}));
const rows = [1, 2].map(id => ({id: String(id), title: `پیگیری آزمایشی ${id}`, type: "Call", contact: "آزمایشی", consultant: "کارشناس", consultantId: "7", date: "2030-01-01", status: "completed", outcome: "نتیجه واقعی", notes: "توضیحات پیگیری", is_archived: true}));
function setup() {
 const load = vi.fn(async () => rows);
 render(<FollowUpsPage page="my-followups" role="consultant" currentUserId="7" navigate={vi.fn()} onLoad={load} onEdit={vi.fn()} onDelete={vi.fn()} onArchive={vi.fn()}/>);
 return load;
}
afterEach(() => {cleanup();vi.clearAllMocks();window.history.replaceState({}, "", "/app/follow-ups/");});
it("opens the exact archived card, preserves query and filters, and returns focus to it", async () => {
 window.history.replaceState({}, "", "/app/follow-ups/?source=notification");
 vi.mocked(apiFetch).mockImplementation(async url => new Response(JSON.stringify(rows[String(url).includes("/2/") ? 1 : 0])));
 const load=setup();
 fireEvent.click(screen.getByRole("button", {name: "بایگانی‌شده"}));
 const link = await screen.findByRole("link", {name: "مشاهده جزئیات پیگیری آزمایشی 2"});
 fireEvent.click(link);
 expect(await screen.findByRole("heading", {name: "پیگیری آزمایشی 2"})).toBeTruthy();
 expect(apiFetch).toHaveBeenCalledWith("/followups/api/followups/2/", expect.anything(), expect.anything());
 expect(screen.getByRole("dialog")).toBeTruthy();
 expect(window.location.search).toContain("source=notification");
 expect(window.location.search).toContain("followup=2");
 expect(screen.queryByRole("heading", {name: "هوش پیگیری"})).toBeNull();
 fireEvent.click(screen.getByRole("button", {name: "بستن جزئیات پیگیری"}));
 expect(await screen.findByRole("heading", {name: "هوش پیگیری"})).toBeTruthy();
 expect(window.location.search).toBe("?source=notification");
 expect(screen.getByRole("button", {name: "بایگانی‌شده"}).getAttribute("aria-pressed")).toBe("true");
 await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("link", {name: "مشاهده جزئیات پیگیری آزمایشی 2"})));
 expect(load).toHaveBeenLastCalledWith(expect.objectContaining({archived:true}));
});
it("loads a notification deep link independently from list filters", async () => {
 window.history.replaceState({}, "", "/app/follow-ups/?followup=99");
 vi.mocked(apiFetch).mockImplementation(async () => new Response(JSON.stringify({...rows[0], id:"99", title:"پیگیری خارج از فهرست"})));
 setup();
 expect(await screen.findByRole("heading", {name:"پیگیری خارج از فهرست"})).toBeTruthy();
 expect(screen.queryByRole("link", {name:"مشاهده جزئیات پیگیری آزمایشی 1"})).toBeNull();
});
it("supports browser back from the detail URL", async () => {
 window.history.replaceState({}, "", "/app/follow-ups/");
 vi.mocked(apiFetch).mockImplementation(async () => new Response(JSON.stringify(rows[0])));
 setup();fireEvent.click(await screen.findByRole("link", {name:"مشاهده جزئیات پیگیری آزمایشی 1"}));
 await screen.findByRole("heading", {name:"پیگیری آزمایشی 1"});
 window.history.replaceState({}, "", "/app/follow-ups/");fireEvent.popState(window);
 expect(await screen.findByRole("heading", {name:"هوش پیگیری"})).toBeTruthy();
});

it("opens supply work titles in the property supplies tab rather than a followup dialog", async () => {
 window.history.replaceState({}, "", "/app/follow-ups/");
 const row={...rows[0],title:'تکمیل عرضه آزمایشی',propertyId:9,supplyFileId:43};
 render(<FollowUpsPage page="my-followups" role="consultant" currentUserId="7" navigate={vi.fn()} onLoad={vi.fn(async()=>[row])} onEdit={vi.fn()} onDelete={vi.fn()} onArchive={vi.fn()}/>);
 const link=await screen.findByRole('link',{name:'مشاهده جزئیات تکمیل عرضه آزمایشی'});
 expect(link.getAttribute('href')).toBe('/app/properties/9/?tab=supplies&listing=43');
 fireEvent.click(link);
 expect(window.location.pathname).toBe('/app/properties/9/');
 expect(window.location.search).toBe('?tab=supplies&listing=43');
 expect(screen.queryByRole('dialog')).toBeNull();
});
