import { toast } from '../../../shared/lib/utils';
import { useState } from "react";
import { Input } from "../../../shared/components/ui/Input";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import { Badge } from "../../../shared/components/ui/Badge";
import { Btn, Card, Field, inputCls } from "./CrmUIKit";
import { useLoad } from "../lib/useCrmLoad";
import { post } from "../lib/crmApi";
import { policySignature, type FinanceContractDetail } from "../lib/financeDomain";
import { policyRules, type BeneficiaryOptions, type RoleRule } from "./CommissionBeneficiaries";
import type { Row } from "../types";

type Policy = FinanceContractDetail['policies'][number] & { deal_type: number };
const policyUrl = "/crm/api/commission-policies/?page_size=100";
const typesUrl = "/crm/api/deal-types/?page_size=100";
const optionsUrl = "/crm/api/commission-policies/options/";
export function CommissionPolicies({ csrfToken, canManage }: { csrfToken: string; canManage: boolean }) {
  const { data, error, loading, reload } = useLoad([policyUrl, typesUrl, optionsUrl], csrfToken);
  const policies = (data[policyUrl] || []) as Policy[];
  const dealTypes = (data[typesUrl] || []) as Row[];
  const options = (data[optionsUrl] || { roles: [], beneficiaries: [] }) as BeneficiaryOptions;
  const [form, setForm] = useState({ name: "", deal_type: "", calculation_method: "PERCENT", value: "", min_amount: "", max_amount: "" });
  const [rules, setRules] = useState<RoleRule[]>([]);
  const [busy, setBusy] = useState("");
  
  const total = rules.reduce((sum, rule) => sum + Number(rule.percent || 0), 0);
  
  async function run(key: string, action: () => Promise<unknown>, success: string) {
    if (busy) return;
    setBusy(key);  
    try { await action(); toast({type: 'success', message: success}); reload(); }
    catch (err) { toast({type: 'error', message: err instanceof Error ? err.message : "عملیات انجام نشد."});  }
    finally { setBusy(""); }
  }
  return <div className="space-y-4">
    <Card><h2 className="font-bold">تنظیمات کلی کمیسیون و سهم نقش‌ها</h2><p className="mt-2 text-sm text-muted-foreground">سیاست برای هر نوع معامله یک‌بار تعریف می‌شود و آخرین نسخه منتشرشده در مطالبات جدید به‌کار می‌رود. سوابق قبلی با تغییر سیاست عوض نمی‌شوند. درصد سهم نقش‌ها از مبلغ کمیسیون محاسبه می‌شود؛ تعداد افراد، سهم نقش را افزایش نمی‌دهد.</p></Card>
    {loading ? <p role="status">در حال دریافت سیاست‌ها…</p> : null}
    {error ? <Card><p role="alert" className="text-destructive">{error}</p><Btn color="light" onClick={reload}>تلاش دوباره</Btn></Card> : null}
    
    {!error && !loading ? <>
      {canManage ? <Card>
        <h3 className="mb-3 font-bold">تعریف سیاست یا نسخه جدید</h3>
        <form noValidate className="space-y-5" onSubmit={(event) => {
          event.preventDefault();
          if (!form.name.trim() || !form.deal_type || !Number.isFinite(Number(form.value)) || Number(form.value) <= 0 || (form.calculation_method === 'PERCENT' && Number(form.value) > 100) || (form.min_amount !== "" && (!Number.isFinite(Number(form.min_amount)) || Number(form.min_amount) <= 0)) || (form.max_amount !== "" && (!Number.isFinite(Number(form.max_amount)) || Number(form.max_amount) <= 0)) || (form.min_amount !== "" && form.max_amount !== "" && Number(form.min_amount) > Number(form.max_amount)) || total > 100 || rules.some((r) => !r.role || !Number.isFinite(Number(r.percent)) || Number(r.percent) <= 0) || new Set(rules.map((r) => r.role)).size !== rules.length) {
             toast({type: 'error', message: "نام، نوع معامله، نرخ، کف و سقف معتبر و سهم نقش‌های غیرتکراری را کامل کنید؛ جمع درصد سهم‌ها حداکثر ۱۰۰ است."}); return;
          }
          const version = Math.max(0, ...policies.filter((p) => p.deal_type === Number(form.deal_type)).map((p) => p.version_number)) + 1;
          run("create", () => post(csrfToken, "/crm/api/commission-policies/", {
            name: form.name.trim(), deal_type: Number(form.deal_type), version_number: version, calculation_method: form.calculation_method,
            parameters: { ...(form.calculation_method === 'PERCENT' ? { percent: form.value } : { flat_amount: form.value }), role_shares: rules, ...(form.min_amount ? { min_amount: form.min_amount } : {}), ...(form.max_amount ? { max_amount: form.max_amount } : {}) },
          }), "پیش‌نویس ساخته شد؛ برای استفاده در مطالبات جدید آن را منتشر کنید.");
        }}>
          <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2 xl:grid-cols-4">
            <Field label="نام سیاست"><input aria-label="نام سیاست" className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="نوع معامله"><UnifiedSelect aria-label="نوع معامله سیاست" className={inputCls} value={form.deal_type} onChange={(e) => setForm({ ...form, deal_type: e.target.value })}><option value="">انتخاب کنید</option>{dealTypes.map((type) => <option key={type.id} value={type.id}>{type.display_name}</option>)}</UnifiedSelect></Field>
            <Field label="روش محاسبه"><UnifiedSelect aria-label="روش محاسبه کمیسیون" className={inputCls} value={form.calculation_method} onChange={(e) => setForm({ ...form, calculation_method: e.target.value })}><option value="PERCENT">درصد مبلغ قرارداد</option><option value="FLAT">مبلغ ثابت</option></UnifiedSelect></Field>
            <Field label={form.calculation_method === 'PERCENT' ? 'درصد کمیسیون از مبلغ قرارداد' : 'مبلغ کمیسیون (تومان)'}>{form.calculation_method === "FLAT" ? <Input isPrice ariaLabel="مبلغ ثابت کمیسیون" className={inputCls} value={form.value} onChange={(value) => setForm({ ...form, value })} /> : <input aria-label="نرخ کمیسیون" type="number" min="0.01" step="0.01" className={inputCls} value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />}</Field>
          </div>
          <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
            <Field label="کف کمیسیون (تومان، اختیاری)"><Input isPrice ariaLabel="کف کمیسیون" className={inputCls} value={form.min_amount} onChange={(value) => setForm({ ...form, min_amount: value })} /></Field>
            <Field label="سقف کمیسیون (تومان، اختیاری)"><Input isPrice ariaLabel="سقف کمیسیون" className={inputCls} value={form.max_amount} onChange={(value) => setForm({ ...form, max_amount: value })} /></Field>
          </div>
          <div className="space-y-3 rounded-xl border p-3 bg-card">
            <h4 className="font-semibold">سهم جمعی نقش‌ها از کمیسیون</h4>
            <p className="text-sm text-muted-foreground">برای مثال سهم ۴۰٪ کارشناسان، سهم کل کارشناسان انتخاب‌شده است. تقسیم داخلی آن‌ها در این سامانه ثبت نمی‌شود.</p>
            {rules.map((rule, index) => <div key={index} className="grid items-end gap-x-4 gap-y-5 sm:grid-cols-[1fr_1fr_auto]">
              <Field label="نقش"><UnifiedSelect aria-label={`نقش سهم ${index + 1}`} className={inputCls} value={rule.role} onChange={(e) => setRules(rules.map((r, i) => i === index ? { ...r, role: e.target.value } : r))}><option value="">انتخاب نقش</option>{options.roles.map((role) => <option key={role.code} value={role.code}>{role.name}</option>)}</UnifiedSelect></Field>
              <Field label="درصد سهم جمعی"><input aria-label={`درصد سهم ${index + 1}`} type="number" min="0.01" max="100" step="0.01" className={inputCls} value={rule.percent} onChange={(e) => setRules(rules.map((r, i) => i === index ? { ...r, percent: e.target.value } : r))} /></Field>
              <Btn color="light" onClick={() => setRules(rules.filter((_, i) => i !== index))}>حذف نقش</Btn>
            </div>)}
            <Btn color="light" onClick={() => setRules([...rules, { role: "", percent: "" }])}>افزودن نقش ذی‌نفع</Btn>
            <p className={`text-sm font-semibold ${total > 100 ? 'text-destructive' : ''}`}>جمع سهم نقش‌ها: {total.toLocaleString('fa-IR')}٪ · خالص سهم مجموعه: {(100 - total).toLocaleString('fa-IR')}٪</p>
          </div>
          <Btn type="submit" disabled={!!busy}>{busy === 'create' ? 'در حال ذخیره…' : 'ذخیره پیش‌نویس سیاست'}</Btn>
        </form>
      </Card> : null}
      <Card><h3 className="mb-3 font-bold">سیاست‌های ثبت‌شده</h3>
        {!policies.length ? <p className="text-sm text-muted-foreground">هنوز سیاستی ثبت نشده است. پیش از ثبت مطالبه، سیاست نوع معامله را تعریف و منتشر کنید.</p> : <ul className="space-y-3">{policies.map((policy) => {
          const current = policy.status === 'PUBLISHED' && !policies.some((p) => p.deal_type === policy.deal_type && p.status === 'PUBLISHED' && p.version_number > policy.version_number);
          return <li key={policy.id} className="rounded-xl border p-3 text-sm bg-card"><div className="flex flex-wrap items-center justify-between gap-3"><span className="font-semibold">{policy.name} · {dealTypes.find((t) => t.id === policy.deal_type)?.display_name} · نسخه {policy.version_number.toLocaleString('fa-IR')} · {policySignature(policy.parameters, policy.calculation_method)}</span><Badge variant={current ? 'success' : 'default'} label={current ? 'پیش‌فرض؛ قابل انتخاب' : policy.status === 'DRAFT' ? 'پیش‌نویس' : policy.status === 'PUBLISHED' ? 'قابل انتخاب' : 'بایگانی'} /></div>
            <p className="mt-2 text-muted-foreground">{policyRules(policy.parameters).map((r) => `${options.roles.find((o) => o.code === r.role)?.name || r.role}: ${Number(r.percent).toLocaleString('fa-IR')}٪`).join(' · ') || 'سهم نقش تعریف نشده'} · خالص مجموعه: {(100 - policyRules(policy.parameters).reduce((sum, r) => sum + Number(r.percent), 0)).toLocaleString('fa-IR')}٪</p>
            {canManage ? <div className="mt-3 flex gap-2">{policy.status === 'DRAFT' ? <Btn color="light" disabled={!!busy} onClick={() => run(`publish-${policy.id}`, () => post(csrfToken, `/crm/api/commission-policies/${policy.id}/publish/`), 'سیاست منتشر شد و برای مطالبات جدید قابل استفاده است.')}>انتشار سیاست</Btn> : null}<Btn color="light" onClick={() => { setForm({ name: policy.name, deal_type: String(policy.deal_type), calculation_method: policy.calculation_method, value: String(policy.parameters.percent ?? policy.parameters.flat_amount ?? ''), min_amount: String(policy.parameters.min_amount ?? ''), max_amount: String(policy.parameters.max_amount ?? '') }); setRules(policyRules(policy.parameters).map((r) => ({ ...r }))); }}>کپی برای نسخه جدید</Btn></div> : null}
          </li>;
        })}</ul>}
      </Card>
    </> : null}
  </div>;
}
