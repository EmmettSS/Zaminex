import { esc, fa, url } from "./shared.mjs";
import { properties } from "./data.mjs";
import { mapBounds } from "./domain.mjs";
const option = (v, l, s) =>
  `<option value="${esc(v)}" ${String(v) === String(s) ? "selected" : ""}>${l}</option>`;
const apply =
  '<button class="primary filter-apply" type="submit">اعمال فیلترها</button>';
const popup = (key, label, content, active = false) =>
  `<details class="search-filter ${active ? "has-value" : ""}" data-filter="${key}"><summary>${label}<span class="filter-chevron" aria-hidden="true"></span></summary><div class="filter-popover"><div class="filter-panel-title">${key === "beds" ? "تعداد اتاق خواب" : label}</div><div class="filter-panel-body">${content}${apply}</div></div></details>`;
export function searchFilters(f) {
  const rent = f.mode === "rent";
  const count = [
    "minArea",
    "maxArea",
    "maxAge",
    "floor",
    "document",
    "parking",
    "elevator",
    "storage",
  ].filter((k) => f[k]).length;
  const amount = (name, label) =>
    `<label>${label}<input name="${name}" inputmode="numeric" value="${esc(f[name] || "")}" placeholder="بدون محدودیت"></label>`;
  return `<form id="filters" class="zillow-filters"><input type="hidden" name="page" value="search">${f.premium ? '<input type="hidden" name="premium" value="1">' : ""}${mapBounds(f.bounds) ? `<input type="hidden" name="bounds" value="${esc(f.bounds)}">` : ""}<label class="filter-location"><span class="sr-only">شهر یا محله</span><input name="q" value="${esc(f.q || "")}" placeholder="شهر، محله یا نشانی"><button type="submit" aria-label="جست‌وجوی ملک">⌕</button></label>${popup(
    "mode",
    rent ? "رهن و اجاره" : "خرید",
    `<fieldset class="filter-radio-list"><legend class="sr-only">نوع معامله</legend>${[
      ["buy", "خرید"],
      ["rent", "رهن و اجاره"],
    ]
      .map(
        ([v, l]) =>
          `<label><input type="radio" name="mode" value="${v}" ${f.mode === v ? "checked" : ""}>${l}</label>`,
      )
      .join("")}</fieldset>`,
    true,
  )}${popup("price", rent ? "ودیعه و اجاره" : "قیمت", rent ? amount("maxDeposit", "حداکثر ودیعه (تومان)") + amount("maxRent", "حداکثر اجاره ماهانه (تومان)") : amount("maxPrice", "حداکثر قیمت (تومان)"), !!(f.maxPrice || f.maxDeposit || f.maxRent))}${popup("beds", f.beds ? `${fa(f.beds)} خواب${f.exactBeds ? "" : " و بیشتر"}` : "تعداد خواب", `<fieldset class="bed-segments"><legend>تعداد اتاق خواب</legend><div>${["", "1", "2", "3", "4", "5"].map((v) => `<label><input type="radio" name="beds" value="${v}" ${String(f.beds || "") === v ? "checked" : ""}><span>${v ? fa(v) + "+" : "همه"}</span></label>`).join("")}</div></fieldset><label class="filter-check"><input type="checkbox" name="exactBeds" value="1" ${f.exactBeds ? "checked" : ""}>دقیقاً همین تعداد خواب</label>`, !!f.beds)}${popup("type", f.type || "نوع ملک", `<fieldset class="filter-radio-list"><legend class="sr-only">نوع ملک</legend>${["", "آپارتمان", "ویلا", "ویلایی", "زمین", "تجاری"].map((v) => `<label><input type="radio" name="type" value="${v}" ${(f.type || "") === v ? "checked" : ""}>${v || "همه انواع ملک"}</label>`).join("")}</fieldset>`, !!f.type)}${popup(
    "more",
    `فیلترهای بیشتر${count ? " (" + fa(count) + ")" : ""}`,
    `<div class="more-filter-grid">${amount("minArea", "حداقل متراژ")}${amount("maxArea", "حداکثر متراژ")}<label>حداکثر سن بنا<select name="maxAge">${option("", "همه", f.maxAge)}${[0, 2, 5, 10, 20].map((n) => option(String(n), n === 0 ? "نوساز" : fa(n) + " سال", f.maxAge)).join("")}</select></label><label>طبقه<select name="floor">${option("", "همه", f.floor)}${[
      ...new Set(properties.map((p) => p.floor).filter((n) => n != null)),
    ]
      .sort((a, b) => a - b)
      .map((n) => option(String(n), n === 0 ? "همکف" : fa(n), f.floor))
      .join(
        "",
      )}</select></label><label>وضعیت سند<select name="document">${option("", "همه", f.document)}${[
      ...new Set(properties.map((p) => p.document)),
    ]
      .filter(Boolean)
      .map((d) => option(d, d, f.document))
      .join(
        "",
      )}</select></label></div><fieldset class="filter-amenities"><legend>امکانات ضروری</legend>${[
      ["parking", "پارکینگ"],
      ["elevator", "آسانسور"],
      ["storage", "انباری"],
    ]
      .map(
        ([k, l]) =>
          `<label class="filter-check"><input type="checkbox" name="${k}" value="1" ${f[k] ? "checked" : ""}>${l}</label>`,
      )
      .join("")}</fieldset>`,
    count > 0,
  )}<button type="button" class="primary" data-save-search>ذخیره جست‌وجو</button><a class="reset-link" href="${url("search", { mode: f.mode, ...(f.premium ? { premium: "1" } : {}) })}">پاک کردن</a></form>`;
}
let controller;
export function bindSearchFilters() {
  controller?.abort();
  controller = new AbortController();
  const form = document.querySelector("#filters");
  if (!form) return;
  const filters = [...form.querySelectorAll(".search-filter")];
  filters.forEach((d) =>
    d.addEventListener(
      "toggle",
      () => {
        if (!d.open) return;
        filters.forEach((other) => {
          if (other !== d) other.open = false;
        });
        const p = d.querySelector(".filter-popover");
        p.style.left = "";
        p.style.right = "";
        if (innerWidth > 767 && p.getBoundingClientRect().left < 12) {
          p.style.left = "0";
          p.style.right = "auto";
        }
      },
      { signal: controller.signal },
    ),
  );
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (!form.contains(e.target)) filters.forEach((d) => (d.open = false));
    },
    { signal: controller.signal },
  );
  form.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape") {
        const d = filters.find((d) => d.open);
        if (d) {
          d.open = false;
          d.querySelector("summary").focus();
        }
      }
    },
    { signal: controller.signal },
  );
}
