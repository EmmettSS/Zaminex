import { properties } from "./data.mjs";
import { esc, url, read, fa, heading, notice, empty } from "./shared.mjs";
export function ownerPage(params) {
  const step = Math.min(4, Math.max(1, Number(params.get("step")) || 1));
  const d = read("ownerDraft", {});
  return `${heading("ملک خود را به زمینکس بسپارید", "اطلاعات را در چهار قدم ثبت کنید. پیش‌نویس با جابه‌جایی میان مراحل حفظ می‌شود.", `<a class="outline" href="${url("owner-dashboard")}">پرونده‌های من</a>`)}<div class="progress-track owner-steps">${["نوع درخواست", "مشخصات ملک", "تصاویر و توضیحات", "بازبینی و ثبت"].map((s, i) => `<span class="${i < step ? "done" : ""}">${fa(i + 1)}. ${s}</span>`).join("")}</div><div class="form-layout"><form id="owner-form" data-step="${step}" class="content-card form-grid">${
    step === 1
      ? `<label>خدمت مورد نظر<select name="service"><option value="sale">فروش ملک</option><option value="rent" ${d.service === "rent" ? "selected" : ""}>رهن و اجاره</option></select></label><label>نوع ملک<select name="type">${["آپارتمان", "ویلا", "زمین", "تجاری"].map((t) => `<option ${d.type === t ? "selected" : ""}>${t}</option>`).join("")}</select></label><label>نام مالک یا نماینده<input name="name" required value="${esc(d.name || "")}"></label><label>شماره موبایل<input name="phone" required inputmode="tel" value="${esc(d.phone || "")}"></label>`
      : step === 2
        ? `<label>محله<input name="location" required value="${esc(d.location || "")}" placeholder="محله ملک در ساری"></label><label>متراژ<input name="area" type="number" min="1" max="1000000" required value="${esc(d.area || "")}"></label><label>تعداد خواب<select name="beds">${[0, 1, 2, 3, 4, 5].map((v) => `<option value="${v}" ${Number(d.beds) === v ? "selected" : ""}>${fa(v)}</option>`).join("")}</select></label><label>سن بنا<input name="age" type="number" min="0" max="200" value="${esc(d.age || "0")}"></label><label>${d.service === "rent" ? "ودیعه پیشنهادی" : "قیمت پیشنهادی"} (تومان)<input name="price" required inputmode="numeric" value="${esc(d.price || "")}"></label>${d.service === "rent" ? `<label>اجاره ماهانه (تومان)<input name="monthly" required inputmode="numeric" value="${esc(d.monthly || "0")}"></label>` : ""}<label>وضعیت سند<select name="document">${["سند تک‌برگ", "سند دفترچه‌ای", "سایر / نیاز به بررسی"].map((t) => `<option ${d.document === t ? "selected" : ""}>${t}</option>`).join("")}</select></label><label>نشانی کلی<input name="address" value="${esc(d.address || "")}" placeholder="نشانی دقیق برای نمایش عمومی نیست"></label>`
        : step === 3
          ? `<label class="span-all">عنوان ملک<input name="title" required maxlength="100" value="${esc(d.title || "")}"></label><label class="span-all">تصاویر ملک<input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple><small>حداکثر ۵ تصویر، هر تصویر تا ۴ مگابایت. در این نسخه نام فایل‌ها ثبت می‌شود و تصاویر به سرور ارسال نمی‌شوند.</small></label><p class="muted span-all" id="file-list">${(d.photos || []).map(esc).join("، ") || "تصویری انتخاب نشده است."}</p><label class="span-all">توضیحات<textarea name="description" maxlength="2000">${esc(d.description || "")}</textarea></label>`
          : `<div class="span-all"><h2>پیش از ثبت بررسی کنید</h2><dl class="facts">${[
              ["عنوان", d.title],
              ["خدمت", d.service === "rent" ? "رهن و اجاره" : "فروش"],
              ["نوع ملک", d.type],
              ["محله", d.location],
              ["متراژ", fa(d.area) + " متر"],
              [
                d.service === "rent" ? "ودیعه پیشنهادی" : "قیمت پیشنهادی",
                fa(d.price) + " تومان",
              ],
              ...(d.service === "rent"
                ? [
                    [
                      "اجاره ماهانه",
                      Number(d.monthly) === 0
                        ? "رهن کامل"
                        : fa(d.monthly) + " تومان",
                    ],
                  ]
                : []),
              ["سند", d.document],
              ["نام ثبت‌کننده", d.name],
              ["تصاویر انتخاب‌شده", fa((d.photos || []).length)],
            ]
              .map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`)
              .join(
                "",
              )}</dl><p class="muted">${esc(d.description || "")}</p></div><label class="check-label span-all"><input type="checkbox" required>اطلاعات را بررسی کرده‌ام و می‌دانم ثبت این درخواست نمونه به معنی انتشار آگهی نیست.</label>`
  }<div id="form-errors" role="alert" class="form-errors span-all"></div><div class="button-pair span-all">${step > 1 ? `<a class="outline" href="${url("owner", { step: step - 1 })}">مرحله قبل</a>` : ""}<button class="primary">${step === 4 ? "ثبت درخواست نمونه" : "ذخیره و ادامه"}</button></div></form><aside class="content-card"><h2>فروش با همراهی زمینکس</h2><p>ثبت اطلاعات، بررسی مدارک و کارشناسی، آماده‌سازی معرفی ملک و پیگیری درخواست‌ها، مسیر عرضه را روشن می‌کند.</p><a class="text-link" href="${url("valuation")}">درخواست کارشناسی قیمت ←</a><br><a class="text-link" href="${url("fast-sale")}">آشنایی با طرح فروش فوری ←</a></aside></div>${notice()}`;
}
export function ownerDashboard() {
  const rows = read("ownerRequests");
  return `${heading("پرونده فروش ملک من", "وضعیت درخواست‌های مالک در این مرورگر", `<a class="primary" href="${url("owner")}">ثبت ملک جدید</a>`)}${
    rows
      .map(
        (r) =>
          `<article class="content-card"><div class="section-title"><h2>${esc(r.title)}</h2><span class="status-pill">در انتظار بررسی</span></div><p>${esc(r.location)} · ${fa(r.area)} متر · ${r.service === "rent" ? "رهن و اجاره" : "فروش"} · ${r.service === "rent" ? `ودیعه ${fa(r.price)} تومان · ${Number(r.monthly) === 0 ? "رهن کامل" : `اجاره ماهانه ${fa(r.monthly)} تومان`}` : `${fa(r.price)} تومان`}</p><div class="progress-track"><span class="done">ثبت درخواست</span><span>بررسی و کارشناسی</span><span>آماده‌سازی معرفی</span><span>عرضه ملک</span></div><div class="stat-grid">${[
            ["بازدید صفحه", "۰"],
            ["درخواست‌ها", "۰"],
            ["بازدید حضوری", "۰"],
            ["پیشنهاد معامله", "۰"],
          ]
            .map(
              ([k, v]) => `<div><strong>${v}</strong><span>${k}</span></div>`,
            )
            .join(
              "",
            )}</div><p class="muted">اقدام بعدی: بررسی اطلاعات و هماهنگی کارشناسی. این نسخه به مجموعه متصل نیست و پیگیری واقعی انجام نمی‌شود.</p><small>شناسه: ${esc(r.id)}</small></article>`,
      )
      .join("") ||
    empty(
      "هنوز ملکی ثبت نکرده‌اید",
      "مشخصات ملک را وارد کنید تا پرونده نمونه آن ساخته شود.",
      url("owner"),
      "سپردن ملک",
    )
  }<section class="content-card"><h2>درخواست‌های کارشناسی</h2>${
    read("valuations")
      .map(
        (v) =>
          `<p class="muted">${esc(v.location)} · ${fa(v.area)} متر · ${esc(v.id)} · در انتظار بررسی</p>`,
      )
      .join("") || '<p class="muted">درخواست کارشناسی ثبت نشده است.</p>'
  }</section>${notice()}`;
}
export function valuationPage(params) {
  const fast = params.get("page") === "fast-sale";
  return `${heading(fast ? "فروش فوری؛ طرح ۷۲ ساعته" : "کارشناسی قیمت ملک", fast ? "برای مالکانی که سرعت فروش را بر حداکثر قیمت ترجیح می‌دهند." : "ارزیابی دقیق از شناخت ملک و بررسی مدارک شروع می‌شود.")}<div class="editorial-hero"><img src="assets/hero.png" alt="خانه در خیابانی سرسبز؛ تصویر مفهومی"><div><h2>${fast ? "زمان برای شما ارزشمند است." : "قیمت‌گذاری، اولین قدم تصمیم درست است."}</h2><p>${fast ? "در این طرح، پیشنهاد فروش با ۲۰ تا ۳۰ درصد کمتر از ارزش کارشناسی بازار و پس از توافق مالک بررسی می‌شود." : "اطلاعات ملک، شرایط محله، مدارک و فایل‌های قابل مقایسه باید هم‌زمان بررسی شوند."}</p>${fast ? '<strong class="muted">فروش در ۷۲ ساعت تضمین قطعی نیست و به شرایط ملک و تأیید بررسی وابسته است.</strong>' : "<p>در نسخه نمایشی برآورد خودکار یا ارزش‌گذاری واقعی ارائه نمی‌شود.</p>"}</div></div><div class="form-layout"><form id="valuation-form" class="content-card form-grid"><input type="hidden" name="service" value="${fast ? "fast-sale" : "valuation"}"><label>نام و نام خانوادگی<input name="name" required></label><label>شماره موبایل<input name="phone" inputmode="tel" required></label><label>محله<input name="location" required></label><label>متراژ<input name="area" type="number" min="1" max="1000000" required></label><label>نوع ملک<select name="type"><option>آپارتمان</option><option>ویلا</option><option>زمین</option><option>تجاری</option></select></label><label>قیمت مورد انتظار (تومان)<input name="expected" inputmode="numeric" required></label><label class="span-all">توضیحات<textarea name="note" maxlength="1500"></textarea></label>${fast ? '<label class="check-label span-all"><input type="checkbox" required>از شرایط تخفیف پیشنهادی آگاه هستم؛ درخواست من صرفاً برای بررسی شرایط است.</label>' : ""}<div id="form-errors" role="alert" class="form-errors span-all"></div><button class="primary span-all">درخواست بررسی نمونه</button></form><aside class="content-card"><h2>مراحل بررسی</h2><ol class="step-list"><li>دریافت اطلاعات اولیه</li><li>بررسی مدارک و بازدید کارشناسی</li><li>ارائه جمع‌بندی و توافق شرایط</li>${fast ? "<li>معرفی به متقاضیان و پیگیری پیشنهادها</li>" : ""}</ol></aside></div>${notice()}`;
}
