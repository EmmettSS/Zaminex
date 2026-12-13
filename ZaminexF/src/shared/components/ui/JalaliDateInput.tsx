import React, { useState, useEffect, useRef } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Calendar, ChevronLeft, ChevronRight, ChevronDown } from "lucide-react";
import { cx } from "../../lib/utils";
import {
  toJalaliISO,
  jalaliToGregorianISO,
  formatJalali,
  todayJalali,
  JALALI_MONTHS,
  daysInJalaliMonth,
  firstWeekdayOfJalaliMonth,
} from "../../lib/jdate";

const J_WEEKDAYS = ["ش", "ی", "د", "س", "چ", "پ", "ج"];
const faNum = (n: number) => n.toLocaleString("fa-IR", { useGrouping: false });
const POPOVER_W = "18.5rem";

function jalaliKey(jy: number, jm: number, jd: number) {
  return `${jy}-${String(jm).padStart(2, "0")}-${String(jd).padStart(2, "0")}`;
}

function JalaliDateInput({
  label,
  value,
  onChange,
  required,
  error,
  placeholder,
  className,
  ariaLabel,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  error?: string;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}) {
  const t = todayJalali();
  const [open, setOpen] = useState(false);
  const [panel,setPanel]=useState<'days'|'months'|'years'>('days');
  const [yearBase,setYearBase]=useState(t.jy);
  const activeOption=useRef<HTMLButtonElement|null>(null);
  const monthTrigger=useRef<HTMLButtonElement|null>(null);
  const yearTrigger=useRef<HTMLButtonElement|null>(null);
  useEffect(()=>{if(panel!=='days'){activeOption.current?.focus({preventScroll:true});activeOption.current?.scrollIntoView?.({block:'nearest'});}},[panel,yearBase]);
  function listKeyDown(event:React.KeyboardEvent<HTMLDivElement>){
    if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
    event.preventDefault();
    const options=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]'));
    const current=options.indexOf(document.activeElement as HTMLButtonElement);
    const next=event.key==='Home'?0:event.key==='End'?options.length-1:Math.max(0,Math.min(options.length-1,current+(event.key==='ArrowDown'?1:-1)));
    options[next]?.focus();
  }

  const [viewYear, setViewYear] = useState(t.jy);
  const [viewMonth, setViewMonth] = useState(t.jm);
  useEffect(() => {
    if (value) {
      const parts = toJalaliISO(value).split("-");
      if (parts.length === 3) {
        setViewYear(parseInt(parts[0], 10));
        setViewMonth(parseInt(parts[1], 10));
      }
    }
  }, [value, open]);

  const selected = value ? toJalaliISO(value) : "";
  const daysInMonth = daysInJalaliMonth(viewYear, viewMonth);
  const offset = firstWeekdayOfJalaliMonth(viewYear, viewMonth);
  const todayKey = jalaliKey(t.jy, t.jm, t.jd);

  const prevMonth = () => {
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear(viewYear - 1);
    } else setViewMonth(viewMonth - 1);
  };
  const nextMonth = () => {
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear(viewYear + 1);
    } else setViewMonth(viewMonth + 1);
  };

  const pick = (day: number) => {
    const g = jalaliToGregorianISO(jalaliKey(viewYear, viewMonth, day));
    onChange(g);
    setOpen(false);
  };

  const pickToday = () => {
    const g = jalaliToGregorianISO(todayKey);
    onChange(g);
    setOpen(false);
  };

  const totalCells = Math.ceil((offset + daysInMonth) / 7) * 7;
  const cells = Array.from({ length: totalCells }, (_, i) => {
    const day = i - offset + 1;
    return day >= 1 && day <= daysInMonth ? day : null;
  });

  const calendar = open ? (
      <Popover.Portal>
        <Popover.Content
          aria-label="تقویم شمسی"
          onEscapeKeyDown={event=>{if(panel!=='days'){event.preventDefault();const previous=panel;setPanel('days');(previous==='months'?monthTrigger:yearTrigger).current?.focus();}}}
          dir="rtl"
          align="end"
          sideOffset={6}
          collisionPadding={8}
          className="z-[80] bg-card rounded-2xl border border-border shadow-2xl overflow-hidden outline-none"
          style={{ width: POPOVER_W }}
        >
          <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-border">
            <button
              type="button"
              onClick={()=>panel==='years'?setYearBase(yearBase-21):prevMonth()}
              className="w-8 h-8 flex items-center justify-center hover:bg-secondary rounded-xl transition-colors"
              aria-label={panel==='years'?'سال‌های قبل':'ماه قبل'}
            >
              <ChevronRight size="1rem" />
            </button>
            <div className="flex items-center gap-1 text-sm font-semibold tabular-nums">
              <button ref={monthTrigger} type="button" aria-label="انتخاب ماه" aria-expanded={panel==='months'} aria-haspopup="listbox" onClick={()=>setPanel(panel==='months'?'days':'months')} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring">{JALALI_MONTHS[viewMonth-1]}<ChevronDown size="0.875rem" aria-hidden="true"/></button>
              <button ref={yearTrigger} type="button" aria-label="انتخاب سال" aria-expanded={panel==='years'} aria-haspopup="listbox" onClick={()=>{setYearBase(viewYear);setPanel(panel==='years'?'days':'years');}} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring">{faNum(viewYear)}<ChevronDown size="0.875rem" aria-hidden="true"/></button>
            </div>
            <button
              type="button"
              onClick={()=>panel==='years'?setYearBase(yearBase+21):nextMonth()}
              className="w-8 h-8 flex items-center justify-center hover:bg-secondary rounded-xl transition-colors"
              aria-label={panel==='years'?'سال‌های بعد':'ماه بعد'}
            >
              <ChevronLeft size="1rem" />
            </button>
          </div>
          {panel!=='days'?<div role="listbox" aria-label={panel==='months'?'ماه‌های سال':'سال‌های تقویم'} onKeyDown={listKeyDown} className="max-h-72 overflow-y-auto p-2">
            {(panel==='months'?JALALI_MONTHS.map((label,index)=>({label,value:index+1})):Array.from({length:21},(_,index)=>({label:faNum(yearBase-10+index),value:yearBase-10+index}))).map((option,index)=>{
              const selectedOption=option.value===(panel==='months'?viewMonth:viewYear);
              return <button key={option.value} ref={selectedOption||panel==='years'&&index===10?activeOption:undefined} type="button" role="option" aria-selected={selectedOption} tabIndex={selectedOption||panel==='years'&&index===10?0:-1} onClick={()=>{const previous=panel;if(panel==='months')setViewMonth(option.value);else setViewYear(option.value);setPanel('days');(previous==='months'?monthTrigger:yearTrigger).current?.focus();}} className={cx('block min-h-10 w-full rounded-lg px-3 py-2 text-right text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',selectedOption?'bg-primary text-primary-foreground':'text-foreground hover:bg-secondary')}>{option.label}</button>;
            })}
          </div>:<>
          <div className="grid grid-cols-7 px-2 pt-2">
            {J_WEEKDAYS.map((w) => (
              <div key={w} className="h-8 flex items-center justify-center text-[0.875rem] font-semibold text-muted-foreground">
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-y-0.5 px-2 pb-2">
            {cells.map((d, i) => {
              if (d == null) return <div key={`e${i}`} className="h-9" />;
              const key = jalaliKey(viewYear, viewMonth, d);
              const isSelected = selected === key;
              const isToday = todayKey === key;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => pick(d)}
                  className={cx(
                    "h-9 w-9 mx-auto rounded-xl text-[0.875rem] font-medium tabular-nums flex items-center justify-center transition-colors",
                    isSelected
                      ? "bg-primary text-primary-foreground font-bold shadow-sm"
                      : isToday
                      ? "bg-primary/10 text-primary font-semibold"
                      : "hover:bg-secondary text-foreground"
                  )}
                >
                  {faNum(d)}
                </button>
              );
            })}
          </div>
          </>}
          <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-border bg-secondary/30">
            <button
              type="button"
              onClick={pickToday}
              className="px-2.5 py-1 text-[0.875rem] font-medium rounded-lg text-primary hover:bg-primary/10 transition-colors"
            >
              امروز
            </button>
            {!required && (
              <button
                type="button"
                onClick={() => { onChange(""); setOpen(false); }}
                className="px-2.5 py-1 text-[0.875rem] font-medium rounded-lg text-muted-foreground hover:bg-secondary transition-colors"
              >
                پاک کردن
              </button>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    ) : null;

  return (
    <Popover.Root open={open} onOpenChange={next=>{setOpen(next);setPanel('days');}}>
    <div className="relative space-y-2 w-full min-w-0">
      {label && (
        <label className="block text-sm font-medium text-foreground">
          {label}
          {required && <span className="mr-1 text-destructive">*</span>}
        </label>
      )}
      <Popover.Trigger asChild>
      <button
        type="button"
        aria-label={ariaLabel}
        className={cx(
          "w-full min-h-11 flex items-center justify-between gap-2 text-right rounded-xl border border-input bg-input-background px-3.5 py-2.5 text-sm transition-all outline-none focus:ring-2 focus:ring-ring",
          open && "border-primary ring-2 ring-ring",
          error && "border-destructive focus:ring-destructive/20",
          className
        )}
      >
        <span className={cx("min-w-0 truncate", value ? "text-foreground font-medium" : "text-muted-foreground")}>
          {value ? formatJalali(value) : placeholder || "انتخاب تاریخ"}
        </span>
        <Calendar size="1rem" className="flex-shrink-0 text-muted-foreground" />
      </button>
      </Popover.Trigger>
      {calendar}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
    </Popover.Root>
  );
}

export { JalaliDateInput };
