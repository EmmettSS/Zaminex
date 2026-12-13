export const fa = (n) => new Intl.NumberFormat("fa-IR").format(n);
export const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export function url(page, params = {}) {
  return "?" + new URLSearchParams({ page, ...params });
}
export function read(key, fallback = []) {
  try {
    const x = JSON.parse(localStorage.getItem("zaminex." + key));
    return Array.isArray(fallback)
      ? Array.isArray(x)
        ? x
        : fallback
      : (x ?? fallback);
  } catch {
    return fallback;
  }
}
export function write(key, value) {
  try {
    localStorage.setItem("zaminex." + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
export function money(p) {
  return p.mode === "rent"
    ? `ودیعه ${fa(p.deposit)} تومان · ${p.rent ? `اجاره ${fa(p.rent)} تومان` : "رهن کامل"}`
    : `${fa(p.price)} <small>تومان</small>`;
}
export function icon(id) {
  return `<svg fill="none" stroke="currentColor" aria-hidden="true"><use href="#${id}"/></svg>`;
}
export function card(p) {
  const saved = read("favorites").includes(p.id);
  const compared = read("compare").includes(p.id);
  return `<article class="listing"><div class="photo"><a href="${url("property", { id: p.id })}"><img src="${esc(p.image)}" alt="${esc(p.title)}؛ تصویر نمونه" loading="lazy"></a><span class="tag">${p.premium ? "فایل کلان" : p.mode === "rent" ? "رهن و اجاره" : "خرید"}</span><button class="save" data-save="${p.id}" aria-label="ذخیره ${esc(p.title)}" aria-pressed="${saved}">${icon("heart")}</button></div><div class="listing-info"><a href="${url("property", { id: p.id })}"><div class="price ${p.mode === "rent" ? "rent-price" : ""}">${money(p)}</div><h3>${esc(p.title)}</h3></a><div class="spec">${p.beds ? `<span>${fa(p.beds)} خواب</span>` : ""}<span>${fa(p.area)} متر</span><span>${esc(p.type)}</span></div><div class="address">ساری، ${esc(p.location)}</div><div class="card-actions"><span class="sample-label">فایل و تصاویر نمونه</span><button class="compare-button" data-compare="${p.id}" aria-label="مقایسه ${esc(p.title)}" aria-pressed="${compared}">${compared ? "✓ در مقایسه" : "＋ مقایسه"}</button></div></div></article>`;
}
export function heading(title, sub = "", actions = "") {
  return `<div class="page-heading"><div><div class="eyebrow">زمینکس / ${esc(title)}</div><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ""}</div>${actions}</div>`;
}
export function empty(
  title,
  sub,
  href = url("search"),
  label = "جست‌وجوی ملک",
) {
  return `<div class="empty-state">${icon("house")}<h2>${esc(title)}</h2><p>${esc(sub)}</p><a class="outline" href="${href}">${label}</a></div>`;
}
export function notice() {
  return '<div class="demo-notice">نسخه نمایشی · تمام فایل‌ها و اطلاعات نمونه‌اند؛ درخواست‌ها فقط در این مرورگر ذخیره می‌شوند.</div>';
}
