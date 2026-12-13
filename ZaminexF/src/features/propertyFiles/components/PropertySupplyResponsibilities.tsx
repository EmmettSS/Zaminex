import type {Property, Page} from '../../../shared/lib/types';
import {Btn} from '../../crm/components/CrmUIKit';

/** Server returns only the supplies and assignment history this viewer may read. */
export function PropertySupplyResponsibilities({property,navigate,compact=false}:{property:Property;navigate:(page:Page,id?:string|number)=>void;compact?:boolean}){
 const rows=property.supply_responsibilities;
 if(!rows?.length)return null;
 if(compact)return <div className="mt-2 space-y-1 text-xs text-muted-foreground" aria-label="مسئولیت عرضه‌ها">{rows.map(row=><div key={row.listing_id}>{row.deal_type_name}: {row.assigned_to_name||'در انتظار ارجاع'}{row.sales_range_name?` · ${row.sales_range_name}`:''}</div>)}</div>;
 return <section aria-label="مسئولیت و سابقهٔ ارجاع عرضه‌ها" className="space-y-4 rounded-2xl border border-border bg-card p-5">
  <h2 className="text-sm font-semibold">مسئولیت و سابقهٔ ارجاع عرضه‌ها</h2>
  <p className="text-sm text-muted-foreground">مسئول هر عرضه مستقل از کارشناس ملک است. پروندهٔ کارشناسی برای ارجاع عرضه باز نمی‌شود.</p>
  {rows.map(row=><div key={row.listing_id} className="space-y-2 rounded-xl border border-border p-4">
   <div className="flex flex-wrap items-center justify-between gap-3"><div><strong>{row.deal_type_name}</strong><p className="text-sm">مسئول فعلی: {row.assigned_to_name||'تعیین نشده'} · رنج: {row.sales_range_name||'تعیین نشده'}</p><p className="text-xs text-muted-foreground">{row.state_label}</p></div><Btn color="light" onClick={()=>navigate('property-file-detail',row.listing_id)}>مشاهده و ارجاع عرضه</Btn></div>
   {row.history?.length?<details><summary className="cursor-pointer rounded-lg py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring">سابقهٔ ارجاع این عرضه</summary><ol className="space-y-2 pt-2 text-sm">{row.history.map((event,index)=><li key={`${event.at}-${index}`} className="rounded-lg bg-secondary p-3"><p>{event.from_name||'بدون مسئول'} ← {event.to_name||'بدون مسئول'}</p><p className="text-xs text-muted-foreground">{event.actor_name} · {new Date(event.at).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'})}</p>{event.reason?<p>{event.reason}</p>:null}</li>)}</ol></details>:<p className="text-xs text-muted-foreground">هنوز تغییری در ارجاع ثبت نشده است.</p>}
  </div>)}
 </section>;
}
