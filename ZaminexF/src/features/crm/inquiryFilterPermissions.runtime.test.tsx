import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {cleanup, fireEvent, screen, waitFor} from '@testing-library/react';
import { Inquiries } from "./pages/InquiriesPage";
import { PermissionProvider } from "../../shared/lib/permissions";

const originalFetch = globalThis.fetch;
let options: Record<string, unknown>;
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  window.history.replaceState({}, "", "/app/crm/inquiries/");
  options = {can_filter_assignee: false, scopes: [{id:1,name:"رنج آزمایشی"}], memberships: []};
  globalThis.fetch = vi.fn(async (input) => new Response(JSON.stringify(
    String(input).includes("/filter-options/") ? options : []
  ), {status:200,headers:{"Content-Type":"application/json"}})) as typeof fetch;
});
afterEach(() => { cleanup(); globalThis.fetch = originalFetch; vi.restoreAllMocks(); });
function page(role: "consultant" | "internal_manager" | "range_manager", permissions: string[]) {
  return <PermissionProvider role={role} permissions={permissions}><Inquiries csrfToken="test" navigate={()=>undefined} role={role} currentUserId="7"/></PermissionProvider>;
}
it.each(["consultant", "internal_manager", "range_manager"] as const)("does not grant staff filters from the %s title", async role => {
  options = {can_filter_assignee:true,scopes:[{id:1,name:"آزمایشی"}],memberships:[{id:1,user:7,sales_range:1,full_name:"اول"},{id:2,user:8,sales_range:1,full_name:"دوم"}]};
  render(page(role,["inquiry.view"]));
  await waitFor(()=>expect(globalThis.fetch).toHaveBeenCalled());
  expect(screen.queryByRole("combobox",{name:"مسئول"})).toBeNull();
  expect(screen.queryByRole("combobox",{name:"رنج"})).toBeNull();
  expect((globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.some(([url])=>String(url).includes("scope-memberships"))).toBe(false);
});
it("shows only server-authorized staff and several ranges with both permissions", async()=>{
  options={can_filter_assignee:true,scopes:[{id:1,name:"رنج اول"},{id:2,name:"رنج دوم"}],memberships:[{id:1,user:7,sales_range:1,full_name:"اول"},{id:2,user:7,sales_range:2,full_name:"اول"},{id:3,user:8,sales_range:2,full_name:"دوم"}]};
  render(page("internal_manager",["inquiry.view","scope.view"]));
  await screen.findByRole("combobox",{name:"مسئول"});
  expect(screen.getByRole("combobox",{name:"رنج"})).toBeTruthy();
  fireEvent.keyDown(screen.getByRole("combobox",{name:"مسئول"}), {key:"Enter"});
  expect(await screen.findAllByRole("option",{name:"اول"})).toHaveLength(1);
});
it("requires server authorization even when the view permissions exist", async()=>{
  render(page("consultant",["inquiry.view","scope.view"]));
  await waitFor(()=>expect(globalThis.fetch).toHaveBeenCalled());
  expect(screen.queryByRole("combobox",{name:"مسئول"})).toBeNull();
  expect(screen.queryByRole("combobox",{name:"رنج"})).toBeNull();
});
it("removes the staff filter immediately when the permission is revoked", async()=>{
  options={can_filter_assignee:true,scopes:[{id:1,name:"آزمایشی"},{id:2,name:"رنج دوم"}],memberships:[{id:1,user:7,sales_range:1,full_name:"اول"},{id:2,user:8,sales_range:1,full_name:"دوم"}]};
  const view=render(page("internal_manager",["inquiry.view","scope.view"]));
  await screen.findByRole("combobox",{name:"مسئول"});
  options={can_filter_assignee:false,scopes:[{id:1,name:"آزمایشی"}],memberships:[]};
  view.rerender(page("internal_manager",["inquiry.view"]));
  expect(screen.queryByRole("combobox",{name:"مسئول"})).toBeNull();
  expect(screen.queryByRole("combobox",{name:"رنج"})).toBeNull();
});
