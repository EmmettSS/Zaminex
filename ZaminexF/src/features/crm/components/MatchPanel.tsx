import {useId, useState} from "react";
import type { MatchResult } from "../lib/commercialDomain";
import { formatFaMoney, formatFaNumber, matchSummary, sortMatches } from "../lib/commercialDomain";
import { Badge } from "../../../shared/components/ui/Badge";
import { Btn, Card } from "./CrmUIKit";

export function MatchPanel({
  matches,
  requestedDeals = [],
  requestedNeeds = [],
  offerable,
  onIntroduce,
  onFeedback,
  onContinueIntroduction,
  busy,
  pendingIntroduction,
  onEditNeeds,
  onView,
}: {
  matches: MatchResult[];
  requestedDeals?: {id:number;label:string}[];
  requestedNeeds?: {id:number;deal_type:number;label:string}[];
  offerable: boolean;
  onIntroduce?: (match: MatchResult) => void;
  onFeedback?: (match: MatchResult) => void;
  onContinueIntroduction?: (match: MatchResult) => void;
  busy?: boolean;
  pendingIntroduction?: Pick<MatchResult, "property_file_id" | "preference"> | null;
  onEditNeeds?: () => void;
  onView?: (match: MatchResult) => void;
}) {
  const tabId = useId();
  const [selectedDeal,setSelectedDeal] = useState('');
  const groups = new Map<string,string>();
  const byNeed=requestedNeeds.length>0 || matches.some(match=>match.preference!=null);
  const matchKey=(match:MatchResult)=>byNeed?(match.preference==null?'unknown':String(match.preference)):(match.deal_type==null?'unknown':String(match.deal_type));
  (byNeed?requestedNeeds:requestedDeals).forEach(deal=>groups.set(String(deal.id),deal.label));
  matches.forEach(match=>{
    const key = matchKey(match);
    if(!groups.has(key))groups.set(key,match.preference_label || (byNeed?`نیاز ${groups.size+1} · ${match.deal_type_name || 'نوع معامله نامشخص'}`:match.deal_type_name || 'نوع معامله نامشخص'));
  });
  const deals = [...groups].map(([key,label])=>({key,label,count:matches.filter(match=>matchKey(match)===key).length}));
  const activeDeal = deals.find(deal=>deal.key===selectedDeal) || deals[0];
  const showTabs = deals.length > 1;
  const sorted = sortMatches(showTabs ? matches.filter(match=>matchKey(match)===activeDeal?.key) : matches);
  return (
    <div className="space-y-3">
      {showTabs ? <div role="tablist" aria-label="نوع معامله در تطبیق" className="flex flex-wrap gap-2 border-b border-border pb-3" dir="rtl">
        {deals.map((deal,index)=><button key={deal.key} type="button" role="tab" id={`${tabId}-${deal.key}`} aria-controls={`${tabId}-results`} aria-selected={deal.key===activeDeal?.key} tabIndex={deal.key===activeDeal?.key?0:-1} onClick={()=>setSelectedDeal(deal.key)} onKeyDown={event=>{
          const next=event.key==='ArrowLeft'?(index+1)%deals.length:event.key==='ArrowRight'?(index-1+deals.length)%deals.length:event.key==='Home'?0:event.key==='End'?deals.length-1:null;
          if(next===null)return;
          event.preventDefault();setSelectedDeal(deals[next].key);document.getElementById(`${tabId}-${deals[next].key}`)?.focus();
        }} className={`rounded-xl border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${deal.key===activeDeal?.key?'border-primary bg-primary text-primary-foreground':'border-border text-muted-foreground hover:bg-muted'}`}>{deal.label} ({formatFaNumber(deal.count)})</button>)}
      </div> : null}
      <div role={showTabs?'tabpanel':undefined} id={`${tabId}-results`} aria-labelledby={showTabs?`${tabId}-${activeDeal?.key}`:undefined} className="space-y-3">
      {sorted.length>0 && onEditNeeds ? <div className="flex justify-end"><Btn color="light" onClick={onEditNeeds}>ویرایش نیاز و بودجه</Btn></div> : null}
      {sorted.map((match) => (
        <Card key={`${match.preference ?? 'legacy'}:${match.property_file_id}`} className="space-y-3">
          <div className="flex flex-col gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <strong>{match.title}</strong>{byNeed?<span className="text-xs text-muted-foreground">{groups.get(matchKey(match))}</span>:null}
                <Badge label={`${formatFaNumber(match.match_percent)}٪ تطبیق`} variant={match.matched ? "success" : match.match_percent >= 60 ? "warning" : "danger"} />
                {match.already_introduced ? <Badge label="قبلاً معرفی شده" variant="info" /> : null}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {match.property_title || match.title} · {match.district || "منطقه نامشخص"} · {formatFaNumber(match.area)} متر · {match.deal_type_name || "نوع معامله نامشخص"}
              </p>
              {[match.sale_price,match.deposit,match.monthly_rent].some(value=>value!=null && value!=="") ? <p className="mt-1 text-xs text-muted-foreground">
                {[match.sale_price!=null && match.sale_price!=="" ? `مبلغ فروش: ${formatFaMoney(match.sale_price)}` : null,match.deposit!=null && match.deposit!=="" ? `ودیعه: ${formatFaMoney(match.deposit)}` : null,match.monthly_rent!=null && match.monthly_rent!=="" ? `اجاره ماهانه: ${formatFaMoney(match.monthly_rent)}` : null].filter(Boolean).join(" · ")}
              </p> : null}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              {onView ? <Btn color="light" onClick={() => onView(match)}>مشاهده فایل</Btn> : null}
              {onIntroduce && !match.already_introduced ? (
                <Btn onClick={() => onIntroduce(byNeed?{...match,preference_label:groups.get(matchKey(match)) || match.preference_label}:match)} disabled={!offerable || busy}>{busy && pendingIntroduction?.property_file_id===match.property_file_id && pendingIntroduction.preference===match.preference ? "در حال ثبت…" : match.previously_introduced ? "معرفی مجدد" : "معرفی"}</Btn>
              ) : null}
              {onContinueIntroduction && match.already_introduced ? <Btn color="light" onClick={()=>onContinueIntroduction(match)}>ادامه معرفی</Btn> : onFeedback && match.already_introduced ? <Btn color="light" onClick={() => onFeedback(match)}>ثبت بازخورد</Btn> : null}
            </div>
          </div>
          <details className="rounded-xl border p-3"><summary className="cursor-pointer text-sm font-semibold">جزئیات تطبیق ({formatFaNumber(match.reasons.length)} معیار)</summary><div className="mt-3 grid gap-2 sm:grid-cols-2">
            {match.reasons.map((reason) => (
              <div key={`${match.property_file_id}-${reason.label}`} className={`rounded-xl border px-3 py-2 text-xs ${reason.passed ? "border-emerald-200 bg-emerald-50/60 text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-500/12 dark:text-emerald-300" : "border-amber-200 bg-amber-50/60 text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/12 dark:text-amber-300"}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{reason.label}</span>
                  <span>{reason.passed ? "منطبق" : "ناسازگار"}</span>
                </div>
                {reason.detail ? <p className="mt-1 text-muted-foreground">{reason.detail}</p> : null}
              </div>
            ))}
          </div></details>
          {onIntroduce && !match.already_introduced && !offerable ? <p className="text-xs text-muted-foreground">معرفی فایل برای حساب شما در وضعیت فعلی این پرونده مجاز نیست.</p> : null}
          {!match.matched ? <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/12 dark:text-red-300">{matchSummary(match)}</p> : null}
        </Card>
      ))}
      {!sorted.length ? <Card className="space-y-2"><p className="font-bold">{showTabs ? `برای ${activeDeal?.label} فایل قابل پیشنهادی پیدا نشد` : "فایل قابل پیشنهادی پیدا نشد"}</p><p className="text-sm text-muted-foreground">ممکن است عرضهٔ فعالی با نوع معامله و محدودهٔ انتخابی در دسترس نباشد. بودجه، مناطق و شروط ضروری را با متقاضی بررسی کنید؛ نیاز واقعی او را فقط با تأیید خودش تغییر دهید.</p>{onEditNeeds ? <Btn color="light" onClick={onEditNeeds}>بازبینی نیاز و بودجه</Btn> : <p className="text-sm text-muted-foreground">برای بازبینی معیارها با مسئول درخواست هماهنگ کنید.</p>}</Card> : null}
      </div>
    </div>
  );
}
