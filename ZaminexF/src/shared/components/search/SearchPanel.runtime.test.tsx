// @vitest-environment jsdom
import React from "react";
import { it, expect, vi, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
} from "@testing-library/react";
import { SearchPanel } from "./SearchPanel";
vi.mock("../ui/LocationSelect", () => ({
  useLocationTree: () => ({
    tree: [
      {
        cities: [
          {
            displayName: "شهر اول",
            districts: [{ displayName: "محله الف" }, { displayName: "محله ب" }],
          },
          { displayName: "شهر دوم", districts: [{ displayName: "محله ج" }] },
        ],
      },
    ],
  }),
}));
vi.mock("../ui/SelectField", () => ({
  SelectField: ({ label, value, onChange, options, placeholder }: any) => (
    <label>
      {label}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{placeholder}</option>
        {options.map((o: any) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  ),
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const catalog = {
  propertyTypes: [{ id: 1, displayName: "آپارتمان" }],
  dealTypes: [],
};
it("keeps changes as draft, loads configured features and applies false", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            propertyFilters: [
              {
                id: 1,
                name: "parking",
                displayName: "پارکینگ",
                dataType: "boolean",
                filterType: "exists",
                isCore: false,
                isFacility: true,
                sortOrder: 1,
                options: [],
              },
            ],
            dealFilters: [],
          }),
        ),
    ),
  );
  const apply = vi.fn();
  render(
    <SearchPanel
      mode="properties"
      catalog={catalog}
      applied={{}}
      onApply={apply}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: /فیلترها/ }));
  fireEvent.change(screen.getByLabelText("نوع ملک"), {
    target: { value: "1" },
  });
  fireEvent.click(screen.getByRole("button", { name: /ویژگی‌های بیشتر/ }));
  await screen.findByLabelText("پارکینگ");
  fireEvent.change(screen.getByLabelText("پارکینگ"), {
    target: { value: "false" },
  });
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "جست‌وجو" }));
  await waitFor(() =>
    expect(apply).toHaveBeenCalledWith(
      expect.objectContaining({ propertyTypeRef: "1", attr_parking: "false" }),
    ),
  );
});
it("rejects an invalid range before applying", () => {
  const apply = vi.fn();
  render(
    <SearchPanel
      mode="properties"
      catalog={catalog}
      applied={{}}
      onApply={apply}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: /فیلترها/ }));
  fireEvent.click(screen.getByRole("button", { name: "بازه متراژ" }));
  fireEvent.change(screen.getByLabelText("حداقل متراژ (متر مربع)"), {
    target: { value: "100" },
  });
  fireEvent.change(screen.getByLabelText("حداکثر متراژ (متر مربع)"), {
    target: { value: "50" },
  });
  fireEvent.click(screen.getByRole("button", { name: "اعمال" }));
  expect(screen.getByRole("alert").textContent).toContain("حداکثر");
  expect(apply).not.toHaveBeenCalled();
});
it("shows schema failure with retry instead of claiming no features exist", async () => {
  let fail = true;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      fail
        ? new Response("{}", { status: 500 })
        : new Response(
            JSON.stringify({ propertyFilters: [], dealFilters: [] }),
          ),
    ),
  );
  render(
    <SearchPanel
      mode="properties"
      catalog={catalog}
      applied={{ propertyTypeRef: "1" }}
      onApply={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: /فیلترها/ }));
  fireEvent.click(screen.getByRole("button", { name: /ویژگی‌های بیشتر/ }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(
    screen.queryByText(
      "برای این نوع ملک ویژگی اختصاصی قابل جست‌وجو تعریف نشده است.",
    ),
  ).toBeNull();
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: "تلاش دوباره" }));
  expect(
    await screen.findByText(
      "برای این نوع ملک ویژگی اختصاصی قابل جست‌وجو تعریف نشده است.",
    ),
  ).toBeTruthy();
});
it("removes both range bounds as one applied condition and clears every filter", () => {
  const apply = vi.fn();
  render(
    <SearchPanel
      mode="properties"
      catalog={catalog}
      applied={{ areaMin: "0", areaMax: "100" }}
      onApply={apply}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: /حذف متراژ/ }));
  expect(apply).toHaveBeenLastCalledWith({});
  fireEvent.click(screen.getByRole("button", { name: /فیلترها/ }));
  fireEvent.click(screen.getByRole("button", { name: "پاک‌کردن فیلترها" }));
  expect(apply).toHaveBeenLastCalledWith({});
});
it("does not announce cleared conditions on the first type selection", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ propertyFilters: [], dealFilters: [] })),
    ),
  );
  render(
    <SearchPanel
      mode="properties"
      catalog={catalog}
      applied={{}}
      onApply={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: /فیلترها/ }));
  fireEvent.change(screen.getByLabelText("نوع ملک"), {
    target: { value: "1" },
  });
  await screen.findByText("تغییرات هنوز در نتایج اعمال نشده‌اند");
  expect(
    screen.queryByText(/ویژگی‌های وابسته به نوع قبلی پاک شدند/),
  ).toBeNull();
});

