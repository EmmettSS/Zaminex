export function installMobileDrawer(trigger) {
  const root = document.createElement("div");
  root.className = "mobile-navigation";
  root.hidden = true;
  root.innerHTML = `<button class="drawer-overlay" aria-label="بستن منو با لمس زمینه" tabindex="-1"></button><aside class="mobile-drawer" id="mobile-drawer" aria-label="منوی کناری زمینکس"><div class="drawer-header"><a class="brand" href="?"><img src="assets/logo.svg" alt=""><b>زمینکس</b></a><button class="drawer-close" aria-label="بستن منوی کناری">×</button></div><nav class="drawer-links">${[
    ["search", "خرید ملک"],
    ["search&mode=rent", "رهن و اجاره"],
    ["search&premium=1", "فایل‌های کلان"],
    ["owner", "سپردن ملک"],
    ["fast-sale", "فروش فوری ۷۲ ساعته"],
    ["assistant", "زمینکس هوشمند"],
    ["builders", "سازندگان برتر"],
    ["awards", "معماری سال"],
    ["investment", "مشارکت و سرمایه‌گذاری"],
    ["neighborhoods", "محله‌شناس"],
    ["magazine", "مجله زمینکس"],
    ["market", "نبض بازار"],
    ["account", "حساب من"],
    ["contact", "تماس با زمینکس"],
  ]
    .map(([page, label]) => `<a href="?page=${page}">${label}</a>`)
    .join(
      "",
    )}</nav><p class="drawer-slogan">اعتماد امروز به ما!<br>سرمایه فردای شماست</p></aside>`;
  document.body.append(root);
  trigger.setAttribute("aria-controls", "mobile-drawer");
  trigger.setAttribute("aria-expanded", "false");
  const drawer = root.querySelector("aside");
  const closeButton = root.querySelector(".drawer-close");
  let background = [];
  function close() {
    root.hidden = true;
    document.body.classList.remove("drawer-open");
    trigger.setAttribute("aria-expanded", "false");
    background.forEach(([node, inert]) => (node.inert = inert));
    trigger.focus();
  }
  trigger.addEventListener("click", () => {
    root.hidden = false;
    document.body.classList.add("drawer-open");
    trigger.setAttribute("aria-expanded", "true");
    background = [
      ...document.querySelectorAll(
        "body > header, body > main, body > .rail, body > .compare-dock",
      ),
    ].map((node) => [node, node.inert]);
    background.forEach(([node]) => (node.inert = true));
    closeButton.focus();
  });
  closeButton.addEventListener("click", close);
  root.querySelector(".drawer-overlay").addEventListener("click", close);
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    }
    if (e.key === "Tab") {
      const items = [...drawer.querySelectorAll("a,button")];
      const first = items[0],
        last = items.at(-1);
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });
  matchMedia("(min-width:768px)").addEventListener("change", (e) => {
    if (e.matches && !root.hidden) close();
  });
}
