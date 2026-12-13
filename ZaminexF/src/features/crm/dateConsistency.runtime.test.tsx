import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {cleanup, fireEvent, screen, waitFor} from '@testing-library/react';
import { Viewings } from "./pages/ViewingsPage";
import { PermissionProvider } from "../../shared/lib/permissions";
import { CreateFollowUp } from "../followups/components/CreateFollowUp";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

it("shows the selected calendar day in 1405 rather than converting it twice", async () => {
  vi.setSystemTime(new Date("2026-10-31T22:00:00Z"));
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify([]), { headers: { "Content-Type": "application/json" } })));
  render(<PermissionProvider permissions={["viewing.view"]}><Viewings csrfToken="test" /></PermissionProvider>);
  expect(await screen.findByText("بازدیدهای ۱۰ آبان ۱۴۰۵")).toBeTruthy();
});

it("does not submit a follow-up with missing time", async () => {
  const onSubmit = vi.fn();
  render(<CreateFollowUp navigate={() => {}} role="consultant" currentUserId="1" userName="آزمایشی" consultants={[]} properties={[]} isSubmitting={false} submitError={null} onSubmit={onSubmit} />);
  fireEvent.change(screen.getByPlaceholderText("مثال: تماس پیگیری پس از بازدید ملک"), {target: {value: "آزمایشی"}});
  fireEvent.change(screen.getByPlaceholderText("مثال: علیرضا محمدی"), {target: {value: "آزمایشی"}});
  fireEvent.click(screen.getByText("انتخاب تاریخ"));
  fireEvent.click(screen.getByText("امروز"));
  fireEvent.click(screen.getByText("ذخیره پیگیری"));
  expect(onSubmit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'انتخاب زمان (به وقت تهران)'}));
  const timeInput = screen.getByRole('spinbutton',{name:'زمان (به وقت تهران) — ساعت'});
  fireEvent.change(timeInput, { target: { value: "09" } });
  fireEvent.click(screen.getByRole("button",{name:"تأیید ساعت"}));
  fireEvent.click(screen.getByText("ذخیره پیگیری"));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onSubmit.mock.calls[0][0].date).toMatch(/T05:30:00.000Z$/);
});
