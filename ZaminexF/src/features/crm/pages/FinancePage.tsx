import { useMemo, useState } from "react";
import { useLoad } from "../lib/useCrmLoad";
import { post } from "../lib/crmApi";
import { Shell, Card, Btn, Field, inputCls, SearchBar } from "../components/CrmUIKit";
import { faNum } from "../lib/crmFormat";
import type { Row } from "../types";

export function Finance({ csrfToken }: { csrfToken: string }) {
  const [search, setSearch] = useState("");
  const query = encodeURIComponent(search.trim());
  const urls = useMemo(() => [`/crm/api/commissions/?search=${query}`, `/crm/api/payments/?search=${query}`, `/crm/api/commission-policies/?search=${query}`, `/crm/api/contracts/?search=${query}`, "/basics/api/deal-types/"], [query]);
  const { data, error, loading, reload } = useLoad(urls, csrfToken);
  const [msg, setMsg] = useState("");
  async function run(url: string, body: Row = {}) { try { await post(csrfToken, url, body); setMsg("انجام شد."); reload(); } catch (e) { setMsg(e instanceof Error ? e.message : "خطا"); } }
  const commissions: Row[] = data[urls[0]] || [];
  const payments: Row[] = data[urls[1]] || [];
  const policies: Row[] = data[urls[2]] || [];
  const contracts: Row[] = data[urls[3]] || [];
  const dealTypes: Row[] = data["/basics/api/deal-types/"] || [];
  return (
    <Shell title="کمیسیون و وجوه" subtitle="سیاست کمیسیون عدد پیش‌فرض ندارد؛ فقط سیاست منتشرشده‌ای که مدیر وارد کند مبنای محاسبه است. همه مبالغ تومان‌اند." error={error} loading={loading && !Object.keys(data).length} onReload={reload}>
      {msg ? <div role="status" className="mb-4 rounded-xl bg-surface-muted px-4 py-3 text-sm">{msg}</div> : null}
      <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو بر اساس شماره قرارداد، بدهکار، کاربر یا وضعیت…" />
      <div className="grid gap-4 xl:grid-cols-3">
        <Card>
          <h3 className="mb-3 font-bold">سیاست کمیسیون</h3>
          <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run("/crm/api/commission-policies/", { name: fd.get("name"), deal_type: Number(fd.get("deal_type")), version_number: Number(fd.get("version_number") || 1), calculation_method: fd.get("calculation_method"), parameters: fd.get("calculation_method") === "PERCENT" ? { percent: fd.get("value") } : { flat_amount: fd.get("value") } }); }} className="space-y-3">
            <Field label="نام"><input name="name" required className={inputCls} /></Field>
            <Field label="نوع معامله"><select name="deal_type" required className={inputCls}>{dealTypes.map((d) => <option key={d.id} value={d.id}>{d.display_name}</option>)}</select></Field>
            <Field label="نسخه"><input name="version_number" type="number" min="1" defaultValue={1} required className={inputCls} /></Field>
            <Field label="روش"><select name="calculation_method" className={inputCls}><option value="PERCENT">درصدی</option><option value="FLAT">مبلغ ثابت</option></select></Field>
            <Field label="درصد یا مبلغ"><input name="value" type="number" min="0.01" step="0.01" required className={inputCls} /></Field>
            <Btn type="submit" color="light">ساخت نسخه سیاست</Btn>
          </form>
          <div className="mt-3 space-y-2">{policies.map((p) => <div key={p.id} className="flex justify-between rounded-xl border p-2 text-sm"><span>{p.name} · نسخه {p.version_number} · {p.status}</span><Btn color="light" onClick={() => run(`/crm/api/commission-policies/${p.id}/publish/`)}>انتشار</Btn></div>)}</div>
        </Card>
        <div className="space-y-3 xl:col-span-2">
          <Card>
            <h3 className="mb-3 font-bold">ساخت مطالبه از قرارداد قطعی</h3>
            <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const sharePercent = String(fd.get("share_percent") || "").trim(); const beneficiaryType = String(fd.get("beneficiary_type") || "USER"); const beneficiaryUser = String(fd.get("beneficiary_user") || "").trim(); if (sharePercent && beneficiaryType === "USER" && !beneficiaryUser) { setMsg("برای سهم کارشناس، شناسه ذی‌نفع را وارد کنید."); return; } const shares = sharePercent ? [{ beneficiary_type: beneficiaryType, share_percent: sharePercent, ...(beneficiaryType === "USER" ? { beneficiary_user: Number(beneficiaryUser) } : {}) }] : []; run("/crm/api/commissions/create_from_contract/", { contract: Number(fd.get("contract")), debtor_contact: Number(fd.get("debtor_contact")), policy_version: fd.get("policy_version") ? Number(fd.get("policy_version")) : undefined, base_amount: fd.get("base_amount") || undefined, final_amount: fd.get("final_amount") || undefined, shares }); }} className="grid gap-3 md:grid-cols-4">
              <Field label="قرارداد"><select name="contract" required className={inputCls}>{contracts.filter((c) => c.status === "FINALIZED").map((c) => <option key={c.id} value={c.id}>{c.contract_number}</option>)}</select></Field>
              <Field label="شناسه بدهکار"><input name="debtor_contact" type="number" min="1" required className={inputCls} /></Field>
              <Field label="سیاست منتشرشده"><select name="policy_version" className={inputCls}><option value="">بدون سیاست</option>{policies.filter((p) => p.status === "PUBLISHED").map((p) => <option key={p.id} value={p.id}>{p.name} · {p.deal_type}</option>)}</select></Field>
              <Field label="مبلغ مبنا"><input name="base_amount" type="number" min="1" className={inputCls} /></Field>
              <Field label="مبلغ نهایی دستی (بدون سیاست)"><input name="final_amount" type="number" min="1" className={inputCls} /></Field>
              <Field label="نوع ذی‌نفع سهم"><select name="beneficiary_type" className={inputCls}><option value="USER">کارشناس</option><option value="COMPANY">مجموعه</option></select></Field>
              <Field label="درصد سهم (اختیاری)"><input name="share_percent" type="number" min="0.01" max="100" step="0.01" className={inputCls} /></Field>
              <Field label="شناسه کاربر ذی‌نفع"><input name="beneficiary_user" type="number" min="1" className={inputCls} /></Field>
              <div><Btn type="submit">ساخت مطالبه</Btn></div>
            </form>
          </Card>
          {commissions.map((c) => (
            <Card key={c.id}>
              <div className="flex flex-wrap justify-between gap-2"><strong>مطالبه {c.id} · قرارداد {c.contract}</strong><span>{c.status}</span></div>
              <div className="mt-2 text-sm text-muted-foreground">نهایی: {faNum(c.final_amount)} تومان · وصول: {faNum(c.received_amount)} · مانده: {faNum(c.remaining_amount)}</div>
              {c.status === "PENDING" ? (
                <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(`/crm/api/commissions/${c.id}/approve/`, { adjustment_amount: fd.get("adjustment_amount") || "0", adjustment_reason: fd.get("adjustment_reason") || "" }); }} className="mt-3 grid gap-2 rounded-xl border p-3 md:grid-cols-3">
                  <Field label="تعدیل مبلغ (اختیاری)"><input name="adjustment_amount" type="number" step="1" defaultValue="0" className={inputCls} /></Field>
                  <Field label="دلیل تعدیل"><input name="adjustment_reason" className={inputCls} /></Field>
                  <div className="flex items-end"><Btn type="submit" color="light">تأیید مطالبه و سهم‌ها</Btn></div>
                </form>
              ) : null}
              {(c.status === "APPROVED" || c.status === "PARTIALLY_PAID") && Number(c.remaining_amount) > 0 ? (
                <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const amount = String(fd.get("amount") || ""); run("/crm/api/payments/", { direction: "IN", contact: c.debtor_contact, amount, paid_at: new Date().toISOString(), allocations: [{ commission: c.id, amount }] }); }} className="mt-3 flex flex-wrap items-end gap-2 rounded-xl border p-3">
                  <Field label="مبلغ وصول"><input name="amount" type="number" min="1" max={Number(c.remaining_amount)} defaultValue={Number(c.remaining_amount)} required className={inputCls} /></Field>
                  <Btn type="submit" color="light">ثبت وصول کامل یا جزئی</Btn>
                </form>
              ) : null}
              <div className="mt-3 space-y-2">
                {(c.shares || []).map((s: Row) => (
                  <div key={s.id} className="rounded-xl border p-3">
                    <div className="mb-2 text-xs text-muted-foreground">سهم {s.id} · {s.beneficiary_type === "COMPANY" ? "مجموعه" : `کاربر ${s.beneficiary_user}`} · مبلغ {faNum(s.amount)} تومان · مانده {faNum(s.remaining_amount)} · {s.status}</div>
                    {(s.status === "APPROVED" || s.status === "PARTIALLY_PAID") && Number(s.remaining_amount) > 0 ? (
                      <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const amount = String(fd.get("amount") || ""); run("/crm/api/payments/", { direction: "OUT", ...(s.beneficiary_type === "USER" ? { user: s.beneficiary_user } : {}), amount, paid_at: new Date().toISOString(), allocations: [{ commission_share: s.id, amount }] }); }} className="flex flex-wrap items-end gap-2">
                        <Field label="مبلغ پرداخت"><input name="amount" type="number" min="1" max={Number(s.remaining_amount)} defaultValue={Number(s.remaining_amount)} required className={inputCls} /></Field>
                        <Btn type="submit" color="light">ثبت پرداخت سهم (کامل/جزئی)</Btn>
                      </form>
                    ) : null}
                  </div>
                ))}
              </div>
            </Card>
          ))}
          <Card><h3 className="mb-3 font-bold">وجوه</h3><div className="space-y-2">{payments.map((p) => <div key={p.id} className="flex flex-wrap justify-between gap-2 rounded-xl border p-2 text-sm"><span>{p.direction} · {faNum(p.amount)} تومان · {p.status}</span>{p.status === "CONFIRMED" && !p.reversal_of ? <Btn color="light" onClick={() => run(`/crm/api/payments/${p.id}/reverse/`)}>برگشت وجه</Btn> : null}</div>)}</div></Card>
        </div>
      </div>
    </Shell>
  );
}
