import { useErrorState } from "../../../shared/lib/useErrorState";
import React, { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { apiFetch, apiErrorMessage, readJson } from "../../../shared/lib/apiClient";
import { Btn } from "./CrmUIKit";
import type { Row } from "../types";

type ChoiceOptions = { title?: string; description?: string; allowNew?: boolean; requiredNationalCode?: string; changePhone?: boolean };

export function useContactChoice(csrfToken: string) {
  const [matches, setMatches] = useState<Row[] | null>(null);
  const [options, setOptions] = useState<ChoiceOptions>({});
  const [directory, setDirectory] = useState<Row[] | null>(null);
  const [directorySearch, setDirectorySearch] = useState("");
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [directoryError, setDirectoryError] = useErrorState("");
  const resolve = useRef<((value: Row | null | undefined) => void) | null>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const inProgress = useRef(false);
  useEffect(() => () => { resolve.current?.(undefined); }, []);

  function finish(value: Row | null | undefined) {
    resolve.current?.(value);
    resolve.current = null;
    setMatches(null);
    setDirectory(null);
    setDirectorySearch("");
    setDirectoryError("");
  }

  async function chooseMatches(rows: Row[], choiceOptions: ChoiceOptions = {}): Promise<Row | null | undefined> {
    if (!rows.length) return null;
    if (inProgress.current) return undefined;
    inProgress.current = true;
    trigger.current = document.activeElement as HTMLElement;
    setOptions(choiceOptions);
    setMatches(rows);
    try {
      return await new Promise<Row | null | undefined>((done) => { resolve.current = done; });
    } finally { inProgress.current = false; }
  }

  async function chooseContact(phone: string): Promise<Row | null | undefined> {
    const response = await apiFetch(`/crm/api/contacts/phone_matches/?phone=${encodeURIComponent(phone)}`, {}, csrfToken);
    const rows = await readJson(response);
    if (!response.ok) throw new Error(apiErrorMessage(rows, "بررسی شماره تماس ناموفق بود؛ دوباره تلاش کنید."));
    if (!Array.isArray(rows)) throw new Error("پاسخ بررسی شماره معتبر نیست؛ دوباره تلاش کنید.");
    if (!rows.length) return null;
    const digits = phone.replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/\D/g, "");
    const normalized = digits.startsWith("0098") ? "0" + digits.slice(4) : digits.startsWith("98") && digits.length > 10 ? "0" + digits.slice(2) : digits;
    const restricted = /^09[0-9]{9}$/.test(normalized) && response.headers.get("X-Contact-Mobile-Unique") !== "false";
    return chooseMatches(rows, {
      changePhone: restricted,
      title: "این شماره تماس قبلاً برای مخاطبی ثبت شده",
      description: restricted ? "این موبایل متعلق به شخص ثبت‌شده است؛ همان شخص را انتخاب کنید یا برای شخص تازه شماره دیگری وارد کنید." : "مخاطب موجود را انتخاب کنید یا اگر دارندهٔ شماره مخاطب دیگری است، او را به‌عنوان مخاطب جدید ثبت کنید.",
      allowNew: !restricted,
    });
  }

  async function loadDirectory() {
    setDirectoryLoading(true);
    setDirectoryError("");
    try {
      const query = new URLSearchParams({ page_size: "200", search: directorySearch.trim() });
      const response = await apiFetch(`/crm/api/contacts/?${query}`, {}, csrfToken);
      const body = await readJson(response);
      if (!response.ok) throw new Error(apiErrorMessage(body, "دریافت فهرست مخاطبان ناموفق بود."));
      let rows: Row[] = Array.isArray(body) ? body : Array.isArray(body?.results) ? body.results : [];
      if (options.requiredNationalCode) {
        const digits = (value: unknown) => String(value || "").replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/\D/g, "");
        const required = digits(options.requiredNationalCode);
        rows = rows.filter(person => digits(person.national_code) === required);
      }
      setDirectory(rows);
    } catch (error) {
      setDirectoryError(error instanceof Error ? error.message : "دریافت فهرست مخاطبان ناموفق بود.");
    } finally { setDirectoryLoading(false); }
  }

  const choiceDialog = <Dialog.Root open={matches !== null} onOpenChange={(open) => { if (!open) finish(undefined); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
      <Dialog.Content dir="rtl" onCloseAutoFocus={(event) => { event.preventDefault(); trigger.current?.focus(); }} className="fixed left-1/2 top-1/2 z-50 max-h-[85vh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 space-y-4 overflow-y-auto rounded-2xl border bg-card p-6 text-foreground shadow-xl">
        <Dialog.Title className="text-lg font-bold">{options.title || "این شماره برای مخاطب دیگری هم ثبت شده"}</Dialog.Title>
        <Dialog.Description className="text-sm text-muted-foreground">{options.description || "مخاطب موجود را انتخاب کنید؛ مخاطبان به‌صورت خودکار ادغام نمی‌شوند."}</Dialog.Description>
        <div className="max-h-56 space-y-2 overflow-y-auto">
          {matches?.map((person) => <button key={person.id} type="button" onClick={() => finish(person)} className="block w-full rounded-xl border p-3 text-right hover:bg-secondary focus-visible:outline-primary">
            <strong>{person.full_name}</strong><span className="block text-sm text-muted-foreground">شناسه {person.id} · {person.national_code || "کد ملی ثبت نشده"} · {(person.phones || []).map((p: Row) => p.phone).join("، ")}</span>
            <span className="text-sm">انتخاب همین مخاطب</span>
          </button>)}
        </div>
        {!options.changePhone ? <div className="space-y-2 rounded-xl border p-3 bg-card">
          <p className="text-sm font-medium">مخاطب موردنظر در این فهرست نیست؟</p>
          <div className="flex flex-wrap gap-2"><input aria-label="جست‌وجو در فهرست مخاطبان" value={directorySearch} onChange={event => setDirectorySearch(event.target.value)} placeholder="نام، کد ملی یا موبایل" className="min-h-10 min-w-48 flex-1 rounded-xl border border-input bg-input-background px-3 text-sm"/><Btn color="light" disabled={directoryLoading} onClick={loadDirectory}>{directoryLoading ? "در حال جست‌وجو…" : "انتخاب از فهرست مخاطبان"}</Btn></div>
          {directoryError ? <p role="alert" className="text-sm text-destructive">{directoryError}</p> : null}
          {directory ? <div className="max-h-48 space-y-1 overflow-y-auto">{directory.length ? directory.map(person => <button key={person.id} type="button" onClick={() => finish(person)} className="block w-full rounded-lg border p-2 text-right text-sm hover:bg-secondary"><strong>{person.full_name}</strong><span className="block text-muted-foreground">{person.national_code || "بدون کد ملی"} · {(person.phones || []).map((p: Row) => p.phone).join("، ") || "بدون موبایل"}</span></button>) : <p className="text-sm text-muted-foreground">{options.requiredNationalCode ? "در فهرست مخاطبان با این کد ملی مورد دیگری پیدا نشد؛ از فهرست بالای پنجره همان مخاطب را انتخاب کنید." : "مخاطبی با این جست‌وجو پیدا نشد."}</p>}</div> : null}
        </div> : null}
        <div className="flex flex-wrap gap-2">{options.changePhone ? <Btn onClick={() => finish(undefined)}>تغییر شماره</Btn> : null}{options.allowNew ? <Btn onClick={() => finish(null)}>ثبت به‌عنوان مخاطب جدید</Btn> : null}<Btn color="light" onClick={() => finish(undefined)}>انصراف</Btn></div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
  return { chooseContact, chooseMatches, choiceDialog };
}
