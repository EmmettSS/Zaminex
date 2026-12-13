import test from "node:test";
import assert from "node:assert/strict";
import { properties } from "../src/data.mjs";
import * as p from "../src/property-pages.mjs";
import * as c from "../src/customer-pages.mjs";
import * as o from "../src/owner-pages.mjs";
import * as e from "../src/editorial-pages.mjs";
import { supportPage } from "../src/support-pages.mjs";
import { esc, read, write } from "../src/shared.mjs";
const store = new Map();
global.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, v),
};
test("all expected pages render their own heading and recovery views", () => {
  const cases = [
    [p.searchPage, "page=search"],
    [p.searchPage, "page=search&mode=rent"],
    [p.propertyPage, "id=ZF-1024"],
    [p.propertyPage, "id=bad"],
    [p.favoritesPage, ""],
    [p.comparePage, ""],
    [p.visitPage, "id=ZF-1024"],
    [c.accountPage, ""],
    [c.accountPage, "section=alerts"],
    [c.accountPage, "section=profile"],
    [c.needPage, ""],
    [c.matchesPage, ""],
    [c.feedbackPage, ""],
    [o.ownerPage, "step=1"],
    [o.ownerPage, "step=2"],
    [o.ownerPage, "step=3"],
    [o.ownerPage, "step=4"],
    [o.ownerDashboard, ""],
    [o.valuationPage, ""],
    [o.valuationPage, "page=fast-sale"],
    [e.buildersPage, ""],
    [e.builderPage, "id=sazeh-sabz"],
    [e.awardsPage, ""],
    [e.investmentPage, ""],
    [e.opportunityPage, "id=green-court"],
    [e.investorsPage, ""],
    [e.partnershipPage, ""],
    [e.scenariosPage, ""],
    [e.neighborhoodsPage, ""],
    [e.neighborhoodsPage, "id=farhang"],
    [e.compareNeighborhoodsPage, ""],
    [e.marketPage, ""],
    [e.marketPage, "tab=materials"],
    [e.magazinePage, ""],
    [e.articlePage, "id=first-home"],
    ...["about", "contact", "cooperate", "faq", "privacy", "login"].map(
      (page) => [supportPage, "page=" + page],
    ),
  ];
  for (const [render, q] of cases) {
    const html = render(new URLSearchParams(q));
    assert.match(html, /<h[12]/, render.name + " " + q);
    assert.ok(!html.includes("undefined"), render.name + " " + q);
  }
});
test("property text query cannot create executable markup", () => {
  const html = p.searchPage(
    new URLSearchParams({ q: '"><img src=x onerror=alert(1)>' }),
  );
  assert.ok(!html.includes("<img src=x"));
  assert.ok(html.includes("&lt;img"));
});
test("favorites and compare render only selected properties", () => {
  write("favorites", ["ZF-1024"]);
  write("compare", ["ZF-1024", "unknown", "ZF-1024"]);
  assert.ok(p.favoritesPage().includes(properties[0].title));
  assert.ok(p.comparePage().includes(properties[0].title));
  assert.ok(!p.comparePage().includes("unknown"));
});
test("storage failure returns false and corrupt arrays recover", () => {
  store.set("zaminex.favorites", "{}");
  assert.deepEqual(read("favorites"), []);
  store.set("zaminex.favorites", "bad json");
  assert.deepEqual(read("favorites"), []);
  const originalSetItem = global.localStorage.setItem;
  global.localStorage.setItem = () => {
    throw Error("quota");
  };
  assert.equal(write("favorites", []), false);
  global.localStorage.setItem = originalSetItem;
});
test("HTML escaping handles all attribute delimiters", () =>
  assert.equal(esc("<&\"'"), "&lt;&amp;&quot;&#39;"));

test("rental owner review and dashboard retain deposit and monthly rent separately", () => {
  const rental = {
    id: "O-test",
    service: "rent",
    title: "نمونه اجاره",
    price: 500000000,
    monthly: 20000000,
    name: "نمونه",
    type: "آپارتمان",
    location: "فرهنگ",
    area: 100,
  };
  write("ownerDraft", rental);
  write("ownerRequests", [rental]);
  const review = o.ownerPage(new URLSearchParams("step=4"));
  const dashboard = o.ownerDashboard();
  assert.ok(review.includes("ودیعه پیشنهادی"));
  assert.ok(review.includes("اجاره ماهانه"));
  for (const html of [review, dashboard]) {
    assert.ok(html.includes("۵۰۰٬۰۰۰٬۰۰۰"));
    assert.ok(html.includes("۲۰٬۰۰۰٬۰۰۰"));
  }
  write("ownerRequests", [{ ...rental, monthly: 0 }]);
  assert.ok(o.ownerDashboard().includes("رهن کامل"));
});

test("minimum bedrooms and area in request form are respected by matching", () => {
  write("needs", [
    {
      id: "N-minimum",
      mode: "buy",
      type: "آپارتمان",
      budget: 7000000000,
      beds: 2,
      area: 90,
      location: "",
    },
  ]);
  const html = c.matchesPage(new URLSearchParams("id=N-minimum"));
  assert.ok(html.includes("ZF-1024"));
  assert.ok(html.includes("ZF-1026"));
  assert.ok(!html.includes("ZF-1029"));
});

test("neighborhood finder uses available compatible files and handles empty budgets", () => {
  const html = e.neighborhoodsPage(
    new URLSearchParams("find=1&type=ویلا&budget=20000000000"),
  );
  assert.match(html, /محله‌های دارای فایل سازگار/);
  assert.match(html, /ملامجدالدین/);
  assert.doesNotMatch(html, /شناخت محله ←/);
  assert.match(
    e.neighborhoodsPage(new URLSearchParams("find=1&type=ویلا&budget=1000")),
    /محله‌ای با فایل سازگار پیدا نشد/,
  );
});

test("explicitly excluded visit property stays out of recommendations and can be restored", () => {
  write("needs", [
    { id: "N-exclude", mode: "buy", budget: 7000000000, area: 90, beds: 2 },
  ]);
  write("visits", [{ propertyId: "ZF-1024", exclude: true }]);
  let html = c.matchesPage(new URLSearchParams("id=N-exclude"));
  assert.doesNotMatch(html, /id=ZF-1024/);
  assert.match(html, /id=ZF-1026/);
  write("visits", [{ propertyId: "ZF-1024", exclude: false }]);
  assert.match(
    c.matchesPage(new URLSearchParams("id=N-exclude")),
    /id=ZF-1024/,
  );
  write("visits", []);
});

test("enabled watchlist shows only saved-search matches and disabling removes suggestions", () => {
  write("searches", [
    {
      name: "خرید دوخواب",
      filters: { mode: "buy", beds: "2", maxPrice: "7000000000" },
    },
  ]);
  write("alerts", { enabled: true });
  let html = c.accountPage(new URLSearchParams("section=alerts"));
  assert.match(html, /id=ZF-1024/);
  assert.match(html, /id=ZF-1026/);
  assert.doesNotMatch(html, /id=ZF-1029/);
  write("alerts", { enabled: false });
  assert.doesNotMatch(
    c.accountPage(new URLSearchParams("section=alerts")),
    /id=ZF-1024/,
  );
  write("searches", []);
});

test("neighborhood finder covers every location in property samples", () => {
  const html = e.neighborhoodsPage(
    new URLSearchParams("find=1&type=زمین&budget=30000000000"),
  );
  assert.match(html, /حومه ساری/);
  assert.doesNotMatch(html, /محله‌ای با فایل سازگار پیدا نشد/);
});
