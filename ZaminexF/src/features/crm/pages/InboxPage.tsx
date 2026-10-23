import { useMemo, useState } from "react";
import { useLoad } from "../lib/useCrmLoad";
import { post } from "../lib/crmApi";
import { Shell, Card, Btn, Field, inputCls, SearchBar } from "../components/CrmUIKit";
import type { Row, CrmNavigate } from "../types";

export function Inbox({ csrfToken, navigate }: { csrfToken: string; navigate: CrmNavigate }) {
  const [search, setSearch] = useState("");
  const query = encodeURIComponent(search.trim());
  const urls = useMemo(() => [`/crm/api/property-cases/inbox/?search=${query}`, `/crm/api/inquiries/inbox/?search=${query}`], [query]);
  const { data, error, loading, reload } = useLoad(urls, csrfToken);
  const [msg, setMsg] = useState("");
  const [decisionReasons, setDecisionReasons] = useState<Record<string, string>>({});
  async function act(url: string, body: Row = {}) {
    try { await post(csrfToken, url, body); setMsg("انجام شد."); reload(); } catch (e) { setMsg(e instanceof Error ? e.message : "خطا"); }
  }
  const groups: [string, Row[], string][] = [["پرونده‌های ملک", data[urls[0]] || [], "/crm/api/property-cases/"], ["درخواست‌های متقاضی", data[urls[1]] || [], "/crm/api/inquiries/"]];
  return (
    <Shell title="کارتابل پذیرش" subtitle="پذیرش مدیر، پذیرش مسئول، انصراف و تمدید از هم جدا هستند." error={error} loading={loading && !Object.keys(data).length} onReload={reload}>
      {msg ? <div role="status" className="mb-4 rounded-xl bg-surface-muted px-4 py-3 text-sm">{msg}</div> : null}
      <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو در کارتابل بر اساس کد، شخص یا مسئول…" />
      <div className="space-y-6">
        {groups.map(([title, rows, base]) => (
          <section key={title}>
            <h2 className="mb-3 font-bold">{title}</h2>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {rows.map((r) => (
                <Card key={r.id}>
                  <div className="flex justify-between gap-2"><strong>{r.code}</strong><span className="rounded-full bg-emerald-50 dark:bg-emerald-500/12 px-2 py-1 text-xs text-emerald-800 dark:text-emerald-300">{r.inbox_kind}</span></div>
                  <div className="mt-2 text-sm text-muted-foreground">{r.contact_name} {r.property_title ? `· ${r.property_title}` : ""}</div>
                  <div className="mt-1 text-xs text-muted-foreground">مسئول: {r.assigned_to_name || "—"} · موعد: {r.due_at ? new Date(r.due_at).toLocaleString("fa-IR") : "—"}</div>
                  {r.inbox_kind === "WITHDRAWAL_REVIEW" || r.inbox_kind === "EXTENSION_REVIEW" ? (
                    <div className="mt-3 space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-500/30 dark:bg-amber-500/5">
                      <p className="text-xs text-muted-foreground">درخواست مسئول: {r.request_reason || "بدون توضیح"}{r.requested_due_at ? ` · موعد پیشنهادی: ${new Date(r.requested_due_at).toLocaleString("fa-IR")}` : ""}</p>
                      <Field label="دلیل تصمیم"><input value={decisionReasons[String(r.workflow_request_id)] || ""} onChange={(event) => setDecisionReasons((current) => ({ ...current, [String(r.workflow_request_id)]: event.target.value }))} className={inputCls} /></Field>
                    </div>
                  ) : null}
                  <div className="mt-4 flex flex-wrap gap-2">
                    {r.inbox_kind === "LEAD_ACCEPTANCE" ? <Btn onClick={() => act(`${base}${r.id}/accept_lead/`)}>پذیرش سرنخ</Btn> : null}
                    {r.inbox_kind === "ASSIGNMENT_ACCEPTANCE" ? <Btn onClick={() => act(`${base}${r.id}/accept_assignment/`)}>پذیرش ارجاع</Btn> : null}
                    {r.inbox_kind === "WITHDRAWAL_REVIEW" ? <>
                      <Btn onClick={() => act(`/crm/api/withdrawals/${r.workflow_request_id}/decide/`, { approve: true, reason: decisionReasons[String(r.workflow_request_id)] || "" })}>تأیید انصراف</Btn>
                      <Btn color="light" onClick={() => act(`/crm/api/withdrawals/${r.workflow_request_id}/decide/`, { approve: false, reason: decisionReasons[String(r.workflow_request_id)] || "" })}>رد انصراف</Btn>
                    </> : null}
                    {r.inbox_kind === "EXTENSION_REVIEW" ? <>
                      <Btn onClick={() => act(`/crm/api/reschedules/${r.workflow_request_id}/decide/`, { approve: true, reason: decisionReasons[String(r.workflow_request_id)] || "" })}>تأیید تمدید</Btn>
                      <Btn color="light" onClick={() => act(`/crm/api/reschedules/${r.workflow_request_id}/decide/`, { approve: false, reason: decisionReasons[String(r.workflow_request_id)] || "" })}>رد تمدید</Btn>
                    </> : null}
                    <Btn color="light" onClick={() => navigate(base.includes("inquiries") ? "crm-inquiries" : "crm-property-cases", r.id)}>باز کردن پرونده</Btn>
                  </div>
                </Card>
              ))}
              {!rows.length ? <Card>موردی در این بخش نیست.</Card> : null}
            </div>
          </section>
        ))}
      </div>
    </Shell>
  );
}
