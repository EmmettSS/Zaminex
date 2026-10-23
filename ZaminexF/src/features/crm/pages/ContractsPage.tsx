import { useState } from "react";
import { useLoad } from "../lib/useCrmLoad";
import { post, postForm } from "../lib/crmApi";
import { Shell, Card, Btn, inputCls, SearchBar } from "../components/CrmUIKit";
import { faNum } from "../lib/crmFormat";
import type { Row } from "../types";

export function Contracts({ csrfToken, role }: { csrfToken: string; role: string }) {
  const isGm = role === "admin";
  const [search, setSearch] = useState("");
  const query = encodeURIComponent(search.trim());
  const contractsUrl = `/crm/api/contracts/?search=${query}`;
  const dealsUrl = `/crm/api/deals/?search=${query}`;
  const { data, error, loading, reload } = useLoad(isGm ? [contractsUrl, dealsUrl] : [], csrfToken);
  const [msg, setMsg] = useState("");
  const [uploadingId, setUploadingId] = useState<number | null>(null);
  async function run(url: string, body: Row = {}) { try { await post(csrfToken, url, body); setMsg("انجام شد."); reload(); } catch (e) { setMsg(e instanceof Error ? e.message : "خطا"); } }
  async function uploadAttachment(contractId: number, form: HTMLFormElement) {
    setUploadingId(contractId);
    try {
      await postForm(csrfToken, `/crm/api/contracts/${contractId}/add_attachment/`, new FormData(form));
      form.reset();
      setMsg("پیوست قرارداد بارگذاری شد.");
      reload();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "بارگذاری پیوست ناموفق بود");
    } finally {
      setUploadingId(null);
    }
  }
  if (!isGm) return <Shell title="قراردادها"><Card>دسترسی قرارداد، امضا و اصلاحیه فقط برای مدیر کل است.</Card></Shell>;
  const contracts: Row[] = data[contractsUrl] || [];
  const deals: Row[] = (data[dealsUrl] || []).filter((d: Row) => d.stage === "AGREED");
  return (
    <Shell title="قراردادها" subtitle="نسخه واقعی قرارداد را به‌صورت فایل بارگذاری کنید؛ ثبت امضا در این فاز فقط ثبت دستی/حضوری است و امضای الکترونیکی انجام نمی‌شود." error={error} loading={loading && !Object.keys(data).length} onReload={reload}>
      {msg ? <div role="status" className="mb-4 rounded-xl bg-surface-muted px-4 py-3 text-sm">{msg}</div> : null}
      <SearchBar value={search} onChange={setSearch} placeholder="جست‌وجو بر اساس شماره قرارداد، متقاضی یا وضعیت…" />
      <div className="mb-4 flex flex-wrap gap-2">{deals.map((d) => <Btn key={d.id} color="light" onClick={() => run("/crm/api/contracts/", { deal: d.id })}>ساخت قرارداد برای مذاکره {d.id}</Btn>)}</div>
      <div className="grid gap-4 md:grid-cols-2">
        {contracts.map((c) => (
          <Card key={c.id}>
            <div className="flex justify-between"><strong>{c.contract_number}</strong><span>{c.status}</span></div>
            <div className="mt-2 text-sm text-muted-foreground">مبلغ: {faNum(c.sale_price || c.deposit)} تومان · نسخه {c.version}</div>
            <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(`/crm/api/contracts/${c.id}/save_terms/`, { sale_price: fd.get("sale_price") || null, deposit: fd.get("deposit") || null, monthly_rent: fd.get("monthly_rent") || null, terms_snapshot: { note: fd.get("note") || "" } }); }} className="mt-3 grid grid-cols-3 gap-2">
              <input name="sale_price" type="number" placeholder="مبلغ فروش" defaultValue={c.sale_price || ""} className={inputCls} />
              <input name="deposit" type="number" placeholder="ودیعه" defaultValue={c.deposit || ""} className={inputCls} />
              <input name="monthly_rent" type="number" placeholder="اجاره" defaultValue={c.monthly_rent || ""} className={inputCls} />
              <input name="note" placeholder="شرایط" className={`${inputCls} col-span-3`} />
              <div className="col-span-3"><Btn type="submit" color="light">ذخیره شرایط</Btn></div>
            </form>
            <div className="mt-3 space-y-2">{(c.parties || []).map((p: Row) => <div key={p.id} className="flex items-center justify-between rounded-xl border p-2 text-sm"><span>{p.contact_name} · {p.party_role} · {p.signature_status}</span><Btn color="light" onClick={() => run(`/crm/api/contracts/${c.id}/sign/`, { contract_party: p.id })}>ثبت امضای دستی</Btn></div>)}</div>
            <div className="mt-3 rounded-xl border p-3">
              <h3 className="mb-2 font-semibold">پیوست‌های واقعی قرارداد</h3>
              <div className="mb-3 space-y-1">{(c.attachments || []).map((attachment: Row) => <a key={attachment.id} href={attachment.file} className="block text-sm text-primary underline" rel="noreferrer">{attachment.filename || attachment.document_type || "دریافت فایل قرارداد"} · دانلود امن</a>)}{!(c.attachments || []).length ? <p className="text-sm text-muted-foreground">هنوز فایلی بارگذاری نشده است.</p> : null}</div>
              <form onSubmit={(e) => { e.preventDefault(); uploadAttachment(c.id, e.currentTarget); }} className="grid gap-2 sm:grid-cols-3">
                <input name="document_type" placeholder="نوع مدرک (اختیاری)" className={inputCls} />
                <input name="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.docx,application/pdf,image/png,image/jpeg,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required className={`${inputCls} sm:col-span-2`} />
                <div className="sm:col-span-3"><Btn type="submit" color="light" disabled={uploadingId === c.id}>{uploadingId === c.id ? "در حال بارگذاری…" : "بارگذاری فایل واقعی (حداکثر ۱۰ مگابایت)"}</Btn></div>
              </form>
            </div>
            <div className="mt-3 flex flex-wrap gap-2"><Btn onClick={() => run(`/crm/api/contracts/${c.id}/finalize/`)}>قطعی‌سازی</Btn><Btn color="light" onClick={() => run(`/crm/api/contracts/${c.id}/add_amendment/`, { reason: "اصلاحیه از صفحه قرارداد", new_terms_snapshot: c.terms_snapshot || {} })}>ثبت اصلاحیه</Btn></div>
          </Card>
        ))}
        {!contracts.length ? <Card>قراردادی وجود ندارد.</Card> : null}
      </div>
    </Shell>
  );
}
