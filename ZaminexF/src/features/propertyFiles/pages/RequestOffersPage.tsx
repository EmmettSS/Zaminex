import { useErrorState } from '../../../shared/lib/useErrorState';
import { toast } from '../../../shared/lib/utils';
import {IntroductionDealGroups} from '../../crm/components/IntroductionDealGroups';
import { useEffect, useRef, useState } from "react";
import { Phone, Handshake, FileSignature } from "lucide-react";
import { AccessibleModal } from "../../crm/components/AccessibleModal";
import { OfferImage } from "../components/OfferImage";
import { OfferMediaGallery } from "../components/OfferMediaGallery";
import logo from "../../../assets/zaminex-logo.svg";
import { formatJalaliDateTime } from "../../../shared/lib/jdate";

type Interest = "UNKNOWN" | "INTERESTED" | "NOT_INTERESTED";
type Attribute = { name: string; displayName: string; displayValue: string; unit?: string };
type Advisor = {name: string; phone: string; image: string | null};
type Offer = {dealTypeId?:number|null;advisor?: Advisor;  id: number; introduction_id: number; version: number; customer_interest: Interest; can_respond: boolean; introduction_state?: string; availability?: string; propertyType: string; area: number; district: string; city: string; dealTypeDisplay: string; salePrice: string | null; deposit: string | null; monthlyRent: string | null; images: { id: number; url: string }[]; videos?: { id: number; url: string }[]; details?: { rooms: number; floor: number | null; built_year: number | null; attributes: Attribute[] } };
type Offers = { csrf_token: string; advisor: Advisor | null; advisors?: Advisor[]; expires_at: string; results: Offer[] };
const labels: Record<Interest, string> = { UNKNOWN: "در انتظار نظر", INTERESTED: "علاقه‌مند", NOT_INTERESTED: "عدم علاقه" };
const money = (value: string | null) => value !== null ? `${Number(value).toLocaleString("fa-IR")} تومان` : "ثبت نشده";
const number = (value: number | null | undefined) => value === null || value === undefined ? "ثبت نشده" : value.toLocaleString("fa-IR");
const control = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border px-4 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait disabled:opacity-50";
const basePath = () => window.location.pathname.replace(/\/$/, "");
function facts(file: Offer): [string, string][] {
  return [["نوع معامله", file.dealTypeDisplay], ["نوع ملک", file.propertyType], ["موقعیت", [file.city, file.district].filter(Boolean).join("، ")], ["متراژ", `${number(file.area)} مترمربع`], ["تعداد خواب", number(file.details?.rooms)], ["طبقه", number(file.details?.floor)], ["سال ساخت", number(file.details?.built_year)], ["قیمت", money(file.salePrice)], ["رهن", money(file.deposit)], ["اجاره", money(file.monthlyRent)]];
}

