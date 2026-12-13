import { describe, it, expect } from "vitest";
import {
  searchChips,
  validateSearchValues,
  appendSearchAttributes,
} from "./searchFilters";
const defs = [
  {
    id: 1,
    name: "area",
    displayName: "متراژ",
    dataType: "decimal",
    filterType: "range",
    unit: "متر مربع",
    isCore: true,
    sortOrder: 1,
    options: [],
  },
  {
    id: 2,
    name: "parking",
    displayName: "پارکینگ",
    dataType: "boolean",
    filterType: "exists",
    isCore: false,
    sortOrder: 2,
    options: [],
  },
];
describe("search conditions", () => {
  it("counts both bounds as one and preserves false and zero", () => {
    const chips = searchChips(defs, {
      area_min: "0",
      area_max: "100",
      parking: "false",
    });
    expect(chips).toHaveLength(2);
    expect(chips[1].label).toContain("ندارد");
    expect(chips[0].keys).toEqual(["area_min", "area_max"]);
  });
  it("normalizes Persian decimal and rejects reversed ranges", () => {
    expect(
      validateSearchValues(defs, { area_min: "۹۰٫۵", area_max: "100" }).values
        .area_min,
    ).toBe("90.5");
    expect(
      validateSearchValues(defs, { area_min: "101", area_max: "100" }).errors
        .area,
    ).toBeTruthy();
  });
  it("uses distinct namespaces for property and file attributes", () => {
    const params = new URLSearchParams();
    appendSearchAttributes(params, { parking: "false" }, { parking: "true" });
    expect(params.get("attr_parking")).toBe("false");
    expect(params.get("fileattr_parking")).toBe("true");
  });
});
it("validates presence filters independently of the stored numeric type", () => {
  const presence = { ...defs[0], name: "capacity", filterType: "exists" };
  expect(validateSearchValues([presence], { capacity: "true" }).errors).toEqual(
    {},
  );
  expect(searchChips([presence], { capacity: "false" })[0].label).toContain(
    "ندارد",
  );
});
it('treats date presence as a boolean condition',()=>{
 const presence={...defs[0],name:'inspection_date',dataType:'date',filterType:'exists'};
 expect(validateSearchValues([presence],{inspection_date:'false'}).errors).toEqual({});
});
