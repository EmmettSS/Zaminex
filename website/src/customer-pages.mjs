import { recommendationFiles, filterProperties } from "./domain.mjs";
import { properties } from "./data.mjs";
import { esc, url, read, fa, heading, empty, notice, card } from "./shared.mjs";
function watchlistSuggestions() {
  if (!read("alerts", {}).enabled)
    return '<p class="muted">نمایش پیشنهادها غیرفعال است.</p>';
  const searches = read("searches");
  if (!searches.length)
    return `<p>ابتدا شرایط جست‌وجوی خود را ذخیره کنید.</p><a class="outline" href="${url("search")}">انتخاب شرایط جست‌وجو</a>`;
  return `<h3>فایل‌های سازگار با جست‌وجوهای شما</h3><p class="muted">نتایج از داده‌های نمونه فعلی‌اند؛ اعلان یا زمان‌بندی واقعی اجرا نمی‌شود.</p>${searches
    .map((s) => {
      const rows = filterProperties(
        recommendationFiles(properties, read("visits")),
        s.filters,
      );
      return `<section><h3>${esc(s.name)} · ${fa(rows.length)} فایل</h3><div class="listing-grid">${rows.slice(0, 3).map(card).join("")}</div>${rows.length ? `<a class="text-link" href="${url("search", s.filters)}">تمام نتایج این جست‌وجو ←</a>` : '<p class="muted">فعلاً فایل سازگاری نداریم.</p>'}</section>`;
    })
    .join("")}`;
}
export function accountPage(params) {
  const section =
    params.get("section") || (params.get("created") ? "requests" : "overview");
  const visits = read("visits");
  const needs = read("needs");
  return `${heading("حساب من", "درخواست‌ها و انتخاب‌های شما در این مرورگر")}<div class="account-layout"><nav class="account-nav">${[
    ["overview", "داشبورد"],
    ["requests", "درخواست‌ها و بازدیدها"],
    ["favorites", "علاقه‌مندی‌ها"],
    ["alerts", "دیده‌بان ملک"],
    ["profile", "اطلاعات من"],
    ["messages", "پیام‌های من"],
  ]
    .map(
      ([key, label]) =>
        `<a class="${section === key ? "active" : ""}" href="${key === "favorites" ? url("favorites") : url("account", { section: key })}">${label}</a>`,
    )
    .join("")}</nav><div>${
    section === "overview"
      ? `<section class="content-card"><h2>${esc(read("profile", {}).name || "همراه زمینکس")}، خوش آمدید</h2><p>انتخاب‌های ذخیره‌شده و مسیر درخواست‌هایتان را اینجا مرور کنید.</p><div class="stat-grid"><div><strong>${fa(read("favorites").length)}</strong><span>ملک ذخیره‌شده</span></div><div><strong>${fa(visits.filter((v) => v.status !== "cancelled").length)}</strong><span>درخواست بازدید</span></div><div><strong>${fa(needs.length)}</strong><span>درخواست ملک</span></div><div><strong>${fa(read("searches").length)}</strong><span>جست‌وجوی ذخیره‌شده</span></div></div></section><div class="button-pair"><a class="outline" href="${url("account", { section: "requests" })}">پیگیری درخواست‌ها</a><a class="primary" href="${url("need")}">ملک مناسب من</a></div><section class="content-card"><h2>آخرین وضعیت</h2>${visits[0] ? `<p>درخواست بازدید ${esc(visits[0].propertyId)}: ${visits[0].status === "cancelled" ? "لغوشده" : "در انتظار هماهنگی"}.</p>` : "<p>هنوز درخواست بازدیدی ثبت نکرده‌اید.</p>"}${needs[0] ? `<a class="text-link" href="${url("matches", { id: needs[0].id })}">پیشنهادهای درخواست اخیر من ←</a>` : ""}</section><h2>برای بررسی بعدی</h2><div class="listing-grid">${properties
          .filter((p) => p.mode === "buy")
          .slice(0, 2)
          .map(card)
          .join("")}</div>`
      : section === "requests"
        ? `<div class="results-toolbar"><h2>بازدیدهای من</h2><a class="outline" href="${url("search")}">انتخاب خانه</a></div>${
            visits.length
              ? visits
                  .map((v) => {
                    const p = properties.find((p) => p.id === v.propertyId);
                    return `<article class="request-card"><h3>${esc(p?.title || v.propertyId)}</h3><div class="request-meta"><span>${esc(new Date(v.date + "T12:00:00").toLocaleDateString("fa-IR"))} · ${esc(v.time)}</span><span>کد پیگیری: ${esc(v.id)}</span><span class="status-pill ${v.status === "cancelled" ? "cancelled" : ""}">${v.status === "cancelled" ? "لغو شده" : "در انتظار هماهنگی"}</span></div><div class="progress-track"><span class="done">ثبت درخواست</span><span>هماهنگی</span><span>بازدید</span><span>بازخورد</span></div>${v.note ? `<p class="muted">${esc(v.note)}</p>` : ""}<div class="button-pair"><a class="text-button" href="${url("property", { id: v.propertyId })}">مشاهده ملک</a>${v.status !== "cancelled" ? `<button class="text-button" data-cancel-visit="${esc(v.id)}">لغو درخواست</button><a class="text-button" href="${url("feedback", { id: v.id })}">ثبت یادداشت بازدید</a>` : ""}</div>${v.feedback ? `<p class="muted">یادداشت شما: ${esc(v.feedback)}</p>` : ""}</article>`;
                  })
                  .join("")
              : empty(
                  "هنوز بازدیدی ثبت نکرده‌اید",
                  "از صفحه هر ملک می‌توانید زمان پیشنهادی بازدید را انتخاب کنید.",
                )
          }<h2>درخواست‌های ملک من</h2>${needs.map((n) => `<article class="request-card"><h3>${n.mode === "rent" ? "درخواست اجاره" : "درخواست خرید"} ${esc(n.type)}</h3><p class="muted">${esc(n.location || "ساری")} · حداقل ${fa(n.area)} متر · ${fa(n.beds)} خواب</p><span class="status-pill">ثبت‌شده در این مرورگر</span><a class="text-button" href="${url("matches", { id: n.id })}">مشاهده پیشنهادها</a></article>`).join("") || '<p class="muted">هنوز درخواستی برای یافتن ملک ثبت نشده است.</p>'}`
        : section === "messages"
          ? `<section class="content-card"><h2>پیام‌های من</h2><p>پیام‌های ثبت‌شده شما در نسخه نمایشی؛ پاسخی از مجموعه دریافت نمی‌شود.</p>${
              read("messages")
                .map(
                  (m) =>
                    `<article class="request-card"><h3>${esc(m.topic)}</h3><p>${esc(m.message)}</p><span class="sample-label">${esc(m.id)} · ذخیره محلی</span></article>`,
                )
                .join("") || '<p class="muted">هنوز پیامی ثبت نشده است.</p>'
            }<a class="outline" href="${url("contact")}">ثبت پیام جدید</a></section>`
          : section === "alerts"
            ? `<section class="content-card"><h2>دیده‌بان ملک</h2><p>جست‌وجوهای ذخیره‌شده و تنظیمات دلخواهتان را مدیریت کنید. این نسخه پیامک یا اعلان بیرون از مرورگر ارسال نمی‌کند.</p><a class="outline" href="${url("favorites")}">جست‌وجوهای ذخیره‌شده</a><form id="alerts-form" class="form-grid"><label class="check-label span-all"><input type="checkbox" name="enabled" ${read("alerts", {}).enabled ? "checked" : ""}>نمایش پیشنهادهای سازگار در حساب نمایشی من</label><label>بازه دلخواه<select name="frequency"><option value="daily">روزانه</option><option value="weekly" ${read("alerts", {}).frequency === "weekly" ? "selected" : ""}>هفتگی</option></select></label><button class="primary">ذخیره تنظیمات</button></form>${watchlistSuggestions()}</section>`
            : `<section class="content-card"><h2>اطلاعات من</h2><p>برای استفاده از این نسخه، حساب واقعی ساخته نمی‌شود. اطلاعات زیر فقط در دستگاه شماست.</p><form id="profile-form" class="form-grid"><label>نام و نام خانوادگی<input name="name" required value="${esc(read("profile", {}).name || "")}"></label><label>موبایل<input name="phone" inputmode="tel" value="${esc(read("profile", {}).phone || "")}"></label><button class="primary">ذخیره اطلاعات</button></form></section>`
  }</div></div>${notice()}`;
}
export function needPage(params = new URLSearchParams()) {
  const mode = params.get("mode") === "rent" ? "rent" : "buy";
  return `${heading("ملک مناسب من", "اولویت‌هایتان را بگویید؛ فایل‌های نمونه را بر اساس همان معیارها مرتب می‌کنیم.")}<div class="form-layout"><form id="need-form" class="content-card form-grid"><label>نوع معامله<select name="mode"><option value="buy">خرید</option><option value="rent" ${mode === "rent" ? "selected" : ""}>رهن و اجاره</option></select></label><label>نوع ملک<select name="type"><option value="">فرقی ندارد</option>${["آپارتمان", "ویلا", "ویلایی", "زمین", "تجاری"].map((t) => `<option ${params.get("type") === t ? "selected" : ""}>${t}</option>`).join("")}</select></label><label>محله ترجیحی<input name="location" value="${esc(params.get("location") || "")}" placeholder="مثلاً بلوار فرهنگ"></label><label>حداقل متراژ<input name="area" type="number" min="20" max="10000" value="90" required></label><label>حداقل خواب<select name="beds"><option value="0">بدون محدودیت</option><option value="1">۱</option><option value="2" selected>۲</option><option value="3">۳</option><option value="4">۴</option></select></label><label>بودجه خرید یا ودیعه (تومان)<input name="budget" inputmode="numeric" required placeholder="مثلاً ۷۰۰۰۰۰۰۰۰۰"></label><label>سقف اجاره ماهانه (برای اجاره)<input name="monthly" inputmode="numeric" placeholder="تومان"></label><label>نام شما<input name="name" required value="${esc(read("profile", {}).name || "")}"></label><fieldset class="span-all"><legend>شرایط ضروری</legend><label class="check-label"><input type="checkbox" name="parking">پارکینگ</label><label class="check-label"><input type="checkbox" name="elevator">آسانسور</label><label class="check-label"><input type="checkbox" name="storage">انباری</label></fieldset><div id="form-errors" class="form-errors span-all" role="alert"></div><button class="primary span-all">ثبت نیاز و دیدن پیشنهادها</button></form><aside class="content-card"><h2>چطور پیشنهاد می‌دهیم؟</h2><p>اول بودجه، نوع معامله و شرایط ضروری را بررسی می‌کنیم. سپس بر اساس نزدیکی محله، متراژ و تعداد خواب، فایل‌های سازگار را مرتب می‌کنیم.</p><p>این نسخه از قواعد ساده و شفاف استفاده می‌کند؛ تحلیل هوش مصنوعی واقعی اجرا نمی‌شود.</p></aside></div>${notice()}`;
}
export function matchesPage(params) {
  const n = read("needs").find((n) => n.id === params.get("id"));
  if (!n)
    return empty(
      "درخواست شما پیدا نشد",
      "یک درخواست جدید ثبت کنید.",
      url("need"),
      "ثبت درخواست",
    );
  const eligible = recommendationFiles(properties, read("visits")).filter(
    (p) =>
      p.mode === n.mode &&
      p.area >= n.area &&
      p.beds >= n.beds &&
      (!n.type || p.type === n.type) &&
      (p.price ?? p.deposit) <= n.budget &&
      (p.mode !== "rent" || p.rent <= n.monthly) &&
      ["parking", "elevator", "storage"].every((k) => !n[k] || p[k]),
  );
  const scored = eligible
    .map((p) => ({
      ...p,
      score:
        (p.area >= n.area ? 1 : 0) +
        (p.beds >= n.beds ? 1 : 0) +
        (n.location && p.location.includes(n.location) ? 1 : 0),
    }))
    .sort((a, b) => b.score - a.score);
  return `${heading("پیشنهادهای مناسب شما", "بر اساس بودجه و شرایط ضروری درخواست شما؛ این رتبه‌بندی نمونه و مبتنی بر قواعد ساده است.", `<a class="outline" href="${url("need")}">ثبت نیاز جدید</a>`)}<div class="content-card"><p>بودجه: ${fa(n.budget)} تومان · حداقل ${fa(n.area)} متر · ${fa(n.beds)} خواب · ${esc(n.location || "همه محله‌ها")}</p><p>شرایط ضروری: ${
    [
      ["parking", "پارکینگ"],
      ["elevator", "آسانسور"],
      ["storage", "انباری"],
    ]
      .filter(([k]) => n[k])
      .map(([, l]) => l)
      .join("، ") || "انتخاب نشده"
  }</p><p class="muted">ملک‌هایی که در یادداشت بازدید کنار گذاشته‌اید، در این پیشنهادها نمایش داده نمی‌شوند. برای بازگرداندن، همان یادداشت را ویرایش کنید.</p></div><div class="listing-grid">${scored.map((p) => `<div><p class="match-reason">${p.area >= n.area ? "✓ متراژ مورد نظر" : "متراژ کمتر از ترجیح شما"} · ${p.beds >= n.beds ? "✓ خواب کافی" : "خواب کمتر از ترجیح شما"}</p>${card(p)}</div>`).join("")}</div>${scored.length ? "" : empty("فعلاً فایل سازگار نداریم", "درخواست شما ذخیره شد. می‌توانید با تغییر شرایط ضروری، گزینه‌های بیشتری بررسی کنید.", url("need"), "بازبینی نیازها")}${notice()}`;
}
export function feedbackPage(params) {
  const v = read("visits").find((v) => v.id === params.get("id"));
  if (!v || v.status === "cancelled")
    return empty(
      "درخواست فعال پیدا نشد",
      "به حساب خود برگردید.",
      url("account"),
      "حساب من",
    );
  return `${heading("یادداشت و بازخورد بازدید", "نظر شما به انتخاب بهتر خانه بعدی کمک می‌کند.")}<form id="feedback-form" class="content-card form-grid"><input type="hidden" name="id" value="${esc(v.id)}"><p class="muted span-all">درخواست هنوز در انتظار هماهنگی است؛ فعلاً می‌توانید یادداشت خود را ثبت کنید.</p><label>موضوع اصلی<select name="reason">${["نورگیری", "قیمت", "نقشه", "محله", "سایر موارد"].map((r) => `<option ${v.reason === r ? "selected" : ""}>${r}</option>`).join("")}</select></label><label class="span-all">یادداشت شما<textarea name="feedback" required maxlength="1000">${esc(v.feedback || "")}</textarea></label><label class="check-label span-all"><input type="checkbox" name="exclude" ${v.exclude ? "checked" : ""}>این ملک در پیشنهادهای بعدی من نمایش داده نشود</label><p class="muted span-all">این انتخاب فقط پیشنهادهای فرم نیاز و چت را تغییر می‌دهد؛ با برداشتن تیک می‌توانید ملک را برگردانید.</p><button class="primary span-all">ذخیره بازخورد</button></form>${notice()}`;
}