export default function RequestOffersPage() {
  const [data, setData] = useState<Offers | null>(null);
  const [error, setError] = useErrorState("");
  const [revision, setRevision] = useState(0);
  const [filter, setFilter] = useState<Interest | "ALL" | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [comparing, setComparing] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [saving, setSaving] = useState<number | null>(null);
  const savingRef = useRef(false);
  const [feedbackError, setFeedbackError] = useErrorState("");
  
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    setData(null);
    fetch(`${basePath()}/data/`, { signal: controller.signal, credentials: "same-origin", cache: "no-store" })
      .then(async response => { if (!response.ok) throw new Error(response.status === 404 ? "این لینک منقضی یا غیرفعال شده است؛ با مشاور راهنما تماس بگیرید." : "دریافت پیشنهادها انجام نشد."); return response.json(); })
      .then(result => { if (!controller.signal.aborted) { setData(result); setFilter(current => current ?? (result.results.some((file: Offer) => file.customer_interest === "INTERESTED") ? "INTERESTED" : "ALL")); setSelected(ids => ids.filter(id => result.results.some((file: Offer) => file.id === id && (!file.introduction_state || file.introduction_state === "AVAILABLE")))); } })
      .catch(err => { if (err.name !== "AbortError") setError(err.message); });
    return () => controller.abort();
  }, [revision]);
  async function respond(file: Offer, interest: Interest) {
    if (!data || savingRef.current) return;
    savingRef.current = true; setSaving(file.id); setFeedbackError(""); 
    try {
      const response = await fetch(`${basePath()}/feedback/${file.introduction_id}/`, { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json", "X-CSRFToken": data.csrf_token }, body: JSON.stringify({ customer_interest: interest, version: file.version }) });
      if (!response.ok) throw new Error(response.status === 409 ? "اطلاعات این معرفی تغییر کرده است؛ پیشنهادها را تازه‌سازی کنید." : response.status === 404 ? "این پیشنهاد یا لینک دیگر فعال نیست؛ با مشاور تماس بگیرید." : "ثبت نظر انجام نشد؛ دوباره تلاش کنید.");
      const result = await response.json();
      setData(current => current ? { ...current, results: current.results.map(item => item.id === file.id ? { ...item, customer_interest: result.customer_interest, version: result.version } : item) } : current);
      toast({type: 'success', message: `نظر شما برای ${file.dealTypeDisplay} ${file.propertyType} ثبت شد: ${labels[interest]}`});
    } catch (err) { setFeedbackError(err instanceof Error ? err.message : "ثبت نظر انجام نشد."); }
    finally { savingRef.current = false; setSaving(null); }
  }
  const detail = data?.results.find(file => file.id === detailId);
  const comparison = data?.results.filter(file => selected.includes(file.id) && (!file.introduction_state || file.introduction_state === "AVAILABLE")) || [];
  const rows = data?.results.filter(file => filter === "ALL" || (file.customer_interest || "UNKNOWN") === filter) || [];
  const opinion = (file: Offer) => <div className="space-y-2"><p className="text-sm font-medium">نظر شما: {labels[file.customer_interest || "UNKNOWN"]}</p>{file.can_respond !== false ? <div className="flex flex-wrap gap-2">{(["INTERESTED", "NOT_INTERESTED", "UNKNOWN"] as Interest[]).map(value => <button key={value} type="button" disabled={saving !== null} aria-pressed={(file.customer_interest || "UNKNOWN") === value} onClick={() => respond(file, value)} className={`${control} ${file.customer_interest === value ? "bg-primary text-primary-foreground" : "bg-card"}`}>{value === "INTERESTED" ? "علاقه دارم" : value === "NOT_INTERESTED" ? "علاقه ندارم" : "هنوز تصمیم نگرفته‌ام"}</button>)}</div> : <p className="text-xs text-muted-foreground">ثبت نظر برای این معرفی فعال نیست؛ برای پیگیری با مشاور تماس بگیرید.</p>}{saving === file.id ? <p role="status" className="text-xs">در حال ثبت نظر…</p> : null}</div>;
  return <main dir="rtl" className="min-h-screen bg-background text-foreground">
    <header className="border-b border-border bg-card"><div className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-4"><img src={logo} alt="لوگوی زمینکس" className="h-12 w-12 object-contain" /><div><strong>زمینکس</strong><p className="text-sm text-muted-foreground">پیشنهادهای اختصاصی شما</p></div></div></header>
    <div className="mx-auto max-w-6xl space-y-6 p-5 pb-32">
      {error ? <div className="rounded-2xl border border-border bg-card p-6"><button className={control} onClick={() => setRevision(value => value + 1)}>تلاش دوباره</button></div> : !data ? <p role="status">در حال دریافت پیشنهادها…</p> : <>
        <section aria-label="مشاور راهنما" className="space-y-4 rounded-2xl border border-border bg-card p-5">
          {(data.advisors || (data.advisor ? [data.advisor] : [])).map((advisor,index)=><div key={index} className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">{advisor.image ? <img src={advisor.image} alt={advisor.name} className="h-16 w-16 rounded-full object-cover"/> : null}<div><p className="text-sm text-muted-foreground">مشاور راهنمای شما</p><h1 className="text-lg font-bold">{advisor.name}</h1></div></div>
            {advisor.phone ? <a className="flex items-center gap-2 rounded-xl bg-primary px-4 py-3 text-primary-foreground" href={`tel:${advisor.phone}`}><Phone size={18}/><span dir="ltr">{advisor.phone}</span></a> : <p className="text-sm text-muted-foreground">شماره تماس مشاور هنوز ثبت نشده است.</p>}
          </div>)}
        </section>
        <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">اعتبار پیشنهادها تا {formatJalaliDateTime(data.expires_at).full}</p><button className={control} disabled={saving !== null} onClick={() => { setFeedbackError(""); setRevision(value => value + 1); }}>تازه‌سازی پیشنهادها</button></div>
        
        
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="فیلتر علاقه‌مندی پیشنهادها" className="flex flex-wrap gap-2">{(["ALL", "INTERESTED", "NOT_INTERESTED", "UNKNOWN"] as const).map(value => <button key={value} className={`${control} ${filter === value ? "bg-primary text-primary-foreground" : "bg-card"}`} aria-pressed={filter === value} onClick={() => setFilter(value)}>{value === "ALL" ? "همه" : value === "INTERESTED" ? "علاقه‌مندها" : labels[value]} ({number(data.results.filter(file => value === "ALL" || (file.customer_interest || "UNKNOWN") === value).length)})</button>)}</div>

        </div>
        <p className="text-sm text-muted-foreground">نظر هر ملک را مشخص کنید تا مشاور راهنمای شما ببیند. برای مقایسه، دو تا چهار ملک انتخاب کنید.</p>
        <AccessibleModal open={comparing && comparison.length >= 2} title="مقایسه ملک‌ها" onClose={() => setComparing(false)} maxWidthClass="max-w-7xl">{comparing && comparison.length >= 2 ? <section aria-label="مقایسه ملک‌ها" className="space-y-3 rounded-2xl border border-border bg-card p-4"><h2 className="font-bold">مقایسه ملک‌های انتخاب‌شده</h2><div role="region" aria-label="جدول مقایسه ملک‌ها" tabIndex={0} className="overflow-x-auto focus-visible:ring-2 focus-visible:ring-ring"><table className="w-full min-w-[40rem] border-collapse text-right text-sm"><thead><tr><th scope="col" className="p-3">مشخصات</th>{comparison.map(file => <th key={file.id} scope="col" className="min-w-56 p-3">{file.dealTypeDisplay} {file.propertyType} · {number(file.area)} مترمربع<button className={`${control} mt-2`} aria-label={`حذف ملک ${file.id} از مقایسه`} onClick={() => setSelected(ids => ids.filter(id => id !== file.id))}>حذف از مقایسه</button></th>)}</tr></thead><tbody>{facts(comparison[0]).map(([label], index) => <tr key={label} className="border-t border-border"><th scope="row" className="p-3 text-muted-foreground">{label}</th>{comparison.map(file => <td key={file.id} className="p-3">{facts(file)[index][1]}</td>)}</tr>)}{Array.from(new Map(comparison.flatMap(file => (file.details?.attributes || []).map(attribute => [attribute.name, attribute] as const))).values()).map(attribute => <tr key={attribute.name} className="border-t border-border"><th scope="row" className="p-3 text-muted-foreground">{attribute.displayName}</th>{comparison.map(file => { const value = file.details?.attributes.find(item => item.name === attribute.name); return <td key={file.id} className="p-3">{value ? `${value.displayValue} ${value.unit || ""}` : "ثبت نشده"}</td>; })}</tr>)}<tr className="border-t border-border"><th scope="row" className="p-3">نظر شما</th>{comparison.map(file => <td key={file.id} className="p-3">{opinion(file)}</td>)}</tr></tbody></table></div></section> : null}</AccessibleModal>
        {rows.length ? <IntroductionDealGroups rows={rows} getDeal={file=>file} label="نوع معامله پیشنهادها" gridClassName="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{file => <article key={file.id} aria-label={`${file.dealTypeDisplay} ${file.propertyType} ${number(file.area)} مترمربع`} className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card">
          <button type="button" aria-label={`مشاهده جزئیات ملک ${file.id}`} onClick={() => setDetailId(file.id)} className="relative block w-full bg-muted focus-visible:ring-2 focus-visible:ring-ring"><OfferImage src={file.images[0]?.url} alt={`${file.dealTypeDisplay} ${file.propertyType}`} className="aspect-[4/3] w-full object-cover"/><span className="absolute bottom-3 right-3 rounded-lg bg-black/65 px-2 py-1 text-xs text-white">{number(file.images.length)} عکس · {number(file.videos?.length || 0)} ویدئو</span></button>
          <div className="flex flex-1 flex-col gap-4 p-4"><h2 className="font-bold">{file.dealTypeDisplay} {file.propertyType}</h2>{file.availability === "SOLD" ? <span className="w-fit rounded-lg bg-muted px-2 py-1 text-xs">واگذارشده</span> : null}<p className="text-sm text-muted-foreground">{[file.city, file.district].filter(Boolean).join("، ")} · {number(file.area)} مترمربع</p>
            {file.salePrice !== null ? <p>قیمت: {money(file.salePrice)}</p> : null}{file.deposit !== null ? <p>رهن: {money(file.deposit)}</p> : null}{file.monthlyRent !== null ? <p>اجاره: {money(file.monthlyRent)}</p> : null}
            <button type="button" className={`${control} mt-auto w-full`} onClick={() => setDetailId(file.id)}>جزئیات ملک</button>
            {file.introduction_state && file.introduction_state !== "AVAILABLE" ? <p className="mt-auto flex items-start gap-2 border-t border-border pt-4 text-sm leading-7 text-muted-foreground">{file.introduction_state === "CONTRACT" ? <FileSignature size={22} aria-hidden="true" className="mt-0.5 shrink-0 text-primary"/> : <Handshake size={22} aria-hidden="true" className="mt-0.5 shrink-0 text-primary"/>}<span>این ملک در همین پرونده به مرحله {file.introduction_state === "CONTRACT" ? "قرارداد" : "مذاکره"} رسیده است.</span></p> : <div className="mt-auto space-y-3 border-t border-border pt-4">
              {(data.advisors?.length || 0)>1 && file.advisor ? <p className="text-sm text-muted-foreground">مشاور این پیشنهاد: {file.advisor.name}</p> : null}
              {opinion(file)}
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={selected.includes(file.id)} disabled={Boolean(file.introduction_state && file.introduction_state !== "AVAILABLE") || (!selected.includes(file.id) && selected.length >= 4)} onChange={event => setSelected(ids => event.target.checked ? [...ids, file.id] : ids.filter(id => id !== file.id))} />انتخاب برای مقایسه</label>
            </div>}
          </div>
        </article>}</IntroductionDealGroups> : <p className="rounded-2xl border border-border bg-card p-6">{data.results.length ? "ملکی با این وضعیت وجود ندارد؛ فیلتر دیگری انتخاب کنید." : "در حال حاضر پیشنهاد فعالی موجود نیست؛ با مشاور راهنما تماس بگیرید."}</p>}
        <AccessibleModal open={Boolean(detail)} title="جزئیات ملک" onClose={() => setDetailId(null)} maxWidthClass="max-w-5xl">{detail ? <div className="space-y-5"><h2 className="text-xl font-bold">{detail.dealTypeDisplay} {detail.propertyType}</h2><OfferMediaGallery key={detail.id} images={detail.images} videos={detail.videos}/><dl className="grid gap-3 sm:grid-cols-2">{facts(detail).map(([label,value]) => <div key={label} className="rounded-xl bg-secondary p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-sm font-semibold">{value}</dd></div>)}{detail.details?.attributes.map(attribute => <div key={attribute.name} className="rounded-xl bg-secondary p-3"><dt className="text-xs text-muted-foreground">{attribute.displayName}</dt><dd className="mt-1 text-sm">{attribute.displayValue} {attribute.unit || ""}</dd></div>)}</dl><div className="border-t border-border pt-4">{detail.introduction_state === "NEGOTIATION" || detail.introduction_state === "CONTRACT" ? <p className="flex items-start gap-2 text-sm leading-7 text-muted-foreground">{detail.introduction_state === "CONTRACT" ? <FileSignature size={22} aria-hidden="true" className="mt-0.5 shrink-0 text-primary"/> : <Handshake size={22} aria-hidden="true" className="mt-0.5 shrink-0 text-primary"/>}<span>این ملک در همین پرونده به مرحله {detail.introduction_state === "CONTRACT" ? "قرارداد" : "مذاکره"} رسیده است.</span></p> : opinion(detail)}</div></div> : null}</AccessibleModal>
        {selected.length ? <aside aria-label="نوار مقایسه املاک" className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-4 whitespace-nowrap rounded-xl border border-border bg-card p-3 shadow-xl"><span className="text-sm">{number(comparison.length)} ملک برای مقایسه</span><button className={`${control} bg-primary text-primary-foreground`} disabled={comparison.length < 2} onClick={() => setComparing(true)}>مقایسه املاک</button><button className={control} onClick={() => {setSelected([]);setComparing(false);}}>پاک کردن</button></aside> : null}
      </>}
    </div>
  </main>;
}
