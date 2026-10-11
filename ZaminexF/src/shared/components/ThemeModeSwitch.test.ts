import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ThemeModeSwitch } from "./ThemeModeSwitch";

const render = (props: { compact?: boolean; className?: string } = {}) =>
  renderToStaticMarkup(createElement(ThemeModeSwitch, props));

describe("theme mode switch", () => {
  it("renders a labelled three state radio group", () => {
    const html = render();
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('aria-label="حالت رنگ"');
    expect(html.match(/role="radio"/g)?.length).toBe(3);
    for (const label of ["روشن", "تیره", "سیستم"]) {
      expect(html).toContain(label);
    }
  });

  it("marks exactly one option as checked", () => {
    const html = render();
    expect(html.match(/aria-checked="true"/g)?.length).toBe(1);
    expect(html.match(/aria-checked="false"/g)?.length).toBe(2);
  });

  it("describes every option for assistive technology", () => {
    const html = render();
    expect(html).toContain('aria-label="پوسته روشن"');
    expect(html).toContain('aria-label="پوسته تیره"');
    expect(html).toContain('aria-label="هماهنگ با تنظیمات سیستم‌عامل"');
  });

  it("keeps the icons decorative", () => {
    const html = render();
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("lucide-sun");
    expect(html).toContain("lucide-moon");
    expect(html).toContain("lucide-monitor");
  });

  it("hides the labels in the compact variant", () => {
    const html = render({ compact: true, className: "hidden sm:inline-flex" });
    expect(html).toContain("theme-mode-switch--compact");
    expect(html).toContain("hidden sm:inline-flex");
  });
});
