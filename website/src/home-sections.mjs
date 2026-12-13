import { fa, url, read, write } from "./shared.mjs";
import { properties } from "./data.mjs";
import { recommendationFiles } from "./domain.mjs";
import { nextConversation } from "./matching-chat.mjs";
import { marketRows } from "./market-data.mjs";
const rows = (kind) =>
  marketRows[kind]
    .map(
      ([name, unit, price]) =>
        `<tr><th scope="row">${name}<small>${unit}</small></th><td>${fa(price)}<small>تومان · فرضی</small></td></tr>`,
    )
    .join("");
export function homeSections() {
  return `<section class="home-hub" aria-label="انتخاب هوشمند و نبض بازار"><div class="home-smart"><span class="hub-eyebrow">همراه شما در انتخاب خانه</span><h2><span aria-hidden="true">✧</span> زمینکس هوشمند</h2><p>خانه‌ای که می‌خواهید را توصیف کنید؛ گزینه‌های متناسب با شرایطتان را با هم پیدا می‌کنیم.</p><form id="home-smart-form"><label for="home-smart-message">دنبال چه ملکی هستید؟</label><textarea id="home-smart-message" name="message" rows="3" maxlength="1500" required placeholder="مثلاً یک آپارتمان دوخواب تا ۷ میلیارد در ساری، با پارکینگ و آسانسور می‌خواهم…"></textarea><div class="home-smart-actions"><small>جست‌وجوی نمایشی در فایل‌های نمونه ساری</small><button class="primary">شروع گفت‌وگو <span aria-hidden="true">←</span></button></div></form><div class="home-prompt-ideas"><span>از اینجا شروع کنید</span><button data-home-prompt="آپارتمان دوخواب برای خرید تا ۷ میلیارد با پارکینگ می‌خواهم">خرید خانه دوخواب</button><button data-home-prompt="برای اجاره تا ۹۰۰ میلیون ودیعه و ۱۶ میلیون اجاره، دو خواب می‌خواهم">رهن و اجاره</button></div></div><section class="home-market" aria-labelledby="home-market-title"><div class="home-market-heading"><div><span class="hub-eyebrow">یک نگاه به بازار</span><h2 id="home-market-title">نبض بازار</h2></div><a href="${url("market")}">جزئیات بازار ←</a></div><div class="home-market-tabs" role="group" aria-label="گروه قیمت‌ها"><button data-home-market="currency" aria-pressed="true">ارز، طلا و سکه</button><button data-home-market="materials" aria-pressed="false">مصالح ساختمانی</button></div><div class="home-market-table"><table><caption class="sr-only">قیمت‌های فرضی برای پیش‌نمایش؛ تومان</caption><thead><tr><th>عنوان</th><th>مقدار نمونه</th></tr></thead><tbody>${rows("currency")}</tbody></table></div><p class="home-market-note">تمام ارقام فرضی‌اند؛ قیمت روز بازار نیستند.</p></section><div class="home-action-cards">${[
    [
      "need",
      "ملک مناسب من",
      "شرایطتان را مرحله‌به‌مرحله ثبت کنید و فایل‌های سازگار را ببینید.",
      "ثبت نیاز",
    ],
    [
      "fast-sale",
      "فروش فوری ۷۲ ساعته",
      "شرایط طرح فروش سریع با قیمت پیشنهادی ۲۰ تا ۳۰ درصد زیر ارزش کارشناسی را بررسی کنید.",
      "آشنایی با طرح",
    ],
    [
      "investors",
      "سرمایه‌گذاران بالقوه",
      "ظرفیت‌ها و حوزه‌های سرمایه‌گذاری را بشناسید و درخواست مشارکت ثبت کنید.",
      "شناخت سرمایه‌گذاران",
    ],
  ]
    .map(
      ([page, title, desc, action]) =>
        `<article><h3>${title}</h3><p>${desc}</p><a class="text-link" href="${url(page)}">${action} <span aria-hidden="true">←</span></a></article>`,
    )
    .join("")}</div></section>`;
}
export function bindHomeSections({ navigate, notify }) {
  const form = document.querySelector("#home-smart-form");
  if (!form) return;
  for (const button of document.querySelectorAll("[data-home-prompt]"))
    button.addEventListener("click", () => {
      const field = form.querySelector("textarea");
      field.value = button.dataset.homePrompt;
      field.focus();
    });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const message = form.querySelector("textarea").value.trim();
    if (!message) {
      form.querySelector("textarea").focus();
      return;
    }
    const state = nextConversation(
      read("matchChat", { criteria: {}, messages: [] }),
      message,
      recommendationFiles(properties, read("visits")),
    );
    if (write("matchChat", state)) navigate("assistant");
    else notify("پیام ذخیره نشد؛ فضای ذخیره مرورگر در دسترس نیست.");
  });
  for (const button of document.querySelectorAll("[data-home-market]"))
    button.addEventListener("click", () => {
      document.querySelector(".home-market tbody").innerHTML = rows(
        button.dataset.homeMarket,
      );
      for (const other of document.querySelectorAll("[data-home-market]"))
        other.setAttribute("aria-pressed", String(other === button));
    });
}
