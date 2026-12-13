// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { CompanyName } from "./CompanyName";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("reads saved settings again on the next page", async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ companyName: "شرکت آزمایشی اول" })))
    .mockResolvedValueOnce(new Response(JSON.stringify({ companyName: "شرکت آزمایشی دوم" })));
  vi.stubGlobal("fetch", fetch);
  const first = render(<CompanyName />);
  expect(await screen.findByText("شرکت آزمایشی اول")).toBeTruthy();
  expect(fetch.mock.calls[0][0]).toBe("/common/api/company-settings/");
  first.unmount();
  render(<CompanyName />);
  expect(await screen.findByText("شرکت آزمایشی دوم")).toBeTruthy();
});
it.each([403, 200])("does not invent a name for missing settings (%s)", async status => {
  const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ companyName: "" }), { status }));
  vi.stubGlobal("fetch", fetch);
  const { container } = render(<CompanyName />);
  await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
  expect(container.textContent).toBe("");
});
