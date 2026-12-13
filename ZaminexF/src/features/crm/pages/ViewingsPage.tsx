import { toast } from '../../../shared/lib/utils';
import { useErrorState } from "../../../shared/lib/useErrorState";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import {AccessibleModal} from "../components/AccessibleModal";
import {ActionError} from "../components/ActionError";
import {IntroductionStatusFilter,useIntroductionStatus} from "../components/IntroductionStatusFilter";
import {sortViewings,viewingStatus} from "../lib/viewingPresentation";
import {PropertyFileActivityCard} from "../components/PropertyFileActivityCard";
import {ViewingActions} from "../components/ViewingActions";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Badge } from "../../../shared/components/ui/Badge";
import { JalaliDateTimeInput } from "../../../shared/components/ui/JalaliDateTimeInput";
import { todayJalali, toJalaliISO, tehranCalendarDate, jalaliToGregorianISO, formatJalali, JALALI_MONTHS, formatJalaliDateTime } from "../../../shared/lib/jdate";
import { usePermissions } from "../../../shared/lib/permissions";
import { Btn, Card, Field, Shell, inputCls } from "../components/CrmUIKit";
import { post } from "../lib/crmApi";
import { useLoad } from "../lib/useCrmLoad";
import { buildViewingCalendar } from "../lib/commercialDomain";
import type { Row, CrmNavigate } from "../types";

import { useLinkedRecord } from "../../../shared/lib/useLinkedRecord";

const WEEKDAYS = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];

