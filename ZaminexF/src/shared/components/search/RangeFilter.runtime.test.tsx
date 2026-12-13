// @vitest-environment jsdom
import React, { useState } from "react";
import { it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { RangeFilter } from "./RangeFilter";
afterEach(cleanup);
function Harness({ submit = () => {} }: { submit?: () => void }) {
  const [value, set] = useState({ min: "", max: "" });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <RangeFilter label="متراژ" unit="متر مربع" value={value} onChange={set} />
      <output>{JSON.stringify(value)}</output>
    </form>
  );
}
it("applies normalized decimal bounds only after Apply without submitting search", () => {
  const submit = vi.fn();
  render(<Harness submit={submit} />);
  fireEvent.click(screen.getByRole("button", { name: "بازه متراژ" }));
  fireEvent.change(
    screen.getByRole("textbox", { name: "حداقل متراژ (متر مربع)" }),
    { target: { value: "۸۰٫۵" } },
  );
  fireEvent.change(
    screen.getByRole("textbox", { name: "حداکثر متراژ (متر مربع)" }),
    { target: { value: "۱۲۰" } },
  );
  expect(screen.getByRole("status").textContent).toContain('"min":""');
  fireEvent.click(screen.getByRole("button", { name: "اعمال" }));
  expect(screen.getByRole("status").textContent).toContain('"min":"80.5"');
  expect(submit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "بازه متراژ" }));
  fireEvent.click(screen.getByRole("button", { name: "پاک‌کردن" }));
  expect(screen.getByRole("status").textContent).toBe('{"min":"","max":""}');
});
it("keeps reversed bounds open and preserves the applied value", () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole("button", { name: "بازه متراژ" }));
  fireEvent.change(
    screen.getByRole("textbox", { name: "حداقل متراژ (متر مربع)" }),
    { target: { value: "100" } },
  );
  fireEvent.change(
    screen.getByRole("textbox", { name: "حداکثر متراژ (متر مربع)" }),
    { target: { value: "50" } },
  );
  fireEvent.click(screen.getByRole("button", { name: "اعمال" }));
  expect(screen.getByRole("alert").textContent).toContain("حداکثر");
  expect(screen.getByRole("status").textContent).toContain('"min":""');
});
it("discards uncommitted edits on Escape", () => {
  render(<Harness />);
  const trigger = screen.getByRole("button", { name: "بازه متراژ" });
  fireEvent.click(trigger);
  fireEvent.change(
    screen.getByRole("textbox", { name: "حداقل متراژ (متر مربع)" }),
    { target: { value: "99" } },
  );
  fireEvent.keyDown(
    screen.getByRole("textbox", { name: "حداقل متراژ (متر مربع)" }),
    { key: "Escape" },
  );
  fireEvent.click(trigger);
  expect(
    (
      screen.getByRole("textbox", {
        name: "حداقل متراژ (متر مربع)",
      }) as HTMLInputElement
    ).value,
  ).toBe("");
});

it("names both date bounds distinctly for keyboard and screen-reader navigation", () => {
  render(
    <RangeFilter
      label="تاریخ ساخت"
      dataType="date"
      value={{ min: "", max: "" }}
      onChange={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "بازه تاریخ ساخت" }));
  expect(screen.getByRole("button", { name: "حداقل تاریخ ساخت" })).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "حداکثر تاریخ ساخت" }),
  ).toBeTruthy();
});
