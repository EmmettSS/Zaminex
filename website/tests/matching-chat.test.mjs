import test from "node:test";
import assert from "node:assert/strict";
import {
  extractCriteria,
  findMatches,
  chatReply,
} from "../src/matching-chat.mjs";
import { properties } from "../src/data.mjs";
test("extracts Persian purchase needs in one conversational message", () => {
  const c = extractCriteria(
    "آپارتمان دوخواب برای خرید در ساری تا ۷ میلیارد با پارکینگ و آسانسور",
  );
  assert.equal(c.mode, "buy");
  assert.equal(c.type, "آپارتمان");
  assert.equal(c.beds, 2);
  assert.equal(c.budget, 7e9);
  assert.equal(c.parking, true);
  assert.equal(c.elevator, true);
  const ids = findMatches(properties, c).map((p) => p.id);
  assert.ok(ids.includes("ZF-1024"));
  assert.ok(ids.includes("ZF-1026"));
  assert.ok(!ids.includes("ZF-1029"));
});
test("follow-up changes budget and relaxes an amenity without losing other criteria", () => {
  const c = extractCriteria("بودجه را تا ۸ میلیارد ببر، آسانسور مهم نیست", {
    mode: "buy",
    type: "آپارتمان",
    beds: 2,
    budget: 5e9,
    elevator: true,
    parking: true,
  });
  assert.equal(c.budget, 8e9);
  assert.equal(c.elevator, false);
  assert.equal(c.beds, 2);
  assert.equal(c.parking, true);
});
test("rental amounts stay distinct in natural language", () => {
  const c = extractCriteria(
    "برای اجاره تا ۹۰۰ میلیون ودیعه و ۱۶ میلیون اجاره ماهانه، دو خواب",
  );
  assert.equal(c.mode, "rent");
  assert.equal(c.budget, 9e8);
  assert.equal(c.monthly, 16e6);
  assert.deepEqual(
    findMatches(properties, c).map((p) => p.id),
    ["ZF-1027"],
  );
});
test("full deposit rental explicitly permits zero monthly", () => {
  const c = extractCriteria("رهن کامل تا ۲ میلیارد");
  assert.equal(c.monthly, 0);
  assert.equal(c.budget, 2e9);
  assert.deepEqual(
    findMatches(properties, c).map((p) => p.id),
    ["ZF-1031"],
  );
});
test("asks rather than inventing missing budget or transaction", () => {
  assert.match(chatReply(properties, { type: "آپارتمان" }).text, /خرید|اجاره/);
  assert.match(chatReply(properties, { mode: "buy" }).text, /بودجه/);
  assert.match(
    chatReply(properties, { mode: "rent", budget: 1e9 }).text,
    /اجاره ماهانه/,
  );
});
test("minimum area and maximum area are not confused", () => {
  assert.equal(extractCriteria("حداقل ۱۰۰ متر").minArea, 100);
  assert.equal(extractCriteria("حداکثر ۱۲۰ متر").maxArea, 120);
});
test("changing transaction clears incompatible monetary limits", () => {
  const c = extractCriteria("به جای خرید دنبال اجاره هستم", {
    mode: "buy",
    budget: 7e9,
  });
  assert.equal(c.mode, "rent");
  assert.equal(c.budget, undefined);
});
test("honest empty result when essential constraints cannot be satisfied", () => {
  const r = chatReply(properties, { mode: "buy", budget: 1e9, beds: 4 });
  assert.equal(r.ids.length, 0);
  assert.match(r.text, /پیدا نشد/);
});
test("relaxing elevator never silently relaxes required parking in same message", () => {
  const c = extractCriteria("پارکینگ حتماً باشد، آسانسور مهم نیست");
  assert.equal(c.parking, true);
  assert.equal(c.elevator, false);
});
test("switching from rent to buy clears deposit and monthly assumptions", () => {
  const c = extractCriteria("به جای اجاره، برای خرید می‌خواهم", {
    mode: "rent",
    budget: 8e8,
    monthly: 16e6,
  });
  assert.equal(c.mode, "buy");
  assert.equal(c.budget, undefined);
  assert.equal(c.monthly, undefined);
});

test('explicit exact and maximum bedrooms are enforced',()=>{
 const exact=extractCriteria('برای خرید فقط دو خواب تا ۲۰ میلیارد می‌خواهم');
 assert.ok(findMatches(properties,exact).every(p=>p.beds===2));
 const max=extractCriteria('برای خرید حداکثر دو خواب تا ۲۰ میلیارد می‌خواهم');
 assert.ok(findMatches(properties,max).every(p=>p.beds>0&&p.beds<=2));
});
test('half-space and spaced negation relax elevator requirement',()=>{
 for(const message of ['آسانسور نمی‌خوام','آسانسور نمی خوام','آسانسور نمیخوام'])assert.equal(extractCriteria(message,{elevator:true}).elevator,false);
});
