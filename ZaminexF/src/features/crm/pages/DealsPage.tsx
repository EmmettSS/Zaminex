import { useMemo, useState } from "react";
import { JalaliDateTimeInput } from "../../../shared/components/ui/JalaliDateTimeInput";
import { useLoad } from "../lib/useCrmLoad";
import { post } from "../lib/crmApi";
import { Shell, Card, Btn, SearchBar } from "../components/CrmUIKit";
import type { Row } from "../types";

export function Deals({ csrfToken }: { csrfToken: string }) {
  const [search, setSearch] = useState("");
  const query = encodeURIComponent(search.trim());
  const urls = useMemo(() => [`/crm/api/introductions/?search=${query}`, `/crm/api/viewings/?search=${query}`, `/crm/api/deals/?search=${query}`], [query]);
  const { data, error, loading, reload } = useLoad(urls, csrfToken);
  const [msg, setMsg] = useState("");
  async function run(url: string, body: Row = {}) { try { await post(csrfToken, url, body); setMsg("انجام شد."); reload(); } catch (e) { setMsg(e instanceof Error ? e.message : "خطا"); } }
  const intros: Row[] = data[urls[0]] || [];
  const viewings: Row[] = data[urls[1]] || [];
  const deals: Row[] = data[urls[2]] || [];
  return (
    <Shell title="معرفی، بازدید و مذاکره" subtitle="مذاکره فقط از بازدید با نتیجه مثبت و با انتخاب صریح همان بازدید شروع می‌شود." error={error} loading={loading && !Object.keys(data).length} onReload={reload}>
      {msg ? <div role="status" className="mb-4 rounded-xl bg-surface-muted px-4 py-3 text-sm">{msg}</div> : null}
      <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو بر اساس کد متقاضی، فایل، نتیجه یا مرحله…" />
      <div className="grid gap-4 xl:grid-cols-3">
        <section><h2 className="mb-3 font-bold">معرفی‌ها</h2><div className="space-y-3">{intros.map((r) => <Card key={r.id}><strong>{r.property_file_title}</strong><div className="text-sm text-muted-foreground">{r.inquiry_code} · {r.status}</div><form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const scheduledAt = String(fd.get("scheduled_at") || ""); if (!scheduledAt) { setMsg("انتخاب تاریخ و ساعت بازدید الزامی است."); return; } run("/crm/api/viewings/", { introduction: r.id, scheduled_at: scheduledAt }); }} className="mt-3 flex flex-wrap items-end gap-2"><div className="min-w-[15rem] flex-1"><JalaliDateTimeInput name="scheduled_at" label="زمان بازدید" value="" onChange={() => {}} required /></div><Btn type="submit" color="light">ثبت بازدید</Btn></form></Card>)}</div></section>
        <section><h2 className="mb-3 font-bold">بازدیدها</h2><div className="space-y-3">{viewings.map((r) => <Card key={r.id}><div className="text-sm">بازدید {r.id} · {new Date(r.scheduled_at).toLocaleString("fa-IR")}</div><div className="mt-1 text-sm font-medium">{r.result}</div><div className="mt-3 flex flex-wrap gap-2"><Btn color="light" onClick={() => run(`/crm/api/viewings/${r.id}/complete/`, { result: "INTERESTED" })}>نتیجه مثبت</Btn><Btn color="light" onClick={() => run(`/crm/api/viewings/${r.id}/complete/`, { result: "NOT_INTERESTED" })}>عدم تمایل</Btn><Btn onClick={() => run(`/crm/api/viewings/${r.id}/start_deal/`, {})}>شروع مذاکره</Btn></div></Card>)}</div></section>
        <section><h2 className="mb-3 font-bold">مذاکره‌ها</h2><div className="space-y-3">{deals.map((r) => <Card key={r.id}><div className="text-sm">مذاکره {r.id} · فایل {r.propertyFile}</div><div className="mt-1 font-medium">{r.stage}</div><div className="mt-3 flex flex-wrap gap-2"><Btn color="light" onClick={() => run(`/crm/api/deals/${r.id}/succeed/`, { result_notes: "توافق ثبت شد" })}>نتیجه موفق</Btn><Btn color="light" onClick={() => run(`/crm/api/deals/${r.id}/close/`, { closure_reason: "عدم توافق" })}>ناموفق</Btn></div></Card>)}</div></section>
      </div>
    </Shell>
  );
}