export function Viewings({ csrfToken, navigate }: { csrfToken: string; navigate?: CrmNavigate }) {
  const { can } = usePermissions();
  const linked = useLinkedRecord("/crm/api/viewings/", "viewing");
  useEffect(() => {
    if (!linked.record?.scheduled_at) return;
    const day = toJalaliISO(tehranCalendarDate(linked.record.scheduled_at));
    const [jy, jm] = day.split("-").map(Number);
    setSelectedDay(day);
    setView({ jy, jm });
  }, [linked.record]);
  const today = todayJalali();
  const [view, setView] = useState({ jy: today.jy, jm: today.jm });
  const [selectedDay, setSelectedDay] = useState(toJalaliISO(tehranCalendarDate(new Date().toISOString())));
  const [scheduleOpen,setScheduleOpen]=useState(false);
  const [schedule, setSchedule] = useState({ introduction: "", scheduled_at: "", notes: "" });
  
  const [actionError,setActionError]=useErrorState("");
  const [busy, setBusy] = useState(false);
  const urls = useMemo(() => ["/crm/api/viewings/?page_size=300", "/crm/api/introductions/?status=OPEN&page_size=200"], []);
  const { data, error, loading, reload } = useLoad([urls[0]], csrfToken);
  const introductionLoad=useLoad(can("introduction.view")?[urls[1]]:[],csrfToken);
  const dealUrl="/crm/api/deals/?page_size=300";
  const dealLoad=useLoad(can("deal.view")?[dealUrl]:[],csrfToken);
  const deals:Row[]=dealLoad.data[dealUrl] || [];
  const dealsReady=can("deal.view") && !dealLoad.loading && !dealLoad.error;
  const loadedViewings: Row[] = data[urls[0]] || [];
  const viewings: Row[] = linked.record ? [linked.record, ...loadedViewings.filter((row) => String(row.id) !== linked.id)] : loadedViewings;
  const introductions: Row[] = introductionLoad.data[urls[1]] || [];
  const eligibleIntroductions=introductions.filter(intro=>intro.customer_interest==="INTERESTED" && !viewings.some(item=>{
    if(item.result==="CANCELLED")return false;
    return String(item.introduction)===String(intro.id) || (item.inquiry_id && item.property_file_card?.id && String(item.inquiry_id)===String(intro.inquiry) && String(item.property_file_card.id)===String(intro.property_file));
  }));
  const cells = buildViewingCalendar(view.jy, view.jm);
  const byDay = useMemo(() => {
    const map = new Map<string, Row[]>();
    viewings.forEach((item) => {
      const day = toJalaliISO(tehranCalendarDate(item.scheduled_at));
      map.set(day, [...(map.get(day) || []), item]);
    });
    return map;
  }, [viewings]);
  const todayIso = toJalaliISO(tehranCalendarDate(new Date().toISOString()));
  const weekDays = useMemo(() => {
    const anchor = new Date(`${tehranCalendarDate(new Date().toISOString())}T12:00:00Z`);
    const start = new Date(anchor);
    start.setUTCDate(anchor.getUTCDate() - ((anchor.getUTCDay() + 1) % 7));
    return Array.from({ length: 7 }, (_, index) => {
      const day = new Date(start);
      day.setUTCDate(start.getUTCDate() + index);
      return toJalaliISO(day.toISOString());
    });
  }, []);
  const todayRows = (byDay.get(todayIso) || []).filter(item=>item.result !== "CANCELLED");
  const weekRows = weekDays.flatMap((day) => byDay.get(day) || []).filter(item=>item.result !== "CANCELLED");
  const selectedRows = selectedDay ? byDay.get(selectedDay) || [] : [];
  const viewingFilter=useIntroductionStatus(sortViewings(selectedRows),selectedDay||"","viewing");

  function shiftMonth(delta: number) {
    setView((current) => {
      const month = current.jm + delta;
      if (month < 1) return { jy: current.jy - 1, jm: 12 };
      if (month > 12) return { jy: current.jy + 1, jm: 1 };
      return { ...current, jm: month };
    });
  }

  async function act(target: string, body: Row, success: string) {
    if(busy)return;
    setBusy(true);setActionError("");
    try {
      await post(csrfToken, target, body);
      const day=toJalaliISO(tehranCalendarDate(body.scheduled_at));
      const [jy,jm]=day.split("-").map(Number);
      setSelectedDay(day);setView({jy,jm});
      toast({type: 'success', message: success});setScheduleOpen(false);
      setSchedule({introduction:"",scheduled_at:"",notes:""});
      await reload();
      linked.reload();
    } catch (errorValue) {
      setActionError(errorValue instanceof Error ? errorValue.message : "عملیات ناموفق بود.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell
      title="بازدیدها و تقویم"
      subtitle="بازدیدها را در تقویم ببینید، زمان را تغییر دهید و نتیجه را برای ادامه مذاکره ثبت کنید."
      error={linked.id ? "" : error}
      loading={!linked.id && loading && !Object.keys(data).length}
      onReload={async()=>{await Promise.all([reload(),introductionLoad.reload(),dealLoad.reload()]);linked.reload();}}
    >
      {linked.error ? <p role="alert" className="text-destructive">{linked.error}</p> : null}
      {linked.loading ? <p role="status">در حال دریافت بازدید…</p> : null}

      
      {!linked.id && <>
      <div className="mb-4 flex items-center justify-between gap-3"><p className="text-sm text-muted-foreground">روز را از تقویم انتخاب کنید؛ فهرست کامل بازدیدهای آن روز پایین صفحه است.</p>{can("viewing.manage")?<Btn onClick={()=>{setActionError("");setScheduleOpen(true);}}>ثبت بازدید</Btn>:null}</div>
      <div className="grid items-stretch gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Btn color="light" onClick={() => shiftMonth(-1)} aria-label="ماه قبل"><ChevronRight size="1rem" /></Btn>
              <strong>{JALALI_MONTHS[view.jm - 1]} {view.jy}</strong>
              <Btn color="light" onClick={() => shiftMonth(1)} aria-label="ماه بعد"><ChevronLeft size="1rem" /></Btn>
            </div>
            <Btn color="light" onClick={() => { setView({ jy: today.jy, jm: today.jm }); setSelectedDay(todayIso); }}>امروز</Btn>
          </div>
          <div role="grid" aria-label="تقویم بازدیدها" className="grid grid-cols-7 gap-1 text-center text-xs">
            {WEEKDAYS.map((day) => <div key={day} className="py-1 font-bold text-muted-foreground">{day}</div>)}
            {cells.map((cell) => {
              const rows = cell.isoDate ? byDay.get(cell.isoDate) || [] : [];
              const isToday = cell.isoDate === todayIso;
              const isSelected = cell.isoDate === selectedDay;
              return (
                <button
                  key={cell.key}
                  type="button"
                  role="gridcell"
                  aria-selected={isSelected}
                  aria-label={cell.isoDate ? `روز ${cell.day}` : "روز خالی"}
                  disabled={!cell.day}
                  onClick={() => cell.isoDate && setSelectedDay(cell.isoDate)}
                  className={`min-h-16 rounded-xl border p-1 text-right align-top ${isSelected ? "border-emerald-600 bg-emerald-50/60 dark:bg-emerald-500/12" : isToday ? "border-emerald-300" : ""} ${cell.day ? "cursor-pointer hover:border-primary" : "opacity-0"}`}
                >
                  <span className="block font-bold">{cell.day ? cell.day.toLocaleString("fa-IR") : ""}</span>
                  {rows.slice(0, 2).map((item) => <span key={item.id} className="mt-1 block truncate rounded bg-secondary px-1 text-[0.875rem]">{item.property_file_title}</span>)}
                  {rows.length > 2 ? <span className="mt-1 block text-[0.875rem] text-muted-foreground">{rows.length.toLocaleString("fa-IR")} بازدید</span> : null}
                </button>
              );
            })}
          </div>
        </Card>
        <div className="relative min-w-0 lg:min-h-0">
          <Card className="max-h-[30rem] space-y-2 overflow-y-auto lg:absolute lg:inset-0 lg:max-h-none">
            <h2 className="font-bold">امروز</h2>
            {todayRows.map((item) => (
              <div key={item.id} className="rounded-xl border p-2 text-sm bg-card">
                {formatJalaliDateTime(item.scheduled_at).time} · {item.property_file_title} · {item.contact_name}
              </div>
            ))}
            {!loading && !error && !todayRows.length ? <p className="text-xs text-muted-foreground">بازدیدی برای امروز ثبت نشده است.</p> : null}
            <h2 className="pt-2 font-bold">این هفته</h2>
            {weekRows.map((item) => (
              <div key={`week-${item.id}`} className="rounded-xl border p-2 text-sm bg-card">
                {formatJalaliDateTime(item.scheduled_at).full} · {item.property_file_title}
              </div>
            ))}
            {!loading && !error && !weekRows.length ? <p className="text-xs text-muted-foreground">بازدیدی در این هفته ثبت نشده است.</p> : null}
          </Card>
        </div>
      </div>
      </>}
          <Card className="mt-5 space-y-4">
            {linked.id ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold">جزئیات بازدید</h2>
                <Btn color="light" onClick={() => { viewingFilter.onChange("all"); linked.close(); }}>{linked.record ? "همهٔ بازدیدهای این روز" : "بازگشت به تقویم"}</Btn>
              </div>
            ) : <>
            <h2 className="font-bold">بازدیدهای {selectedDay ? formatJalali(jalaliToGregorianISO(selectedDay)) : "انتخاب‌شده"}</h2>
            <IntroductionStatusFilter {...viewingFilter} kind="viewing"/>
            </>}
            {(linked.id ? (linked.record ? [linked.record] : []) : viewingFilter.rows).map((item) => (
              <PropertyFileActivityCard compact navigate={navigate} key={item.id} file={item.property_file_card} title={item.property_file_title}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>{formatJalaliDateTime(item.scheduled_at)[linked.id ? "full" : "time"]}</span>
                  <Badge size="comfortable" {...viewingStatus(item)} />
                </div>
                <p className="text-xs text-muted-foreground">متقاضی: {item.contact_name} · مسئول: {item.assigned_to_name || "—"}</p>
                {!item.completed_at && item.result!=="CANCELLED" && can("viewing.manage")?<p className="text-sm text-muted-foreground">پس از انجام بازدید، نتیجه را با «مورد پسند» یا «بدون تمایل» ثبت کنید.</p>:null}
                <ViewingActions resultActions viewing={item} csrfToken={csrfToken} existingDeal={deals.some(deal=>String(deal.viewing)===String(item.id))} onNegotiation={dealsReady && navigate?(createdId)=>{if(createdId){navigate("crm-deals",createdId);return;}const deal=deals.find(deal=>String(deal.viewing)===String(item.id));if(deal)navigate("crm-deals",deal.id);}:undefined} onChanged={async(action)=>{if(action==="INTERESTED" || action==="NOT_INTERESTED"){setSelectedDay(todayIso);setView({jy:today.jy,jm:today.jm});}await Promise.all([reload(),dealLoad.reload()]);linked.reload();}}/>
                {item.notes?<p className="whitespace-pre-wrap text-sm leading-7">یادداشت بازدید: {item.notes}</p>:null}
                {dealLoad.error && item.completed_at && item.result==="INTERESTED"?<ActionError message="اطلاعات مذاکره دریافت نشد؛ برای بررسی دوباره صفحه را تازه‌سازی کنید."/>:null}
              </PropertyFileActivityCard>
            ))}
            {!linked.id && !loading && !error && !selectedRows.length ? <p className="text-xs text-muted-foreground">بازدیدی برای این روز ثبت نشده است.</p> : null}
          </Card>
      <AccessibleModal open={scheduleOpen && can("viewing.manage")} title="ثبت بازدید" closeOnBackdrop={false} onClose={()=>{if(!busy)setScheduleOpen(false);}} maxWidthClass="max-w-xl">
        <div className="space-y-4">
          <ActionError message={actionError}/>
          {introductionLoad.error?<ActionError message="معرفی‌ها دریافت نشدند؛ نمایش بازدیدهای تقویم مستقل است."/>:null}
          {!introductionLoad.loading && !introductionLoad.error && !eligibleIntroductions.length?<p className="text-sm text-muted-foreground">معرفی علاقه‌مندِ بدون بازدید برای زمان‌بندی وجود ندارد.</p>:null}
          <Field label="معرفی">
            <UnifiedSelect aria-label="معرفی برای بازدید" value={schedule.introduction} onChange={(event) => setSchedule({ ...schedule, introduction: event.target.value })} className={inputCls}>
              <option value="">انتخاب معرفی</option>
              {eligibleIntroductions.map((item) => <option key={item.id} value={item.id}>{item.inquiry_code} · {item.property_file_title}</option>)}
            </UnifiedSelect>
          </Field>
          <JalaliDateTimeInput name="viewing_schedule" label="زمان بازدید" value={schedule.scheduled_at} onChange={(value) => setSchedule((current) => ({ ...current, scheduled_at: value }))} required />
          <Field label="یادداشت">
            <input value={schedule.notes} onChange={(event) => setSchedule({ ...schedule, notes: event.target.value })} className={inputCls} />
          </Field>
          <Btn
            disabled={loading || Boolean(error) || introductionLoad.loading || Boolean(introductionLoad.error) || !eligibleIntroductions.some(item=>String(item.id)===schedule.introduction) || !schedule.scheduled_at || busy}
            onClick={() => act("/crm/api/viewings/", { introduction: Number(schedule.introduction), scheduled_at: schedule.scheduled_at, notes: schedule.notes }, "بازدید زمان‌بندی شد و وظیفهٔ آن ساخته شد.")}
          >
            {busy?"در حال ثبت…":"ثبت زمان بازدید"}
          </Btn>
          <Btn color="light" disabled={busy} onClick={()=>setScheduleOpen(false)}>انصراف</Btn>
        </div>
      </AccessibleModal>
    </Shell>
  );
}
