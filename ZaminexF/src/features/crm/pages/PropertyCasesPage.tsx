import { useEffect, useMemo, useState } from "react";
import { JalaliDateTimeInput } from "../../../shared/components/ui/JalaliDateTimeInput";
import { useLoad } from "../lib/useCrmLoad";
import { post } from "../lib/crmApi";
import { Shell, Card, Btn, Field, inputCls, SearchBar } from "../components/CrmUIKit";
import { CaseActivityPanel, CaseManagementActions } from "../components/CasePanels";
import type { Row, CrmNavigate } from "../types";

export function PropertyCases({ csrfToken, navigate, initialRecordId, canManageCases }: { csrfToken: string; navigate: CrmNavigate; initialRecordId?: string | null; canManageCases: boolean }) {
  const [search, setSearch] = useState("");
  const casesUrl = useMemo(() => `/crm/api/property-cases/?search=${encodeURIComponent(search.trim())}`, [search]);
  const urls = useMemo(() => [casesUrl, "/crm/api/scopes/", "/crm/api/scope-memberships/", "/basics/api/deal-types/", "/basics/api/districts/", "/basics/api/property-types/", "/basics/api/property-usages/"], [casesUrl]);
  const { data, error, loading, reload } = useLoad(urls, csrfToken);
  const rows: Row[] = data[casesUrl] || [];
  const scopes: Row[] = data["/crm/api/scopes/"] || [];
  const members: Row[] = data["/crm/api/scope-memberships/"] || [];
  const dealTypes: Row[] = data["/basics/api/deal-types/"] || [];
  const districts: Row[] = data["/basics/api/districts/"] || [];
  const propertyTypes: Row[] = data["/basics/api/property-types/"] || [];
  const propertyUsages: Row[] = data["/basics/api/property-usages/"] || [];
  const [selected, setSelected] = useState<Row | null>(null);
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
  async function run(url: string, body: Row = {}) {
    try { await post(csrfToken, url, body); setMsg("انجام شد."); reload(); } catch (e) { setMsg(e instanceof Error ? e.message : "خطا"); }
  }
  return (
    <Shell title="پرونده‌های ثبت ملک" subtitle="مرحله از داده واقعی پرونده خوانده می‌شود و ثبت، ارسال و تصمیم مدیر مسیر موازی ندارند." error={error} loading={loading && !Object.keys(data).length} onReload={reload}>
      {msg ? <div role="status" className="mb-4 rounded-xl bg-surface-muted px-4 py-3 text-sm">{msg}</div> : null}
      <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو بر اساس کد پرونده، شخص، تلفن یا مسئول…" />
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-2">
          {rows.map((r) => (
            <Card key={r.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><div className="text-xs text-muted-foreground">{r.code}</div><strong>{r.property_title || r.contact_name}</strong><div className="mt-1 text-sm text-muted-foreground">مسئول: {r.assigned_to_name || "—"} · رنج: {r.scope_name || "—"} · پذیرش: {r.acceptance_status} · وضعیت: {r.status}</div></div>
                <Btn color="light" onClick={() => { setSelected(r); navigate("crm-property-cases", r.id); }}>ادامه پرونده</Btn>
              </div>
            </Card>
          ))}
          {!rows.length ? <Card>پرونده‌ای وجود ندارد.</Card> : null}
        </div>
        <Card>
          {selected ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><div><div className="text-xs text-muted-foreground">{selected.code}</div><h3 className="font-bold">{selected.property_title || selected.contact_name}</h3></div><Btn color="light" onClick={() => navigate("crm-contacts", selected.contact)}>مشاهده شخص</Btn></div>
              <div className="flex flex-wrap gap-2">
                <Btn color="light" onClick={() => run(`/crm/api/property-cases/${selected.id}/accept_lead/`)}>پذیرش مدیر</Btn>
                <Btn color="light" onClick={() => run(`/crm/api/property-cases/${selected.id}/accept_assignment/`)}>پذیرش مسئول</Btn>
                <Btn color="light" onClick={() => run(`/crm/api/property-cases/${selected.id}/submit_review/`)}>ارسال برای بررسی</Btn>
              </div>
              <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const dueAt = String(fd.get("due_at") || ""); if (!dueAt) { setMsg("انتخاب تاریخ و ساعت موعد الزامی است."); return; } run(`/crm/api/property-cases/${selected.id}/assign/`, { assigned_to: Number(fd.get("assigned_to")), due_at: new Date(dueAt).toISOString(), version: selected.version }); }} className="space-y-3 border-t pt-3">
                <Field label="ارجاع به"><select name="assigned_to" className={inputCls}>{members.filter((m) => !m.ended_at).map((m) => <option key={m.id} value={m.user}>{m.user_name} · {m.scope_name}</option>)}</select></Field>
                <JalaliDateTimeInput name="due_at" label="موعد انجام" value="" onChange={() => {}} required />
                <Btn type="submit" color="light">ثبت ارجاع</Btn>
              </form>
              {(() => {
                const prop = selected.resulting_property_detail || {};
                const appraisal = selected.appraisal || {};
                return (
                  <form key={`appraisal-${selected.id}-${selected.version}`} onSubmit={(e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    const reportText = String(fd.get("report_text") || "").trim();
                    const findingsText = String(fd.get("findings") || "").trim();
                    if (!reportText) { setMsg("ثبت گزارش کارشناسی متنی الزامی است."); return; }
                    const numberOrNull = (value: FormDataEntryValue | null) => value === null || value === "" ? null : Number(value);
                    const payload: Row = {
                      title: fd.get("title") || selected.property_title || selected.code,
                      property_type: fd.get("property_type") || "APARTMENT",
                      deal_type: fd.get("deal_type") || "SALE",
                      property_type_ref: numberOrNull(fd.get("property_type_ref")),
                      property_usage: numberOrNull(fd.get("property_usage")),
                      address: fd.get("address"),
                      neighborhood: fd.get("neighborhood") || "",
                      district: numberOrNull(fd.get("district")),
                      area: numberOrNull(fd.get("area")) || 0,
                      rooms: numberOrNull(fd.get("rooms")) ?? 0,
                      floor: numberOrNull(fd.get("floor")),
                      built_year: numberOrNull(fd.get("built_year")),
                      owner_first_name: fd.get("owner_first_name") || "",
                      owner_last_name: fd.get("owner_last_name") || "",
                      owner_phone: fd.get("owner_phone") || "",
                      report_text: reportText,
                      visit_notes: fd.get("visit_notes") || "",
                      is_complete: fd.get("is_complete") === "on",
                      version: selected.version,
                    };
                    if (!payload.is_complete) { setMsg("برای ارسال کارشناسی، تأیید تکمیل را علامت بزنید."); return; }
                    if (findingsText) {
                      try {
                        const findings = JSON.parse(findingsText);
                        if (!findings || typeof findings !== "object" || Array.isArray(findings)) throw new Error();
                        payload.findings = findings;
                      } catch {
                        setMsg("یافته‌های ساخت‌یافته باید یک شیء JSON معتبر باشند.");
                        return;
                      }
                    }
                    run(`/crm/api/property-cases/${selected.id}/save_workspace/`, payload);
                  }} className="space-y-3 border-t pt-3">
                    <h4 className="font-semibold">مشخصات کامل ملک و کارشناسی</h4>
                    <Field label="عنوان ملک"><input name="title" defaultValue={prop.title || selected.property_title || ""} required className={inputCls} /></Field>
                    <Field label="نشانی"><input name="address" defaultValue={prop.address || ""} required className={inputCls} /></Field>
                    <Field label="محله"><input name="neighborhood" defaultValue={prop.neighborhood || ""} className={inputCls} /></Field>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="منطقه"><select name="district" defaultValue={prop.district || ""} required className={inputCls}><option value="">انتخاب کنید</option>{districts.map((d) => <option key={d.id} value={d.id}>{d.display_name || d.displayName}</option>)}</select></Field>
                      <Field label="نوع ملک"><select name="property_type_ref" defaultValue={prop.property_type_ref || ""} className={inputCls}><option value="">انتخاب کنید</option>{propertyTypes.map((t) => <option key={t.id} value={t.id}>{t.displayName || t.display_name || t.name}</option>)}</select></Field>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="کاربری"><select name="property_usage" defaultValue={prop.property_usage || ""} className={inputCls}><option value="">انتخاب کنید</option>{propertyUsages.map((u) => <option key={u.id} value={u.id}>{u.displayName || u.display_name || u.name}</option>)}</select></Field>
                      <Field label="نوع معامله"><select name="deal_type" defaultValue={prop.deal_type || "SALE"} className={inputCls}><option value="SALE">فروش</option><option value="RENT">اجاره</option></select></Field>
                    </div>
                    <Field label="نوع ملک (طبقه‌بندی قدیمی)"><select name="property_type" defaultValue={prop.property_type || "APARTMENT"} className={inputCls}>{[["APARTMENT", "آپارتمان"], ["VILLA", "ویلا"], ["TOWNHOUSE", "خانه ویلایی"], ["STUDIO", "استودیو"], ["PENTHOUSE", "پنت‌هاوس"], ["COMMERCIAL", "تجاری/اداری"], ["OFFICE", "دفتر کار"], ["SHOP", "مغازه"], ["LAND", "زمین"], ["OTHER", "سایر"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="متراژ"><input name="area" type="number" min="1" defaultValue={prop.area || ""} required className={inputCls} /></Field>
                      <Field label="تعداد اتاق"><input name="rooms" type="number" min="0" defaultValue={prop.rooms ?? 0} className={inputCls} /></Field>
                      <Field label="طبقه"><input name="floor" type="number" defaultValue={prop.floor ?? ""} className={inputCls} /></Field>
                      <Field label="سال ساخت"><input name="built_year" type="number" min="0" max="3000" defaultValue={prop.built_year ?? ""} className={inputCls} /></Field>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="نام مالک"><input name="owner_first_name" defaultValue={prop.owner_first_name || ""} className={inputCls} /></Field>
                      <Field label="نام خانوادگی مالک"><input name="owner_last_name" defaultValue={prop.owner_last_name || ""} className={inputCls} /></Field>
                    </div>
                    <Field label="تلفن مالک"><input name="owner_phone" defaultValue={prop.owner_phone || ""} className={inputCls} /></Field>
                    <Field label="گزارش کارشناسی"><textarea name="report_text" required defaultValue={appraisal.report_text || ""} className={inputCls} rows={4} /></Field>
                    <Field label="یادداشت بازدید"><textarea name="visit_notes" defaultValue={appraisal.visit_notes || ""} className={inputCls} rows={3} /></Field>
                    <Field label="یافته‌های ساخت‌یافته (JSON اختیاری)"><textarea name="findings" defaultValue={JSON.stringify(appraisal.findings || {}, null, 2)} className={`${inputCls} font-mono`} rows={4} /></Field>
                    <label className="flex items-center gap-2 text-sm"><input name="is_complete" type="checkbox" required defaultChecked={Boolean(appraisal.is_complete)} />اطلاعات و گزارش کارشناسی کامل و بررسی شده است</label>
                    <Btn type="submit" color="light">ذخیره کارشناسی</Btn>
                  </form>
                );
              })()}
              <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(`/crm/api/property-cases/${selected.id}/review/`, { decision: fd.get("decision"), reason: fd.get("reason") || "", property_title: fd.get("property_title") || selected.property_title || "", version: selected.submitted_review_version }); }} className="space-y-3 border-t pt-3">
                <Field label="عنوان مدیریتی ملک"><input name="property_title" defaultValue={selected.property_title || ""} className={inputCls} /></Field>
                <Field label="تصمیم مدیر"><select name="decision" className={inputCls}><option value="APPROVED">تأیید ملک</option><option value="CHANGES_REQUIRED">برگشت برای اصلاح</option></select></Field>
                <Field label="دلیل برگشت"><input name="reason" className={inputCls} /></Field>
                <Btn type="submit">ثبت تصمیم</Btn>
              </form>
              {selected.resulting_property ? (
                <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run("/crm/api/property-files/save_property_file/", { property: selected.resulting_property, deal_type: Number(fd.get("deal_type")), sale_price: fd.get("sale_price") || null, deposit: fd.get("deposit") || null, monthly_rent: fd.get("monthly_rent") || null, status: fd.get("status") }); }} className="space-y-3 border-t pt-3">
                  <Field label="نوع معامله"><select name="deal_type" className={inputCls}>{dealTypes.map((d) => <option key={d.id} value={d.id}>{d.display_name}</option>)}</select></Field>
                  <div className="grid grid-cols-3 gap-2">
                    <Field label="قیمت فروش"><input name="sale_price" type="number" className={inputCls} /></Field>
                    <Field label="ودیعه"><input name="deposit" type="number" className={inputCls} /></Field>
                    <Field label="اجاره"><input name="monthly_rent" type="number" className={inputCls} /></Field>
                  </div>
                  <Field label="وضعیت عرضه"><select name="status" className={inputCls}><option value="ACTIVE">فعال</option><option value="PAUSED">متوقف</option></select></Field>
                  <Btn type="submit" color="light">ثبت یا ویرایش فایل عرضه</Btn>
                </form>
              ) : null}
              <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const requestedDueAt = String(fd.get("requested_due_at") || ""); if (!requestedDueAt) { setMsg("موعد پیشنهادی تمدید را انتخاب کنید."); return; } run(`/crm/api/property-cases/${selected.id}/request_extension/`, { requested_due_at: requestedDueAt, reason: fd.get("extension_reason") || "" }); }} className="space-y-3 border-t pt-3">
                <JalaliDateTimeInput name="requested_due_at" label="موعد پیشنهادی تمدید" value="" onChange={() => {}} required />
                <Field label="دلیل درخواست"><input name="extension_reason" className={inputCls} /></Field>
                <Btn type="submit" color="light">درخواست تمدید</Btn>
              </form>
              <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(`/crm/api/property-cases/${selected.id}/request_withdrawal/`, { reason: fd.get("withdrawal_reason") || "" }); }} className="space-y-3 border-t pt-3">
                <Field label="دلیل درخواست انصراف"><input name="withdrawal_reason" className={inputCls} /></Field>
                <Btn type="submit" color="light">درخواست انصراف</Btn>
              </form>
              <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(`/crm/api/property-cases/${selected.id}/reopen_appraisal/`, { reason: fd.get("reopen_reason") || "" }); }} className="space-y-3 border-t pt-3">
                <Field label="دلیل کارشناسی مجدد"><input name="reopen_reason" required className={inputCls} /></Field>
                <Btn type="submit" color="light">درخواست کارشناسی مجدد</Btn>
              </form>
              <CaseManagementActions key={selected.id} csrfToken={csrfToken} subject={selected} subjectType="property_case" scopes={scopes} candidates={rows} enabled={canManageCases} onChanged={reload} />
              <CaseActivityPanel csrfToken={csrfToken} subject={selected} subjectType="property_case" />
            </div>
          ) : <div className="text-sm text-muted-foreground">یک پرونده را برای ادامه انتخاب کنید.</div>}
        </Card>
      </div>
    </Shell>
  );
}
