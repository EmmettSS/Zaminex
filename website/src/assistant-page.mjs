import { recommendationFiles } from "./domain.mjs";
import { heading, notice, url, read, write, esc, fa, card } from "./shared.mjs";
import { properties } from "./data.mjs";
import { nextConversation } from "./matching-chat.mjs";
const suggestions = [
  "آپارتمان دوخواب برای خرید تا ۷ میلیارد، پارکینگ و آسانسور ضروری است",
  "برای اجاره تا ۹۰۰ میلیون ودیعه و ۱۶ میلیون اجاره، دوخواب می‌خواهم",
  "ویلای سه‌خواب برای خرید در ساری تا ۲۰ میلیارد",
];
function summary(c) {
  const items = [];
  if (c.mode) items.push(c.mode === "rent" ? "رهن و اجاره" : "خرید");
  if (c.type) items.push(c.type);
  if (c.budget)
    items.push(
      `${c.mode === "rent" ? "ودیعه" : "بودجه"} تا ${fa(c.budget)} تومان`,
    );
  if (c.monthly !== undefined)
    items.push(c.monthly ? `اجاره تا ${fa(c.monthly)} تومان` : "رهن کامل");
  if (c.beds)
    items.push(
      `${c.bedsMode === "exact" ? "دقیقاً" : c.bedsMode === "max" ? "حداکثر" : "حداقل"} ${fa(c.beds)} خواب`,
    );
  if (c.location) items.push(c.location);
  if (c.minArea) items.push(`حداقل ${fa(c.minArea)} متر`);
  if (c.maxArea) items.push(`حداکثر ${fa(c.maxArea)} متر`);
  if (c.targetArea) items.push(`ترجیح حدود ${fa(c.targetArea)} متر`);
  if (c.maxAge === 0) items.push("نوساز");
  for (const [key, label] of [
    ["parking", "پارکینگ"],
    ["elevator", "آسانسور"],
    ["storage", "انباری"],
  ])
    if (c[key]) items.push(label + " ضروری");
  return items;
}
export function assistantPage() {
  const state = read("matchChat", { criteria: {}, messages: [] });
  const messages = Array.isArray(state.messages) ? state.messages : [];
  const c = state.criteria || {};
  const chips = summary(c);
  const latest = messages.findLastIndex((m) => m.role === "assistant");
  return `${heading("زمینکس هوشمند", "از خانه‌ای که می‌خواهید بگویید؛ با هم گزینه‌ها را پیدا می‌کنیم.", `<button class="outline" data-new-chat>گفت‌وگوی جدید</button>`)}<div class="conversation-layout"><section class="conversation-main" aria-label="گفت‌وگو برای انتخاب ملک"><div class="conversation-messages" aria-live="polite" aria-relevant="additions">${
    !messages.length
      ? `<div class="chat-welcome"><span class="smart-mark" aria-hidden="true">✧</span><h2>خانه بعدی‌تان را توصیف کنید.</h2><p>مثلاً بگویید کجا، با چه بودجه‌ای و چه ویژگی‌هایی دنبال ملک هستید. اگر اطلاعاتی کم باشد، از شما می‌پرسم.</p><div class="chat-suggestions">${suggestions.map((t) => `<button data-chat-suggestion="${esc(t)}">${t}<span aria-hidden="true">←</span></button>`).join("")}</div></div></div>`
      : `<div class="chat-message assistant-message"><div class="message-author">زمینکس هوشمند</div><p>سلام! شرایط خانه مدنظرتان را بنویسید. جست‌وجو را با داده‌های نمونه ساری انجام می‌دهم و شروط ضروری شما را حفظ می‌کنم.</p></div>${messages
          .map(
            (m, i) =>
              `<div class="chat-message ${m.role === "user" ? "user-message" : "assistant-message"}"><div class="message-author">${m.role === "user" ? "شما" : "زمینکس هوشمند"}</div><p>${esc(m.text)}</p></div>${
                m.role === "assistant"
                  ? i === latest
                    ? `<div class="chat-result-cards">${m.ids
                        .map((id) => properties.find((p) => p.id === id))
                        .filter(Boolean)
                        .map(
                          (p) =>
                            `<div>${card(p)}<a class="chat-visit-link" href="${url("visit", { id: p.id })}">درخواست بازدید این ملک ←</a></div>`,
                        )
                        .join("")}</div>`
                    : `<div class="past-results">${m.ids
                        .map((id) => properties.find((p) => p.id === id))
                        .filter(Boolean)
                        .map(
                          (p) =>
                            `<a href="${url("property", { id: p.id })}">${esc(p.title)}</a>`,
                        )
                        .join("")}</div>`
                  : ""
              }`,
          )
          .join("")}</div>`
  }<form id="matching-chat-form" class="chat-composer"><label class="sr-only" for="matching-message">پیام شما به زمینکس هوشمند</label><textarea id="matching-message" name="message" rows="2" maxlength="1500" required placeholder="مثلاً یک آپارتمان دوخواب تا ۷ میلیارد با آسانسور می‌خواهم…"></textarea><button class="primary" aria-label="ارسال پیام">ارسال <span aria-hidden="true">↑</span></button><div class="chat-disclosure">پیش‌نمایش با فایل‌های نمونه · پاسخ‌ها قاعده‌محورند و به AI واقعی متصل نیستند.</div></form></section><aside class="chat-criteria"><h2>شرایط شما</h2>${chips.length ? `<ul>${chips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul><p>هر تغییری خواستید، همین‌جا در پیام بعدی بگویید.</p>` : "<p>با اولین پیام، معیارهای شناخته‌شده اینجا نمایش داده می‌شوند.</p>"}<a href="${url("search")}">جست‌وجوی معمولی ←</a><a href="${url("need")}">ثبت نیاز با فرم ←</a></aside></div>${notice()}`;
}
export function bindMatchingChat({ render, notify, confirm }) {
  const form = document.querySelector("#matching-chat-form");
  if (!form) return;
  const input = form.querySelector("textarea");
  function send(text) {
    const clean = text.trim();
    if (!clean) return;
    const state = read("matchChat", { criteria: {}, messages: [] });
    const next = nextConversation(
      state,
      clean,
      recommendationFiles(properties, read("visits")),
    );
    if (!write("matchChat", next)) {
      notify("پیام ذخیره نشد؛ فضای ذخیره مرورگر در دسترس نیست.");
      return;
    }
    render();
    const composer = document.querySelector("#matching-chat-form");
    composer.scrollIntoView({ block: "end", behavior: "smooth" });
    composer.querySelector("textarea").focus({ preventScroll: true });
  }
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    send(input.value);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      form.requestSubmit();
    }
  });
  document
    .querySelectorAll("[data-chat-suggestion]")
    .forEach((b) =>
      b.addEventListener("click", () => send(b.dataset.chatSuggestion)),
    );
  document.querySelector("[data-new-chat]")?.addEventListener("click", () =>
    confirm(
      "گفت‌وگوی جدید",
      "گفت‌وگوی فعلی و شرایط آن از این مرورگر پاک می‌شود. شروع کنیم؟",
      () => {
        if (write("matchChat", { criteria: {}, messages: [] })) render();
        else notify("تغییر ذخیره نشد.");
      },
    ),
  );
}
