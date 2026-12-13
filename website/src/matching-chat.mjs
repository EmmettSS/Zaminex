import { normalize } from "./domain.mjs";
const words = {
  یک: 1,
  دو: 2,
  سه: 3,
  چهار: 4,
  پنج: 5,
  شش: 6,
  هفت: 7,
  هشت: 8,
  نه: 9,
  ده: 10,
};
const knownLocations = [
  ["فرهنگ", "بلوار فرهنگ"],
  ["قارن", "خیابان قارن"],
  ["کشاورز", "بلوار کشاورز"],
  ["پیروزی", "خیابان پیروزی"],
  ["ملامجدالدین", "ملامجدالدین"],
  ["حومه", "حومه ساری"],
];
function normalizedText(raw) {
  return normalize(raw)
    .replace(/[\u200c\u200f]/g, " ")
    .replace(/٬/g, "")
    .replace(/٫/g, ".")
    .replace(
      /(یک|دو|سه|چهار|پنج|شش|هفت|هشت|نه|ده)(?=\s*(میلیارد|میلیون|خواب))/g,
      (w) => words[w],
    );
}
export function extractCriteria(raw, previous = {}) {
  const text = normalizedText(raw);
  const c = { ...previous };
  let mode;
  const intent = text.replace(/به جای\s*(خرید|اجاره|رهن)/g, "");
  if (/اجاره|رهن|ودیعه/.test(intent)) mode = "rent";
  else if (/خرید|بخر|بخرم|بخریم/.test(intent)) mode = "buy";
  if (mode && c.mode && c.mode !== mode) {
    delete c.budget;
    delete c.monthly;
  }
  if (mode) c.mode = mode;
  for (const type of ["آپارتمان", "ویلا", "زمین", "تجاری"])
    if (text.includes(type)) c.type = type;
  const beds = text.match(/(فقط|دقیقا|دقیقاً|حداکثر|حداقل|تا)?\s*(\d+)\s*(?:تا\s*)?خواب/);
  if (beds) {
    c.beds = Number(beds[2]);
    c.bedsMode = /فقط|دقیقا|دقیقاً/.test(beds[1] || "") ? "exact" : /حداکثر|تا/.test(beds[1] || "") ? "max" : "min";
  }
  const area = text.match(
    /(حداقل|حداکثر|بیشتر از|بالای|کمتر از|زیر|تا)?\s*(\d+)\s*متر/,
  );
  if (area) {
    const n = Number(area[2]);
    if (/حداقل|بیشتر|بالای/.test(area[1] || "")) c.minArea = n;
    else if (/حداکثر|کمتر|زیر|تا/.test(area[1] || "")) c.maxArea = n;
    else c.targetArea = n;
  }
  if (/نوساز/.test(text))
    c.maxAge = /نوساز.{0,10}(مهم نیست|ضروری نیست|لازم نیست)/.test(text)
      ? undefined
      : 0;
  for (const [key, label] of [
    ["parking", "پارکینگ"],
    ["elevator", "آسانسور"],
    ["storage", "انباری"],
  ]) {
    const i = text.indexOf(label);
    if (i < 0) continue;
    const after = text.slice(i + label.length);
    const boundary = after.search(/پارکینگ|آسانسور|انباری|[،؛.!؟]/);
    const ownAfter = after.slice(0, boundary < 0 ? 28 : Math.min(boundary, 28));
    const ownBefore = text.slice(Math.max(0, i - 12), i);
    c[key] =
      !/(مهم نیست|ضروری نیست|لازم نیست|نمی\s*(?:خوام|خواهم)|نیازی نیست)/.test(
        ownAfter,
      ) && !/(بدون|بدون داشتن)\s*$/.test(ownBefore);
  }
  const amounts = [
    ...text.matchAll(/(\d+(?:\.\d+)?)\s*(میلیارد|میلیون|تومان)/g),
  ].map((m) => ({
    value: Math.round(
      Number(m[1]) * (m[2] === "میلیارد" ? 1e9 : m[2] === "میلیون" ? 1e6 : 1),
    ),
    before: text.slice(Math.max(0, m.index - 25), m.index),
    after: text.slice(m.index + m[0].length, m.index + m[0].length + 25),
  }));
  if (c.mode === "rent") {
    for (const a of amounts) {
      if (/^\s*(تومان\s*)?(ودیعه|رهن|پیش)/.test(a.after)) c.budget = a.value;
      else if (/^\s*(تومان\s*)?(اجاره|ماهانه)/.test(a.after))
        c.monthly = a.value;
      else if (
        /(ودیعه|رهن|پیش)\s*(کامل)?\s*(تا|حداکثر|حدود|سقف)?\s*$/.test(a.before)
      )
        c.budget = a.value;
      else if (/(اجاره|ماهانه)\s*(تا|حداکثر|حدود|سقف)?\s*$/.test(a.before))
        c.monthly = a.value;
      else if (amounts.length === 1) c.budget = a.value;
    }
    if (/رهن کامل/.test(text)) c.monthly = 0;
  } else if (amounts.length === 1) c.budget = amounts[0].value;
  for (const [term, location] of knownLocations)
    if (text.includes(term)) c.location = location;
  if (/همه محله|محله فرقی ندارد|محله مهم نیست|هر محله/.test(text))
    delete c.location;
  if (/تهران|اصفهان|مشهد|شیراز/.test(text))
    c.unsupportedCity = text.match(/تهران|اصفهان|مشهد|شیراز/)[0];
  if (/ساری/.test(text)) delete c.unsupportedCity;
  return c;
}
export function findMatches(rows, c) {
  return rows
    .filter(
      (p) =>
        (!c.mode || p.mode === c.mode) &&
        (!c.type || p.type === c.type) &&
        (!c.beds || (c.bedsMode === "exact" ? p.beds === c.beds : c.bedsMode === "max" ? p.beds > 0 && p.beds <= c.beds : p.beds >= c.beds)) &&
        (!c.minArea || p.area >= c.minArea) &&
        (!c.maxArea || p.area <= c.maxArea) &&
        (c.maxAge === undefined || (p.age !== null && p.age <= c.maxAge)) &&
        (!c.location || p.location === c.location) &&
        ["parking", "elevator", "storage"].every((k) => !c[k] || p[k]) &&
        (c.budget === undefined || (p.price ?? p.deposit) <= c.budget) &&
        (c.mode !== "rent" || c.monthly === undefined || p.rent <= c.monthly),
    )
    .sort((a, b) =>
      c.targetArea
        ? Math.abs(a.area - c.targetArea) - Math.abs(b.area - c.targetArea)
        : (a.price ?? a.deposit) - (b.price ?? b.deposit),
    );
}
export function chatReply(rows, c) {
  if (c.unsupportedCity)
    return {
      text: `فایل‌های نمونه فعلی مربوط به ساری هستند و برای ${c.unsupportedCity} داده‌ای ندارم. اگر ساری مدنظر شماست، بگویید تا همان محدوده را بررسی کنم.`,
      ids: [],
    };
  if (!c.mode)
    return {
      text: "برای خرید دنبال ملک می‌گردید یا رهن و اجاره؟ اگر بودجه و شرایط ضروری را هم بگویید، دقیق‌تر جست‌وجو می‌کنم.",
      ids: [],
    };
  if (!c.budget)
    return {
      text:
        c.mode === "rent"
          ? "حداکثر ودیعه و اجاره ماهانه شما چقدر است؟ مثلاً «۹۰۰ میلیون ودیعه و ۱۶ میلیون اجاره»."
          : "حداکثر بودجه خریدتان چقدر است؟ مثلاً بنویسید «تا ۷ میلیارد تومان».",
      ids: [],
    };
  if (c.mode === "rent" && c.monthly === undefined)
    return {
      text: "حداکثر اجاره ماهانه را هم بگویید؛ اگر فقط رهن کامل می‌خواهید، بنویسید «رهن کامل».",
      ids: [],
    };
  const matches = findMatches(rows, c);
  if (!matches.length)
    return {
      text: "با همه شرط‌های فعلی، فایل سازگاری در داده‌های نمونه پیدا نشد. کدام شرط انعطاف‌پذیر است؟ می‌توانید بودجه یا محله را تغییر بدهید، یا مثلاً بگویید «آسانسور مهم نیست». بدون اجازه شما شرطی را حذف نمی‌کنم.",
      ids: [],
    };
  return {
    text: `${new Intl.NumberFormat("fa-IR").format(matches.length)} فایل نمونه با شرایط ضروری شما سازگار است. گزینه‌ها را ${c.targetArea ? "بر اساس نزدیکی متراژ" : "از مبلغ کمتر"} مرتب کردم. برای هر کدام می‌توانید جزئیات را ببینید یا درخواست بازدید ثبت کنید. اگر چیزی را نمی‌پسندید، همین‌جا بگویید تا شرایط را اصلاح کنیم.`,
    ids: matches.slice(0, 3).map((p) => p.id),
  };
}
export function nextConversation(state, text, rows) {
  const criteria = extractCriteria(text, state.criteria || {});
  const reply = chatReply(rows, criteria);
  return {
    criteria,
    messages: [
      ...(state.messages || []),
      { role: "user", text },
      { role: "assistant", text: reply.text, ids: reply.ids },
    ].slice(-24),
  };
}
