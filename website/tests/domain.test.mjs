import test from "node:test";
import assert from "node:assert/strict";
import {
  filterProperties,
  normalize,
  number,
  parseAmount,
  compareIds,
  validateVisit,
} from "../src/domain.mjs";
const rows = [
  {
    id: "a",
    mode: "buy",
    price: 5e9,
    area: 110,
    beds: 2,
    location: "بلوار فرهنگ",
    type: "آپارتمان",
    premium: false,
  },
  {
    id: "b",
    mode: "rent",
    deposit: 8e8,
    rent: 15e6,
    area: 95,
    beds: 2,
    location: "قارن",
    type: "آپارتمان",
    premium: false,
  },
  {
    id: "c",
    mode: "buy",
    price: 18e9,
    area: 300,
    beds: 4,
    location: "ساری",
    type: "ویلا",
    premium: true,
  },
];
test("Persian and Arabic digits and letters normalize for searching", () =>
  assert.equal(normalize("ي ك ۱۲۳٤"), "ی ک 1234"));
test("buy budget never includes rentals", () =>
  assert.deepEqual(
    filterProperties(rows, { mode: "buy", maxPrice: "۶۰۰۰۰۰۰۰۰۰" }).map(
      (x) => x.id,
    ),
    ["a"],
  ));
test("rental deposit and monthly rent are independent ceilings", () => {
  assert.equal(
    filterProperties(rows, {
      mode: "rent",
      maxDeposit: "900000000",
      maxRent: "14000000",
    }).length,
    0,
  );
  assert.equal(
    filterProperties(rows, {
      mode: "rent",
      maxDeposit: "900000000",
      maxRent: "16000000",
    }).length,
    1,
  );
});
test("query matches normalized location and minimum bedrooms", () =>
  assert.equal(filterProperties(rows, { q: "قارن", beds: 3 }).length, 0));
test("premium filter and price sorting respect mode", () =>
  assert.equal(
    filterProperties(rows, { premium: "1", sort: "price-desc" })[0].id,
    "c",
  ));
test("comparison drops unknown IDs and duplicates, at most three", () =>
  assert.deepEqual(compareIds(["a", "a", "bad", "b", "c", "a"], rows), [
    "a",
    "b",
    "c",
  ]));
test("visit rejects past date, missing phone and unknown property", () => {
  assert.ok(
    validateVisit(
      {
        propertyId: "a",
        name: "سارا",
        phone: "09121234567",
        date: "2020-01-01",
        time: "10:00",
      },
      rows,
      new Date("2026-10-29"),
    ).length,
  );
  assert.equal(
    validateVisit(
      {
        propertyId: "a",
        name: "سارا",
        phone: "۰۹۱۲۱۲۳۴۵۶۷",
        date: "2026-11-01",
        time: "10:00",
      },
      rows,
      new Date("2026-10-29"),
    ).length,
    0,
  );
});
test("zero monthly rent finds full-deposit rentals", () => {
  const items = [
    ...rows,
    {
      id: "full",
      mode: "rent",
      deposit: 18e8,
      rent: 0,
      area: 100,
      beds: 2,
      location: "ساری",
      type: "آپارتمان",
    },
  ];
  assert.deepEqual(
    filterProperties(items, { mode: "rent", maxRent: "0" }).map((x) => x.id),
    ["full"],
  );
});

test("numeric inputs accept spaced Persian amounts and reject infinity", () => {
  assert.equal(number("۶ ۸۰۰ ۰۰۰ ۰۰۰"), 6800000000);
  assert.equal(number("Infinity"), 0);
});
test("calendar dates cannot silently roll into another month", () => {
  assert.ok(
    validateVisit(
      {
        propertyId: "a",
        name: "نمونه",
        phone: "09121234567",
        date: "2026-11-31",
        time: "10:00",
      },
      rows,
      new Date("2026-10-29"),
    ).length,
  );
});

test("monetary parsing distinguishes explicit zero from invalid input", () => {
  assert.equal(parseAmount("۰"), 0);
  assert.equal(parseAmount("۲۰٬۰۰۰٬۰۰۰"), 20000000);
  for (const value of ["abc", "", "Infinity", "-1", "0.5", "9e5"])
    assert.equal(parseAmount(value), null);
});

test("advanced filters combine amenities, age, floor and document without accepting unknown values", () => {
  const sample = [
    {
      id: "a",
      age: 0,
      floor: 0,
      document: "تک‌برگ",
      parking: true,
      elevator: false,
      storage: true,
      area: 90,
    },
    {
      id: "b",
      age: 5,
      floor: 2,
      document: "تک‌برگ",
      parking: true,
      elevator: true,
      storage: false,
      area: 120,
    },
    {
      id: "c",
      age: null,
      floor: null,
      document: "قولنامه‌ای",
      parking: false,
      elevator: false,
      storage: true,
      area: 150,
    },
  ];
  assert.deepEqual(
    filterProperties(sample, {
      maxAge: "0",
      floor: "0",
      document: "تک‌برگ",
      parking: "1",
      storage: "1",
    }).map((p) => p.id),
    ["a"],
  );
  assert.deepEqual(
    filterProperties(sample, { elevator: "1", maxArea: "۱۲۵" }).map(
      (p) => p.id,
    ),
    ["b"],
  );
  assert.deepEqual(
    filterProperties(sample, { maxAge: "10" }).map((p) => p.id),
    ["a", "b"],
  );
});

test("map selection restricts pins to inclusive bounds and ignores malformed bounds", () => {
  const points = [
    { id: "a", x: 10, y: 20 },
    { id: "b", x: 50, y: 60 },
    { id: "c", x: 90, y: 80 },
  ];
  assert.deepEqual(
    filterProperties(points, { bounds: "10,20,50,60" }).map((p) => p.id),
    ["a", "b"],
  );
  for (const bounds of [
    "bad",
    "-1,0,100,100",
    "60,60,10,10",
    "0,0,Infinity,100",
  ])
    assert.equal(filterProperties(points, { bounds }).length, 3);
});

test("search bedroom exact flag differs from minimum bedroom selection", () => {
  const sample = [
    { id: "two", beds: 2 },
    { id: "three", beds: 3 },
  ];
  assert.deepEqual(
    filterProperties(sample, { beds: "2", exactBeds: "1" }).map((p) => p.id),
    ["two"],
  );
  assert.equal(filterProperties(sample, { beds: "2" }).length, 2);
});
