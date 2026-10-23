import { useEffect, useMemo, useState } from "react";
import { apiErrorMessage, apiFetch, readJson } from "../../../shared/lib/apiClient";
import { JalaliDateTimeInput } from "../../../shared/components/ui/JalaliDateTimeInput";
import { useLoad } from "../lib/useCrmLoad";
import { post } from "../lib/crmApi";
import { Shell, Card, Btn, Field, inputCls, SearchBar } from "../components/CrmUIKit";
import { faNum } from "../lib/crmFormat";
import { CaseActivityPanel, CaseManagementActions } from "../components/CasePanels";
import type { Row, CrmNavigate } from "../types";

export function Inquiries({ csrfToken, navigate, initialRecordId, canManageCases }: { csrfToken: string; navigate: CrmNavigate; initialRecordId?: string | null; canManageCases: boolean }) {
  const [search, setSearch] = useState("");
  const inquiriesUrl = useMemo(() => `/crm/api/inquiries/?search=${encodeURIComponent(search.trim())}`, [search]);
  const urls = useMemo(() => [inquiriesUrl, "/crm/api/contacts/", "/crm/api/scopes/", "/crm/api/scope-memberships/", "/basics/api/deal-types/", "/basics/api/districts/", "/basics/api/property-types/"], [inquiriesUrl]);
  const { data, error, loading, reload } = useLoad(urls, csrfToken);
  const rows: Row[] = data[inquiriesUrl] || [];
  const contacts: Row[] = data["/crm/api/contacts/"] || [];
  const scopes: Row[] = data["/crm/api/scopes/"] || [];
  const members: Row[] = data["/crm/api/scope-memberships/"] || [];
  const dealTypes: Row[] = data["/basics/api/deal-types/"] || [];
  const districts: Row[] = data["/basics/api/districts/"] || [];
  const propertyTypes: Row[] = data["/basics/api/property-types/"] || [];
  const [selected, setSelected] = useState<Row | null>(null);
  const [matches, setMatches] = useState<Row[]>([]);
  const [preferenceRows, setPreferenceRows] = useState<Row[]>([{ deal_type: "", min_amount: "", max_amount: "", max_deposit: "", max_monthly_rent: "", min_area: "", max_area: "", districts: [], property_types: [] }]);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    if (!initialRecordId || !rows.length) return;
    const match = rows.find((row) => String(row.id) === String(initialRecordId));
    if (match) setSelected((current) => String(current?.id) === String(match.id) ? current : match);
  }, [rows, initialRecordId]);
  useEffect(() => {
    if (!initialRecordId) setSelected(null);
  }, [initialRecordId]);
  useEffect(() => {
    if (!selected) return;
    const refreshed = rows.find((row) => row.id === selected.id);
    if (refreshed && refreshed !== selected) setSelected(refreshed);
  }, [rows, selected]);
  useEffect(() => {
    if (!selected) return;
    const existing = Array.isArray(selected.preferences) ? selected.preferences : [];
    setPreferenceRows(existing.length ? existing.map((item: Row) => ({
      ...item,
      deal_type: String(item.deal_type || ""),
      min_amount: item.min_amount ?? "",
      max_amount: item.max_amount ?? "",
      max_deposit: item.max_deposit ?? "",
      max_monthly_rent: item.max_monthly_rent ?? "",
      min_area: item.min_area ?? "",
      max_area: item.max_area ?? "",
      districts: (item.districts || []).map(String),
      property_types: (item.property_types || []).map(String),
    })) : [{ deal_type: dealTypes[0]?.id ? String(dealTypes[0].id) : "", min_amount: "", max_amount: "", max_deposit: "", max_monthly_rent: "", min_area: "", max_area: "", districts: [], property_types: [] }]);
  }, [selected?.id, selected?.preferences, dealTypes]);
  function updatePreference(index: number, field: string, value: any) {
    setPreferenceRows((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item));
  }
  async function run(url: string, body: Row = {}) {
    try { const out = await post(csrfToken, url, body); setMsg("انجام شد."); reload(); return out; } catch (e) { setMsg(e instanceof Error ? e.message : "خطا"); }
  }
  async function showMatches(id: number) {
    setSelected(rows.find((row) => row.id === id) || null);
    try { const res = await apiFetch(`/crm/api/inquiries/${id}/matches/`, { method: "GET" }, csrfToken); const body = await readJson(res); if (!res.ok) throw new Error(apiErrorMessage(body)); setMatches(body); } catch (e) { setMsg(e instanceof Error ? e.message : "خطا"); }
  }
  return (
    <Shell title="درخواست‌های متقاضی" subtitle="نیاز و بودجه برای هر نوع معامله جداست و مشاهده تطبیق، معرفی ثبت نمی‌کند." error={error} loading={loading && !Object.keys(data).length} onReload={reload}>
      {msg ? <div role="status" className="mb-4 rounded-xl bg-surface-muted px-4 py-3 text-sm">{msg}</div> : null}
      <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو بر اساس کد درخواست، متقاضی، تلفن یا مسئول…" />
      <form onSubmit={async (e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); await run("/crm/api/inquiries/", { contact: Number(fd.get("contact")), description: fd.get("description") || "" }); }} className="mb-4">
        <Card><div className="grid gap-3 md:grid-cols-3"><Field label="متقاضی"><select name="contact" className={inputCls}>{contacts.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}</select></Field><Field label="شرح اولیه"><input name="description" className={inputCls} /></Field><div className="flex items-end"><Btn type="submit">ثبت درخواست</Btn></div></div></Card>
      </form>
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-2">
          {rows.map((r) => (
            <Card key={r.id}>
              <div className="flex flex-wrap justify-between gap-3"><div><div className="text-xs text-muted-foreground">{r.code}</div><strong>{r.contact_name}</strong><div className="mt-1 text-sm text-muted-foreground">مسئول: {r.assigned_to_name || "—"} · وضعیت: {r.status} · پذیرش: {r.acceptance_status}</div></div><div className="flex gap-2"><Btn color="light" onClick={() => { setSelected(r); navigate("crm-inquiries", r.id); }}>ادامه</Btn><Btn color="light" onClick={() => showMatches(r.id)}>تطبیق</Btn></div></div>
            </Card>
          ))}
          {matches.length ? <Card><h3 className="mb-3 font-bold">نتیجه تطبیق</h3><div className="space-y-2">{matches.map((m) => <div key={m.property_file_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm"><span>{m.title} {m.matched ? "· منطبق" : `· ${m.blockers.join("، ")}`}</span>{m.matched && selected ? <Btn onClick={() => run(`/crm/api/inquiries/${selected.id}/introduce/`, { property_file_id: m.property_file_id })}>معرفی این فایل</Btn> : null}</div>)}</div></Card> : null}
        </div>
        <Card>
          {selected ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><div><div className="text-xs text-muted-foreground">{selected.code}</div><h3 className="font-bold">{selected.contact_name}</h3></div><Btn color="light" onClick={() => navigate("crm-contacts", selected.contact)}>مشاهده شخص</Btn></div>
              <div className="flex flex-wrap gap-2"><Btn color="light" onClick={() => run(`/crm/api/inquiries/${selected.id}/accept_lead/`)}>پذیرش مدیر</Btn><Btn color="light" onClick={() => run(`/crm/api/inquiries/${selected.id}/accept_assignment/`)}>پذیرش مسئول</Btn></div>
              <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const dueAt = String(fd.get("due_at") || ""); if (!dueAt) { setMsg("انتخاب تاریخ و ساعت موعد الزامی است."); return; } run(`/crm/api/inquiries/${selected.id}/assign/`, { assigned_to: Number(fd.get("assigned_to")), due_at: new Date(dueAt).toISOString(), version: selected.version }); }} className="space-y-3 border-t pt-3">
                <Field label="ارجاع به"><select name="assigned_to" className={inputCls}>{members.filter((m) => !m.ended_at).map((m) => <option key={m.id} value={m.user}>{m.user_name} · {m.scope_name}</option>)}</select></Field>
                <JalaliDateTimeInput name="due_at" label="موعد" value="" onChange={() => {}} required />
                <Btn type="submit" color="light">ثبت ارجاع</Btn>
              </form>
              <form onSubmit={(e) => {
                e.preventDefault();
                const preferences = preferenceRows.filter((item) => item.deal_type).map((item) => ({
                  deal_type: Number(item.deal_type),
                  min_amount: item.min_amount === "" ? null : Number(item.min_amount),
                  max_amount: item.max_amount === "" ? null : Number(item.max_amount),
                  max_deposit: item.max_deposit === "" ? null : Number(item.max_deposit),
                  max_monthly_rent: item.max_monthly_rent === "" ? null : Number(item.max_monthly_rent),
                  min_area: item.min_area === "" ? null : Number(item.min_area),
                  max_area: item.max_area === "" ? null : Number(item.max_area),
                  districts: (item.districts || []).map(Number),
                  property_types: (item.property_types || []).map(Number),
                  criteria: {},
                }));
                if (!preferences.length) { setMsg("حداقل یک نیاز با نوع معامله انتخاب کنید."); return; }
                run(`/crm/api/inquiries/${selected.id}/save_needs/`, { preferences, version: selected.version });
              }} className="space-y-3 border-t pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2"><strong>نیازها و بودجه</strong><Btn color="light" onClick={() => setPreferenceRows((current) => [...current, { deal_type: "", min_amount: "", max_amount: "", max_deposit: "", max_monthly_rent: "", min_area: "", max_area: "", districts: [], property_types: [] }])}>افزودن نوع معامله</Btn></div>
                {preferenceRows.map((item, index) => (
                  <div key={index} className="space-y-2 rounded-xl border p-3">
                    <div className="flex items-center justify-between gap-2"><strong className="text-sm">نیاز {faNum(index + 1)}</strong>{preferenceRows.length > 1 ? <button type="button" onClick={() => setPreferenceRows((current) => current.filter((_, i) => i !== index))} className="text-xs text-red-600 dark:text-red-300">حذف</button> : null}</div>
                    <Field label="نوع معامله"><select value={item.deal_type} onChange={(event) => updatePreference(index, "deal_type", event.target.value)} className={inputCls}><option value="">انتخاب کنید</option>{dealTypes.map((d) => <option key={d.id} value={d.id}>{d.display_name}</option>)}</select></Field>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="حداقل مبلغ"><input value={item.min_amount} onChange={(event) => updatePreference(index, "min_amount", event.target.value)} type="number" min="0" className={inputCls} /></Field>
                      <Field label="حداکثر مبلغ"><input value={item.max_amount} onChange={(event) => updatePreference(index, "max_amount", event.target.value)} type="number" min="0" className={inputCls} /></Field>
                      <Field label="حداکثر ودیعه"><input value={item.max_deposit} onChange={(event) => updatePreference(index, "max_deposit", event.target.value)} type="number" min="0" className={inputCls} /></Field>
                      <Field label="حداکثر اجاره ماهانه"><input value={item.max_monthly_rent} onChange={(event) => updatePreference(index, "max_monthly_rent", event.target.value)} type="number" min="0" className={inputCls} /></Field>
                      <Field label="حداقل متراژ"><input value={item.min_area} onChange={(event) => updatePreference(index, "min_area", event.target.value)} type="number" min="0" className={inputCls} /></Field>
                      <Field label="حداکثر متراژ"><input value={item.max_area} onChange={(event) => updatePreference(index, "max_area", event.target.value)} type="number" min="0" className={inputCls} /></Field>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="مناطق مطلوب"><select multiple value={item.districts || []} onChange={(event) => updatePreference(index, "districts", Array.from(event.target.selectedOptions, (option) => option.value))} className={`${inputCls} min-h-24`}>{districts.map((d) => <option key={d.id} value={d.id}>{d.display_name}</option>)}</select></Field>
                      <Field label="انواع ملک"><select multiple value={item.property_types || []} onChange={(event) => updatePreference(index, "property_types", Array.from(event.target.selectedOptions, (option) => option.value))} className={`${inputCls} min-h-24`}>{propertyTypes.map((t) => <option key={t.id} value={t.id}>{t.display_name || t.name}</option>)}</select></Field>
                    </div>
                  </div>
                ))}
                <Btn type="submit">ذخیره همهٔ نیازها</Btn>
              </form>
              <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const requestedDueAt = String(fd.get("requested_due_at") || ""); if (!requestedDueAt) { setMsg("موعد پیشنهادی تمدید را انتخاب کنید."); return; } run(`/crm/api/inquiries/${selected.id}/request_extension/`, { requested_due_at: requestedDueAt, reason: fd.get("extension_reason") || "" }); }} className="space-y-3 border-t pt-3">
                <JalaliDateTimeInput name="requested_due_at" label="موعد پیشنهادی تمدید" value="" onChange={() => {}} required />
                <Field label="دلیل درخواست"><input name="extension_reason" className={inputCls} /></Field>
                <Btn type="submit" color="light">درخواست تمدید</Btn>
              </form>
              <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(`/crm/api/inquiries/${selected.id}/request_withdrawal/`, { reason: fd.get("withdrawal_reason") || "" }); }} className="space-y-3 border-t pt-3">
                <Field label="دلیل درخواست انصراف"><input name="withdrawal_reason" className={inputCls} /></Field>
                <Btn type="submit" color="light">درخواست انصراف</Btn>
              </form>
              <CaseManagementActions key={selected.id} csrfToken={csrfToken} subject={selected} subjectType="inquiry" scopes={scopes} candidates={rows} enabled={canManageCases} onChanged={reload} />
              <CaseActivityPanel csrfToken={csrfToken} subject={selected} subjectType="inquiry" />
            </div>
          ) : <div className="text-sm text-muted-foreground">یک درخواست را انتخاب کنید.</div>}
        </Card>
      </div>
    </Shell>
  );
}
