import { marketRows } from "./market-data.mjs";
import { filterProperties, parseAmount } from "./domain.mjs";
import { properties, neighborhoods } from "./data.mjs";
import {
  builders,
  opportunities,
  investors,
  articles,
} from "./content-data.mjs";
import { esc, url, read, fa, heading, notice, empty, card } from "./shared.mjs";
export function buildersPage(params) {
  const q = params.get("q") || "";
  const rows = builders.filter((b) =>
    (b.name + " " + b.lead + " " + b.specialty).includes(q),
  );
  return `${heading("سازندگان برتر", "شناخت سازنده، بررسی رزومه و آشنایی با پروژه‌ها")}<form class="filter-bar"><input type="hidden" name="page" value="builders"><label class="query-field">نام یا حوزه فعالیت<input name="q" value="${esc(q)}" placeholder="جست‌وجوی سازنده"></label><button class="primary">جست‌وجو</button></form><div class="content-grid">${rows.map((b) => `<article class="editorial-card people-card"><a href="${url("builder", { id: b.id })}"><img src="${b.photo}" alt="چهره تولیدشده برای پروفایل نمونه سازنده"></a><div class="editorial-body"><span class="sample-label">پروفایل و چهره نمونه</span><h2>${esc(b.name)}</h2><p>${esc(b.lead)} · ${b.specialty}</p><p>${fa(b.experience)} سال سابقه · ${fa(b.projects)} پروژه در رزومه نمونه</p><a class="text-link" href="${url("builder", { id: b.id })}">رزومه و پروژه‌ها ←</a></div></article>`).join("")}</div>${rows.length ? "" : empty("سازنده‌ای پیدا نشد", "عبارت جست‌وجو را تغییر دهید.", url("builders"), "همه سازندگان")}${notice()}`;
}
export function builderPage(params) {
  const b = builders.find((b) => b.id === params.get("id"));
  if (!b)
    return empty(
      "سازنده پیدا نشد",
      "به فهرست سازندگان برگردید.",
      url("builders"),
      "سازندگان",
    );
  return `${heading(b.name, "معرفی و رزومه سازنده؛ اطلاعات و چهره نمونه")}<div class="person-layout"><aside><img src="${b.photo}" alt="چهره تولیدشده برای پروفایل نمونه"><h2>${esc(b.lead)}</h2><p>${esc(b.specialty)} · ساری</p><a class="primary" href="${url("partnership", { builder: b.id })}">درخواست همکاری</a></aside><div><h2>درباره سازنده</h2><p>${esc(b.bio)}</p><div class="stat-grid"><div><strong>${fa(b.experience)}</strong><span>سال سابقه نمونه</span></div><div><strong>${fa(b.projects)}</strong><span>پروژه در رزومه نمونه</span></div></div><h2>مسیر فعالیت</h2>${b.history.map(([year, text]) => `<div class="timeline-item"><h3>${year}</h3><p>${text}</p></div>`).join("")}</div></div><section class="similar-section"><h2>پروژه‌های منتخب رزومه</h2><div class="listing-grid">${b.projectIds.map((id) => card(properties.find((p) => p.id === id))).join("")}</div></section>${notice()}`;
}
export function awardsPage(params) {
  const year = ["1404", "1403"].includes(params.get("year"))
    ? params.get("year")
    : "1404";
  const p = properties.find(
    (p) => p.id === (year === "1404" ? "ZF-1030" : "ZF-1025"),
  );
  return `${heading("برگزیده معماری و ساخت سال", "نمایش پروژه‌های شاخص با معیارهای روشن و داوری تخصصی")}<nav class="filter-tabs">${["1404", "1403"].map((y) => `<a class="${y === year ? "active" : ""}" href="${url("awards", { year: y })}">سال ${fa(y)}</a>`).join("")}</nav><div class="editorial-hero"><img src="${esc(p.image)}" alt="پروژه نمونه معماری"><div><span class="eyebrow">انتخاب نمایشی سال ${fa(year)}</span><h2>${esc(p.title)}</h2><p>این معرفی برای نمایش ساختار بخش جایزه است؛ پروژه و نتیجه داوری واقعی نیستند.</p><a class="outline" href="${url("property", { id: p.id })}">معرفی پروژه</a></div></div><h2>معیارهای بررسی</h2><div class="criteria">${[
    [
      "معماری و کیفیت فضا",
      "نقشه، نور طبیعی، تناسب فضاها و توجه به زندگی روزمره.",
    ],
    ["کیفیت ساخت", "مستندات فنی و کیفیت اجرای اجزای ساختمان با بررسی متخصص."],
    ["توجه به محیط", "پاسخ به اقلیم، زمینه محله و مصرف منابع در طراحی."],
    [
      "شفافیت ارزیابی",
      "معیارهای اعلام‌شده، مستندات پروژه و جمع‌بندی هیئت داوری.",
    ],
  ]
    .map(([k, v]) => `<div><h3>${k}</h3><p>${v}</p></div>`)
    .join(
      "",
    )}</div><section class="content-card"><h2>درباره داوری</h2><p>در نسخه واقعی، نام داوران، معیارها، مدارک قابل بررسی و نحوه انتخاب باید پیش از اعلام برگزیده منتشر شوند. در این نمونه، داور یا امتیاز واقعی معرفی نشده است.</p><a class="outline" href="${url("contact", { topic: "معرفی پروژه برای معماری سال" })}">معرفی پروژه برای بررسی</a></section>${notice()}`;
}
export function investmentPage(params) {
  const type = params.get("type") || "";
  const rows = opportunities.filter((o) => !type || o.type === type);
  return `${heading("فرصت‌های مشارکت و سرمایه‌گذاری", "مالک، سازنده و سرمایه‌گذار؛ شروع یک گفت‌وگوی روشن.", `<a class="primary" href="${url("partnership")}">ثبت درخواست مشارکت</a>`)}<nav class="filter-tabs"><a href="${url("investment")}" class="${!type ? "active" : ""}">همه فرصت‌ها</a>${["مشارکت در ساخت", "تأمین سرمایه پروژه"].map((t) => `<a href="${url("investment", { type: t })}" class="${type === t ? "active" : ""}">${t}</a>`).join("")}<a href="${url("investors")}">سرمایه‌گذاران بالقوه</a><a href="${url("scenarios")}">مقایسه سناریوها</a></nav><div class="content-grid">${rows.map((o) => `<article class="editorial-card"><a href="${url("opportunity", { id: o.id })}"><img src="${esc(o.image)}" alt="${esc(o.name)}؛ تصویر نمونه"></a><div class="editorial-body"><span class="eyebrow">${o.type} · نمونه</span><h2>${o.name}</h2><p>${o.location}</p><p>${o.budget} · ${o.stage}</p><a class="text-link" href="${url("opportunity", { id: o.id })}">بررسی فرصت ←</a></div></article>`).join("")}</div><section class="content-card"><h2>از بررسی تا همکاری</h2><p>شرایط پروژه، سهم طرفین، نحوه گزارش‌دهی، زمان‌بندی و مسیر خروج باید پیش از توافق روشن شود. فرصت‌های این صفحه نمایشی‌اند و پیشنهاد قطعی سرمایه‌گذاری یا تضمین سود نیستند.</p></section>${notice()}`;
}
export function opportunityPage(params) {
  const o = opportunities.find((o) => o.id === params.get("id"));
  if (!o)
    return empty(
      "فرصت مورد نظر پیدا نشد",
      "به فرصت‌های مشارکت برگردید.",
      url("investment"),
      "فرصت‌ها",
    );
  return `${heading(o.name, o.location)}<div class="editorial-hero"><img src="${esc(o.image)}" alt="تصویر پروژه نمونه"><div><span class="eyebrow">${o.type} · ${o.stage}</span><h2>${o.budget}</h2><p>${o.description}</p><a class="primary" href="${url("partnership", { project: o.id })}">اعلام علاقه‌مندی به مشارکت</a></div></div><div class="criteria"><div><h3>اطلاعات پایه</h3><p>مساحت زمین نمونه: ${fa(o.area)} متر مربع<br>مرحله: ${o.stage}<br>مدل همکاری: ${o.type}</p></div><div><h3>پیش‌نیازهای بررسی</h3><p>وضعیت مالکیت و کاربری، مجوزها، هزینه ساخت، آورده طرفین و سناریوی خروج باید بررسی شوند.</p></div></div><section class="content-card"><h2>مدارک و گزارش پروژه</h2><p>برای این پروژه نمونه مدرک واقعی بارگذاری نشده است. درخواست اطلاعات بیشتر از مسیر فرم مشارکت ثبت می‌شود.</p></section>${notice()}`;
}
export function investorsPage(params) {
  const q = params.get("interest") || "";
  const rows = investors.filter((i) => !q || i.interest === q);
  return `${heading("سرمایه‌گذاران بالقوه", "معرفی با رضایت سرمایه‌گذار و هماهنگی زمینکس؛ اطلاعات این فهرست نمونه است.", `<a href="${url("partnership", { role: "investor" })}" class="outline">معرفی ظرفیت سرمایه‌گذاری من</a>`)}<nav class="filter-tabs"><a class="${!q ? "active" : ""}" href="${url("investors")}">همه حوزه‌ها</a>${investors.map((i) => `<a class="${q === i.interest ? "active" : ""}" href="${url("investors", { interest: i.interest })}">${i.interest}</a>`).join("")}</nav><div class="content-grid">${rows.map((i) => `<article class="content-card"><div class="investor-avatar">${i.initial}</div><h2>${i.name}</h2><p>${i.interest}<br>ظرفیت نمونه: ${i.range}<br>افق: ${i.horizon}</p><a class="outline" href="${url("partnership", { investor: i.id })}">درخواست معرفی</a></article>`).join("")}</div>${notice()}`;
}
export function partnershipPage(params) {
  return `${heading("درخواست مشارکت", "شرایط همکاری‌تان را معرفی کنید؛ این فرم فقط یک درخواست نمونه ثبت می‌کند.")}<form id="partnership-form" class="content-card form-grid"><input type="hidden" name="project" value="${esc(params.get("project") || "")}"><input type="hidden" name="builder" value="${esc(params.get("builder") || "")}"><input type="hidden" name="investor" value="${esc(params.get("investor") || "")}"><label>نقش شما<select name="role"><option value="owner">مالک</option><option value="builder">سازنده</option><option value="investor" ${params.get("role") === "investor" ? "selected" : ""}>سرمایه‌گذار</option></select></label><label>نام و نام خانوادگی<input name="name" required></label><label>شماره موبایل<input name="phone" inputmode="tel" required></label><label>محدوده مورد نظر<input name="location" required placeholder="شهر / محله"></label><label>نوع همکاری<select name="kind"><option>مشارکت در ساخت</option><option>تأمین سرمایه پروژه</option><option>معرفی زمین و پروژه</option></select></label><label>بازه آورده / نیاز سرمایه<select name="capacity"><option>کمتر از ۵ میلیارد تومان</option><option>۵ تا ۱۰ میلیارد تومان</option><option>۱۰ تا ۲۰ میلیارد تومان</option><option>بیش از ۲۰ میلیارد تومان</option></select></label><label class="span-all">درباره درخواست<textarea name="note" required maxlength="2000"></textarea></label><label class="check-label span-all"><input type="checkbox" required>می‌دانم این درخواست نمونه در همین مرورگر ثبت می‌شود و توافق مالی ایجاد نمی‌کند.</label><div id="form-errors" class="form-errors span-all" role="alert"></div><button class="primary span-all">ثبت درخواست مشارکت نمونه</button></form><section class="content-card"><h2>درخواست‌های ثبت‌شده من</h2>${
    read("partnerships")
      .map(
        (p) =>
          `<p class="muted">${esc(p.id)} · ${esc(p.kind)} · ${esc(p.location)} · در انتظار بررسی</p>`,
      )
      .join("") || '<p class="muted">هنوز درخواستی ثبت نشده است.</p>'
  }</section>${notice()}`;
}
export function scenariosPage() {
  return `${heading("مقایسه سناریوهای سرمایه‌گذاری", "اهداف، هزینه‌ها و محدودیت‌های دو انتخاب را کنار هم ببینید.")}<div class="table-scroll"><table class="compare-table"><thead><tr><th>معیار</th><th>خرید آپارتمان برای اجاره</th><th>خرید زمین برای نگهداری</th></tr></thead><tbody>${[
    [
      "درآمد دوره‌ای",
      "امکان درآمد اجاره؛ وابسته به شرایط",
      "معمولاً بدون درآمد دوره‌ای",
    ],
    [
      "هزینه‌های نگهداری",
      "تعمیر، شارژ و مدیریت مستأجر",
      "وابسته به زمین و شرایط نگهداری",
    ],
    ["بررسی مدارک", "سند، بنا و وضعیت واحد", "سند، کاربری و ضوابط"],
    [
      "نقدشوندگی",
      "وابسته به قیمت، موقعیت و بازار",
      "وابسته به ابعاد، کاربری و بازار",
    ],
    [
      "افق تصمیم",
      "متناسب با هدف درآمد و نگهداری",
      "متناسب با افق نگهداری و امکان توسعه",
    ],
  ]
    .map(
      (r) =>
        `<tr>${r.map((v, i) => (i ? `<td>${v}</td>` : `<th>${v}</th>`)).join("")}</tr>`,
    )
    .join(
      "",
    )}</tbody></table></div><section class="content-card"><h2>فرض‌های خودتان را بررسی کنید</h2><form id="scenario-form" class="form-grid"><label>مبلغ سرمایه (تومان)<input name="capital" inputmode="numeric" required placeholder="مثلاً ۷۰۰۰۰۰۰۰۰۰"></label><label>درآمد اجاره ماهانه فرضی (تومان)<input name="income" inputmode="numeric" required></label><label>هزینه سالانه فرضی (تومان)<input name="cost" inputmode="numeric" required></label><button class="primary">محاسبه نسبت درآمد خالص فرضی</button></form><div id="scenario-result" class="muted" role="status"></div><p>این محاسبه رشد قیمت، تورم، مالیات و دوره‌های بدون مستأجر را برآورد نمی‌کند و پیش‌بینی بازده واقعی نیست.</p></section><a class="outline" href="${url("partnership")}">ثبت درخواست بررسی فرصت</a>${notice()}`;
}
export function neighborhoodsPage(params) {
  const id = params.get("id");
  const n = neighborhoods.find((n) => n.id === id);
  if (id && !n)
    return empty(
      "محله پیدا نشد",
      "به فهرست محله‌ها برگردید.",
      url("neighborhoods"),
      "فهرست محله‌ها",
    );
  if (n)
    return `${heading(n.name, n.tag)}<div class="editorial-hero"><img src="${n.image}" alt="تصویر نمونه برای معرفی محله"><div><h2>زندگی در ${n.name}</h2><p>${n.access} · بافت ${n.fabric}</p><p>${n.note}</p><a class="primary" href="${url("search", { q: n.name })}">خانه‌های این محله</a></div></div><div class="criteria"><div><h3>دسترسی‌ها</h3><p>برای انتخاب واقعی، فاصله مسیرهای روزمره، مدرسه، درمانگاه و حمل‌ونقل را از روی موقعیت دقیق ملک بررسی کنید.</p></div><div><h3>شناخت بهتر قبل از بازدید</h3><p>کیفیت زندگی در یک محله به خیابان، ساعت، موقعیت واحد و نیاز شما وابسته است؛ این معرفی رتبه‌بندی قطعی محله نیست.</p></div></div><section class="similar-section"><h2>فایل‌های نمونه محله</h2><div class="listing-grid">${
      properties
        .filter((p) => p.location === n.name)
        .map(card)
        .join("") ||
      empty(
        "فعلاً فایل نمونه‌ای نداریم",
        "درخواست خود را برای این محله ثبت کنید.",
        url("need"),
        "ثبت درخواست",
      )
    }</div></section>${notice()}`;
  const finding = params.get("find") === "1";
  const budget = parseAmount(params.get("budget"));
  const type = ["آپارتمان", "ویلا", "زمین", "تجاری"].includes(
    params.get("type"),
  )
    ? params.get("type")
    : "";
  const compatible =
    finding && budget > 0
      ? filterProperties(properties, {
          mode: "buy",
          maxPrice: String(budget),
          type,
        })
      : [];
  const rows = finding
    ? neighborhoods.filter((n) => compatible.some((p) => p.location === n.name))
    : neighborhoods;
  return `${heading("محله‌شناس ساری", "انتخاب خانه از شناخت محله شروع می‌شود.", `<a class="outline" href="${url("compare-neighborhoods")}">مقایسه محله‌ها</a>`)}<section class="content-card"><h2>محله مناسب من</h2><p>بر اساس بودجه خرید و نوع ملک، محله‌های دارای فایل نمونه سازگار را ببینید. آرامش، مدرسه و مسیر رفت‌وآمد را باید برای موقعیت دقیق بررسی کنید؛ این پیشنهاد رتبه‌بندی واقعی کیفیت محله نیست.</p><form class="form-grid"><input type="hidden" name="page" value="neighborhoods"><input type="hidden" name="find" value="1"><label>بودجه خرید (تومان)<input name="budget" inputmode="numeric" pattern="[۰-۹0-9٠-٩٬, ]+" required value="${esc(params.get("budget") || "")}"></label><label>نوع ملک<select name="type"><option value="">فرقی ندارد</option>${["آپارتمان", "ویلا", "زمین", "تجاری"].map((t) => `<option ${type === t ? "selected" : ""}>${t}</option>`).join("")}</select></label><button class="primary">پیداکردن محله مناسب</button>${finding ? `<a class="outline" href="${url("neighborhoods")}">همه محله‌ها</a>` : ""}</form></section>${finding ? `<h2>محله‌های دارای فایل سازگار</h2>${!budget ? '<p role="alert">بودجه مثبت و معتبر وارد کنید.</p>' : ""}` : ""}<div class="content-grid">${rows.map((n) => `<article class="editorial-card"><a href="${url("neighborhoods", { id: n.id })}"><img src="${n.image}" alt="تصویر نمونه برای ${n.name}"></a><div class="editorial-body"><h2>${n.name}</h2><p>${n.tag}</p>${finding ? `<p>${fa(compatible.filter((p) => p.location === n.name).length)} فایل در بودجه و نوع انتخابی شما</p><a class="text-link" href="${url("search", { q: n.name, mode: "buy", maxPrice: budget, type })}">دیدن فایل‌های سازگار ←</a>` : `<a class="text-link" href="${url("neighborhoods", { id: n.id })}">شناخت محله ←</a>`}</div></article>`).join("")}</div>${finding && !rows.length ? empty("محله‌ای با فایل سازگار پیدا نشد", "بودجه یا نوع ملک را تغییر دهید؛ می‌توانید نیازتان را هم ثبت کنید.", url("need"), "ثبت نیاز") : ""}${notice()}`;
}
export function compareNeighborhoodsPage() {
  return `${heading("مقایسه محله‌ها", "اطلاعات توصیفی نمونه؛ شرایط هر خیابان و ملک باید جداگانه بررسی شود.")}<div class="table-scroll"><table class="compare-table"><thead><tr><th>معیار</th>${neighborhoods.map((n) => `<th><a href="${url("neighborhoods", { id: n.id })}">${n.name}</a></th>`).join("")}</tr></thead><tbody>${[
    ["بافت", (n) => n.fabric],
    ["دسترسی", (n) => n.access],
    ["نکته بررسی", (n) => n.note],
    ["قیمت منطقه", () => "نیازمند داده معتبر و به‌روز"],
  ]
    .map(
      ([k, fn]) =>
        `<tr><th>${k}</th>${neighborhoods.map((n) => `<td>${fn(n)}</td>`).join("")}</tr>`,
    )
    .join(
      "",
    )}</tbody></table></div><section class="content-card"><h2>محله مناسب من</h2><p>اولویت شما نزدیکی به محل کار است یا آرامش و فضای بزرگ‌تر؟ در درخواست ملک، محله ترجیحی و شرایط ضروری را مشخص کنید.</p><a class="primary" href="${url("need")}">ثبت اولویت‌های من</a></section>${notice()}`;
}
export function marketPage(params) {
  const materials = params.get("tab") === "materials";
  const rows = marketRows[materials ? "materials" : "currency"];
  return `${heading("نبض بازار", "جدول نمونه ارز، طلا، سکه و مصالح ساختمانی؛ این نسخه نرخ زنده ندارد.")}<nav class="filter-tabs"><a class="${!materials ? "active" : ""}" href="${url("market")}">ارز، طلا و سکه</a><a class="${materials ? "active" : ""}" href="${url("market", { tab: "materials" })}">مصالح ساختمانی</a></nav><div class="table-scroll"><table class="market-table"><thead><tr><th>عنوان</th><th>واحد</th><th>قیمت (تومان)</th><th>تغییر</th><th>منبع / زمان</th></tr></thead><tbody>${rows.map(([name, unit, sample]) => `<tr><td>${name}</td><td>${unit}</td><td class="sample-value">${fa(sample)} <small>فرضی</small></td><td>—</td><td>داده فرضی طراحی</td></tr>`).join("")}</tbody></table></div><section class="content-card"><h2>درباره نمایش قیمت‌ها</h2><p>اجرای نرخ‌های واقعی به منبع معتبر، واحد روشن و زمان آخرین به‌روزرسانی نیاز دارد. ارقام جدول فرضی و فقط برای بررسی چیدمان‌اند؛ قیمت روز بازار نیستند.</p></section>${notice()}`;
}
export function magazinePage(params) {
  const category = params.get("category") || "";
  const q = params.get("q") || "";
  const rows = articles.filter(
    (a) =>
      (!category || a.category === category) &&
      (!q || (a.title + a.intro).includes(q)),
  );
  return `${heading("مجله زمینکس", "راهنمای انتخاب، شناخت ملک و تصمیم آگاهانه")}<form class="filter-bar"><input type="hidden" name="page" value="magazine">${category ? `<input type="hidden" name="category" value="${esc(category)}">` : ""}<label class="query-field">جست‌وجوی مطلب<input name="q" value="${esc(q)}" placeholder="موضوع مورد نظر"></label><button class="primary">جست‌وجو</button></form><nav class="filter-tabs"><a class="${!category ? "active" : ""}" href="${url("magazine")}">همه مطالب</a>${[...new Set(articles.map((a) => a.category))].map((c) => `<a class="${c === category ? "active" : ""}" href="${url("magazine", { category: c })}">${c}</a>`).join("")}</nav><div class="content-grid">${rows.map((a) => `<article class="editorial-card"><a href="${url("article", { id: a.id })}"><img src="${a.image}" alt="${esc(a.title)}"></a><div class="editorial-body"><span class="eyebrow">${a.category} · ${fa(a.reading)} دقیقه مطالعه</span><h2><a href="${url("article", { id: a.id })}">${a.title}</a></h2><p>${a.intro}</p><a class="text-link" href="${url("article", { id: a.id })}">ادامه مطلب ←</a></div></article>`).join("")}</div>${rows.length ? "" : empty("مطلبی پیدا نشد", "عبارت جست‌وجو یا دسته را تغییر دهید.", url("magazine"), "همه مطالب")}${notice()}`;
}
export function articlePage(params) {
  const a = articles.find((a) => a.id === params.get("id"));
  if (!a)
    return empty(
      "مطلب پیدا نشد",
      "به مجله زمینکس برگردید.",
      url("magazine"),
      "مجله",
    );
  return `${heading(a.title, a.category + " · " + fa(a.reading) + " دقیقه مطالعه · محتوای آموزشی نمونه")}<div class="article-layout"><article class="article-content"><img src="${a.image}" alt="تصویر نمونه برای مطلب"><p>${a.intro}</p>${a.sections.map(([k, v], i) => `<section id="part-${i}"><h2>${k}</h2><p>${v}</p></section>`).join("")}<a class="outline" href="${url("magazine", { category: a.category })}">مطالب مرتبط</a></article><aside class="article-sidebar"><h3>در این مطلب</h3>${a.sections.map(([k], i) => `<a href="#part-${i}">${k}</a>`).join("")}<a href="${url("need")}">پیدا کردن ملک مناسب من ←</a></aside></div>${notice()}`;
}
