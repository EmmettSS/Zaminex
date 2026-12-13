// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App";
import { subscribeToToasts } from "../shared/lib/utils";

vi.mock("../features/dashboard/AdminDashboard", () => ({
  AdminDashboard: ({ navigate }: any) => <><p>داشبورد آماده</p><button onClick={() => navigate("consultants")}>بازکردن کارکنان</button></>,
}));
vi.mock("../features/auth/Sidebar", () => ({
  Sidebar: ({ userImageUrl }: any) => <output data-testid="sidebar-image">{userImageUrl || "بدون عکس"}</output>,
}));
vi.mock("../features/auth/TopBar", () => ({
  TopBar: (props: any) => <output data-testid="topbar-image">{props.userImageUrl || "بدون عکس"}</output>,
}));
vi.mock("../features/consultants/pages/ConsultantsPage", () => ({
  ConsultantsPage: ({ consultants, error }: any) => <p>{error || `کارکنان ${consultants.length}`}</p>,
}));
vi.mock("../features/tasks/pages/TasksWorkspacePage", () => ({
  default: ({ board }: any) => <p>گزینه‌های مسئول {board.consultants.length}</p>,
}));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.history.replaceState({}, "", "/"); });

function setup(permissions: string[], path = "/app/admin/dashboard/", staffStatus = 200) {
  window.history.replaceState({}, "", path);
  const fetchMock = vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url === "/accounts/staff/") return new Response(JSON.stringify(staffStatus === 200 ? [{ id: 9, full_name: "کارمند آزمایشی" }] : { detail: "شما به این بخش دسترسی ندارید." }), { status: staffStatus });
    if (url === "/accounts/staff/me/") return new Response(JSON.stringify({ id: 5, user: { id: 5 }, profile_image: "/media/self-test.png" }));
    if (url.includes("/analytics/dashboard/")) return new Response(JSON.stringify({ kpis: { totalProperties: 1 } }));
    if (url.includes("/permissions/")) return new Response(JSON.stringify({ permissions }));
    return new Response(JSON.stringify({ results: [] }));
  });
  vi.stubGlobal("fetch", fetchMock);
  render(<App initialData={{ isAuthenticated: true, loginUrl: "/accounts/login/", logoutUrl: "/accounts/logout/", csrfToken: "", role: "range_manager", permissions, userName: "آزمایشی", currentConsultantId: "5", initialPage: "admin-dashboard", next: "" }} />);
  return () => fetchMock.mock.calls.filter(([url]) => url === "/accounts/staff/");
}

it.each([{ grants: [] }, { grants: ["staff.manage"] }])("does not request the staff list on the dashboard with grants $grants", async ({ grants }) => {
  const requests = setup(["analytics.view", ...grants]);
  expect(await screen.findByText("داشبورد آماده")).toBeTruthy();
  expect(requests()).toHaveLength(0);
});

it("uses the personal profile photo in both shell components without staff access", async () => {
  const requests = setup(["analytics.view"]);
  await waitFor(() => expect(screen.getByTestId("sidebar-image").textContent).toBe("/media/self-test.png"));
  expect(screen.getByTestId("topbar-image").textContent).toBe("/media/self-test.png");
  expect(requests()).toHaveLength(0);
});

it("loads staff once when navigating from dashboard to the authorized staff page", async () => {
  const requests = setup(["analytics.view", "staff.manage"]);
  fireEvent.click(await screen.findByRole("button", { name: "بازکردن کارکنان" }));
  expect(await screen.findByText("کارکنان 1")).toBeTruthy();
  expect(requests()).toHaveLength(1);
});

it("does not request staff on an unrelated profile page even with staff access", async () => {
  const requests = setup(["analytics.view", "staff.manage"], "/app/profile/security/");
  await screen.findByTestId("sidebar-image");
  await waitFor(() => expect(screen.getByTestId("sidebar-image").textContent).toBe("/media/self-test.png"));
  expect(requests()).toHaveLength(0);
});

it("keeps staff options available on the task page when staff access is granted", async () => {
  const requests = setup(["task.view", "staff.manage"], "/app/my-tasks/");
  expect(await screen.findByText("گزینه‌های مسئول 1")).toBeTruthy();
  expect(requests()).toHaveLength(1);
});

it("does not request the restricted staff list on the task page without staff access", async () => {
  const requests = setup(["task.view"], "/app/my-tasks/");
  expect(await screen.findByText("گزینه‌های مسئول 0")).toBeTruthy();
  await waitFor(() => expect(screen.getByTestId("sidebar-image").textContent).toBe("/media/self-test.png"));
  expect(requests()).toHaveLength(0);
});

it("announces a failed staff load only once with the server message", async () => {
  const notifications = vi.fn();
  const unsubscribe = subscribeToToasts(notifications);
  try {
    setup(["analytics.view", "staff.manage"], "/app/consultants/", 403);
    await screen.findByText("شما به این بخش دسترسی ندارید.");
    await waitFor(() => expect(notifications.mock.calls.filter(([item]) => item.type === "error")).toHaveLength(1));
  } finally { unsubscribe(); }
});
