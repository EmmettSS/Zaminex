import { bindSearchFilters } from "./search-filters.mjs";
import { homeSections, bindHomeSections } from "./home-sections.mjs";
import { bindMapSelection } from "./map-selection.mjs";
import { installMobileDrawer } from "./navigation.mjs";
import { assistantPage, bindMatchingChat } from "./assistant-page.mjs";
import { ownerPage, ownerDashboard, valuationPage } from "./owner-pages.mjs";
import * as editorial from "./editorial-pages.mjs";
import { supportPage } from "./support-pages.mjs";
import { properties } from "./data.mjs";
import {
  searchPage,
  propertyPage,
  favoritesPage,
  comparePage,
  visitPage,
} from "./property-pages.mjs";
import {
  accountPage,
  needPage,
  matchesPage,
  feedbackPage,
} from "./customer-pages.mjs";
import { read, write, url, esc, fa, card, empty } from "./shared.mjs";
import {
  compareIds,
  normalize,
  number,
  parseAmount,
  validateVisit,
} from "./domain.mjs";
const main = document.querySelector("main");
const homepage = main.innerHTML;
let photoIndex = 0;
let timer;
const toast = document.querySelector("#toast");
function notify(text) {
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (toast.hidden = true), 4500);
}
function persist(key, value) {
  if (!write(key, value)) {
    notify("فضای ذخیره‌سازی مرورگر در دسترس نیست؛ تغییر ذخیره نشد.");
    return false;
  }
  return true;
}
function go(page, params = {}) {
  location.href = url(page, params);
}
function route() {
  const params = new URLSearchParams(location.search);
  const page = params.get("page") || "home";
  main.className =
    page === "home"
      ? "main"
      : page === "search"
        ? "main inner-main search-main"
        : "main inner-main";
  const routes = {
    assistant: assistantPage,
    search: searchPage,
    property: propertyPage,
    favorites: favoritesPage,
    compare: comparePage,
    visit: visitPage,
    account: accountPage,
    need: needPage,
    matches: matchesPage,
    feedback: feedbackPage,
    owner: ownerPage,
    "owner-dashboard": ownerDashboard,
    valuation: valuationPage,
    "fast-sale": valuationPage,
    builders: editorial.buildersPage,
    builder: editorial.builderPage,
    awards: editorial.awardsPage,
    investment: editorial.investmentPage,
    opportunity: editorial.opportunityPage,
    investors: editorial.investorsPage,
    partnership: editorial.partnershipPage,
    scenarios: editorial.scenariosPage,
    neighborhoods: editorial.neighborhoodsPage,
    "compare-neighborhoods": editorial.compareNeighborhoodsPage,
    market: editorial.marketPage,
    magazine: editorial.magazinePage,
    article: editorial.articlePage,
    about: supportPage,
    contact: supportPage,
    cooperate: supportPage,
    faq: supportPage,
    privacy: supportPage,
    login: supportPage,
  };
  if (page === "home") {
    main.innerHTML = homepage;
    connectHome();
  } else
    main.innerHTML = (
      routes[page] ||
      (() =>
        empty(
          "صفحه پیدا نشد",
          "نشانی صفحه را بررسی کنید یا به صفحه اصلی برگردید.",
          "?",
          "بازگشت به صفحه اصلی",
        ))
    )(params);
  if (page !== "home") {
    const menuPage = page === "search" && params.get("premium") ? "search&premium=1" : ({ property:"search", builder:"builders", opportunity:"investment", investors:"investment", partnership:"investment", scenarios:"investment", "compare-neighborhoods":"neighborhoods", article:"magazine" }[page] || page);
    main.innerHTML = `<div class="inner-content ${page === "search" ? "search-shell" : ""}">${main.innerHTML}</div>`;
    main.insertAdjacentHTML(
      "afterbegin",
      `<nav class="page-menu" aria-label="بخش‌های زمینکس"><div class="page-menu-inner">${[
        ["search", "جست‌وجوی ملک"],
        ["search&premium=1", "فایل‌های کلان"],
        ["builders", "سازندگان"],
        ["awards", "معماری سال"],
        ["investment", "مشارکت"],
        ["neighborhoods", "محله‌ها"],
        ["magazine", "مجله"],
        ["market", "نبض بازار"],
      ]
        .map(([p, l]) => `<a href="?page=${p}" ${p === menuPage ? 'aria-current="page"' : ""}>${l}</a>`)
        .join("")}</div></nav>`,
    );
    (page === "search"
      ? main.querySelector(".search-list")
      : main.querySelector(".inner-content")
    ).insertAdjacentHTML(
      "beforeend",
      `<footer class="inner-footer"><nav>${[
        ["about", "درباره زمینکس"],
        ["contact", "تماس"],
        ["cooperate", "همکاری"],
        ["faq", "راهنما"],
        ["privacy", "حریم خصوصی"],
      ]
        .map(([p, l]) => `<a href="${url(p)}">${l}</a>`)
        .join("")}</nav>اعتماد امروز به ما! سرمایه فردای شماست</footer>`,
    );
  }
  document.title =
    (page === "home"
      ? "زمینکس"
      : main.querySelector("h1")?.textContent || "زمینکس") +
    " | اعتماد امروز به ما! سرمایه فردای شماست";
  dock();
  bindForms(params);
  bindSearchFilters();
  bindMapSelection(params);
  bindServiceForms(params);
  bindMatchingChat({ render: route, notify, confirm: showConfirm });
  const active = {
    home: -1,
    search: 0,
    property: 0,
    visit: 3,
    need: 0,
    matches: 0,
    favorites: 2,
    compare: 2,
    account: 3,
    feedback: 3,
    login: 3,
  };
  document.querySelectorAll(".rail a").forEach((a, i) => {
    if (
      i ===
      (page === "assistant"
        ? 1
        : page === "account" && params.get("section") === "messages"
          ? 4
          : (active[page] ?? -1))
    )
      a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}
function connectHome() {
  const grid = main.querySelector(".listing-grid");
  if (grid)
    grid.innerHTML = properties
      .filter((p) => p.mode === "buy")
      .slice(0, 3)
      .map(card)
      .join("");
  main.querySelector("#search-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    go("search", {
      q: main.querySelector("#search-field").value.trim(),
      mode: "buy",
    });
  });
  const links = main.querySelectorAll(".service a");
  if (links[0]) links[0].href = url("search", { mode: "buy" });
  if (links[1]) links[1].href = url("search", { mode: "rent" });
  main
    .querySelector("[data-owner]")
    ?.addEventListener("click", () => go("owner"));
  const place = main.querySelectorAll(".place");
  if (place[0]) place[0].href = url("neighborhoods");
  if (place[1]) place[1].href = url("search", { premium: "1" });
  if (place[2]) place[2].href = url("magazine");
  main
    .querySelector("#discover .text-link")
    ?.setAttribute("href", url("neighborhoods"));
  main.querySelector("[data-all]")?.setAttribute("href", url("search"));
  main
    .querySelector(".editorial")
    ?.insertAdjacentHTML("afterend", homeSections());
  bindHomeSections({ navigate: go, notify });
  const editorial = main.querySelectorAll(".editorial a");
  ["builders", "awards", "investment"].forEach((page, i) =>
    editorial[i]?.setAttribute("href", url(page)),
  );
  const footerPages = [
    "about",
    "contact",
    "cooperate",
    "faq",
    "privacy",
    "market",
  ];
  main
    .querySelectorAll(".footer-links a")
    .forEach((a, i) => (a.href = url(footerPages[i])));
}
function dock() {
  document.querySelector(".compare-dock")?.remove();
  const ids = compareIds(read("compare"), properties);
  if (!ids.length) return;
  const d = document.createElement("div");
  d.className = "compare-dock";
  d.innerHTML = `<span>${fa(ids.length)} ملک برای مقایسه</span><a class="primary" href="${url("compare")}">مقایسه املاک</a><button class="text-button" data-clear-compare>پاک کردن</button>`;
  document.body.append(d);
}
function bindForms(params) {
  const filters = document.querySelector("#filters");
  filters?.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(filters));
    for (const k of ["maxPrice", "maxDeposit", "maxRent", "minArea", "maxArea"])
      if (
        f[k] &&
        (parseAmount(f[k]) === null ||
          (k !== "maxRent" && parseAmount(f[k]) === 0))
      ) {
        notify("مبلغ و متراژ را با عدد مثبت وارد کنید.");
        return;
      }
    for (const k of Object.keys(f)) if (f[k] === "") delete f[k];
    location.search = new URLSearchParams(f);
  });
  filters?.querySelectorAll("[name=mode]").forEach((control) =>
    control.addEventListener("change", (e) =>
      go("search", {
        mode: e.target.value,
        ...(params.get("premium") ? { premium: "1" } : {}),
      }),
    ),
  );
  document.querySelector("#sort")?.addEventListener("change", (e) => {
    params.set("sort", e.target.value);
    params.delete("p");
    location.search = params;
  });
  document.querySelector("#map-toggle")?.addEventListener("click", () => {
    params.set("map", params.get("map") === "hide" ? "show" : "hide");
    location.search = params;
  });
  document.querySelector("#visit-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    const errors = validateVisit(v, properties);
    document.querySelector("#form-errors").textContent = errors.join(" ");
    if (errors.length) return;
    v.id = "V-" + Date.now().toString(36).toUpperCase();
    v.status = "pending";
    v.phone = normalize(v.phone);
    if (persist("visits", [v, ...read("visits")]))
      go("account", { created: v.id });
  });
  const needForm = document.querySelector("#need-form");
  if (needForm) {
    const update = () => {
      needForm.querySelector("[name=monthly]").required =
        needForm.querySelector("[name=mode]").value === "rent";
    };
    update();
    needForm.querySelector("[name=mode]").addEventListener("change", update);
  }
  document.querySelector("#need-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const n = Object.fromEntries(new FormData(e.target));
    n.budget = parseAmount(n.budget);
    n.monthly = n.mode === "rent" ? parseAmount(n.monthly) : 0;
    n.area = number(n.area);
    n.beds = number(n.beds);
    if (
      n.budget === null ||
      n.budget <= 0 ||
      (n.mode === "rent" && (n.monthly === null || n.monthly < 0))
    ) {
      document.querySelector("#form-errors").textContent =
        "بودجه معتبر و مثبت وارد کنید.";
      return;
    }
    n.id = "N-" + Date.now().toString(36);
    for (const k of ["parking", "elevator", "storage"]) n[k] = n[k] === "on";
    if (persist("needs", [n, ...read("needs")])) go("matches", { id: n.id });
  });
  document.querySelector("#feedback-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    f.exclude = f.exclude === "on";
    if (
      persist(
        "visits",
        read("visits").map((v) => (v.id === f.id ? { ...v, ...f } : v)),
      )
    )
      go("account");
  });
  document.querySelector("#profile-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const p = Object.fromEntries(new FormData(e.target));
    if (p.phone && !/^09\d{9}$/.test(normalize(p.phone))) {
      notify("شماره موبایل معتبر وارد کنید.");
      return;
    }
    if (persist("profile", p)) notify("اطلاعات در این مرورگر ذخیره شد.");
  });
  document.querySelector("#alerts-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const a = Object.fromEntries(new FormData(e.target));
    a.enabled = a.enabled === "on";
    if (persist("alerts", a)) {
      route();
      notify("تنظیمات نمایشی ذخیره شد؛ پیامی ارسال نمی‌شود.");
    }
  });
}
document.addEventListener("click", (e) => {
  const save = e.target.closest("[data-save]");
  if (save) {
    const id = save.dataset.save;
    const ids = read("favorites");
    const saved = ids.includes(id);
    if (
      persist("favorites", saved ? ids.filter((x) => x !== id) : [...ids, id])
    ) {
      save.setAttribute("aria-pressed", String(!saved));
      if (!save.querySelector("svg"))
        save.textContent = saved ? "♡ ذخیره" : "♥ ذخیره شده";
      notify(saved ? "از علاقه‌مندی‌ها حذف شد." : "به علاقه‌مندی‌ها اضافه شد.");
      if (new URLSearchParams(location.search).get("page") === "favorites")
        route();
    }
    return;
  }
  const cmp = e.target.closest("[data-compare]");
  if (cmp) {
    const id = cmp.dataset.compare;
    const ids = compareIds(read("compare"), properties);
    if (!ids.includes(id) && ids.length >= 3) {
      notify("برای مقایسه حداکثر سه ملک انتخاب کنید.");
      return;
    }
    if (
      persist(
        "compare",
        ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
      )
    ) {
      cmp.setAttribute("aria-pressed", String(!ids.includes(id)));
      if (cmp.classList.contains("compare-button"))
        cmp.textContent = ids.includes(id) ? "＋ مقایسه" : "✓ در مقایسه";
      dock();
      if (new URLSearchParams(location.search).get("page") === "compare")
        route();
    }
    return;
  }
  if (e.target.closest("[data-clear-compare]")) {
    persist("compare", []);
    route();
  }
  if (e.target.closest("[data-save-search]")) {
    const f = Object.fromEntries(new URLSearchParams(location.search));
    delete f.page;
    delete f.p;
    const name = f.q || "همه محله‌ها";
    const searches = read("searches");
    const key = JSON.stringify(f);
    if (searches.some((s) => JSON.stringify(s.filters) === key)) {
      notify("این جست‌وجو قبلاً ذخیره شده است.");
      return;
    }
    if (persist("searches", [{ name, filters: f }, ...searches]))
      notify("جست‌وجو در دیده‌بان ملک ذخیره شد.");
  }
  const ds = e.target.closest("[data-delete-search]");
  if (ds) {
    persist(
      "searches",
      read("searches").filter((_, i) => i !== Number(ds.dataset.deleteSearch)),
    );
    route();
  }
  const cancel = e.target.closest("[data-cancel-visit]");
  if (cancel) {
    showConfirm(
      "لغو درخواست بازدید",
      "با لغو، این درخواست در حساب شما با وضعیت لغوشده باقی می‌ماند.",
      () => {
        persist(
          "visits",
          read("visits").map((v) =>
            v.id === cancel.dataset.cancelVisit
              ? { ...v, status: "cancelled" }
              : v,
          ),
        );
        route();
      },
    );
  }
  const gallery = e.target.closest("[data-gallery]");
  if (gallery) {
    photoIndex = Number(gallery.dataset.gallery);
    showGallery();
  }
  if (e.target.closest("[data-share]")) {
    navigator.clipboard
      ?.writeText(location.href)
      .then(() => notify("پیوند ملک کپی شد."))
      .catch(() => notify("نشانی صفحه را از نوار مرورگر کپی کنید."));
  }
});
function showConfirm(title, text, action) {
  const d = document.createElement("dialog");
  d.innerHTML = `<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="button-pair"><button class="outline" data-no>انصراف</button><button class="primary" data-yes>تأیید</button></div>`;
  document.body.append(d);
  d.addEventListener("close", () => d.remove());
  d.querySelector("[data-no]").onclick = () => d.close();
  d.querySelector("[data-yes]").onclick = () => {
    d.close();
    action();
  };
  d.showModal();
}
function showGallery() {
  const p = properties.find(
    (p) => p.id === new URLSearchParams(location.search).get("id"),
  );
  if (!p) return;
  let d = document.querySelector("#photo-dialog");
  if (!d) {
    d = document.createElement("dialog");
    d.id = "photo-dialog";
    d.className = "gallery-dialog";
    document.body.append(d);
    d.addEventListener("close", () => d.remove());
  }
  d.innerHTML = `<button class="close" aria-label="بستن گالری">×</button><img src="${esc(p.photos[photoIndex])}" alt="تصویر نمونه ${photoIndex + 1}"><div class="gallery-controls"><button class="outline" data-prev>قبلی</button><span>${fa(photoIndex + 1)} / ${fa(p.photos.length)}</span><button class="outline" data-next>بعدی</button></div>`;
  d.querySelector(".close").onclick = () => d.close();
  d.querySelector("[data-prev]").onclick = () => {
    photoIndex = (photoIndex - 1 + p.photos.length) % p.photos.length;
    showGallery();
  };
  d.querySelector("[data-next]").onclick = () => {
    photoIndex = (photoIndex + 1) % p.photos.length;
    showGallery();
  };
  if (!d.open) d.showModal();
}
const header = document.querySelector(".header");
const nav = header.querySelectorAll(".nav:not(.end) a");
["buy", "rent"].forEach((mode, i) =>
  nav[i]?.setAttribute("href", url("search", { mode })),
);
nav[2]?.setAttribute("href", url("owner"));
nav[3]?.setAttribute("href", url("investment"));
header.querySelector(".brand").href = "?";
header.querySelector(".nav.end a")?.setAttribute("href", url("faq"));
header.querySelector("[data-login]").textContent = "حساب من";
header.querySelector("[data-login]").onclick = () =>
  go(read("profile", {}).name ? "account" : "login");
