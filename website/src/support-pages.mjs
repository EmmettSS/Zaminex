import { esc, url, read, heading, notice } from "./shared.mjs";
const faqs = [
  [
    "زمینکس چه تفاوتی با یک سایت آگهی عمومی دارد؟",
    "هدف زمینکس معرفی فایل‌های بررسی‌شده و همراهی مشتری در مسیر انتخاب است. در نسخه حاضر همه فایل‌ها و گزارش‌ها نمونه‌اند.",
  ],
  [
    "چطور درخواست بازدید ثبت کنم؟",
    "از صفحه ملک، دکمه درخواست بازدید را بزنید و زمان پیشنهادی را وارد کنید. در این نمونه، درخواست در همین مرورگر با وضعیت در انتظار هماهنگی ذخیره می‌شود.",
  ],
  [
    "آیا قیمت‌های سایت قطعی هستند؟",
    "مبالغ فایل‌ها در این نسخه نمونه‌اند. در نسخه واقعی قیمت پیشنهادی و شرایط معامله باید در زمان بررسی تأیید شوند.",
  ],
  [
    "فایل‌های کلان چیست؟",
    "عنوان فایل‌های کلان برای املاک منتخب و پروژه‌هایی با مقیاس یا ویژگی متفاوت استفاده می‌شود و جایگزین عنوان املاک ویژه است.",
  ],
  [
    "فروش در ۷۲ ساعت چگونه انجام می‌شود؟",
    "طرح فروش فوری پس از ارزیابی و توافق درباره شرایط قیمت بررسی می‌شود؛ انجام قطعی معامله در این زمان تضمین نشده است.",
  ],
  [
    "آیا درخواست‌های من به زمینکس ارسال می‌شوند؟",
    "خیر. این نسخه فقط فرانت‌اند است؛ فرم‌ها در مرورگر ذخیره می‌شوند و پیامک، ایمیل یا درخواست واقعی ارسال نمی‌کنند.",
  ],
  [
    "چطور اطلاعات نمایشی را مدیریت کنم؟",
    "از حساب من، علاقه‌مندی‌ها، دیده‌بان و پرونده‌های مالک می‌توانید داده‌های نمونه خود را ببینید. این اطلاعات به مرورگر فعلی وابسته است.",
  ],
];
export function supportPage(params) {
  const page = params.get("page");
  if (page === "about")
    return `${heading("درباره زمینکس", "اعتماد امروز به ما! سرمایه فردای شماست")}<div class="editorial-hero"><img src="assets/hero.png" alt="تصویر مفهومی خانه و محله"><div><h2>شناخت دقیق‌تر، انتخاب روشن‌تر</h2><p>زمینکس برای ساده‌تر کردن مسیر خرید، فروش، رهن و اجاره ملک در ساری شکل می‌گیرد؛ با اطلاعات شفاف، شناخت محله و پیگیری درخواست‌های مشتریان.</p><a class="outline" href="${url("contact")}">ارتباط با زمینکس</a></div></div><div class="criteria">${[
      [
        "معرفی شفاف ملک",
        "نقاط قوت و محدودیت‌ها، مشخصات و شرایط معامله کنار هم دیده می‌شوند.",
      ],
      [
        "انتخاب متناسب با نیاز",
        "بودجه و ویژگی‌های ضروری، مبنای جست‌وجو و پیشنهاد فایل هستند.",
      ],
      ["شناخت محله", "دسترسی‌ها و بافت محله بخشی از تصمیم انتخاب خانه‌اند."],
      [
        "پیگیری روشن",
        "درخواست‌ها و مراحل بررسی باید برای مشتری قابل مشاهده باشند.",
      ],
    ]
      .map(([k, v]) => `<div><h3>${k}</h3><p>${v}</p></div>`)
      .join("")}</div>${notice()}`;
  if (page === "faq")
    return `${heading("پرسش‌های متداول", "پاسخ پرسش‌های رایج درباره استفاده از زمینکس")}<div class="faq-list">${faqs.map(([q, a]) => `<details class="faq-item"><summary>${q}</summary><p>${a}</p></details>`).join("")}</div><section class="content-card"><h2>پاسخ خود را پیدا نکردید؟</h2><a class="outline" href="${url("contact")}">ثبت پرسش</a></section>${notice()}`;
  if (page === "privacy")
    return `${heading("حریم خصوصی نسخه نمایشی", "اطلاعات شما در این نمونه چطور نگه‌داری می‌شود؟")}<article class="article-content"><h2>ذخیره روی همین دستگاه</h2><p>علاقه‌مندی‌ها، درخواست‌ها، اطلاعاتی که در فرم‌ها وارد می‌کنید و تنظیمات، فقط در فضای ذخیره‌سازی مرورگر فعلی نگه‌داری می‌شوند. این نسخه به بک‌اند متصل نیست و حساب واقعی ایجاد نمی‌کند.</p><h2>فرم‌ها و ارسال اطلاعات</h2><p>ثبت فرم به معنی ارسال پیام به مجموعه نیست. در نسخه نمایشی پیامک، ایمیل، پرداخت یا تماس خودکار انجام نمی‌شود. از وارد کردن مدارک یا اطلاعات حساس واقعی خودداری کنید.</p><h2>تصاویر بیرونی</h2><p>بعضی تصاویر نمایشی از منابع تصویر خارجی بارگیری می‌شوند. لوگو، فونت و تصویر اصلی از فایل‌های همین پروژه نمایش داده می‌شوند.</p><h2>کنترل اطلاعات</h2><p>پاک کردن داده‌های سایت در تنظیمات مرورگر، داده‌های نمونه این نسخه را حذف می‌کند. این متن، شرح رفتار فعلی پیش‌نمایش است؛ سیاست حریم خصوصی محصول نهایی باید با خدمات واقعی آن تدوین شود.</p></article>${notice()}`;
  if (page === "login")
    return `${heading("ورود به حساب نمایشی", "این نسخه حساب واقعی یا پیامک تأیید ندارد.")}<div class="form-layout"><form id="demo-account-form" class="content-card form-grid"><label class="span-all">نام نمایشی<input name="name" required value="${esc(read("profile", {}).name || "")}"></label><label class="span-all">شماره موبایل نمونه<input name="phone" inputmode="tel" required value="${esc(read("profile", {}).phone || "")}"></label><div id="form-errors" class="form-errors span-all" role="alert"></div><button class="primary span-all">ادامه در حساب نمایشی</button><p class="muted span-all">کد ورود ارسال نمی‌شود و این اقدام احراز هویت واقعی نیست. همه داده‌ها به همین مرورگر وابسته‌اند.</p></form><aside class="content-card"><h2>انتخاب‌های شما، یک‌جا</h2><p>علاقه‌مندی‌ها، درخواست‌های بازدید و جست‌وجوهای ذخیره‌شده را در حساب نمونه مرور کنید.</p></aside></div>${notice()}`;
  const coop = page === "cooperate";
  return `${heading(coop ? "همکاری با زمینکس" : "ارتباط با زمینکس", coop ? "برای معرفی توانمندی و شروع گفت‌وگو با مجموعه." : "پرسش و درخواست خود را مطرح کنید؛ ثبت این فرم در نسخه فعلی فقط محلی است.")}<div class="form-layout"><form id="contact-form" class="content-card form-grid"><input type="hidden" name="kind" value="${coop ? "cooperation" : "contact"}"><input type="hidden" name="property" value="${esc(params.get("property") || "")}"><label>نام و نام خانوادگی<input name="name" required></label><label>شماره موبایل<input name="phone" inputmode="tel" required></label><label class="span-all">موضوع${coop ? '<select name="topic"><option>همکاری سازندگان</option><option>معرفی پروژه</option><option>همکاری محتوایی</option><option>سایر</option></select>' : `<input name="topic" required value="${esc(params.get("topic") || (params.get("property") ? "پرسش درباره ملک " + params.get("property") : ""))}">`}</label><label class="span-all">پیام شما<textarea name="message" required maxlength="2500"></textarea></label><div id="form-errors" class="form-errors span-all" role="alert"></div><button class="primary span-all">ثبت پیام نمونه</button></form><aside class="contact-info"><h2>زمینکس، ساری</h2><p>برای انتشار شماره تماس، نشانی دفتر و ساعت پاسخ‌گویی، اطلاعات تأییدشده مجموعه لازم است.</p><p class="muted">در این نمونه شماره تلفن و نشانی واقعی درج نشده است.</p><a class="text-link" href="${url("faq")}">پرسش‌های متداول ←</a></aside></div><section class="content-card"><h2>پیام‌های ثبت‌شده من</h2>${
    read("messages")
      .map(
        (m) =>
          `<p class="muted">${esc(m.id)} · ${esc(m.topic)} · ذخیره‌شده در همین مرورگر</p>`,
      )
      .join("") || '<p class="muted">هنوز پیامی ثبت نشده است.</p>'
  }</section>${notice()}`;
}
