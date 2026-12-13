import {AccessibleModal} from "./AccessibleModal";
import {Clock3,ChevronUp,ChevronDown} from 'lucide-react';
import {useEffect,useId,useRef,useState} from 'react';
type Props={label?:string;value:string;onChange:(value:string)=>void;required?:boolean;disabled?:boolean};
const pad=(value:number)=>String(value).padStart(2,'0');
const parts=(value:string)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(value)?value.split(':'):['',''];
const latin=(value:string)=>value.replace(/[۰-۹]/g,char=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(char))).replace(/[٠-٩]/g,char=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(char)));
function Time24Editor({label='ساعت',value,onChange,required=false,disabled=false}:Props){
 const [draft,setDraft]=useState(()=>parts(value));const emitted=useRef<string|null>(null);const errorId=useId();
 useEffect(()=>{if(emitted.current===value){emitted.current=null;return;}setDraft(parts(value));},[value]);
 const invalid=draft.some((part,index)=>part!=='' && Number(part)>(index===0?23:59));
 function commit(next:string[]){
  setDraft(next);
  const valid=next.every((part,index)=>/^\d{1,2}$/.test(part) && Number(part)<(index===0?24:60));
  const result=valid?`${pad(Number(next[0]))}:${pad(Number(next[1]))}`:'';
  emitted.current=result;onChange(result);
 }
 function edit(index:number,raw:string){const text=latin(raw);if(!/^\d{0,2}$/.test(text))return;const next=[...draft];next[index]=text;if(text && !next[1-index])next[1-index]='00';commit(next);}
 function step(index:number,delta:number){const limit=index===0?24:60;const next=[...draft];next[index]=pad(((Number(next[index])||0)+delta+limit)%limit);if(!next[1-index])next[1-index]='00';commit(next);}
 return <fieldset disabled={disabled} className="min-w-0 space-y-1.5"><legend className="mb-1 text-sm font-medium text-foreground">{label}{required?<span className="mr-1 text-red-500 dark:text-red-400" aria-hidden="true">*</span>:null}<span className="mr-2 text-xs font-normal text-muted-foreground">۲۴ ساعته</span></legend>
 <div className={`flex h-16 items-center gap-1 rounded-xl border border-input bg-input-background px-2 focus-within:ring-2 ${invalid?'border-red-400 focus-within:ring-red-400/20':'border-border focus-within:border-primary focus-within:ring-primary/15'}`} dir="ltr">
 <Clock3 size="1.0625rem" className="mr-1 shrink-0 text-muted-foreground" aria-hidden="true"/>
 {[0,1].map(index=><div key={index} className="contents">{index===1?<span className="text-base font-bold text-muted-foreground" aria-hidden="true">:</span>:null}<div className="flex min-w-0 flex-1 items-center">
 <input type="text" role="spinbutton" inputMode="numeric" autoComplete="off" maxLength={2} pattern="[0-9]{1,2}" aria-label={`${label} — ${index===0?'ساعت':'دقیقه'}`} aria-valuemin={0} aria-valuemax={index===0?23:59} aria-valuenow={draft[index]!==''?Number(draft[index]):undefined} aria-invalid={draft[index]!=='' && Number(draft[index])>(index===0?23:59)} aria-describedby={invalid?errorId:undefined} placeholder="—" value={draft[index]} required={required} onFocus={e=>e.currentTarget.select()} onChange={e=>edit(index,e.target.value)} onBlur={()=>setDraft(current=>current.map((part,i)=>i===index && part!=='' && Number(part)<(i===0?24:60)?pad(Number(part)):part))} onKeyDown={e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();step(index,e.key==='ArrowUp'?1:-1);}}} className="h-14 w-full min-w-0 rounded-md bg-transparent px-0.5 text-center text-2xl font-semibold tabular-nums text-foreground outline-none focus:bg-secondary disabled:opacity-50"/>
 <div className="flex shrink-0 flex-col"><button type="button" aria-label={`افزایش ${index===0?'ساعت':'دقیقه'} ${label}`} onClick={()=>step(index,1)} className="flex h-6 w-7 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"><ChevronUp size="1rem" aria-hidden="true"/></button><button type="button" aria-label={`کاهش ${index===0?'ساعت':'دقیقه'} ${label}`} onClick={()=>step(index,-1)} className="flex h-6 w-7 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"><ChevronDown size="1rem" aria-hidden="true"/></button></div>
 </div></div>)}
 </div>{invalid?<p id={errorId} className="text-xs text-red-600 dark:text-red-300">ساعت باید بین ۰۰ تا ۲۳ و دقیقه بین ۰۰ تا ۵۹ باشد.</p>:null}</fieldset>;
}

export function Time24Input({label='ساعت',value,onChange,required=false,disabled=false}:Props){
 const [open,setOpen]=useState(false);const [draft,setDraft]=useState('');
 const valid=/^([01]\d|2[0-3]):[0-5]\d$/.test(draft);
 return <div className="min-w-0 space-y-2"><p className="text-sm font-medium text-foreground">{label}{required?<span className="mr-1 text-red-500 dark:text-red-400" aria-hidden="true">*</span>:null}</p>
 <button type="button" aria-label={`انتخاب ${label}`} aria-haspopup="dialog" aria-expanded={open} disabled={disabled} onClick={()=>{setDraft(value||'09:00');setOpen(true);}} className="flex h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-input bg-input-background px-3.5 text-sm font-medium text-foreground outline-none hover:border-primary/50 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50">
 <span dir="ltr" className="tabular-nums">{value||'انتخاب ساعت'}</span><Clock3 size="1.0625rem" aria-hidden="true" className="shrink-0 text-muted-foreground"/></button>
 <AccessibleModal open={open} title="انتخاب ساعت" subtitle="ساعت تهران · قالب ۲۴ ساعته" maxWidthClass="max-w-sm" closeOnBackdrop={false} onClose={()=>setOpen(false)}>
 <div className="space-y-5"><Time24Editor label={label} value={draft} onChange={setDraft} required/>
 <div className="grid grid-cols-2 gap-2"><button type="button" disabled={!valid} onClick={()=>{onChange(draft);setOpen(false);}} className="min-h-11 cursor-pointer rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50">تأیید ساعت</button><button type="button" onClick={()=>setOpen(false)} className="min-h-11 cursor-pointer rounded-xl border border-border px-4 py-2 text-sm hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring">انصراف</button></div>
 {!required?<button type="button" onClick={()=>{onChange('');setOpen(false);}} className="w-full cursor-pointer text-sm text-muted-foreground underline">پاک‌کردن ساعت</button>:null}
 </div></AccessibleModal></div>;
}