installMobileDrawer(document.querySelector(".mobile-menu"));
const rail = document.querySelectorAll(".rail a");
["search", "search", "favorites", "account", "account"].forEach((p, i) =>
  rail[i]?.setAttribute("href", url(p)),
);
rail[1]?.setAttribute("href", url("assistant"));
if (rail[1])
  rail[1].innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="m12 3 2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4Z"/><path d="m20 2 .6 1.4L22 4l-1.4.6L20 6l-.6-1.4L18 4l1.4-.6Z"/></svg><span>زمینکس هوشمند</span>';
rail[3]?.setAttribute("href", url("account", { section: "requests" }));
rail[4]?.setAttribute("href", url("account", { section: "messages" }));
route();

function phoneValid(phone) {
  return /^09\d{9}$/.test(normalize(phone));
}
function formError(form, text) {
  form.querySelector("#form-errors").textContent = text;
}
function bindServiceForms(params) {
  const owner = document.querySelector("#owner-form");
  owner?.querySelector("[name=photos]")?.addEventListener("change", (e) => {
    document.querySelector("#file-list").textContent = [...e.target.files]
      .map((f) => f.name)
      .join("، ");
  });
  owner?.addEventListener("submit", (e) => {
    e.preventDefault();
    const step = Number(owner.dataset.step);
    const f = Object.fromEntries(new FormData(owner));
    let draft = read("ownerDraft", {});
    if (step === 1 && !phoneValid(f.phone)) {
      formError(owner, "شماره موبایل معتبر وارد کنید.");
      return;
    }
    if (
      step === 2 &&
      (parseAmount(f.price) === null ||
        parseAmount(f.price) <= 0 ||
        (draft.service === "rent" && parseAmount(f.monthly) === null))
    ) {
      formError(owner, "قیمت باید مثبت و اجاره غیرمنفی باشد.");
      return;
    }
    if (step === 2) {
      f.price = parseAmount(f.price);
      if (draft.service === "rent") f.monthly = parseAmount(f.monthly);
    }
    if (step === 3) {
      const files = [...owner.querySelector("[name=photos]").files];
      if (
        files.length > 5 ||
        files.some(
          (f) =>
            f.size > 4 * 1024 * 1024 ||
            !["image/jpeg", "image/png", "image/webp"].includes(f.type),
        )
      ) {
        formError(
          owner,
          "حداکثر پنج تصویر مجاز، هر کدام تا چهار مگابایت انتخاب کنید.",
        );
        return;
      }
      f.photos = files.length ? files.map((f) => f.name) : draft.photos || [];
    }
    draft = { ...draft, ...f };
    if (!persist("ownerDraft", draft)) return;
    if (step < 4) {
      go("owner", { step: step + 1 });
      return;
    }
    if (
      !draft.name ||
      !draft.location ||
      !draft.title ||
      number(draft.price) <= 0
    ) {
      formError(
        owner,
        "اطلاعات مراحل قبل کامل نیست. از مرحله اول اطلاعات را تکمیل کنید.",
      );
      return;
    }
    draft.id = "O-" + Date.now().toString(36).toUpperCase();
    if (persist("ownerRequests", [draft, ...read("ownerRequests")])) {
      persist("ownerDraft", {});
      go("owner-dashboard", { created: draft.id });
    }
  });
  document.querySelector("#valuation-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (!phoneValid(f.phone) || number(f.expected) <= 0) {
      formError(
        e.target,
        "شماره موبایل و مبلغ مورد انتظار را معتبر وارد کنید.",
      );
      return;
    }
    f.id = "E-" + Date.now().toString(36).toUpperCase();
    if (persist("valuations", [f, ...read("valuations")]))
      go("owner-dashboard", { created: f.id });
  });
  document
    .querySelector("#partnership-form")
    ?.addEventListener("submit", (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      if (!phoneValid(f.phone)) {
        formError(e.target, "شماره موبایل معتبر وارد کنید.");
        return;
      }
      f.id = "P-" + Date.now().toString(36).toUpperCase();
      if (persist("partnerships", [f, ...read("partnerships")])) {
        route();
        notify("درخواست مشارکت نمونه ذخیره شد.");
      }
    });
  document.querySelector("#scenario-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const capital = parseAmount(f.capital),
      income = parseAmount(f.income),
      cost = parseAmount(f.cost);
    const result = document.querySelector("#scenario-result");
    if (
      capital === null ||
      income === null ||
      cost === null ||
      capital <= 0 ||
      income < 0 ||
      cost < 0
    ) {
      result.textContent = "سرمایه مثبت و درآمد و هزینه غیرمنفی وارد کنید.";
      return;
    }
    const net = income * 12 - cost;
    result.textContent = `درآمد خالص فرضی سالانه: ${fa(net)} تومان · نسبت به سرمایه: ${fa(Math.round((net / capital) * 10000) / 100)} درصد. این عدد صرفاً حاصل فرض‌های واردشده شماست.`;
  });
  document.querySelector("#contact-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (!phoneValid(f.phone)) {
      formError(e.target, "شماره موبایل معتبر وارد کنید.");
      return;
    }
    f.id = "M-" + Date.now().toString(36).toUpperCase();
    if (persist("messages", [f, ...read("messages")])) {
      route();
      notify("پیام نمونه در مرورگر ذخیره شد؛ به مجموعه ارسال نشده است.");
    }
  });
  document
    .querySelector("#demo-account-form")
    ?.addEventListener("submit", (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      if (!phoneValid(f.phone)) {
        formError(e.target, "شماره موبایل نمونه معتبر وارد کنید.");
        return;
      }
      if (persist("profile", f)) go("account");
    });
}
