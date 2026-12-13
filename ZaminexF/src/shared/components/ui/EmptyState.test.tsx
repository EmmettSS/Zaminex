import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EmptyState } from "./EmptyState";

describe("empty-state icons", () => {
  it("renders a fallback icon when the caller omits it", () => {
    const html = renderToStaticMarkup(<EmptyState title="نتیجه‌ای یافت نشد" description="فیلترها را تغییر دهید." />);
    expect(html).toContain("<svg");
    expect(html).toContain("نتیجه‌ای یافت نشد");
  });
  it("preserves an explicitly supplied icon", () => {
    const html = renderToStaticMarkup(<EmptyState icon={<span>آیکن اختصاصی</span>} title="خالی" description="" />);
    expect(html).toContain("آیکن اختصاصی");
    expect(html).not.toContain("<svg");
  });
});
