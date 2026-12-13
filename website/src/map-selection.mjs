// The geometry is relative to the illustrative map, never real coordinates.
export function bindMapSelection(params) {
  const panel = document.querySelector(".map-panel");
  if (!panel) return;
  const layer = panel.querySelector(".map-draw-layer");
  const rectangle = panel.querySelector(".map-selection");
  const button = panel.querySelector("[data-select-map]");
  const help = panel.querySelector(".map-help");
  let start = null;
  const originalRectangle = rectangle.style.cssText;
  function apply(bounds) {
    const next = new URLSearchParams(params);
    next.set("bounds", bounds.join(","));
    next.delete("p");
    location.search = next;
  }
  panel.querySelector("#map-region").addEventListener("change", (e) => {
    if (e.target.value) apply(e.target.value.split(",").map(Number));
  });
  function cancel() {
    start = null;
    layer.hidden = true;
    button.setAttribute("aria-pressed", "false");
    rectangle.style.cssText = originalRectangle;
    help.textContent = "انتخاب لغو شد؛ نتایج فعلی حفظ شدند.";
  }
  button.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !layer.hidden) cancel();
  });
  button.setAttribute("aria-pressed", "false");
  button.addEventListener("click", () => {
    if (!layer.hidden) {
      cancel();
      return;
    }
    layer.hidden = false;
    button.setAttribute("aria-pressed", "true");
    help.textContent =
      "روی نقشه یک کادر بکشید؛ برای لغو دوباره دکمه انتخاب محدوده را بزنید.";
  });
  function point(event) {
    const r = layer.getBoundingClientRect();
    return [
      Math.max(0, Math.min(100, ((event.clientX - r.left) / r.width) * 100)),
      Math.max(0, Math.min(100, ((event.clientY - r.top) / r.height) * 100)),
    ].map((n) => Math.round(n * 10) / 10);
  }
  function bounds(end) {
    return [
      Math.min(start[0], end[0]),
      Math.min(start[1], end[1]),
      Math.max(start[0], end[0]),
      Math.max(start[1], end[1]),
    ];
  }
  layer.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    start = point(e);
    layer.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  layer.addEventListener("pointermove", (e) => {
    if (!start) return;
    const b = bounds(point(e));
    rectangle.style.cssText = `left:${b[0]}%;top:${b[1]}%;width:${b[2] - b[0]}%;height:${b[3] - b[1]}%`;
  });
  layer.addEventListener("pointerup", (e) => {
    if (!start) return;
    const b = bounds(point(e));
    start = null;
    if (b[2] - b[0] < 2 || b[3] - b[1] < 2) {
      help.textContent = "کادر را کمی بزرگ‌تر بکشید.";
      return;
    }
    apply(b);
  });
  layer.addEventListener("pointercancel", cancel);
}
