// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NotifDrawer } from "./NotifDrawer";
import { TaskRelatedLink } from "./TaskRelatedLink";
import { useLinkedRecord } from "../lib/useLinkedRecord";
import { NotificationsRecordsPage } from "../../features/activity/pages/NotificationsRecordsPage";

const notification = { id: 8, type: "property_pending_review", title: "پرونده آزمایشی نیاز به تأیید دارد", metadata: { subject_type: "PROPERTY_CASE", subject_id: 14, propertyId: 99 }, isRead: false, createdAt: "2026-11-02T00:00:00Z" };
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("drawer opens the case and marks the notification read", async () => {
  window.history.replaceState({}, "", "/app/my-tasks/");
  const fetcher = vi.fn(async () => json({})); vi.stubGlobal("fetch", fetcher);
  const close = vi.fn(); const property = vi.fn();
  render(<NotifDrawer open onClose={close} notifications={[notification]} onOpenProperty={property} />);
  fireEvent.click(screen.getByRole("button", {name: `مشاهده: ${notification.title}`}));
  expect(window.location.pathname).toBe("/app/crm/property-cases/14/");
  expect(property).not.toHaveBeenCalled(); expect(close).toHaveBeenCalledOnce();
  expect(fetcher.mock.calls[0][0]).toBe("/common/api/notifications/8/read/");
});

it("notification archive opens the same case as the drawer", async () => {
  window.history.replaceState({}, "", "/app/activity/");
  vi.stubGlobal("fetch", vi.fn(async (url: string) => json(url.includes("activity-log") ? { results: [] } : { notifications: [notification], unreadCount: 1 })));
  render(<NotificationsRecordsPage csrfToken="" />);
  const button = await screen.findByRole("button", { name: /مشاهده/ });
  fireEvent.click(button);
  expect(window.location.pathname).toBe("/app/crm/property-cases/14/");
});

it("task case link navigates directly without opening the surrounding task card", () => {
  window.history.replaceState({}, "", "/app/my-tasks/");
  const parent = vi.fn();
  render(<div onClick={parent}><TaskRelatedLink task={{ propertyCaseId: 14, propertyId: 99 }} /></div>);
  const link = screen.getByRole("link", { name: "مشاهده پرونده" });
  expect(link.getAttribute("href")).toBe("/app/crm/property-cases/14/");
  fireEvent.click(link);
  expect(window.location.pathname).toBe("/app/crm/property-cases/14/");
  expect(parent).not.toHaveBeenCalled();
});

function LinkedRecord() {
  const linked = useLinkedRecord("/tasks/api/tasks/", "task");
  return <div>{linked.error ? <p role="alert">{linked.error}</p> : <p>{linked.record?.title}</p>}<button onClick={linked.close}>بستن</button></div>;
}

describe("exact linked records", () => {
  it("loads a task by ID independent of list filters and supports close", async () => {
    window.history.replaceState({}, "", "/app/my-tasks/?task=88&status=COMPLETED");
    const fetcher = vi.fn(async () => json({ id: 88, title: "وظیفه آزمایشی" })); vi.stubGlobal("fetch", fetcher);
    render(<LinkedRecord />);
    await screen.findByText("وظیفه آزمایشی");
    expect(fetcher.mock.calls[0][0]).toBe("/tasks/api/tasks/88/");
    fireEvent.click(screen.getByRole("button", { name: "بستن" }));
    expect(window.location.search).toBe("?status=COMPLETED");
    await waitFor(() => expect(screen.queryByText("وظیفه آزمایشی")).toBeNull());
  });
  it("shows denied access without substituting another task", async () => {
    window.history.replaceState({}, "", "/app/my-tasks/?task=88");
    vi.stubGlobal("fetch", vi.fn(async () => json({ detail: "اجازه مشاهده ندارید" }, 403)));
    render(<LinkedRecord />);
    expect((await screen.findByRole("alert")).textContent).toContain("اجازه مشاهده ندارید");
  });
});
