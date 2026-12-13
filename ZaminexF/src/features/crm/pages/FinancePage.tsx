import { CommissionReceipt } from "../components/CommissionReceipt";
import { WorkspaceDialog } from "../../../shared/components/WorkspaceDialog";
import { toast } from "../../../shared/lib/utils";
import { Input } from "../../../shared/components/ui/Input";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import { useLinkedRecord } from "../../../shared/lib/useLinkedRecord";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Banknote, Percent, Plus, Receipt, Search, Undo2 } from "lucide-react";
import { Badge } from "../../../shared/components/ui/Badge";
import { EmptyState } from "../../../shared/components/ui/EmptyState";
import { Skeleton } from "../../../shared/components/ui/Foundation";
import { JalaliDateInput } from "../../../shared/components/ui/JalaliDateInput";
import { usePermissions } from "../../../shared/lib/permissions";
import { tehranCalendarDate } from "../../../shared/lib/jdate";
import { usePageQuery } from "../../../shared/lib/pageQuery";
import { Btn, Card, Field, Shell, inputCls } from "../components/CrmUIKit";
import { post } from "../lib/crmApi";
import { useLoad } from "../lib/useCrmLoad";
import {
  claimStateLabel,
  moneyOrUnknown,
  numberOrUnknown,
  paymentTone,
  type FinanceClaim,
  type FinanceContractDetail,
  type FinanceContractRow,
  type FinanceOverview,
  type FinancePayment,
  type FinanceShare,
} from "../lib/financeDomain";
import { CommissionPolicies } from "../components/CommissionPolicies";
import { CommissionBeneficiaries, PendingCommissionBeneficiaries, policyRules, selectionPayload, type BeneficiaryOptions, type RoleSelection } from "../components/CommissionBeneficiaries";

const CLAIM_TABS = [
  { key: "claims", label: "مطالبات" },
  { key: "payments", label: "وجوه و تخصیص" },
];

function statusTone(status: string): "success" | "warning" | "danger" | "default" {
  if (status === "PAID" || status === "FINALIZED") return "success";
  if (status === "PARTIALLY_PAID" || status === "APPROVED") return "warning";
  if (status === "REVERSED" || status === "CANCELLED") return "danger";
  return "default";
}

