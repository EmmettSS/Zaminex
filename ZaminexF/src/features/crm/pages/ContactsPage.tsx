import { apiFetch } from "../../../shared/lib/apiClient";
import { contactEditPhones } from "../lib/contactEditPhones";
import { useErrorState } from "../../../shared/lib/useErrorState";
import { persianStatus } from "../../../shared/components/ui/StatusBadge";
import { AccessibleModal } from "../components/AccessibleModal";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useContactChoice } from "../components/ContactChoice";
import { useLoad } from "../lib/useCrmLoad";
import { patchRecord, post } from "../lib/crmApi";
import { Shell, Card, Btn, Field, inputCls, SearchBar } from "../components/CrmUIKit";
import type { Row, CrmNavigate } from "../types";
import type { Page } from "../../../shared/lib/types";

function validContactPhone(value: string) {
  const ascii = value.replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 1776)).replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 1632));
  if (!/^\+?[\d\s()-]+$/.test(ascii.trim())) return false;
  let digits = ascii.replace(/\D/g, "");
  if (digits.startsWith("0098")) digits = "0" + digits.slice(4);
  else if (digits.startsWith("98") && digits.length > 10) digits = "0" + digits.slice(2);
  return /^0[1-9]\d{9}$/.test(digits);
}

export function Contacts({ csrfToken, navigate, initialRecordId }: { csrfToken: string; navigate: CrmNavigate; initialRecordId?: string | null }) {
  const { chooseContact, choiceDialog } = useContactChoice(csrfToken);
  const submitting = useRef(false);
  const [sharedMobilesAllowed, setSharedMobilesAllowed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [phoneError, setPhoneError] = useErrorState("");
  const [search, setSearch] = useState("");
  const contactsUrl = useMemo(() => `/crm/api/contacts/?search=${encodeURIComponent(search.trim())}`, [search]);
  const { data, error, loading, reload } = useLoad([contactsUrl], csrfToken);
  const [msg, setMsg] = useState("");
  const [actionError, setActionError] = useErrorState("");
  const [selected, setSelected] = useState<Row | null>(null);
  const [editing, setEditing] = useState(false);
  const [editDirty, setEditDirty] = useState(false);
  const [discardAction, setDiscardAction] = useState<"close" | "cancel-edit" | null>(null);
  const [legacyNotes, setLegacyNotes] = useState("");
  // This existing contact endpoint exposes the policy without workflow.manage.
  // An empty number returns no identities; unknown policy keeps the copy neutral.
  useEffect(() => {
    const controller = new AbortController();
    void apiFetch("/crm/api/contacts/phone_matches/?phone=", { signal: controller.signal, notifyErrors: false }, csrfToken)
      .then(response => {
        if (!controller.signal.aborted) setSharedMobilesAllowed(response.ok && response.headers.get("X-Contact-Mobile-Unique") === "false");
      })
      .catch(() => { if (!controller.signal.aborted) setSharedMobilesAllowed(false); });
    return () => controller.abort();
  }, [csrfToken, creating]);
  const rows: Row[] = data[contactsUrl] || [];
  const relatedUrl = selected ? `/crm/api/contacts/${selected.id}/related/` : "";
  const relatedLoad = useLoad([relatedUrl], csrfToken);
  const related = relatedLoad.data[relatedUrl] || {};

  useEffect(() => {
    if (!initialRecordId || !rows.length) return;
    const match = rows.find((row) => String(row.id) === String(initialRecordId));
    if (match) setSelected((current) => String(current?.id) === String(match.id) ? current : match);
  }, [rows, initialRecordId]);
  useEffect(() => {
    if (!initialRecordId) setSelected(null);
  }, [initialRecordId]);

  function closeDetails() {
    setSelected(null);
    setEditing(false);
    setEditDirty(false);
    setDiscardAction(null);
    setPhoneError("");
    setActionError("");
    setLegacyNotes("");
    navigate("crm-contacts");
  }

  function requestCloseDetails() {
    if (editing && editDirty) setDiscardAction("close");
    else closeDetails();
  }

  function cancelEdit() {
    if (editDirty) setDiscardAction("cancel-edit");
    else setEditing(false);
  }

  function openDetails(contact: Row) {
    setEditing(false);
    setEditDirty(false);
    setDiscardAction(null);
    setPhoneError("");
    setActionError("");
    setLegacyNotes("");
    setSelected(contact);
    navigate("crm-contacts", contact.id);
  }

  async function saveContact(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected) return;
    setActionError("");
    const fd = new FormData(e.currentTarget);
    if (!checkPhone(e.currentTarget, false)) return;
    try {
      await patchRecord(csrfToken, `/crm/api/contacts/${selected.id}/`, {
        version: selected.version,
        full_name: fd.get("full_name"),
        national_code: fd.get("national_code") || "",
        email: fd.get("email") || "",
        ...(selected.can_access_internal ? { notes: fd.get("notes") || "" } : {}),
        phones: contactEditPhones(selected.phones || [], String(fd.get("phone") || "")),
      });
      setMsg("تغییرات مخاطب ذخیره شد.");
      setEditing(false);
      closeDetails();
      reload();
    } catch (err) { setActionError(err instanceof Error ? err.message : "عملیات ناموفق بود؛ دوباره تلاش کنید."); }
  }

  async function reviewLegacy() {
    if (!selected) return;
    try {
      await post(csrfToken, `/crm/api/contacts/${selected.id}/review_legacy/`, { legacy_review_status: "REVIEWED", notes: legacyNotes });
      setMsg("بازبینی هویت ثبت شد.");
      setLegacyNotes("");
      closeDetails();
      reload();
    } catch (err) { setActionError(err instanceof Error ? err.message : "عملیات ناموفق بود؛ دوباره تلاش کنید."); }
  }

  function checkPhone(form: HTMLFormElement, required = true) {
    const field = form.elements.namedItem("phone") as HTMLInputElement;
    const valid = (!required && !field.value.trim()) || validContactPhone(field.value);
    setPhoneError(valid ? "" : "شماره تماس معتبر با پیش‌شماره وارد کنید؛ مانند 09123456789 یا 02112345678.");
    if (!valid) field.focus();
    return valid;
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting.current) return;
    const form = e.currentTarget;
    if (!checkPhone(form)) return;
    const fd = new FormData(form);
    submitting.current = true;
    setBusy(true);
    setMsg("");
    setActionError("");
    try {
      const choice = await chooseContact(String(fd.get("phone") || ""));
      if (choice === undefined) return;
      if (choice) {
        setSelected(choice);
        setCreating(false);
        navigate("crm-contacts", choice.id);
        setMsg("مخاطب موجود انتخاب شد؛ مخاطب تازه‌ای ثبت نشد.");
        return;
      }
      const created = await post(csrfToken, "/crm/api/contacts/", { full_name: fd.get("full_name"), national_code: fd.get("national_code") || "", email: fd.get("email") || "", notes: fd.get("notes") || "", phones: [{ phone: fd.get("phone"), label: "تماس", is_primary: true }] });
      setMsg("مخاطب ثبت شد."); form.reset(); setCreating(false); setSelected(created); navigate("crm-contacts", created.id); reload();
    } catch (err) { setActionError(err instanceof Error ? err.message : "عملیات ناموفق بود؛ دوباره تلاش کنید."); }
    finally { submitting.current = false; setBusy(false); }
  }
  return (
    <Shell title="دفتر مخاطبان" subtitle="اطلاعات تماس و پرونده‌های مرتبط مخاطبان" error={error} loading={loading && !Object.keys(data).length} onReload={reload}>
      {choiceDialog}
      {msg ? <div role="status" className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-500/12 dark:text-emerald-300">{msg}</div> : null}
      <div className="mb-4"><Btn type="button" ariaExpanded={creating} onClick={() => { setCreating(true); setEditing(false); setPhoneError(""); setMsg(""); setActionError(""); }}>افزودن مخاطب</Btn></div>
      <div className="space-y-4">
        <AccessibleModal open={creating} title="ثبت مخاطب جدید" subtitle={sharedMobilesAllowed ? "شماره یکسان برای چند مخاطب قابل ثبت است؛ مخاطبان خودکار ادغام نمی‌شوند." : "نام و شماره موبایل یا تلفن ثابت مخاطب را وارد کنید."} onClose={() => { if (!busy) { setCreating(false); setPhoneError(""); } }}>
          {actionError ? <p role="alert" className="mb-3 text-sm text-destructive">{actionError}</p> : null}
          <form id="new-contact-form" onSubmit={submit} className="grid gap-3 md:grid-cols-2">
            <Field label="نام و نام خانوادگی"><input name="full_name" required className={inputCls} /></Field>
            <Field label="شماره موبایل یا تلفن ثابت"><input name="phone" type="tel" required aria-invalid={!!phoneError} aria-describedby={phoneError ? "contact-phone-error" : undefined} className={inputCls} /></Field>
            <details className="rounded-xl border p-3 md:col-span-2 bg-card">
              <summary className="cursor-pointer text-sm font-medium">اطلاعات تکمیلی (اختیاری)</summary>
              <div className="mt-3 grid gap-x-4 gap-y-5 md:grid-cols-2">
                <Field label="کد ملی"><input name="national_code" className={inputCls} /></Field>
                <Field label="ایمیل"><input name="email" type="email" className={inputCls} /></Field>
                <div className="md:col-span-2"><Field label="یادداشت داخلی"><textarea name="notes" className={inputCls} /></Field></div>
              </div>
            </details>
            {phoneError ? <p id="contact-phone-error" role="alert" className="text-sm text-destructive md:col-span-2">{phoneError}</p> : null}
            <div className="flex gap-2 md:col-span-2"><Btn type="submit" disabled={busy}>{busy ? "در حال بررسی و ثبت…" : "ثبت مخاطب"}</Btn><Btn type="button" color="light" disabled={busy} onClick={() => { setCreating(false); setPhoneError(""); }}>انصراف</Btn></div>
          </form>
        </AccessibleModal>
        <div className="space-y-3">
          <div className="[&>div]:max-w-none"><SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو بر اساس نام، کد ملی یا تلفن…" /></div>
          {rows.length ? <div className="overflow-x-auto rounded-2xl border bg-card">
            <table aria-label="فهرست مخاطبان" className="w-full text-right text-sm">
              <thead className="border-b bg-secondary/50 text-muted-foreground">
                <tr><th scope="col" className="px-4 py-3 font-medium">نام مخاطب</th><th scope="col" className="px-4 py-3 font-medium">شماره اصلی</th>{sharedMobilesAllowed ? <th scope="col" className="px-4 py-3 font-medium">شماره تکراری با مخاطب دیگر</th> : null}<th scope="col" className="px-4 py-3 font-medium"><span className="sr-only">مشاهده جزئیات</span></th></tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => {
                  const phone = (r.phones || []).find((item: Row) => item.is_primary) || (r.phones || [])[0];
                  return <tr key={r.id} className={String(selected?.id) === String(r.id) ? "bg-secondary" : "hover:bg-secondary/40"}>
                    <th scope="row" className="px-4 py-3 font-semibold">{r.full_name}<span className="mt-1 block text-xs font-normal text-muted-foreground">شناسه {r.id}</span></th>
                    <td className="px-4 py-3"><bdi dir="ltr">{phone?.phone || "ثبت نشده"}</bdi>{r.phones?.length > 1 ? <span className="mt-1 block text-xs text-muted-foreground">و {r.phones.length - 1} شماره دیگر</span> : null}</td>
                    {sharedMobilesAllowed ? <td className="px-4 py-3">{r.duplicate_phone_ids?.length ? <button type="button" onClick={() => openDetails(r)} aria-label={`بررسی شماره تکراری ${r.full_name}`} className="rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-800 focus-visible:outline-primary dark:bg-amber-500/12 dark:text-amber-300">شماره تکراری</button> : <span className="text-muted-foreground">—</span>}</td> : null}
                    <td className="px-4 py-3 text-left"><Btn color="light" aria-label={`مشاهده جزئیات ${r.full_name}`} onClick={() => openDetails(r)}>مشاهده جزئیات</Btn></td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div> : !loading && !error ? <Card>{search.trim() ? "مخاطبی مطابق جست‌وجو یافت نشد." : "هنوز مخاطبی ثبت نشده است؛ با «افزودن مخاطب» شروع کنید."}</Card> : null}
          <AccessibleModal open={!!selected && !creating} title="جزئیات مخاطب" closeOnBackdrop={false} onClose={requestCloseDetails} maxWidthClass="max-w-3xl">
            {selected ? (
                <div className="space-y-3">
                  <div><h3 className="text-lg font-bold">{selected.full_name}</h3><p className="mt-1 text-xs text-muted-foreground">شناسه {selected.id}</p></div>
                  {actionError ? <p role="alert" className="rounded-xl border border-destructive/30 p-3 text-sm text-destructive">{actionError}</p> : null}
                  {selected.duplicate_phone_ids?.length ? <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/12 dark:text-amber-300">شماره تماس این مخاطب برای مخاطب دیگری نیز ثبت شده است. پیش از اتصال به پرونده، نام و مشخصات را بررسی کنید؛ شماره مشترک باعث ادغام خودکار نمی‌شود.</p> : null}
                  <div className="text-sm">کد ملی: {selected.national_code || "—"}</div>
                  <div className="text-sm">ایمیل: {selected.email || "—"}</div>
                  <section className="rounded-xl border p-3 bg-card"><h4 className="mb-2 text-sm font-semibold">شماره‌های تماس</h4>
                    {(selected.phones || []).map((phone: Row, index: number) => <div key={phone.id || index} className="flex flex-wrap items-center gap-2 py-1 text-sm"><bdi dir="ltr">{phone.phone}</bdi><span className="text-xs text-muted-foreground">{phone.label}{phone.is_primary ? " · اصلی" : ""}</span></div>)}
                    {!selected.phones?.length ? <p className="text-sm text-muted-foreground">شماره‌ای ثبت نشده است.</p> : null}
                  </section>
                  {selected.can_access_internal && selected.notes ? <p className="whitespace-pre-wrap text-sm text-muted-foreground">{selected.notes}</p> : null}
                  {editing ? (
                    <form onSubmit={saveContact} onChange={() => setEditDirty(true)} className="space-y-5 rounded-xl border p-3 bg-card">
                      <Field label="نام و نام خانوادگی"><input name="full_name" defaultValue={selected.full_name} required className={inputCls} /></Field>
                      <Field label="شماره موبایل یا تلفن ثابت"><input name="phone" type="tel" aria-invalid={!!phoneError} aria-describedby={phoneError ? "edit-contact-phone-error" : undefined} defaultValue={(selected.phones || []).find((phone: Row) => phone.is_primary)?.phone || (selected.phones || [])[0]?.phone || ""} className={inputCls} /></Field>
                      <Field label="کد ملی"><input name="national_code" defaultValue={selected.national_code} className={inputCls} /></Field>
                      <Field label="ایمیل"><input name="email" defaultValue={selected.email} className={inputCls} /></Field>
                      {selected.can_access_internal ? <Field label="یادداشت داخلی"><textarea name="notes" defaultValue={selected.notes} className={inputCls} /></Field> : null}
                      {phoneError ? <p id="edit-contact-phone-error" role="alert" className="text-sm text-destructive">{phoneError}</p> : null}
                      <div className="flex gap-2"><Btn type="submit">ذخیره</Btn><Btn type="button" color="light" onClick={cancelEdit}>انصراف</Btn></div>
                    </form>
                  ) : <Btn type="button" color="light" onClick={() => { setEditing(true); setEditDirty(false); setCreating(false); setPhoneError(""); setActionError(""); }}>ویرایش مخاطب</Btn>}
                  {selected.can_access_internal && (selected.is_legacy_placeholder || selected.legacy_review_status === "NEEDS_REVIEW") ? (
                    <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50/70 p-3 dark:border-amber-500/40 dark:bg-amber-500/10">
                      <p className="text-xs text-amber-900 dark:text-amber-200">این مخاطب از داده‌های قدیمی منتقل شده و هنوز بازبینی نشده است. پیش از استفاده در پرونده، هویت و شماره تماس را بررسی کنید.</p>
                      <Field label="یادداشت بازبینی"><input value={legacyNotes} onChange={(event) => setLegacyNotes(event.target.value)} className={inputCls} /></Field>
                      <Btn type="button" onClick={reviewLegacy}>ثبت بازبینی هویت</Btn>
                    </div>
                  ) : null}
                  {relatedLoad.loading ? <p role="status" className="text-sm text-muted-foreground">در حال دریافت ارتباط‌های مخاطب…</p> : relatedLoad.error ? (
                    <div role="alert" className="space-y-2 rounded-xl border border-destructive/30 p-3 text-sm text-destructive"><p>ارتباط‌های مخاطب دریافت نشد؛ دوباره تلاش کنید.</p><Btn color="light" onClick={relatedLoad.reload}>تلاش دوباره دریافت ارتباط‌ها</Btn></div>
                  ) : <>
                  {[
                    { title: "املاک مرتبط", items: related.properties || [], page: "property-detail" as Page, label: "ملک", empty: "ملکی به این مخاطب متصل نیست." },
                    { title: "فایل‌های عرضه مرتبط", items: related.property_files || [], page: "property-file-detail" as Page, label: "فایل عرضه", empty: "فایل عرضهٔ مرتبطی ثبت نشده است." },
                    { title: "پرونده‌های مرتبط", items: [...(related.property_cases || []).map((item: Row) => ({ ...item, page: "crm-property-cases" as Page, label: "پروندهٔ ملک" })), ...(related.inquiries || []).map((item: Row) => ({ ...item, page: "crm-inquiries" as Page, label: "درخواست متقاضی" }))], page: "crm-property-cases" as Page, label: "پرونده", empty: "پروندهٔ مرتبطی ثبت نشده است." },
                  ].map(group => <section key={group.title} className="border-t pt-3" aria-label={group.title}>
                    <h3 className="mb-2 font-semibold">{group.title}</h3>
                    {group.items.map((item: Row) => {
                      const content = <><div><span>{item.label || group.label} · {item.code || item.internal_code || item.id}</span>{item.title ? <p className="mt-1">{item.title}</p> : null}<p className="mt-1 text-xs text-muted-foreground">مسئول: {item.assigned_to || "تعیین نشده"}</p></div><div className="text-xs text-muted-foreground"><span>{persianStatus(item.status)}</span><p className="mt-1">{item.can_view_detail === true ? "مشاهده جزئیات" : "دسترسی محدود به جزئیات"}</p></div></>;
                      const key = `${item.type || group.title}-${item.id}`;
                      return item.can_view_detail === true
                        ? <button key={key} type="button" onClick={() => navigate(item.page || group.page, item.id)} className="mb-2 flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border bg-card p-3 text-right text-sm hover:border-primary focus-visible:outline-primary">{content}</button>
                        : <div key={key} className="mb-2 flex items-center justify-between gap-3 rounded-xl border bg-card p-3 text-sm">{content}</div>;
                    })}
                    {!group.items.length ? <p className="text-xs text-muted-foreground">{group.empty}</p> : null}
                  </section>)}
                  </>}
                </div>
              ) : null}
          </AccessibleModal>
          <AccessibleModal open={discardAction !== null} title="تغییرات ذخیره نشده" onClose={() => setDiscardAction(null)} closeOnBackdrop={false} maxWidthClass="max-w-md">
            <p className="mb-4 text-sm">تغییرات مخاطب هنوز ذخیره نشده است. بدون ذخیره خارج می‌شوید؟</p>
            <div className="flex flex-wrap gap-2">
              <Btn color="light" onClick={() => setDiscardAction(null)}>ادامه ویرایش</Btn>
              <Btn color="danger" onClick={() => { if (discardAction === "close") closeDetails(); else { setEditing(false); setEditDirty(false); setDiscardAction(null); setPhoneError(""); setActionError(""); } }}>خروج بدون ذخیره</Btn>
            </div>
          </AccessibleModal>
        </div>
      </div>
    </Shell>
  );
}
