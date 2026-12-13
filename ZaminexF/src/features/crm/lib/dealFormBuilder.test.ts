import { describe, expect, it } from "vitest";
import { fieldSelections, moveField, scopedFields, type BuilderField } from "./dealFormBuilder";
const fields: BuilderField[] = [
  { key: "sale_price", label: "ثمن", type: "integer", required: true, definition_id: 1, usage: "both", unit: "تومان" },
  { key: "delivery", label: "تحویل نهایی", type: "date", required: true, definition_id: 2, usage: "final" },
];
describe("deal form builder", () => {
  it("keeps the snapshot and separate listing/final ordering", () => {
    expect(scopedFields(fields, "listing").map(f => f.key)).toEqual(["sale_price"]);
    expect(scopedFields(fields, "final").map(f => f.key)).toEqual(["sale_price", "delivery"]);
    expect(moveField(fields, 1, -1).map(f => f.key)).toEqual(["delivery", "sale_price"]);
    expect(fields[0].key).toBe("sale_price");
  });
  it("submits only selected definitions and permitted settings without rewriting names", () => {
    expect(fieldSelections(fields)).toEqual([
      { definition_id: 1, label: "ثمن", required: true, unit: "تومان", help_text: "", usage: "both" },
      { definition_id: 2, label: "تحویل نهایی", required: true, unit: "", help_text: "", usage: "final" },
    ]);
  });
  it("refuses to silently discard a snapshot field without a catalog mapping", () => {
    expect(() => fieldSelections([{ ...fields[0], definition_id: undefined }])).toThrow("ثمن");
  });
});
