export function normalize(value = "") {
  return String(value)
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632))
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .trim();
}
export function number(value) {
  const parsed = Number(normalize(value).replace(/[,٬\s]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}
export function mapBounds(value) {
  if (
    typeof value !== "string" ||
    !/^\d+(?:\.\d+)?,\d+(?:\.\d+)?,\d+(?:\.\d+)?,\d+(?:\.\d+)?$/.test(value)
  )
    return null;
  const b = value.split(",").map(Number);
  return b.every((n) => Number.isFinite(n) && n >= 0 && n <= 100) &&
    b[0] < b[2] &&
    b[1] < b[3]
    ? b
    : null;
}
export function filterProperties(rows, filters = {}) {
  const f = filters;
  const bounds = mapBounds(f.bounds);
  const out = rows.filter(
    (p) =>
      (!f.mode || p.mode === f.mode) &&
      (!bounds ||
        (p.x >= bounds[0] &&
          p.x <= bounds[2] &&
          p.y >= bounds[1] &&
          p.y <= bounds[3])) &&
      (!f.q ||
        normalize(`${p.title || ""} ${p.location} ${p.type}`).includes(
          normalize(f.q),
        )) &&
      (!f.type || p.type === f.type) &&
      (!f.beds ||
        (f.exactBeds ? p.beds === number(f.beds) : p.beds >= number(f.beds))) &&
      (!f.minArea || p.area >= number(f.minArea)) &&
      (!f.maxArea || p.area <= number(f.maxArea)) &&
      (!f.maxAge || (p.age != null && p.age <= number(f.maxAge))) &&
      (!f.floor || (p.floor != null && p.floor === number(f.floor))) &&
      (!f.document || p.document === f.document) &&
      ["parking", "elevator", "storage"].every((k) => !f[k] || p[k]) &&
      (!f.maxPrice || (p.mode === "buy" && p.price <= number(f.maxPrice))) &&
      (!f.maxDeposit ||
        (p.mode === "rent" && p.deposit <= number(f.maxDeposit))) &&
      (!f.maxRent || (p.mode === "rent" && p.rent <= number(f.maxRent))) &&
      (!f.premium || p.premium),
  );
  if (!f.sort || f.sort === "new")
    out.sort((a, b) => (b.order ?? 0) - (a.order ?? 0));
  if (f.sort === "price-asc")
    out.sort((a, b) => (a.price ?? a.deposit) - (b.price ?? b.deposit));
  if (f.sort === "price-desc")
    out.sort((a, b) => (b.price ?? b.deposit) - (a.price ?? a.deposit));
  if (f.sort === "area") out.sort((a, b) => b.area - a.area);
  return out;
}
export function compareIds(ids, rows) {
  return [...new Set(ids)]
    .filter((id) => rows.some((p) => p.id === id))
    .slice(0, 3);
}
export function validateVisit(v, rows, now = new Date()) {
  const errors = [];
  if (!rows.some((p) => p.id === v.propertyId))
    errors.push("ملک معتبر انتخاب کنید.");
  if (!v.name?.trim()) errors.push("نام خود را وارد کنید.");
  if (!/^09\d{9}$/.test(normalize(v.phone)))
    errors.push("شماره موبایل یازده‌رقمی معتبر وارد کنید.");
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(v.date || "") ||
    Number.isNaN(Date.parse(v.date)) ||
    (!Number.isNaN(Date.parse(v.date)) &&
      new Date(v.date).toISOString().slice(0, 10) !== v.date) ||
    v.date < today
  )
    errors.push("روز امروز یا یک روز آینده را انتخاب کنید.");
  if (!["10:00", "12:00", "16:00", "18:00"].includes(v.time))
    errors.push("ساعت بازدید را انتخاب کنید.");
  return errors;
}

export function parseAmount(value) {
  const text = normalize(value).replace(/[,٬\s]/g, "");
  if (!/^\d+$/.test(text)) return null;
  const parsed = Number(text);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function recommendationFiles(rows, visits = []) {
  const excluded = new Set(
    visits.filter((v) => v.exclude === true).map((v) => v.propertyId),
  );
  return rows.filter((p) => !excluded.has(p.id));
}