export function Finance({ csrfToken }: { csrfToken: string }) {
  const { query, update } = usePageQuery();
  const { can } = usePermissions();
  const [search, setSearch] = useState(query.get("search") || "");
  const [tab, setTab] = useState(query.get("tab") || "claims");
  
  const [busy, setBusy] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [managedClaimId, setManagedClaimId] = useState<number | null>(null);
  const [receiptClaimId, setReceiptClaimId] = useState<number | null>(null);
  const [cancelTarget, setCancelTarget] = useState<FinanceClaim | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [selectedPolicyId, setSelectedPolicyId] = useState("");
  const [calculationMode, setCalculationMode] = useState("POLICY");
  const [agreement, setAgreement] = useState({ amount: "", reason: "" });
  const [shareAmounts, setShareAmounts] = useState<Record<number, string>>({});
  const [receiptDate, setReceiptDate] = useState(() => tehranCalendarDate(new Date().toISOString()));
  const [receiptMethod, setReceiptMethod] = useState("");
  const [beneficiaries, setBeneficiaries] = useState<RoleSelection>({});
  const globalPolicies = query.get("view") === "policies" || tab === "policies";
  const [claimForm, setClaimForm] = useState({ debtor: "", base: "" });
  const [adjustForm, setAdjustForm] = useState<Record<number, { amount: string; reason: string }>>({});
  const [payForm, setPayForm] = useState<Record<number, string>>({});
  const linkedClaim = useLinkedRecord("/crm/api/commissions/", "commission");
  const linkedPayment = useLinkedRecord("/crm/api/payments/", "payment");
  const selectedId = query.get("contract") || String(linkedClaim.record?.contract || (linkedClaim.record?.result_deal ? -Number(linkedClaim.record.result_deal) : ""));

  useEffect(() => { setCreateOpen(false); setManagedClaimId(null); setReceiptClaimId(null); setCancelTarget(null); setSelectedPolicyId(""); setAgreement({ amount: "", reason: "" }); }, [selectedId]);

  const listUrl = "/crm/api/finance/overview/";
  const urls = useMemo(
    () => globalPolicies ? [] : [listUrl, "/crm/api/commission-policies/options/", ...(selectedId ? [`/crm/api/finance/contracts/${selectedId}/`] : [])],
    [selectedId, globalPolicies],
  );
  const { data, error, loading, reload } = useLoad(urls, csrfToken);
  const overview = (data[listUrl] || { contracts: [], totals: { claimed: "0", received: "0", shares_paid: "0", outstanding: "0" }, claim_count: 0, payment_count: 0 }) as FinanceOverview;
  const rawOptions = data["/crm/api/commission-policies/options/"];
  const options = (rawOptions?.roles ? rawOptions : { roles: [], beneficiaries: [] }) as BeneficiaryOptions;
  const detail = (selectedId ? data[`/crm/api/finance/contracts/${selectedId}/`] : null) as FinanceContractDetail | null;

  const contracts = useMemo(() => {
    const term = search.trim();
    if (!term) return overview.contracts;
    return overview.contracts.filter((row) => `${row.contract_number} ${row.title} ${row.deal_type}`.includes(term));
  }, [overview.contracts, search]);

  useEffect(() => {
    update({ search: search.trim() || null, tab: tab === "claims" ? null : tab }, true);
  }, [search, tab, update]);

  useEffect(() => {
    if (!detail) return;
    setBeneficiaries({});
    setClaimForm({
      debtor: "",
      base: detail.contract.deal_value && detail.contract.deal_value !== "0" ? detail.contract.deal_value : "",
    });
  }, [detail?.contract.id, detail?.claims.length]);

  async function run(key: string, action: () => Promise<unknown>, success: string) {
    if (busy) return;
    setBusy(key);
    
    try {
      await action();
      toast({type: 'success', message: success});
      reload();
    } catch (err) {
       toast({ type: "error", message: err instanceof Error ? err.message : "عملیات ناموفق بود." });
    } finally {
      setBusy("");
    }
  }

  const canManage = detail?.can_manage ?? can("finance.manage");

  const publishedPolicies = detail?.policies.filter((policy) => policy.status === "PUBLISHED").sort((a, b) => b.version_number - a.version_number) || [];
  const activePolicy = publishedPolicies.find((policy) => String(policy.id) === selectedPolicyId) || publishedPolicies[0];
  const rules = activePolicy ? policyRules(activePolicy.parameters) : [];
  const policyPreview = detail?.policy_previews?.find((item) => item.policy_version === activePolicy?.id) || (detail?.policy_preview?.policy_version === activePolicy?.id ? detail?.policy_preview : null);
  const preview = calculationMode === "AGREED" && Number(agreement.amount) > 0 ? {
    amount: agreement.amount,
    company_net_amount: String(Number(agreement.amount) - rules.reduce((total, rule) => total + Math.floor(Number(agreement.amount) * Number(rule.percent) / 100), 0)),
  } : calculationMode === "POLICY" ? policyPreview : null;
  const canCreateClaim = !!detail && canManage && detail.contract.status === "FINALIZED" && detail.debtor_options.some((option) => !detail.claims.some((claim) => claim.debtor_contact === option.contact && claim.status !== "CANCELLED"));
  function openCreateClaim() {
    
    setCreateOpen(true);
  }

  const policyNavigation = <div className="mb-4 flex flex-wrap gap-2" aria-label="بخش‌های کمیسیون">
    <Btn color={globalPolicies ? "light" : "primary"} onClick={() => { setTab("claims"); update({ view: null, tab: null }); }}>مطالبات و وجوه</Btn>
    <Btn color={globalPolicies ? "primary" : "light"} onClick={() => { setTab("claims"); update({ view: "policies", tab: null }); }}>تنظیمات کلی کمیسیون</Btn>
  </div>;

  function renderClaim(claim: FinanceClaim) {
    const debtor = detail?.debtor_options.find((option) => option.contact === claim.debtor_contact);
    return <div key={claim.id} className="rounded-xl border p-4 bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="font-semibold">مطالبه #{numberOrUnknown(String(claim.id))}</h3><p className="mt-1 text-sm text-muted-foreground">{debtor?.label || "طرف قرارداد"}</p></div>
        <Badge variant={statusTone(claim.status)} label={claimStateLabel(claim)} />
      </div>
      <dl className="my-4 grid gap-3 text-sm sm:grid-cols-3">
        <div><dt className="text-muted-foreground">مبلغ مطالبه</dt><dd className="font-semibold">{claim.calculation_snapshot.manual_pending ? "در انتظار ثبت دستی" : moneyOrUnknown(claim.final_amount)}</dd></div>
        <div><dt className="text-muted-foreground">وصول‌شده</dt><dd>{moneyOrUnknown(claim.received_amount)}</dd></div>
        <div><dt className="text-muted-foreground">مانده دریافت</dt><dd>{moneyOrUnknown(claim.remaining_amount)}</dd></div>
      </dl>
      <p className="mb-3 text-xs text-muted-foreground">{claim.calculation_snapshot.calculation_mode === "AGREED" ? "عرفی / توافقی" : "بر اساس سیاست"} · {String(claim.calculation_snapshot.policy_name || "سیاست ثبت‌شده")}</p>
      <div className="flex flex-wrap gap-2"><Btn color="light" onClick={() => setManagedClaimId(claim.id)}>{canManage && claim.status !== "CANCELLED" ? (claim.calculation_snapshot.manual_pending ? "ثبت مبلغ کمیسیون" : "دریافت و پرداخت") : "مشاهده جزئیات"}</Btn>
      {claim.status !== "CANCELLED" && Number(claim.received_amount) > 0 ? <Btn color="light" onClick={() => setReceiptClaimId(claim.id)}>چاپ فاکتور</Btn> : null}
      {canManage && ["PENDING", "APPROVED"].includes(claim.status) && Number(claim.received_amount) === 0 ? <Btn color="danger" onClick={() => {  setCancelReason(""); setCancelTarget(claim); }}>لغو مطالبه</Btn> : null}</div>
    </div>;
  }

  function renderClaimDetails(claim: FinanceClaim) {
    if (claim.calculation_snapshot.manual_pending) return <form className="space-y-4 p-4" onSubmit={(event) => {
      event.preventDefault();
      run(`manual-${claim.id}`, async () => {
        await post(csrfToken, `/crm/api/commissions/${claim.id}/complete_manual/`, {
          debtor_contact: Number(claimForm.debtor), agreed_amount: agreement.amount,
          agreement_reason: agreement.reason,
        });
        setManagedClaimId(null); setAgreement({ amount: "", reason: "" });
      }, "مبلغ کمیسیون ثبت شد.");
    }}>
      <p className="text-sm text-muted-foreground">نتیجه معامله موفق بوده است. مبلغ کمیسیون محاسبه نمی‌شود؛ مبلغ و پرداخت‌کننده را دستی ثبت کنید.</p>
      {canManage ? <>
        <Field label="پرداخت‌کننده"><UnifiedSelect aria-label="پرداخت‌کننده کمیسیون" className={inputCls} value={claimForm.debtor} onChange={(event) => setClaimForm({ ...claimForm, debtor: event.target.value })}><option value="">انتخاب کنید</option>{detail?.debtor_options.map((option) => <option key={option.contact} value={option.contact}>{option.label}</option>)}</UnifiedSelect></Field>
        <Field label="مبلغ کمیسیون (تومان)"><Input isPrice ariaLabel="مبلغ دستی کمیسیون" className={inputCls} value={agreement.amount} onChange={(value) => setAgreement({ ...agreement, amount: value })} /></Field>
        <Field label="توضیح مبلغ"><textarea aria-label="توضیح مبلغ کمیسیون" maxLength={2000} className={inputCls} value={agreement.reason} onChange={(event) => setAgreement({ ...agreement, reason: event.target.value })} /></Field>
        <Btn type="submit" disabled={!!busy || !claimForm.debtor || !Number(agreement.amount) || !agreement.reason.trim()}>{busy ? "در حال ثبت…" : "ثبت مبلغ کمیسیون"}</Btn>
      </> : <p>در انتظار ثبت مبلغ توسط مسئول مالی.</p>}
    </form>;

    const adjust = adjustForm[claim.id] || { amount: "0", reason: "" };
    const receiptValue = payForm[claim.id] ?? (claim.status === "PENDING" ? String(Math.max(0, Number(claim.remaining_amount) + Number(adjust.amount === "-" ? "0" : adjust.amount || "0"))) : claim.remaining_amount);
    return (
      <div key={claim.id} className="rounded-2xl border bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 font-semibold">
              مطالبه #{numberOrUnknown(String(claim.id))}
              <Badge variant={statusTone(claim.status)} label={claimStateLabel(claim)} />
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              بدهکار: طرف قرارداد #{numberOrUnknown(String(claim.debtor_contact ?? ""))} · سیاست: {claim.policy_version ? `نسخه #${numberOrUnknown(String(claim.policy_version))}` : "دستی"}
            </div>
          </div>
          <div className="text-sm">
            <span className="text-muted-foreground">مبلغ نهایی: </span>
            <strong>{moneyOrUnknown(claim.final_amount)}</strong>
          </div>
        </div>
        {claim.status === "CANCELLED" ? <p className="mt-3 rounded-xl border p-3 text-sm bg-card">مطالبه لغو شده و در جمع بدهی‌ها محاسبه نمی‌شود. دلیل: {String((claim.calculation_snapshot.cancellation as { reason?: string } | undefined)?.reason || "ثبت نشده")}</p> : null}
        {claim.calculation_snapshot.calculation_mode === "AGREED" ? <p className="mt-2 text-sm">عرفی / توافقی: {String(claim.calculation_snapshot.agreement_reason || "")}</p> : null}
        <div className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
          <div className="rounded-xl bg-surface-muted px-3 py-2">
            <div className="text-xs text-muted-foreground">محاسبه‌شده</div>
            <div className="font-semibold">{moneyOrUnknown(claim.calculated_amount)}</div>
          </div>
          <div className="rounded-xl bg-surface-muted px-3 py-2">
            <div className="text-xs text-muted-foreground">وصول‌شده</div>
            <div className="font-semibold text-emerald-700 dark:text-emerald-300">{moneyOrUnknown(claim.received_amount)}</div>
          </div>
          <div className="rounded-xl bg-surface-muted px-3 py-2">
            <div className="text-xs text-muted-foreground">مانده</div>
            <div className="font-semibold">{moneyOrUnknown(claim.remaining_amount)}</div>
          </div>
        </div>
        <div className="mt-3 rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <span className="inline-flex flex-wrap items-center gap-1"><span>جمع سهم ذی‌نفع‌ها:</span><bdi dir="rtl" className="whitespace-nowrap">{moneyOrUnknown(claim.shares_total)}</bdi></span>
            <strong className="inline-flex flex-wrap items-center gap-1"><span>خالص سهم مجموعه:</span><bdi dir="rtl" className="whitespace-nowrap">{moneyOrUnknown(claim.company_net_amount ?? String(Number(claim.final_amount) - Number(claim.shares_total)))}</bdi></strong>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">سهم خالص مجموعه، مبلغ کمیسیون پس از کسر سهم ذی‌نفع‌هاست. مبلغ دریافت‌شده را در بخش «وصول‌شده» ببینید.</p>
        </div>
        {claim.status === "PENDING" && canManage ? <PendingCommissionBeneficiaries key={`${claim.id}-${JSON.stringify(claim.calculation_snapshot.role_beneficiaries)}`} claim={claim} options={options} csrfToken={csrfToken} onSaved={reload} /> : null}
        {claim.status === "PENDING" && canManage ? (
          <details className="mt-3 rounded-xl border p-3 bg-card">
          <summary className="cursor-pointer text-sm">تغییر مبلغ قبل از دریافت (اختیاری)</summary>
          <div className="mt-3 grid gap-x-4 gap-y-5 sm:grid-cols-2">
            <Field label="نوع تعدیل"><UnifiedSelect aria-label={`نوع تعدیل مطالبه ${claim.id}`} className={inputCls} value={adjust.amount.startsWith("-") ? "decrease" : "increase"} onChange={(event) => setAdjustForm({ ...adjustForm, [claim.id]: { ...adjust, amount: `${event.target.value === "decrease" ? "-" : ""}${adjust.amount.replace(/^-/, "") || "0"}` } })}><option value="increase">افزایش مبلغ</option><option value="decrease">کاهش مبلغ (تخفیف)</option></UnifiedSelect></Field>
            <Field label="تعدیل مبلغ (تومان، اختیاری)">
              <Input isPrice ariaLabel={`مبلغ تعدیل مطالبه ${claim.id}`} className={inputCls} value={adjust.amount.replace(/^-/, "")} onChange={(value) => setAdjustForm({ ...adjustForm, [claim.id]: { ...adjust, amount: `${adjust.amount.startsWith("-") ? "-" : ""}${value}` } })} />
            </Field>
            <Field label="دلیل تعدیل">
              <input className={inputCls} value={adjust.reason} onChange={(event) => setAdjustForm({ ...adjustForm, [claim.id]: { ...adjust, reason: event.target.value } })} />
            </Field>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">تغییر مبلغ همراه اولین دریافت ذخیره می‌شود.</p>
          </details>
        ) : null}
        {canManage && ["PENDING", "APPROVED", "PARTIALLY_PAID"].includes(claim.status) && Number(claim.remaining_amount) > 0 ? (
          <div className="mt-3 rounded-xl border p-3 bg-card">
            <div className="mb-3 text-sm font-medium">ثبت دریافت و تخصیص جزئی</div>
            {/* Two columns instead of four: the Jalali field carries its own `min-w-[13rem]` and
                used to spill out of a quarter-width track and over its neighbours. Every control
                shares one label/control rhythm, and the submit sits on the same baseline. */}
            <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
              <Field label="مبلغ دریافت">
                <Input isPrice ariaLabel="مبلغ دریافت" className={inputCls} value={receiptValue} onChange={(value) => setPayForm({ ...payForm, [claim.id]: value })} />
              </Field>
              <Field label="روش">
                <input className={inputCls} value={receiptMethod} onChange={(event) => setReceiptMethod(event.target.value)} placeholder="کارت‌به‌کارت، نقد…" />
              </Field>
              <Field label="تاریخ دریافت (شمسی)">
                <JalaliDateInput value={receiptDate} onChange={setReceiptDate} />
              </Field>
              <div className="flex items-end">
                <Btn
                  disabled={busy === `pay-${claim.id}`}
                  onClick={() => run(`pay-${claim.id}`, () => post(csrfToken, "/crm/api/payments/", {
                    direction: "IN",
                    contact: claim.debtor_contact,
                    amount: receiptValue,
                    paid_at: receiptDate ? `${receiptDate}T12:00:00+03:30` : new Date().toISOString(),
                    method: receiptMethod,
                    ...(claim.status === "PENDING" ? { commission_adjustment_amount: adjust.amount === "-" ? "0" : adjust.amount || "0", commission_adjustment_reason: adjust.reason } : {}),
                    allocations: [{ commission: claim.id, amount: receiptValue }],
                  }), "دریافت ثبت و به مطالبه تخصیص یافت.")}
                >
                  {busy === `pay-${claim.id}` ? "در حال ثبت…" : "ثبت دریافت"}
                </Btn>
              </div>
            </div>
          </div>
        ) : null}
        <div className="mt-3 space-y-2">
          <h3 className="text-sm font-semibold">پرداخت سهم‌ها از محل کمیسیون وصول‌شده</h3>
          {claim.shares.length === 0 ? (
            <p className="text-xs text-muted-foreground">برای این مطالبه سهمی ثبت نشده است.</p>
          ) : claim.shares.map((share: FinanceShare) => (
            <div key={share.id} className="rounded-xl border p-3 bg-card">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <div><span className="font-medium">سهم {share.beneficiary_name}{share.share_percent ? ` · ${share.share_percent}٪` : ""}{share.beneficiary_type === "ROLE" ? " جمعی" : ""}</span>
                  {share.beneficiary_type === "ROLE" ? <p className="mt-1 text-xs text-muted-foreground">ذی‌نفع‌ها: {share.beneficiary_members?.map((member) => member.name).join("، ") || "هنوز انتخاب نشده‌اند"} · بدون تقسیم داخلی</p> : null}
                </div>
                <span className="flex items-center gap-2">
                  <Badge variant={statusTone(share.status)} label={share.status_label} />
                  <span className="text-muted-foreground">مانده کل سهم {moneyOrUnknown(share.remaining_amount)}</span>
                </span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">قابل پرداخت از محل وصول: {moneyOrUnknown(share.payable_amount ?? "0")}</p>
              {canManage && claim.status !== "CANCELLED" && Number(claim.received_amount) <= 0 && Number(share.remaining_amount) > 0 ? <p className="mt-1 text-xs text-muted-foreground">ابتدا دریافت کمیسیون را ثبت کنید؛ سپس پرداخت سهم فعال می‌شود.</p> : null}
              {canManage && claim.status !== "CANCELLED" && Number(share.payable_amount ?? "0") > 0 && (share.beneficiary_type === "USER" || share.beneficiary_type === "ROLE") && share.status !== "PENDING" && Number(share.remaining_amount) > 0 ? (
                <form
                  className="mt-2 space-y-1"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const amount = shareAmounts[share.id] ?? share.payable_amount ?? "0";
                    run(`share-${share.id}`, () => post(csrfToken, "/crm/api/payments/", {
                      direction: "OUT",
                      user: share.beneficiary_user,
                      amount,
                      paid_at: new Date().toISOString(),
                      allocations: [{ commission_share: share.id, amount }],
                    }), "پرداخت سهم ثبت شد.");
                  }}
                >
                  <div className="text-sm text-muted-foreground">پرداخت به سهم</div>
                  <div className="flex items-start gap-2">
                    <div className="w-60 min-w-0">
                      <Input isPrice ariaLabel={`مبلغ پرداخت سهم ${share.id}`} className={`${inputCls} min-h-11`} value={shareAmounts[share.id] ?? share.payable_amount ?? "0"} onChange={(value) => setShareAmounts({ ...shareAmounts, [share.id]: value })} />
                    </div>
                    <div className="shrink-0"><Btn type="submit" color="light" size="comfortable" disabled={busy === `share-${share.id}` || Number(shareAmounts[share.id] ?? share.payable_amount ?? "0") <= 0 || Number(shareAmounts[share.id] ?? share.payable_amount ?? "0") > Number(share.payable_amount ?? "0")}>ثبت پرداخت</Btn></div>
                  </div>
                </form>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    );
  }

  function renderPayment(payment: FinancePayment) {
    const tone = paymentTone(payment);
    return (
      <div key={payment.id} className="rounded-xl border p-3 text-sm bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2 font-medium">
            {payment.direction === "IN" ? <Banknote size="1rem" /> : <ArrowLeftRight size="1rem" />}
            {payment.direction === "IN" ? "دریافت" : "پرداخت"} {moneyOrUnknown(payment.amount)}
            {payment.reversal_of ? <Badge variant="muted" label={`سند برگشت #${numberOrUnknown(String(payment.reversal_of))}`} /> : null}
          </span>
          <span className="flex items-center gap-2">
            <Badge variant={tone === "negative" ? "danger" : tone === "positive" ? "success" : "default"} label={payment.status_label} />
            {canManage && payment.status === "CONFIRMED" && !payment.reversal_of ? (
              <Btn color="light" disabled={busy === `reverse-${payment.id}`} onClick={() => run(`reverse-${payment.id}`, () => post(csrfToken, `/crm/api/payments/${payment.id}/reverse/`), "سند برگشت ثبت شد.")}>
                <Undo2 size="1rem" /> برگشت
              </Btn>
            ) : null}
          </span>
        </div>
        <div className="mt-1 text-xs text-muted-foreground">
          {payment.paid_at ? new Date(payment.paid_at).toLocaleString("fa-IR") : "زمان نامشخص"} · {payment.method || "روش نامشخص"} · مرجع {payment.reference_number || "—"}
        </div>
        <div className="mt-1 text-xs text-muted-foreground">
          تخصیص‌ها: {payment.allocations.map((allocation) => `${allocation.commission ? `مطالبه #${numberOrUnknown(String(allocation.commission))}` : `سهم #${numberOrUnknown(String(allocation.commission_share ?? ""))}`} ← ${moneyOrUnknown(allocation.amount)}`).join(" · ") || "بدون تخصیص"}
        </div>
      </div>
    );
  }

  if (globalPolicies) return <Shell title="کمیسیون و وجوه">{policyNavigation}<CommissionPolicies csrfToken={csrfToken} canManage={can("finance.policy")} /></Shell>;
  if (error) return <Shell title="کمیسیون و وجوه" error={error} onReload={reload}>{policyNavigation}<p className="text-sm text-muted-foreground">اطلاعات مالی دریافت نشد؛ ارقام و وضعیت قراردادها تا دریافت موفق نمایش داده نمی‌شوند.</p></Shell>;

  return (
    <Shell
      title="کمیسیون و وجوه"
      subtitle="مطالبه را بسازید، دریافت کمیسیون را ثبت کنید و سپس سهم‌ها را به نسبت مبلغ وصول‌شده پرداخت کنید."
      error={error}
      loading={false}
      onReload={reload}
    >
      {policyNavigation}
      {linkedClaim.loading || linkedPayment.loading ? <p role="status">در حال دریافت مورد مرتبط با اعلان…</p> : null}
      {linkedClaim.error || linkedPayment.error ? <p role="alert" className="text-destructive">{linkedClaim.error || linkedPayment.error}</p> : null}
      {linkedClaim.record ? <Card className="mb-4 border-primary"><h2 className="font-bold">مطالبهٔ مرتبط با اعلان · {linkedClaim.id}</h2><p>{moneyOrUnknown(linkedClaim.record.final_amount)} · {({ PENDING: "در انتظار تأیید", APPROVED: "تأییدشده", PARTIALLY_PAID: "وصول جزئی", PAID: "تسویه‌شده", CANCELLED: "لغوشده" }[linkedClaim.record.status] || "نامشخص")}</p></Card> : null}
      {linkedPayment.record ? <Card className="mb-4 border-primary">
        <h2 className="font-bold">وجه مرتبط با اعلان · {linkedPayment.id}</h2>
        <p>{linkedPayment.record.direction === "IN" ? "دریافت" : "پرداخت"} · {moneyOrUnknown(linkedPayment.record.amount)}</p>
        <p className="text-sm">روش: {linkedPayment.record.method || "—"} · شماره پیگیری: {linkedPayment.record.reference_number || "—"}</p>
        <p className="text-sm">{linkedPayment.record.status === "REVERSED" ? "برگشت‌خورده" : "ثبت‌شده"}</p>
      </Card> : null}
      {loading && !overview.contracts.length ? <Skeleton label="در حال دریافت اطلاعات مالی" /> : null}
      
      {data[listUrl] ? <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card><div className="text-xs text-muted-foreground">جمع مطالبات</div><div className="mt-1 text-xl font-bold">{moneyOrUnknown(overview.totals.claimed)}</div></Card>
        <Card><div className="text-xs text-muted-foreground">وصول</div><div className="mt-1 text-xl font-bold text-emerald-700 dark:text-emerald-300">{moneyOrUnknown(overview.totals.received)}</div></Card>
        <Card><div className="text-xs text-muted-foreground">مانده وصول‌نشده</div><div className="mt-1 text-xl font-bold">{moneyOrUnknown(overview.totals.outstanding)}</div></Card>
        <Card><div className="text-xs text-muted-foreground">سهم پرداختی</div><div className="mt-1 text-xl font-bold">{moneyOrUnknown(overview.totals.shares_paid ?? "0")}</div></Card>
      </div> : null}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="finance-search">جست‌وجو در قراردادها</label>
        <div className="relative w-full max-w-md">
          <Search size="1rem" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input id="finance-search" type="search" className={`${inputCls} pr-9`} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="شماره قرارداد، عنوان فایل یا نوع معامله…" />
        </div>
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,22rem)_1fr]">
        <Card className="h-fit">
          <h2 className="mb-3 text-sm font-bold">قراردادهای قطعی ({contracts.length.toLocaleString("fa-IR")})</h2>
          {loading && !data[listUrl] ? <Skeleton label="در حال دریافت قراردادها" /> : contracts.length === 0 ? (
            <EmptyState icon={<Receipt size="1.375rem" />} title="قراردادی یافت نشد" description={search ? "عبارت جست‌وجو را تغییر دهید." : "با قطعی‌شدن قرارداد، مطالبه از همین صفحه ساخته می‌شود."} />
          ) : (
            <ul className="space-y-2">
              {contracts.map((row: FinanceContractRow) => (
                <li key={row.id}>
                  <button
                    type="button"
                    onClick={() => update({ contract: String(row.id), tab: null })}
                    aria-current={String(row.id) === selectedId}
                    className={`w-full rounded-xl border p-3 text-right text-sm transition-colors hover:bg-secondary ${String(row.id) === selectedId ? "border-emerald-600 bg-secondary" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{row.contract_number}</span>
                      <Badge variant={row.remaining === "0" ? "success" : row.received === "0" ? "warning" : "default"} label={row.claims_count === 0 ? "بدون مطالبه" : row.remaining === "0" ? "تسویه" : "در جریان"} />
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">{row.deal_type} · {row.title}</div>
                    <div className="mt-2 grid grid-cols-3 gap-1 text-xs">
                      <span>مطالبه: {moneyOrUnknown(row.claimed)}</span>
                      <span>وصول: {moneyOrUnknown(row.received)}</span>
                      <span>مانده: {moneyOrUnknown(row.remaining)}</span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <div className="space-y-4">
          {!selectedId ? (
            <Card><EmptyState icon={<Percent size="1.375rem" />} title="قراردادی انتخاب نشده" description="برای دیدن مطالبات، سهم‌ها و وجوه، یکی از قراردادهای فهرست را انتخاب کنید." /></Card>
          ) : !detail ? (
            <Card><Skeleton label="در حال دریافت جزئیات قرارداد" /></Card>
          ) : (
            <>
              <Card>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold">{detail.contract.contract_number}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">{detail.contract.deal_type} · {detail.contract.title}</p>
                  </div>
                  <div className="text-left text-sm">
                    <div className="text-xs text-muted-foreground">ارزش معامله</div>
                    <div className="font-bold">{moneyOrUnknown(detail.contract.deal_value)}</div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  <Badge variant="default" label={`مطالبه: ${moneyOrUnknown(detail.totals.claimed)}`} />
                  <Badge variant="success" label={`وصول: ${moneyOrUnknown(detail.totals.received)}`} />
                  {detail.contract.status !== "FINALIZED" ? <Badge variant="warning" label="قرارداد قطعی نشده" /> : null}
                </div>
              </Card>
              {receiptClaimId !== null ? <CommissionReceipt claimId={receiptClaimId} csrfToken={csrfToken} onClose={() => setReceiptClaimId(null)} /> : null}
              {cancelTarget ? <WorkspaceDialog title="لغو مطالبه کمیسیون" onClose={() => { if (!busy) setCancelTarget(null); }}>
                <Card><h2 className="mb-3 text-lg font-bold">لغو مطالبه کمیسیون</h2><p className="mb-3 text-sm">مطالبه #{numberOrUnknown(String(cancelTarget.id))} لغو می‌شود و در سابقه باقی می‌ماند. دریافت و پرداختی برای آن ثبت نخواهد شد.</p>
                  
                  <form className="space-y-5" onSubmit={(event) => { event.preventDefault(); run(`cancel-${cancelTarget.id}`, async () => { await post(csrfToken, `/crm/api/commissions/${cancelTarget.id}/cancel/`, { reason: cancelReason }); setCancelTarget(null); }, "مطالبه لغو شد."); }}>
                    <Field label="دلیل لغو"><textarea required maxLength={2000} className={inputCls} value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} /></Field>
                    <div className="flex gap-2"><Btn color="danger" type="submit" disabled={!!busy || !cancelReason.trim()}>تأیید لغو مطالبه</Btn><Btn color="light" disabled={!!busy} onClick={() => setCancelTarget(null)}>انصراف</Btn></div>
                  </form>
                </Card>
              </WorkspaceDialog> : null}
              {managedClaimId !== null && detail.claims.some((claim) => claim.id === managedClaimId) ? (
                <WorkspaceDialog title="دریافت و پرداخت کمیسیون" onClose={() => { if (!busy) setManagedClaimId(null); }} className="max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-card">
                  <div className="flex items-center justify-between gap-3 border-b p-4"><h2 className="font-bold">دریافت و پرداخت کمیسیون</h2><Btn color="light" disabled={!!busy} onClick={() => setManagedClaimId(null)}>بستن</Btn></div>
                  
                  {renderClaimDetails(detail.claims.find((claim) => claim.id === managedClaimId)!)}
                </WorkspaceDialog>
              ) : null}
              {createOpen && canCreateClaim ? (
                <WorkspaceDialog title="ساخت مطالبه کمیسیون" onClose={() => { if (!busy) setCreateOpen(false); }} className="max-w-3xl rounded-2xl bg-card">
                  <Card>
                    <div className="sticky top-0 z-10 mb-4 flex items-start justify-between gap-3 bg-card pb-3">
                      <div><h2 className="text-lg font-bold">ساخت مطالبه کمیسیون</h2><p className="mt-1 text-sm text-muted-foreground">قرارداد {detail.contract.contract_number} · بدهکار و ذی‌نفع‌ها را انتخاب کنید.</p></div>
                      <Btn color="light" disabled={!!busy} onClick={() => setCreateOpen(false)}>بستن</Btn>
                    </div>
                    
                  {!activePolicy ? <div className="space-y-3"><p className="text-sm text-muted-foreground">برای این نوع معامله سیاست منتشرشده وجود ندارد. ابتدا تنظیمات کلی کمیسیون را تکمیل کنید.</p><Btn color="light" onClick={() => { setCreateOpen(false); update({ view: "policies" }); }}>تنظیمات کلی کمیسیون</Btn></div> : <form noValidate className="space-y-5" onSubmit={(event) => {
                    event.preventDefault();
                    if (!claimForm.debtor || rules.some((rule) => !(beneficiaries[rule.role] || []).length)) {  toast({ type: "error", message: "طرف بدهکار و افراد ذی‌نفع هر نقش را انتخاب کنید." }); return; }
                    if (calculationMode === "AGREED" && (!Number(agreement.amount) || !agreement.reason.trim())) { toast({type: 'error', message: "مبلغ و شرح توافق را وارد کنید."}); return; }
                    run("create-claim", async () => { await post(csrfToken, "/crm/api/commissions/create_from_contract/", {
                      contract: detail.contract.id, debtor_contact: Number(claimForm.debtor), policy_version: activePolicy.id,
                      base_amount: claimForm.base || undefined, beneficiaries: selectionPayload(beneficiaries),
                      calculation_mode: calculationMode,
                      ...(calculationMode === "AGREED" ? { agreed_amount: agreement.amount, agreement_reason: agreement.reason } : {}),
                    }); setCreateOpen(false); setBeneficiaries({}); setClaimForm({ ...claimForm, debtor: "" }); }, "مطالبه و سهم‌های جمعی ثبت شدند.");
                  }}>
                    <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                      <Field label="روش ثبت مطالبه"><UnifiedSelect aria-label="روش ثبت مطالبه" className={inputCls} value={calculationMode} onChange={(event) => setCalculationMode(event.target.value)}><option value="POLICY">محاسبه با سیاست</option><option value="AGREED">مبلغ عرفی / توافقی</option></UnifiedSelect></Field>
                      <Field label="سیاست کمیسیون"><UnifiedSelect aria-label="سیاست کمیسیون" className={inputCls} value={String(activePolicy.id)} onChange={(event) => { setSelectedPolicyId(event.target.value); setBeneficiaries({});  }}>{publishedPolicies.map((policy) => <option key={policy.id} value={policy.id}>{policy.name} · نسخه {policy.version_number.toLocaleString("fa-IR")}</option>)}</UnifiedSelect></Field>
                    </div>
                    {calculationMode === "AGREED" ? <div className="space-y-3 rounded-xl border p-3 bg-card"><Field label="مبلغ توافقی کمیسیون (تومان)"><Input isPrice ariaLabel="مبلغ توافقی کمیسیون" className={inputCls} value={agreement.amount} onChange={(value) => setAgreement({ ...agreement, amount: value })} /></Field><Field label="شرح توافق"><textarea maxLength={2000} className={inputCls} value={agreement.reason} onChange={(event) => setAgreement({ ...agreement, reason: event.target.value })} /></Field><p className="text-xs text-muted-foreground">فقط مبلغ کل دستی است؛ درصد نقش‌ها از سیاست انتخابی می‌آید. کف و سقف مبلغ آن سیاست روی مبلغ توافقی اعمال نمی‌شود.</p></div> : <p className="rounded-xl bg-surface-muted p-3 text-sm">{activePolicy.calculation_method === "PERCENT" ? `نرخ کمیسیون: ${Number(activePolicy.parameters.percent || 0).toLocaleString("fa-IR")}٪` : `مبلغ ثابت: ${moneyOrUnknown(String(activePolicy.parameters.flat_amount || "0"))}`} · کف: {activePolicy.parameters.min_amount ? moneyOrUnknown(String(activePolicy.parameters.min_amount)) : "ندارد"} · سقف: {activePolicy.parameters.max_amount ? moneyOrUnknown(String(activePolicy.parameters.max_amount)) : "ندارد"}</p>}
                    <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                      <Field label="طرف قرارداد (بدهکار)"><UnifiedSelect aria-label="طرف قرارداد بدهکار" className={inputCls} value={claimForm.debtor} onChange={(event) => setClaimForm({ ...claimForm, debtor: event.target.value })}><option value="">انتخاب کنید</option>{detail.debtor_options.filter((option) => !detail.claims.some((claim) => claim.debtor_contact === option.contact && claim.status !== "CANCELLED")).map((option) => <option key={option.contact} value={option.contact}>{option.label}</option>)}</UnifiedSelect></Field>
                      <Field label="مبلغ مبنای قرارداد (تومان)"><Input isPrice ariaLabel="مبلغ مبنای کمیسیون" className={inputCls} value={claimForm.base} readOnly={!!detail.contract.deal_value && detail.contract.deal_value !== '0'} onChange={(value) => setClaimForm({ ...claimForm, base: value })} /></Field>
                    </div>
                    <CommissionBeneficiaries rules={rules} options={options} selection={beneficiaries} onChange={setBeneficiaries} />
                    {preview ? <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm"><p>مبلغ کمیسیون: {moneyOrUnknown(preview.amount)}</p><p className="mt-2 font-semibold">خالص سهم مجموعه: {moneyOrUnknown(preview.company_net_amount)}</p></div> : <p className="text-sm text-muted-foreground">محاسبه نهایی مبلغ و خالص سهم مجموعه پس از ثبت توسط سرور انجام می‌شود.</p>}
                    <div className="sticky bottom-0 z-10 flex flex-wrap gap-2 border-t bg-card py-3"><Btn type="submit" disabled={!!busy}>{busy === "create-claim" ? "در حال ساخت…" : "ساخت مطالبه"}</Btn><Btn color="light" disabled={!!busy} onClick={() => setCreateOpen(false)}>انصراف</Btn></div>
                  </form>}
                  </Card>
                </WorkspaceDialog>
              ) : null}
              <Card>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-bold">مطالبات و وجوه قرارداد</h3>
                  {canCreateClaim && detail.claims.length > 0 ? <Btn onClick={openCreateClaim}><Plus size="1rem" /> ساخت مطالبه کمیسیون</Btn> : null}
                </div>
                <div role="tablist" aria-label="نماهای مالی قرارداد" className="mb-3 flex flex-wrap gap-2">
                  {CLAIM_TABS.map((item) => (
                    <button
                      key={item.key}
                      role="tab"
                      type="button"
                      aria-selected={tab === item.key}
                      onClick={() => setTab(item.key)}
                      className={`rounded-xl px-3 py-1.5 text-sm ${tab === item.key ? "bg-primary text-primary-foreground" : "border bg-card hover:bg-secondary"}`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                {tab === "claims" ? (
                  <div className="space-y-3">
                    {detail.claims.length === 0 ? <EmptyState icon={<Receipt size="1.375rem" />} title="مطالبه‌ای ثبت نشده" description="برای شروع، مطالبه کمیسیون این قرارداد را بسازید." action={canCreateClaim ? <Btn onClick={openCreateClaim}><Plus size="1rem" /> ساخت مطالبه کمیسیون</Btn> : undefined} /> : detail.claims.map(renderClaim)}
                  </div>
                ) : null}
                {tab === "payments" ? (
                  <div className="space-y-2">
                    {detail.payments.length === 0 ? <EmptyState icon={<Banknote size="1.375rem" />} title="وجهی ثبت نشده" description="دریافت جزئی یا کامل از تب مطالبات ثبت می‌شود و همین‌جا با تخصیص‌ها دیده می‌شود." /> : detail.payments.map(renderPayment)}
                  </div>
                ) : null}

              </Card>
            </>
          )}

        </div>
      </div>
    </Shell>
  );
}
