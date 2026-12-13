import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {cleanup, fireEvent, screen} from '@testing-library/react';
import { DealTypes } from "./pages/DealTypesPage";
import { CaseActivityPanel } from "./components/CasePanels";
import { dealRoleNames } from "./lib/dealTypePresentation";
import { caseTimelineDetail } from "./lib/caseTimelineDetail";

vi.mock("./lib/useCrmLoad", () => ({ useLoad: (urls: string[]) => ({
  data: Object.fromEntries(urls.map(url => [url, url.includes("timeline") ? [
    {id: 1, type: "stage.changed", title: "مرحله تغییر کرد", detail: "assignment ← acceptance · یادداشت: appraisal را بررسی کردم"},
    {id: 2, type: "note", title: "یادداشت کاربر", detail: "assignment ← appraisal · متن آزاد"},
  ] : url.includes("deal-type-versions") ? [{
    id: 1, deal_type: 2, deal_type_name: "sale", version_number: 1, behavior_revision:1, behavior_snapshot:{roles:[{code:"a",label:"خریدار",minimum:1,signature:true},{code:"b",label:"فروشنده",minimum:1,signature:true},{code:"c",label:"نماینده",minimum:0,signature:false}]}, status: "PUBLISHED",
    financial_fields: ["sale_price", "custom_amount"], required_roles: ["BUYER", "SELLER", "REPRESENTATIVE"],
    role_options: [{code: "BUYER", label: "خریدار", required: true}, {code: "SELLER", label: "فروشنده", required: true}, {code: "REPRESENTATIVE", label: "نماینده", required: false}],
    terms_schema: {fields: [{key: "sale_price", label: "ثمن معامله", type: "integer", unit: "تومان", required: true}, {key: "custom_amount", label: "هزینه توافقی", type: "integer", unit: "تومان", required: false}]},
    rules: {contract_layout: {}, future_rule: true},
  }] : [{id: 2, name: "sale", display_name: "فروش"}] ])), loading: false, error: "", reload: vi.fn(),
}) }));
vi.mock("../../shared/lib/pageQuery", () => ({usePageQuery: () => ({query: new URLSearchParams("preview=1"), update: vi.fn()})}));
afterEach(cleanup);

it("shows schema labels and Persian party roles instead of technical keys in deal previews", () => {
  const {container} = render(<DealTypes csrfToken="" />);
  fireEvent.click(screen.getByRole("button", {name: "مدیریت فروش"}));
  fireEvent.mouseDown(screen.getByRole("tab", {name: "پیش‌نمایش فرم"}), {button:0,ctrlKey:false});
  expect(screen.getByRole("region", {name: "پیش‌نمایش شرایط پیشنهادی فایل عرضه"})).toBeTruthy();
  fireEvent.click(screen.getByRole("button", {name: "شرایط نهایی"}));
  expect(screen.getByRole("region", {name: "پیش‌نمایش شرایط نهایی معامله"})).toBeTruthy();
  expect(screen.getAllByText("ثمن معامله (تومان) — الزامی")).toHaveLength(2);
  expect(screen.getAllByText("هزینه توافقی (تومان)")).toHaveLength(2);
  fireEvent.mouseDown(screen.getByRole("tab", {name: "قواعد و طرفین"}), {button: 0, ctrlKey: false});
  expect(screen.getByText(/خریدار · حداقل/)).toBeTruthy();
  expect(screen.getByText(/فروشنده · حداقل/)).toBeTruthy();
  expect(screen.getByText(/نماینده · حداقل/)).toBeTruthy();
  expect(screen.getByRole("heading", {name: "فروش"})).toBeTruthy();
  expect(screen.getByText("نسخهٔ ۱ فرمِ نوع معاملهٔ «فروش» · منتشرشده", {selector:"option"})).toBeTruthy();
  expect(screen.queryByRole("textbox", {name: "نام سیستمی"})).toBeNull();
  expect(container.textContent).not.toMatch(/\bsale\b|sale_price|custom_amount|BUYER|SELLER|CUSTOM_ROLE|contract_layout|future_rule|\bfields\b/);
});

it.each(["property_case", "inquiry"] as const)("translates only the system stage prefix for %s and preserves user notes", subjectType => {
  render(<CaseActivityPanel csrfToken="" subject={{id: 1}} subjectType={subjectType} />);
  expect(screen.getByText(subjectType === "property_case" ? "ارجاع ← پذیرش مشاور · یادداشت: appraisal را بررسی کردم" : "تأیید و ارجاع مدیر رنج ← تکمیل نیاز · یادداشت: appraisal را بررسی کردم")).toBeTruthy();
  expect(screen.getByText("assignment ← appraisal · متن آزاد")).toBeTruthy();
});

 it.each([
   ["PARTNERSHIP", "سازنده، مالک"], ["PRE_SALE", "پیش‌خریدار، پیش‌فروشنده"], ["EXCHANGE", "طرف دوم معاوضه، طرف اول معاوضه"],
 ])("uses the business meaning of party roles for %s", (family, expected) => {
   expect(dealRoleNames(["role_a", "role_b"], {role_a: expected.split("، ")[0], role_b: expected.split("، ")[1]})).toBe(expected);
 });
 it("keeps the reason intact and gives unknown system stages a Persian fallback", () => {
   expect(caseTimelineDetail({type: "stage.changed", detail: "FUTURE_STAGE ← NEEDS · English user note ← untouched"}, "inquiry"))
     .toBe("مرحله نامشخص ← تکمیل اطلاعات درخواست · English user note ← untouched");
 });