it("loads both deal schemas, offers their ranges and commits multiple types together", async () => {
  const fetcher = vi.fn(
    async (url: string) =>
      new Response(
        JSON.stringify({
          propertyFilters: [],
          dealFilters: [
            {
              id: url.includes("dealType=1") ? 51 : 52,
              name: url.includes("dealType=1") ? "sale_note" : "rent_note",
              displayName: url.includes("dealType=1")
                ? "شرط فروش"
                : "شرط اجاره",
              dataType: "boolean",
              filterType: "exists",
              options: [],
            },
          ],
        }),
      ),
  );
  vi.stubGlobal("fetch", fetcher);
  const apply = vi.fn();
  render(
    <SearchPanel
      mode="files"
      catalog={{
        propertyTypes: [],
        dealTypes: [
          {
            id: 1,
            displayName: "فروش",
            financialFields: [
              {
                target: "sale_price",
                key: "amount",
                label: "ثمن",
                unit: "تومان",
              },
            ],
          },
          {
            id: 2,
            displayName: "اجاره",
            financialFields: [
              {
                target: "deposit",
                key: "security",
                label: "ودیعه",
                unit: "تومان",
              },
            ],
          },
        ],
      }}
      applied={{}}
      onApply={apply}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: /فیلترها/ }));
  fireEvent.click(screen.getByRole("button", { name: "انتخاب همه" }));
  fireEvent.click(screen.getByRole("button", { name: /ویژگی‌های بیشتر/ }));
  await screen.findByLabelText("شرط فروش");
  expect(screen.getByLabelText("شرط اجاره")).toBeTruthy();
  expect(screen.getByRole("button", { name: "بازه ثمن" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "بازه ودیعه" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "جست‌وجو" }));
  expect(apply.mock.calls[0][0].dealType).toBe("1,2");
  expect(fetcher.mock.calls.some(([url]) => url.includes("dealType=1"))).toBe(
    true,
  );
  expect(fetcher.mock.calls.some(([url]) => url.includes("dealType=2"))).toBe(
    true,
  );
});
it("clears one fixed selection while retaining the others until Search", () => {
  const apply = vi.fn();
  render(
    <SearchPanel
      mode="properties"
      catalog={catalog}
      applied={{ q: "بعثت", consultant: "7" }}
      extras={[
        {
          key: "consultant",
          label: "کارشناس",
          options: [{ label: "سجاد", value: "7" }],
        },
      ]}
      onApply={apply}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: /فیلترها/ }));
  fireEvent.click(screen.getByRole("button", { name: /ویژگی‌های بیشتر/ }));
  fireEvent.click(screen.getByRole("button", { name: "پاک‌کردن کارشناس" }));
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "جست‌وجو" }));
  expect(apply.mock.calls[0][0]).toMatchObject({ q: "بعثت", consultant: "" });
});

it.each(["properties", "files"] as const)(
  "requires city and applies multiple districts in %s",
  async (mode) => {
    const apply = vi.fn();
    render(
      <SearchPanel
        mode={mode}
        catalog={catalog}
        applied={{}}
        onApply={apply}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /فیلترها/ }));
    expect(screen.getByRole("button", { name: "محله" }).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /انتخاب شهر/ }));
    fireEvent.click(screen.getByRole("button", { name: "شهر اول" }));
    fireEvent.keyDown(screen.getByRole("button", { name: "محله" }), {
      key: "Enter",
    });
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "محله الف" }));
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "محله ب" }));
    expect(
      screen.queryByRole("menuitemcheckbox", { name: "محله ج" }),
    ).toBeNull();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(apply).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "جست‌وجو" }));
    expect(apply).toHaveBeenLastCalledWith(
      expect.objectContaining({ city: "شهر اول", district: "محله الف,محله ب" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "حذف محله محله الف" }));
    fireEvent.click(screen.getByRole("button", { name: "جست‌وجو" }));
    expect(apply).toHaveBeenLastCalledWith(
      expect.objectContaining({ district: "محله ب" }),
    );
    fireEvent.click(screen.getByRole("button", { name: /شهر اول/ }));
    fireEvent.click(screen.getByRole("button", { name: "شهر دوم" }));
    fireEvent.click(screen.getByRole("button", { name: "جست‌وجو" }));
    expect(apply).toHaveBeenLastCalledWith(
      expect.objectContaining({ city: "شهر دوم", district: "" }),
    );
  },
);

it("removes applied districts when the city chip is removed", () => {
  const apply = vi.fn();
  render(
    <SearchPanel
      mode="properties"
      catalog={catalog}
      applied={{ city: "شهر اول", district: "محله الف,محله ب", q: "آزمایشی" }}
      onApply={apply}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "حذف شهر: شهر اول" }));
  expect(apply).toHaveBeenCalledWith({ q: "آزمایشی" });
});
