// @vitest-environment jsdom
import React, { useState } from "react";
import { afterEach, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MultiConsultantCombobox } from "./MultiConsultantCombobox";
import { MultiPropertyCombobox } from "./MultiPropertyCombobox";
import { AttributeInput, type AttributeField } from "./DynamicAttributeFields";
afterEach(cleanup);
for (const kind of ["consultants", "properties"] as const) {
  it(`keeps multiple ${kind} selected and supports removing and selecting all`, () => {
    function Harness() {
      const [values, setValues] = useState<string[]>([]);
      return <><output data-testid="values">{values.join(",")}</output>{kind === "consultants"
        ? <MultiConsultantCombobox values={values} onChange={setValues} consultants={[{id: "1", name: "کارشناس اول"}, {id: "2", name: "کارشناس دوم"}]} />
        : <MultiPropertyCombobox values={values} onChange={setValues} properties={[{id: "1", title: "ملک اول"}, {id: "2", title: "ملک دوم"}]} />}</>;
    }
    render(<Harness />);
    fireEvent.click(screen.getByRole("button"));
    fireEvent.click(screen.getByText(kind === "consultants" ? "کارشناس اول" : "ملک اول"));
    fireEvent.click(screen.getByText(kind === "consultants" ? "کارشناس دوم" : "ملک دوم"));
    expect(screen.getByTestId("values").textContent).toBe("1,2");
    fireEvent.click(screen.getByText(kind === "consultants" ? "کارشناس اول" : "ملک اول"));
    expect(screen.getByTestId("values").textContent).toBe("2");
    fireEvent.click(screen.getByText("انتخاب همه"));
    expect(screen.getByTestId("values").textContent).toBe("1,2");
    fireEvent.click(screen.getByText("لغو انتخاب همه"));
    expect(screen.getByTestId("values").textContent).toBe("");
  });
}
it("preserves other selected dynamic attribute options when one is removed", () => {
  const field: AttributeField = { id: 1, name: "facilities", displayName: "امکانات", dataType: "multiselect", inputType: "default", isFacility: true, isCore: false, isRequired: false, sortOrder: 0, options: [{value: "a", displayName: "اول"}, {value: "b", displayName: "دوم"}] };
  function Harness() {
    const [value, setValue] = useState<string[]>([]);
    return <><output data-testid="values">{value.join(",")}</output><AttributeInput field={field} value={value} onChange={(_name, next) => setValue(next)} /></>;
  }
  render(<Harness />);
  fireEvent.click(screen.getByRole("button", {name: "اول"}));
  fireEvent.click(screen.getByRole("button", {name: "دوم"}));
  expect(screen.getByTestId("values").textContent).toBe("a,b");
  fireEvent.click(screen.getByRole("button", {name: "اول"}));
  expect(screen.getByTestId("values").textContent).toBe("b");
});
