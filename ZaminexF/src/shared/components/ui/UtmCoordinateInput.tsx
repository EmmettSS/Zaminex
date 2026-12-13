import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { MapPin } from 'lucide-react';
import { UnifiedSelect } from './UnifiedSelect';
import { AccessibleModal } from './AccessibleModal';
import { utmToLatLng } from '../../lib/utm';

const inputClass='h-11 w-full min-w-0 rounded-xl border border-input bg-input-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring';
const buttonClass='inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
export function UtmCoordinateInput({onApply}:{onApply:(point:[number,number])=>void}) {
 const [open,setOpen]=useState(false);
 const [x,setX]=useState(''),[y,setY]=useState(''),[zone,setZone]=useState('');
 const [hemisphere,setHemisphere]=useState<'N'|'S'>('N');
 const [point,setPoint]=useState<[number,number]|null>(null),[error,setError]=useState('');
 function edit(update:()=>void){update();setPoint(null);setError('');}
 function convert(){try{setPoint(utmToLatLng(x,y,zone,hemisphere));setError('');}catch(e){setPoint(null);setError(e instanceof Error ? e.message : 'تبدیل مختصات انجام نشد.');}}
 return <>
  <button type="button" className={buttonClass} onClick={()=>{setOpen(true);setError('');setPoint(null);}}><MapPin size="1rem" aria-hidden="true"/>ورود با UTM</button>
  {open ? createPortal(<AccessibleModal open={open} title="ورود مختصات UTM" onClose={()=>setOpen(false)} maxWidthClass="max-w-xl">
   <div className="space-y-4" onKeyDown={event=>{if(event.key === 'Enter' && event.target instanceof HTMLInputElement){event.preventDefault();event.stopPropagation();convert();}}}>
    <p className="text-sm leading-relaxed text-muted-foreground">مختصات بر مبنای WGS84 و بر حسب متر وارد شود. زون را از نقشه یا سند مختصات بخوانید؛ نیم‌کرهٔ ایران شمالی است.</p>
    <div className="grid gap-4 sm:grid-cols-2">
     <label className="space-y-2 text-sm"><span className="block">مختصات شرقی X (متر)</span><input className={inputClass} dir="ltr" inputMode="decimal" value={x} onChange={event=>edit(()=>setX(event.target.value))}/></label>
     <label className="space-y-2 text-sm"><span className="block">مختصات شمالی Y (متر)</span><input className={inputClass} dir="ltr" inputMode="decimal" value={y} onChange={event=>edit(()=>setY(event.target.value))}/></label>
     <label className="space-y-2 text-sm"><span className="block">زون UTM</span><input className={inputClass} dir="ltr" inputMode="numeric" placeholder="مثلاً ۳۹" value={zone} onChange={event=>edit(()=>setZone(event.target.value))}/></label>
     <label className="space-y-2 text-sm"><span className="block">نیم‌کره</span><UnifiedSelect aria-label="نیم‌کره" className={inputClass} value={hemisphere} onChange={event=>edit(()=>setHemisphere(event.target.value as 'N'|'S'))}><option value="N">شمالی — ایران</option><option value="S">جنوبی</option></UnifiedSelect></label>
    </div>
    {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
    <button type="button" className={buttonClass} onClick={convert}>تبدیل به طول و عرض جغرافیایی</button>
    {point ? <div role="status" className="space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm"><p>عرض جغرافیایی: <bdi dir="ltr">{point[0].toFixed(6)}</bdi></p><p>طول جغرافیایی: <bdi dir="ltr">{point[1].toFixed(6)}</bdi></p><p className="text-xs text-muted-foreground">با تأیید، موقعیت فعلی فرم جایگزین می‌شود. برای ذخیرهٔ نهایی، اطلاعات ملک را ثبت کنید.</p></div> : null}
    <div className="flex flex-wrap justify-end gap-2"><button type="button" className="rounded-xl border border-border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring" onClick={()=>setOpen(false)}>انصراف</button>{point ? <button type="button" className={buttonClass} onClick={()=>{onApply(point);setOpen(false);}}>استفاده از این موقعیت</button> : null}</div>
   </div>
  </AccessibleModal>, document.body) : null}
 </>;
}
