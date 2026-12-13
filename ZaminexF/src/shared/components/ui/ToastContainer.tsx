import { createPortal } from "react-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import { CircleCheck, Info, TriangleAlert, X, XCircle } from "lucide-react";
import { cx, subscribeToToasts, toast, ToastItem } from "../../lib/utils";

function ToastContainer() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const dismiss = (id: string) => setToasts(current => current.filter(item => item.id !== id));
  const add = useCallback((item: Omit<ToastItem, "id">) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((current) => current.some(entry => entry.type === item.type && entry.message === item.message) ? current : [...current, { ...item, id }]);
    const timer = setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
      timers.current.delete(timer);
    }, 6000);
    timers.current.add(timer);
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToToasts(add);
    const activeTimers = timers.current;
    const formTimers = new Map<HTMLFormElement, ReturnType<typeof setTimeout>>();

    const announceFormErrors = (form: HTMLFormElement) => {
      const existingTimer = formTimers.get(form);
      if (existingTimer) {
        clearTimeout(existingTimer);
        activeTimers.delete(existingTimer);
      }
      const timer = setTimeout(() => {
        formTimers.delete(form);
        activeTimers.delete(timer);

        const fields = Array.from(form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
          '[aria-invalid="true"], :invalid',
        ));
        const messages = Array.from(form.querySelectorAll<HTMLElement>('[role="alert"], .text-destructive'))
          .map(node => node.textContent?.trim() || "")
          .filter(message => /[\p{L}\p{N}]/u.test(message));

        for (const field of fields) {
          const messageCountBeforeField = messages.length;
          const describedBy = field.getAttribute("aria-describedby")?.split(/\s+/) ?? [];
          for (const id of describedBy) {
            const node = document.getElementById(id);
            const isError = node?.matches('[role="alert"], .text-destructive') || id.endsWith("-error");
            const description = isError ? node?.textContent?.trim() : "";
            if (description) messages.push(description);
          }
          if (messages.length === messageCountBeforeField && !messages.length) {
            const label = field.labels?.[0]?.textContent?.trim();
            const reason = field.validity && !field.validity.valid
              ? field.validity.valueMissing
                ? "این فیلد الزامی است."
                : field.validity.typeMismatch
                  ? "قالب مقدار واردشده معتبر نیست."
                  : field.validity.patternMismatch
                    ? "مقدار واردشده با قالب مجاز مطابقت ندارد."
                    : "مقدار واردشده را بررسی کنید."
              : "مقدار این فیلد را بررسی کنید.";
            messages.push(label ? `${label}: ${reason}` : reason);
          }
        }

        const uniqueMessages = Array.from(new Set(messages));
        if (!uniqueMessages.length) return;
        const firstInvalidField = fields[0];
        const focusTarget = firstInvalidField ?? form.querySelector<HTMLElement>(
          'input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled)',
        );
        const message = uniqueMessages.length === 1
          ? uniqueMessages[0]
          : `موارد زیر را اصلاح کنید:\n${uniqueMessages.slice(0, 5).map(item => `• ${item}`).join("\n")}${uniqueMessages.length > 5 ? "\n• و موارد دیگر" : ""}`;

        toast({
          type: "error",
          message,
          ...(focusTarget ? {
            action: {
              label: firstInvalidField ? "رفتن به اولین خطا" : "رفتن به فرم",
              onClick: () => {
                focusTarget.scrollIntoView?.({ block: "center" });
                focusTarget.focus();
              },
            },
          } : {}),
        });
      }, 0);
      formTimers.set(form, timer);
      activeTimers.add(timer);
    };

    const handleSubmit = (event: Event) => {
      if (event.target instanceof HTMLFormElement) announceFormErrors(event.target);
    };
    const handleInvalid = (event: Event) => {
      const field = event.target;
      if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) {
        // Keep native constraints blocking submission, but use localized app feedback.
        event.preventDefault();
        if (field.form) announceFormErrors(field.form);
      }
    };

    document.addEventListener("submit", handleSubmit, true);
    document.addEventListener("invalid", handleInvalid, true);
    return () => {
      unsubscribe();
      document.removeEventListener("submit", handleSubmit, true);
      document.removeEventListener("invalid", handleInvalid, true);
      formTimers.forEach(clearTimeout);
      activeTimers.forEach(clearTimeout);
      activeTimers.clear();
    };
  }, [add]);

  const styles = {
    success: "border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 bg-card",
    error: "border-red-200 dark:border-red-500/35 text-red-700 dark:text-red-300 bg-card",
    warning: "border-amber-200 dark:border-amber-500/35 text-amber-700 dark:text-amber-300 bg-card",
    info: "border-blue-200 dark:border-blue-500/35 text-blue-700 dark:text-blue-300 bg-card",
  };
  const icons = {
    success: <CircleCheck size="1rem" />,
    error: <XCircle size="1rem" />,
    warning: <TriangleAlert size="1rem" />,
    info: <Info size="1rem" />,
  };

  return createPortal(
    <div dir="rtl" aria-label="پیام‌های سیستم" aria-live="polite" aria-relevant="additions text" className="fixed bottom-6 left-6 z-[9999] flex max-h-[80vh] w-96 max-w-[calc(100vw-3rem)] flex-col gap-3 overflow-y-auto pointer-events-none">
      {toasts.map((item) => (
        <div
          key={item.id}
          role={item.type === "error" || item.type === "warning" ? "alert" : "status"}
          aria-atomic="true"
          className={cx(
            "flex shrink-0 items-start gap-3 p-4 rounded-xl border-2 shadow-xl text-sm font-medium pointer-events-auto",
            styles[item.type],
          )}
        >
          <span className="mt-1 shrink-0" aria-hidden="true">{icons[item.type]}</span>
          <div className="min-w-0 flex-1">
            <p className="mb-1 font-bold">{item.type === "error" ? "عملیات انجام نشد" : item.type === "warning" ? "نیاز به توجه" : item.type === "success" ? "انجام شد" : "اطلاع‌رسانی"}</p>
            <p className="whitespace-pre-wrap break-words leading-7 text-foreground">{item.message}</p>
            {item.action ? <button type="button" onClick={() => { item.action?.onClick(); dismiss(item.id); }} className="mt-2 cursor-pointer rounded-md font-semibold underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{item.action.label}</button> : null}
          </div>
          <button type="button" aria-label="بستن پیام" title="بستن پیام" onClick={() => dismiss(item.id)} className="shrink-0 rounded-lg p-2 hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><X size="1rem" /></button>
        </div>
      ))}
    </div>, document.body
  );
}

export { ToastContainer };
