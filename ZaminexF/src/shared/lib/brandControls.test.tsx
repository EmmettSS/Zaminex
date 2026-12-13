import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Btn } from "../../features/crm/components/CrmUIKit";
import { Badge } from "../components/ui/Badge";

it("uses palette tokens for primary CRM actions and ordinary stage badges", () => {
  const action = renderToStaticMarkup(<Btn>ادامه پرونده</Btn>);
  expect(action).toContain("bg-primary text-primary-foreground");
  expect(action).not.toMatch(/(?:bg|text)-emerald-/);
  const badge = renderToStaticMarkup(<Badge variant="teal" label="فایل عرضه" dot />);
  expect(badge).toContain("text-primary");
  expect(badge).toContain("bg-primary");
  expect(badge).not.toContain("emerald-");
});
it("keeps success and danger distinguishable from the configurable brand color", () => {
  expect(renderToStaticMarkup(<Badge variant="success" label="موفق" />)).toContain("emerald-");
  expect(renderToStaticMarkup(<Badge variant="danger" label="خطا" />)).toContain("red-");
});
