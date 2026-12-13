// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PropertyTypesPage } from "./PropertyTypesPage";
const { apiFetch } = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock("../../../shared/lib/apiClient", () => ({ apiFetch, readJson: (r: Response) => r.json(), apiErrorMessage: (_d: unknown, fallback: string) => fallback }));
HTMLElement.prototype.scrollIntoView = vi.fn();
const usage = { id: 1, displayName: "مسکونی", isActive: true, propertyTypeCount: 1 };
afterEach(() => { cleanup(); vi.resetAllMocks(); });
it("loads existing data and creates a type linked to the selected usage", async () => {
  apiFetch.mockImplementation(async (url: string, options: RequestInit) => {
    if (options?.method === "POST") return Response.json({ id: 3 });
    return Response.json(url.includes("property-usages") ? [usage] : [{ id: 2, displayName: "آپارتمان", propertyUsageName: "مسکونی", isActive: true }]);
  });
  render(<PropertyTypesPage csrfToken="test" />);
  await screen.findByText("مسکونی");
  fireEvent.click(screen.getByRole("tab", { name: "انواع ملک" }));
  await screen.findByText("آپارتمان");
  fireEvent.change(screen.getByLabelText("نام نوع ملک"), { target: { value: "ویلا" } });
  expect((screen.getByRole("button", { name: "افزودن" }) as HTMLButtonElement).disabled).toBe(true);
  // The shared custom select exposes its choices as a listbox.
  fireEvent.click(screen.getByRole("combobox"));
  fireEvent.click(await screen.findByRole("option", { name: "مسکونی" }));
  fireEvent.click(screen.getByRole("button", { name: "افزودن" }));
  await waitFor(() => expect(apiFetch.mock.calls.some(([url, options]) => url === "/basics/api/property-types/" && options.method === "POST" && JSON.parse(options.body).propertyUsage === 1 && JSON.parse(options.body).displayName === "ویلا")).toBe(true));
});
it("shows a failed load and allows retry without pretending the list is empty", async () => {
  apiFetch.mockRejectedValueOnce(new Error("خطای دریافت")).mockResolvedValue(Response.json([]));
  render(<PropertyTypesPage csrfToken="test" />);
  expect(await screen.findByRole("alert")).toBeTruthy();
  apiFetch.mockImplementation(async () => Response.json([usage]));
  fireEvent.click(screen.getByRole("button", { name: "تلاش دوباره" }));
  expect(await screen.findByText("مسکونی")).toBeTruthy();
});
it("sends the chosen row status and preserves server deletion protection", async () => {
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
  apiFetch.mockImplementation(async (_url: string, options: RequestInit) => {
    if (options?.method === "DELETE") return Response.json({ detail: "در حال استفاده" }, { status: 400 });
    return Response.json([usage]);
  });
  render(<PropertyTypesPage csrfToken="test" />);
  fireEvent.click(await screen.findByRole("button", { name: "غیرفعال کردن مسکونی" }));
  await waitFor(() => expect(apiFetch.mock.calls.some(([url, o]) => url === "/basics/api/property-usages/1/" && o.method === "PATCH" && JSON.parse(o.body).isActive === false)).toBe(true));
  await waitFor(() => expect((screen.getByRole("button", { name: "حذف مسکونی" }) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByRole("button", { name: "حذف مسکونی" }));
  await waitFor(() => expect(apiFetch.mock.calls.some(([url, o]) => url === "/basics/api/property-usages/1/" && o.method === "DELETE")).toBe(true));
  expect(screen.getByText("مسکونی")).toBeTruthy();
  confirm.mockRestore();
});
