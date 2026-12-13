// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DistrictCombobox } from "./DistrictCombobox";
import { CategoryCombobox } from "./CategoryCombobox";
import { AIDescription } from "./AIDescription";
afterEach(cleanup);
it("uses the branch vocabulary throughout a branch selector", () => {
  render(<DistrictCombobox label="شعبه" value="" onChange={vi.fn()} districtsList={[]} />);
  fireEvent.click(screen.getByRole("button", { name: "انتخاب شعبه" }));
  expect(screen.getByPlaceholderText("جستجوی شعبه…")).toBeTruthy();
  expect(screen.getByText("شعبه‌ای یافت نشد")).toBeTruthy();
});
it("shows category titles without exposing internal category keys", () => {
  render(<CategoryCombobox value="" onChange={vi.fn()} categories={[{id:1,name:"essential",displayName:"ضروری",attributeCount:2}]} />);
  fireEvent.click(screen.getByRole("button"));
  expect(screen.getByText("ضروری")).toBeTruthy();
  expect(screen.queryByText(/essential/)).toBeNull();
});
it("explains unavailable analysis without technical setup instructions", async () => {
  render(<AIDescription title="تحلیل" fetchFn={vi.fn().mockResolvedValue(null)} />);
  expect(await screen.findByText(/برای فعال‌سازی با مدیر سیستم/)).toBeTruthy();
  expect(screen.queryByText(/API/)).toBeNull();
});
