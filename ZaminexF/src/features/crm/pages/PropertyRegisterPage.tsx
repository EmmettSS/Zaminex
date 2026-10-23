import React, { useState } from "react";
import { useLoad } from "../lib/useCrmLoad";
import { post } from "../lib/crmApi";
import { Shell, Card, Btn, Field, inputCls } from "../components/CrmUIKit";
import type { Row, CrmNavigate } from "../types";

export function PropertyRegister({ csrfToken, navigate }: { csrfToken: string; navigate: CrmNavigate }) {
  const { data } = useLoad(["/crm/api/contacts/", "/crm/api/scopes/", "/basics/api/deal-types/"], csrfToken);
  const [msg, setMsg] = useState("");
  const contacts: Row[] = data["/crm/api/contacts/"] || [];
  const scopes: Row[] = data["/crm/api/scopes/"] || [];
  const dealTypes: Row[] = data["/basics/api/deal-types/"] || [];
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      const created = await post(csrfToken, "/crm/api/property-cases/", { contact: Number(fd.get("contact")), scope: fd.get("scope") ? Number(fd.get("scope")) : undefined, description: fd.get("description") || "", desired_deal_type_ids: fd.getAll("deal_types").map(Number) });
      setMsg(`پرونده ${created.code} ساخته شد.`); navigate("crm-property-cases");
    } catch (err) { setMsg(err instanceof Error ? err.message : "خطا"); }
  }
  return (
    <Shell title="ثبت ملک" subtitle="ثبت اولیه فقط پرونده و شخص می‌سازد؛ ملک و فایل تأییدشده در مراحل بعد ساخته می‌شوند.">
      {msg ? <div role="status" className="mb-4 rounded-xl bg-surface-muted px-4 py-3 text-sm">{msg}</div> : null}
      <Card>
        <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
          <Field label="شخص مرتبط"><select name="contact" required className={inputCls}>{contacts.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}</select></Field>
          <Field label="رنج مسئول"><select name="scope" className={inputCls}><option value="">از روی عضویت من</option>{scopes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
          <Field label="شرح اولیه"><textarea name="description" className={`${inputCls} md:col-span-2`} /></Field>
          <Field label="انواع عرضه مطلوب"><select name="deal_types" multiple className={`${inputCls} md:col-span-2`}>{dealTypes.map((d) => <option key={d.id} value={d.id}>{d.display_name}</option>)}</select></Field>
          <div><Btn type="submit">ثبت پرونده</Btn></div>
        </form>
      </Card>
    </Shell>
  );
}
