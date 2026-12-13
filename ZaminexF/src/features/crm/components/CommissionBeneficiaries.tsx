import { WorkspaceDialog } from "../../../shared/components/WorkspaceDialog";
import { useErrorState } from "../../../shared/lib/useErrorState";
import { useRef, useState } from "react";
import { ChevronDown, Search, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "../../../app/components/ui/popover";
import { fuzzyFilter } from "../../../shared/lib/fuzzySearch";
import { Btn } from "./CrmUIKit";
import { post } from "../lib/crmApi";
import { moneyOrUnknown, type FinanceClaim } from "../lib/financeDomain";

export type RoleRule = { role: string; percent: string };
export type BeneficiaryOptions = {
  roles: { code: string; name: string }[];
  beneficiaries: { id: number; name: string; roles: string[] }[];
};
export type RoleSelection = Record<string, number[]>;
export function selectionPayload(selection: RoleSelection) {
  return Object.entries(selection).flatMap(([role, users]) => users.map((user) => ({ role, user })));
}
export function policyRules(parameters: Record<string, unknown>): RoleRule[] {
  return Array.isArray(parameters.role_shares) ? parameters.role_shares as RoleRule[] : [];
}

function BeneficiaryMultiSelect({ label, members, values, onChange }: {
  label: string; members: BeneficiaryOptions["beneficiaries"]; values: number[];
  onChange: (values: number[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const selected = members.filter((member) => values.includes(member.id));
  const filtered = fuzzyFilter(members, search, (member) => member.name);
  const summary = selected.map((member) => member.name).join("، ");
  return <div className="space-y-2">
    <Popover open={open} onOpenChange={(next) => { setOpen(next); if (!next) setSearch(""); }}>
      <PopoverTrigger asChild>
        <button ref={triggerRef} type="button" aria-label={`انتخاب ذی‌نفع‌های ${label}`} className="flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-xl border border-input bg-input-background px-3.5 py-2.5 text-start text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className={`min-w-0 truncate ${selected.length ? "text-foreground" : "text-muted-foreground"}`} title={summary || undefined}>{summary || "انتخاب افراد…"}</span>
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent dir="rtl" align="start" collisionPadding={12} className="z-[200] w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-1.5rem)] rounded-xl p-0" onOpenAutoFocus={(event) => { event.preventDefault(); searchRef.current?.focus(); }}>
        <div className="flex items-center gap-2 border-b px-3 py-2">
          <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <input ref={searchRef} type="search" aria-label={`جست‌وجوی ذی‌نفع‌های ${label}`} placeholder="جست‌وجوی نام…" value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) event.preventDefault(); }} className="min-h-10 min-w-0 flex-1 bg-transparent text-sm outline-none" />
          {search ? <button type="button" aria-label="پاک‌کردن جست‌وجوی ذی‌نفع‌ها" onClick={() => { setSearch(""); searchRef.current?.focus(); }} className="flex size-9 shrink-0 items-center justify-center rounded-lg hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><X aria-hidden="true" className="size-4" /></button> : null}
        </div>
        <div className="max-h-64 space-y-1 overflow-y-auto p-2">
          {filtered.map((member) => {
            const checked = values.includes(member.id);
            return <label key={member.id} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm focus-within:ring-2 focus-within:ring-ring ${checked ? "bg-primary/10" : "hover:bg-secondary"}`}>
              <input type="checkbox" className="size-4 shrink-0 cursor-pointer accent-primary" checked={checked} onChange={(event) => onChange(event.target.checked ? [...values, member.id] : values.filter((id) => id !== member.id))} />
              <span className="min-w-0 break-words"><bdi dir="auto">{member.name}</bdi></span>
            </label>;
          })}
          {!filtered.length ? <p role="status" className="p-3 text-sm text-muted-foreground">فردی با این نام یافت نشد.</p> : null}
        </div>
      </PopoverContent>
    </Popover>
    {selected.length ? <ul aria-label={`ذی‌نفع‌های انتخاب‌شده ${label}`} className="flex flex-wrap gap-2">
      {selected.map((member) => <li key={member.id} className="inline-flex max-w-full items-center gap-1 rounded-lg border bg-surface-muted py-1 ps-2 pe-1 text-sm">
        <bdi dir="auto" className="min-w-0 break-words">{member.name}</bdi>
        <button type="button" aria-label={`حذف ${member.name} از ${label}`} onClick={() => { onChange(values.filter((id) => id !== member.id)); triggerRef.current?.focus(); }} className="flex size-7 shrink-0 items-center justify-center rounded-md hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><X aria-hidden="true" className="size-3.5" /></button>
      </li>)}
    </ul> : null}
  </div>;
}

export function CommissionBeneficiaries({ rules, options, selection, onChange, amount }: {
  rules: RoleRule[]; options: BeneficiaryOptions; selection: RoleSelection;
  onChange: (value: RoleSelection) => void; amount?: string;
}) {
  return <div className="space-y-3">
    <p className="text-sm text-muted-foreground">درصد هر نقش، سهم جمعی همه افراد آن نقش است و با تعداد افراد تغییر نمی‌کند. تقسیم داخلی بین افراد در این سامانه ثبت نمی‌شود.</p>
    {rules.map((rule) => {
      const label = options.roles.find((role) => role.code === rule.role)?.name || rule.role;
      const members = options.beneficiaries.filter((member) => member.roles.includes(rule.role));
      const selected = selection[rule.role] || [];
      return <fieldset key={rule.role} dir="rtl" className="form-section min-w-0 rounded-2xl border bg-card p-4">
        <legend className="sr-only">{label}</legend>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b pb-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-semibold">
            <span>{label}</span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-primary/10 px-2 py-1 text-primary"><bdi dir="ltr">{Number(rule.percent).toLocaleString("fa-IR")}٪</bdi><span>از کمیسیون</span></span>
            {amount ? <span className="text-muted-foreground">{moneyOrUnknown(String(Math.floor(Number(amount) * Number(rule.percent) / 100)))}</span> : null}
          </div>
          <span className="text-xs text-muted-foreground">{selected.length.toLocaleString("fa-IR")} نفر انتخاب شده</span>
        </div>
        {members.length ? <BeneficiaryMultiSelect label={label} members={members} values={selected} onChange={(values) => onChange({ ...selection, [rule.role]: values })} /> : <p className="text-sm text-muted-foreground">فرد فعالی با این نقش در حوزه دسترسی شما وجود ندارد.</p>}
      </fieldset>;
    })}
  </div>;
}

export function PendingCommissionBeneficiaries({ claim, options, csrfToken, onSaved }: {
  claim: FinanceClaim; options: BeneficiaryOptions; csrfToken: string; onSaved: () => void;
}) {
  const parameters = (claim.calculation_snapshot.parameters || {}) as Record<string, unknown>;
  const rules = policyRules(parameters);
  const [selection, setSelection] = useState<RoleSelection>(() => Object.fromEntries(claim.shares.filter((share) => share.beneficiary_role).map((share) => [share.beneficiary_role!, (share.beneficiary_members || []).map((member) => member.id)])));
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useErrorState("");
  function cancelEditing() {
    if (busy) return;
    setSelection(Object.fromEntries(claim.shares.filter((share) => share.beneficiary_role).map((share) => [share.beneficiary_role!, (share.beneficiary_members || []).map((member) => member.id)])));
    setError("");
    setEditing(false);
  }
  if (!rules.length) return null;
  return <><section className="mt-3 rounded-xl border p-3 bg-card" aria-label="ذی‌نفع‌های مطالبه">
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h4 className="text-sm font-semibold">ذی‌نفع‌ها</h4><Btn color="light" onClick={() => { setError(""); setEditing(true); }}>ویرایش ذی‌نفع‌ها</Btn></div>
    <dl className="space-y-2 text-sm">
      {rules.map((rule) => {
        const share = claim.shares.find((item) => item.beneficiary_role === rule.role);
        const names = share?.beneficiary_members || [];
        return <div key={rule.role} className="flex flex-wrap gap-x-2 gap-y-1"><dt className="text-muted-foreground">{options.roles.find((role) => role.code === rule.role)?.name || share?.beneficiary_name || rule.role}:</dt><dd>{names.length ? names.map((member, index) => <span key={member.id}>{index ? "، " : ""}<bdi dir="auto">{member.name}</bdi></span>) : "هنوز انتخاب نشده"}</dd></div>;
      })}
    </dl>
  </section>
  {editing ? <WorkspaceDialog title="ویرایش ذی‌نفع‌ها" onClose={cancelEditing} className="max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-card shadow-xl">
  <form noValidate className="mt-3 space-y-5 rounded-xl border p-3 bg-card" onSubmit={async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      await post(csrfToken, `/crm/api/commissions/${claim.id}/set_beneficiaries/`, { beneficiaries: selectionPayload(selection) });
      setEditing(false);
      onSaved();
    } catch (err) { setError(err instanceof Error ? err.message : "ذی‌نفع‌ها ذخیره نشدند."); }
    finally { setBusy(false); }
  }}>
    <div className="flex items-center justify-between gap-3"><h4 className="font-semibold">ویرایش ذی‌نفع‌ها</h4><Btn color="light" disabled={busy} onClick={cancelEditing}>بستن</Btn></div>
    <CommissionBeneficiaries rules={rules} options={options} selection={selection} onChange={setSelection} amount={claim.final_amount} />
    {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
    <div className="flex flex-wrap gap-2"><Btn type="submit" color="light" disabled={busy}>{busy ? "در حال ذخیره…" : "ذخیره ذی‌نفع‌ها"}</Btn><Btn color="light" disabled={busy} onClick={cancelEditing}>انصراف از ویرایش</Btn></div>
    <p className="text-xs text-muted-foreground">افراد را پیش از ثبت دریافت ذخیره کنید. با اولین دریافت، مطالبه تأیید و ذی‌نفع‌ها ثابت می‌شوند.</p>
  </form>
  </WorkspaceDialog> : null}</>;
}
