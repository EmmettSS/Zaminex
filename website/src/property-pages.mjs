import { searchFilters } from "./search-filters.mjs";
import { properties } from "./data.mjs";
import { filterProperties, compareIds, mapBounds } from "./domain.mjs";
import {
  fa,
  esc,
  url,
  read,
  money,
  card,
  heading,
  empty,
  notice,
  icon,
} from "./shared.mjs";
const option = (value, label, selected) =>
  `<option value="${esc(value)}" ${String(value) === String(selected) ? "selected" : ""}>${label}</option>`;
function map(rows, f) {
  const b = mapBounds(f.bounds);
  const selected = b
    ? `left:${b[0]}%;top:${b[1]}%;width:${b[2] - b[0]}%;height:${b[3] - b[1]}%`
    : "display:none";
  const clear = new URLSearchParams(f);
  clear.delete("bounds");
  clear.delete("p");
  return `<aside class="map-panel" aria-label="نقشه شماتیک؛ موقعیت‌ها واقعی نیستند"><div class="map-grid"></div><div class="map-tools" dir="rtl"><button type="button" class="outline" data-select-map>انتخاب محدوده</button>${b ? `<a class="outline" href="?${esc(clear)}">پاک کردن محدوده</a>` : ""}<label class="sr-only" for="map-region">انتخاب محدوده با صفحه‌کلید</label><select id="map-region"><option value="">انتخاب بخش نقشه</option><option value="0,0,100,50">نیمه شمالی</option><option value="0,50,100,100">نیمه جنوبی</option><option value="50,0,100,100">نیمه شرقی</option><option value="0,0,50,100">نیمه غربی</option></select></div><div class="map-selection" style="${selected}"></div><div class="map-draw-layer" hidden></div><p class="map-help" role="status" dir="rtl">${b ? "نتایج داخل محدوده انتخابی" : "برای محدودکردن نتایج، یک محدوده انتخاب کنید."}</p><div class="park park-a">فضای سبز</div><div class="park park-b"></div><div class="river"></div><div class="road road-a"></div><div class="road road-b"></div><span class="map-city">ساری</span><span class="map-label">بلوار فرهنگ</span>${rows.map((p) => `<a class="map-pin" style="--x:${p.x}%;--y:${p.y}%" href="${url("property", { id: p.id })}">${fa(Math.round((p.price ?? p.deposit) / 1e8) / 10)} میلیارد</a>`).join("")}<div class="map-disclaimer">نقشه شماتیک برای پیش‌نمایش · موقعیت واقعی نیست</div></aside>`;
}
export function searchPage(params) {
  const f = Object.fromEntries(params);
  f.mode = f.mode || "buy";
  const all = filterProperties(properties, f);
  const page = Math.max(
    1,
    Math.min(Number(params.get("p")) || 1, Math.ceil(all.length / 6) || 1),
  );
  const rows = all.slice((page - 1) * 6, page * 6);
  const isRent = f.mode === "rent";
  const title = f.premium
    ? "فایل‌های کلان"
    : isRent
      ? "خانه‌های رهن و اجاره"
      : "خرید ملک در ساری";
  return `<div class="search-heading-surface"><header class="search-results-heading"><h1>${esc(title)}</h1><p>فایل‌های نمونه ساری و اطراف</p><a class="outline" href="${url("need")}">ملک مناسب من</a></header></div><div class="search-filter-surface"><div class="search-filter-inner">${searchFilters(f)}</div></div><div class="search-layout ${params.get("map") === "hide" ? "without-map" : ""}"><div class="search-list"><div class="results-toolbar"><span><b>${fa(all.length)}</b> فایل نمونه</span><div><a class="reset-link" href="${url("search",{mode:f.mode,...(f.premium?{premium:"1"}:{})})}">پاک کردن فیلترها</a><label class="sort-label">مرتب‌سازی <select id="sort">${option("", "جدیدترین", f.sort)}${option("price-asc", "قیمت کمتر", f.sort)}${option("price-desc", "قیمت بیشتر", f.sort)}${option("area", "متراژ بیشتر", f.sort)}</select></label><button class="text-button" id="map-toggle">${params.get("map") === "hide" ? "نمایش نقشه" : "پنهان کردن نقشه"}</button></div></div>${rows.length ? `<div class="listing-grid">${rows.map(card).join("")}</div>` : empty("هنوز فایلی با این شرایط نداریم", "می‌توانید فیلترها را کمتر کنید یا درخواست خود را ثبت کنید.", url("need"), "ثبت درخواست ملک")}<nav class="pagination" aria-label="صفحات نتایج">${Array.from({ length: Math.ceil(all.length / 6) }, (_, i) => `<a class="${i + 1 === page ? "current" : ""}" aria-label="صفحه ${fa(i + 1)}" href="?${new URLSearchParams({ ...f, p: i + 1 })}">${fa(i + 1)}</a>`).join("")}</nav>${notice()}</div>${params.get("map") === "hide" ? "" : map(all, f)}</div>`;
}
export function propertyPage(params) {
  const p = properties.find((x) => x.id === params.get("id"));
  if (!p)
    return empty(
      "این ملک پیدا نشد",
      "شاید نشانی نادرست باشد یا فایل دیگر در دسترس نباشد.",
    );
  const tab = params.get("tab") || "photos";
  return `<div class="detail-top"><a class="text-link" href="${url("search", { mode: p.mode })}">← بازگشت به جست‌وجو</a><span class="sample-label">${p.id} · فایل نمونه</span></div><div class="gallery"><button class="gallery-main" data-gallery="0"><img src="${esc(p.image)}" alt="${esc(p.title)}"></button>${p.photos
    .slice(1)
    .map(
      (src, i) =>
        `<button data-gallery="${i + 1}"><img src="${esc(src)}" alt="تصویر نمونه ${i + 2}"></button>`,
    )
    .join(
      "",
    )}<button class="all-photos" data-gallery="0">نمایش همه تصاویر</button></div><div class="detail-layout"><div><div class="page-heading"><div><div class="eyebrow">ساری / ${esc(p.location)}</div><h1>${esc(p.title)}</h1><p>${fa(p.area)} متر${p.beds ? " · " + fa(p.beds) + " خواب" : ""}${p.age === null ? "" : p.age ? " · " + fa(p.age) + " سال ساخت" : " · نوساز"}</p></div></div><nav class="tabs">${[
    ["photos", "معرفی و تصاویر"],
    ["passport", "شناسنامه و کارشناسی"],
    ["plan", "پلان"],
    ["video", "ویدئو"],
  ]
    .map(
      ([key, label]) =>
        `<a class="${key === tab ? "active" : ""}" href="${url("property", { id: p.id, tab: key })}">${label}</a>`,
    )
    .join("")}</nav>${
    tab === "plan"
      ? `<section class="content-card"><h2>پلان نمایشی</h2><p>این طرح شماتیک است و نقشه واقعی این ملک نیست.</p><div class="floor-plan"><div class="plan-living">پذیرایی</div><div>خواب اول</div><div>خواب دوم</div><div>آشپزخانه</div><div>ورودی / سرویس</div></div></section>`
      : tab === "video"
        ? `<section class="content-card">${empty("ویدئوی این فایل هنوز موجود نیست", "برای این فایل نمونه ویدئویی بارگذاری نشده است.", url("visit", { id: p.id }), "درخواست بازدید")}</section>`
        : `<section class="content-card"><h2>${tab === "passport" ? "شناسنامه ملک" : "درباره این خانه"}</h2><p>${esc(p.description)}</p><dl class="facts">${[
            ["نوع ملک", p.type],
            ["متراژ", fa(p.area) + " متر"],
            ...(p.type === "زمین"
              ? []
              : [
                  ["تعداد خواب", p.beds ? fa(p.beds) : "ندارد"],
                  ["طبقه", p.floor === 0 ? "همکف" : fa(p.floor)],
                  ["سن بنا", p.age ? fa(p.age) + " سال" : "نوساز"],
                ]),
            ["وضعیت سند", p.document],
            ...(p.type === "زمین"
              ? [
                  ["کاربری", "نیازمند استعلام"],
                  ["ضوابط ساخت", "نیازمند بررسی"],
                ]
              : [
                  ["پارکینگ", p.parking ? "دارد" : "ندارد"],
                  ["آسانسور", p.elevator ? "دارد" : "ندارد"],
                  ["انباری", p.storage ? "دارد" : "ندارد"],
                ]),
          ]
            .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
            .join(
              "",
            )}</dl></section><section class="content-card"><h2>نگاه کارشناسی زمینکس</h2><p>گزارش نمونه؛ برای بررسی واقعی، بازدید و ارزیابی مدارک لازم است.</p><div class="assessment"><div><h3>نقاط قوت</h3><ul>${p.strengths.map((t) => `<li>${t}</li>`).join("")}</ul></div><div><h3>موارد قابل بررسی</h3><ul>${p.limitations.map((t) => `<li>${t}</li>`).join("")}</ul></div></div></section>`
  }<section class="content-card"><h2>درباره محله</h2><p>آشنایی با بافت محله و دسترسی‌ها قبل از انتخاب خانه.</p><a class="text-link" href="${url("neighborhoods")}">محله‌شناس زمینکس ←</a><p class="muted">نشانی دقیق این فایل نمایشی منتشر نشده است.</p></section></div><aside class="purchase-panel"><div class="price ${p.mode === "rent" ? "rent-price" : ""}">${money(p)}</div><p>${p.mode === "buy" ? "قیمت پیشنهادی نمونه" : "شرایط پیشنهادی نمونه"}</p><a class="primary" href="${url("visit", { id: p.id })}">درخواست بازدید</a><a class="outline" href="${url("contact", { property: p.id })}">پرسش درباره این ملک</a><div class="button-pair"><button data-save="${p.id}" class="text-button">${read("favorites").includes(p.id) ? "♥ ذخیره شده" : "♡ ذخیره"}</button><button data-compare="${p.id}" class="text-button">＋ مقایسه</button><button class="text-button" data-share>اشتراک</button></div><small>ثبت درخواست به معنای تأیید زمان بازدید نیست.</small><div class="sample-label">تصاویر و اطلاعات این فایل نمونه هستند.</div></aside></div><section class="similar-section"><h2>گزینه‌های مشابه</h2><div class="listing-grid">${properties
    .filter((x) => x.mode === p.mode && x.id !== p.id)
    .slice(0, 3)
    .map(card)
    .join("")}</div></section>${notice()}`;
}
export function favoritesPage() {
  const ids = read("favorites");
  const rows = properties.filter((p) => ids.includes(p.id));
  return `${heading("خانه‌های ذخیره‌شده", "فایل‌هایی که برای بررسی دوباره کنار گذاشته‌اید.")}<div class="listing-grid">${rows.map(card).join("")}</div>${rows.length ? "" : empty("هنوز خانه‌ای ذخیره نکرده‌اید", "در صفحه جست‌وجو، نشان قلب کنار تصویر ملک را انتخاب کنید.")}<div class="section-divider"></div>${heading("جست‌وجوهای ذخیره‌شده", "با یک کلیک به شرایط قبلی برگردید.")}<div class="saved-searches">${
    read("searches")
      .map(
        (s, i) =>
          `<div class="saved-search"><div><h3>${esc(s.name)}</h3><p>${s.filters.mode === "rent" ? "رهن و اجاره" : "خرید"} · ساری</p></div><a class="outline" href="${url("search", s.filters)}">نمایش نتایج</a><button class="text-button" data-delete-search="${i}">حذف</button></div>`,
      )
      .join("") ||
    '<p class="muted">از صفحه جست‌وجو می‌توانید شرایط خود را ذخیره کنید.</p>'
  }</div>${notice()}`;
}
export function comparePage() {
  const rows = compareIds(read("compare"), properties).map((id) =>
    properties.find((p) => p.id === id),
  );
  return `${heading("مقایسه املاک", "تفاوت‌ها را کنار هم ببینید؛ حداکثر سه فایل.", `<a class="outline" href="${url("search")}">افزودن ملک</a>`)}${
    rows.length
      ? `<div class="table-scroll"><table class="compare-table"><thead><tr><th>ویژگی</th>${rows.map((p) => `<th><img src="${esc(p.image)}" alt="${esc(p.title)}"><a href="${url("property", { id: p.id })}">${esc(p.title)}</a><button class="text-button" data-compare="${p.id}">حذف از مقایسه ×</button></th>`).join("")}</tr></thead><tbody>${[
          ["معامله", (p) => (p.mode === "buy" ? "خرید" : "رهن و اجاره")],
          ["قیمت / شرایط", money],
          ["متراژ", (p) => fa(p.area) + " متر"],
          ["خواب", (p) => fa(p.beds)],
          ["محله", (p) => esc(p.location)],
          ["سن بنا", (p) => (p.age ? fa(p.age) + " سال" : "نوساز")],
          ["پارکینگ", (p) => (p.parking ? "دارد" : "ندارد")],
          ["آسانسور", (p) => (p.elevator ? "دارد" : "ندارد")],
          ["انباری", (p) => (p.storage ? "دارد" : "ندارد")],
        ]
          .map(
            ([k, fn]) =>
              `<tr><th>${k}</th>${rows.map((p) => `<td>${fn(p)}</td>`).join("")}</tr>`,
          )
          .join(
            "",
          )}<tr><th>قدم بعدی</th>${rows.map((p) => `<td><a class="primary" href="${url("visit", { id: p.id })}">درخواست بازدید</a></td>`).join("")}</tr></tbody></table></div>`
      : empty(
          "ملکی برای مقایسه انتخاب نشده",
          "از روی کارت ملک، گزینه «مقایسه» را بزنید.",
        )
  }<div class="content-card"><h2>چطور تصمیم بگیرم؟</h2><p>ویژگی‌های ضروری خود را جدا از ترجیحات بررسی کنید. مبلغ ودیعه با قیمت خرید قابل مقایسه مستقیم نیست؛ درباره شرایط اجاره به مبلغ ماهانه هم توجه کنید.</p></div>${notice()}`;
}
export function visitPage(params) {
  const p = properties.find((x) => x.id === params.get("id"));
  if (!p)
    return empty(
      "ابتدا ملک را انتخاب کنید",
      "برای ثبت درخواست بازدید از صفحه ملک وارد شوید.",
    );
  return `${heading("درخواست بازدید", "زمان پیشنهادی خود را انتخاب کنید؛ درخواست تا هماهنگی زمینکس در انتظار بررسی می‌ماند.")}<div class="form-layout"><form id="visit-form" class="content-card form-grid"><input type="hidden" name="propertyId" value="${p.id}"><label>نام و نام خانوادگی<input name="name" required autocomplete="name"></label><label>شماره موبایل<input name="phone" required inputmode="tel" autocomplete="tel" placeholder="۰۹۱۲۱۲۳۴۵۶۷"></label><label>روز پیشنهادی<input name="date" type="date" required min="${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" })}"><small>انتخاب تاریخ در تقویم دستگاه انجام می‌شود.</small></label><label>ساعت پیشنهادی<select name="time" required><option value="">انتخاب ساعت</option>${["10:00", "12:00", "16:00", "18:00"].map((t) => `<option>${t}</option>`).join("")}</select></label><label class="span-all">توضیحات<textarea name="note" maxlength="1000" placeholder="اگر برای بازدید نکته‌ای دارید، بنویسید."></textarea></label><label class="check-label span-all"><input type="checkbox" required>می‌دانم این درخواست نمونه فقط در همین مرورگر ذخیره می‌شود.</label><div id="form-errors" class="form-errors span-all" role="alert"></div><button class="primary span-all">ثبت درخواست نمونه</button></form><aside>${card(p)}</aside></div>${notice()}`;
}
