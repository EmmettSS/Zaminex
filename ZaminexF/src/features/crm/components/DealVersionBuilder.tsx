import { useToastFeedback } from '../../../shared/lib/useToastFeedback';
import { useErrorState } from '../../../shared/lib/useErrorState';
import { FilePenLine, Eye, UsersRound, PencilLine, LockKeyhole, CircleCheck, ArrowUp, ArrowDown, Trash2, Plus, Layers3, ScrollText } from "lucide-react";
import { Checkbox } from "../../../app/components/ui/checkbox";
import { RuleHelp } from "./RuleHelp";
import { ruleCheckboxClass } from "./PartyRoleRuleFields";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { BehaviorRevision, BehaviorBase } from "../lib/dealBehavior";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../../app/components/ui/tabs";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import { FieldHint } from "../../../shared/components/ui/FieldHint";
import { Btn, Card, Field, inputCls } from "./CrmUIKit";
import { DealTermsPreview } from "./DealTermsPreview";
import { CentralTermFieldForm } from "./CentralTermFieldForm";
import { AccessibleModal } from "./AccessibleModal";
import { fieldSelections, moveField, scopedFields, TYPE_LABELS, type BuilderField, type BuilderVersion, type CentralField, type FieldUsage, type NewFieldDefinition, type VersionUsage } from "../lib/dealFormBuilder";
export type DealWorkspaceSection = "preview" | "fields" | "behavior";
export type SaveVersionForm = { fields: ReturnType<typeof fieldSelections>; expected_updated_at?: string; create_new_version: boolean; behavior_revision?: number };
const USAGE_NAMES: Record<FieldUsage,string> = {listing:"شرایط عرضه",final:"شرایط نهایی",both:"عرضه و شرایط نهایی"};
export function DealVersionBuilder({ version, versionControl, usage, usageError, onRefreshUsage, onRequestEdit, initialSection = "fields", behaviorRevisions = [], behaviors = [], catalog, canManage, busy, onSave, onDirty }: {
 version: BuilderVersion; versionControl?: ReactNode; usage?: VersionUsage; usageError?: string; onRefreshUsage?:()=>void; onRequestEdit?:()=>Promise<{version:BuilderVersion;usage:VersionUsage}>; initialSection?: DealWorkspaceSection; behaviorRevisions?:BehaviorRevision[]; behaviors?:BehaviorBase[]; catalog:CentralField[]; canManage:boolean; busy:boolean;
 onSave:(body:SaveVersionForm)=>Promise<BuilderVersion | void>; onDirty:(dirty:boolean)=>void;
}) {
 const [source,setSource]=useState(version);
 const initialFields=(v:BuilderVersion)=>(v.terms_schema?.fields||[]).map(field=>({...field,definition_id:field.definition_id||catalog.find(item=>item.key===field.key)?.id}));
 const [fields,setFields]=useState<BuilderField[]>(()=>initialFields(version));
 const [behaviorRevision,setBehaviorRevision]=useState(version.behavior_revision);
 const [mode,setMode]=useState<'view'|'edit'|'new'>('view');
 const [section,setSection]=useState<DealWorkspaceSection>(initialSection);
 const [previewUsage,setPreviewUsage]=useState<'listing'|'final'>('listing');
 const [selectedKey,setSelectedKey]=useState(fields[0]?.key||'');
 const [addId,setAddId]=useState('');
 const [error,setError]=useErrorState(''); const [conflict,setConflict]=useState(''); const setSaved=useToastFeedback();
 const [dirty,setDirty]=useState(false); const [inline,setInline]=useState(false);
 const [pending,setPending]=useState<null|(()=>void)>(null);
 const [saving,setSaving]=useState(false); const savingRef=useRef(false);
 const editable=canManage&&mode!=='view'; const locked=busy||saving;
 // The snapshot belongs to the source version until the user explicitly selects another revision.
 const behavior=behaviorRevision===source.behavior_revision ? source.behavior_snapshot : behaviorRevisions.find(r=>r.id===behaviorRevision)?.policy;
 const selectedBehaviorRevision=behaviorRevisions.find(revision=>revision.id===behaviorRevision);
 const selectedBehaviorBase=behaviors.find(base=>base.id===selectedBehaviorRevision?.behavior);
 const currentCommission=selectedBehaviorBase?.commission_config??behavior?.commission;
 const freshUsage=usage?.id===version.id && !!version.updated_at && usage.updated_at===version.updated_at;
 useEffect(()=>{if(mode==='view'){setSource(version);setFields(initialFields(version));setBehaviorRevision(version.behavior_revision);}},[version]); // Editing deliberately freezes the source and its timestamp.
 useEffect(()=>{onDirty(dirty||inline);return()=>onDirty(false);},[dirty,inline,onDirty]);
 useEffect(()=>{if(!dirty&&!inline)return;const guard=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};window.addEventListener('beforeunload',guard);return()=>window.removeEventListener('beforeunload',guard);},[dirty,inline]);
 function changed(next:BuilderField[]){setFields(next);setDirty(true);setSaved('');}
 function updateField(index:number,patch:Partial<BuilderField>){changed(fields.map((field,i)=>i===index?{...field,...patch}:field));}
 async function begin(next:'edit'|'new'){
  if(savingRef.current)return;savingRef.current=true;setSaving(true);setError('');
  try {
   const fresh=onRequestEdit?await onRequestEdit():{version,usage};
   if(!fresh.usage||fresh.usage.id!==fresh.version.id||!fresh.version.updated_at||fresh.usage.updated_at!==fresh.version.updated_at)throw new Error('نسخه و وضعیت استفاده هماهنگ نیستند؛ دوباره دریافت کنید.');
   if(next==='edit'&&!fresh.usage.can_edit_in_place)throw new Error('این نسخه اکنون استفاده شده است؛ برای ادامه، ساخت نسخهٔ جدید را انتخاب کنید.');
   setSource(fresh.version);setFields(initialFields(fresh.version));setBehaviorRevision(fresh.version.behavior_revision);setMode(next);setSection('fields');setSaved('');setConflict('');setDirty(next==='new');
  }catch(caught){setError(caught instanceof Error?caught.message:'دریافت وضعیت استفاده انجام نشد.');}
  finally{savingRef.current=false;setSaving(false);}
 }
 function cancel(){const action=()=>{setInline(false);setDirty(false);setSource(version);setFields(initialFields(version));setBehaviorRevision(version.behavior_revision);setMode('view');setError('');setConflict('');};if(dirty||inline)setPending(()=>action);else action();}
 async function save(){
  if(savingRef.current)return;savingRef.current=true;setSaving(true);setError('');setConflict('');
  try{const result=await onSave({fields:fieldSelections(fields),expected_updated_at:source.updated_at,create_new_version:mode==='new',...(behaviorRevision!==source.behavior_revision?{behavior_revision:behaviorRevision}:{})});
   if(result){setSource(result);setFields(initialFields(result));setBehaviorRevision(result.behavior_revision);}setDirty(false);setMode('view');setSaved('تغییرات فرم ذخیره شد.');
  }catch(caught){setError(caught instanceof Error?caught.message:'ذخیره انجام نشد.');setConflict(typeof caught==='object'&&caught&&'code' in caught?String(caught.code):'');}
  finally{savingRef.current=false;setSaving(false);}
 }
 const selectedIndex=fields.findIndex(field=>field.key===selectedKey);const index=selectedIndex<0?0:selectedIndex;const field=fields[index];
 const central=field&&catalog.find(item=>item.id===field.definition_id);
 const fieldUsage=field?.new_definition?.usage||central?.usage;
 const allowedUsage:FieldUsage[]=fieldUsage&&fieldUsage!=='both'?[fieldUsage]:['listing','final','both'];
 return <Card variant="layout" className="space-y-5">
  <section aria-label="نسخه و وضعیت فرم" className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
   <div className="flex flex-wrap items-end justify-between gap-4">
    <div className="min-w-0 flex-1 basis-64">{versionControl ?? <h3 className="font-semibold">نسخهٔ {source.version_number.toLocaleString('fa-IR')} فرم معامله</h3>}</div>
    {canManage&&mode==='view'&&freshUsage?<Btn disabled={locked} onClick={()=>begin(usage.can_edit_in_place?'edit':'new')}><PencilLine className="size-4" aria-hidden="true"/>{usage.can_edit_in_place?'ویرایش فرم':'ساخت نسخهٔ جدید'}</Btn>:null}
    {canManage&&mode==='view'&&!freshUsage&&onRefreshUsage?<Btn color="light" disabled={locked} onClick={onRefreshUsage}>دریافت وضعیت استفاده</Btn>:null}
   </div>
   <div className="flex items-start gap-2 border-t border-border pt-4 text-sm leading-7">
    {freshUsage&&usage.has_been_used&&mode==='view'?<LockKeyhole className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden="true"/>:<CircleCheck className="mt-1 size-4 shrink-0 text-primary" aria-hidden="true"/>}
    <p>{mode==='new'?'در حال ساخت نسخهٔ جدید؛ اطلاعات نسخهٔ قبلی حفظ می‌شوند.':mode==='edit'?'در حال ویرایش همین نسخه؛ تغییرها با ذخیره اعمال می‌شوند.':freshUsage?usage.has_been_used?'این نسخه استفاده شده است؛ تغییر فرم با ساخت نسخهٔ جدید انجام می‌شود.':'این نسخه هنوز استفاده نشده و قابل ویرایش است.':'برای شروع ویرایش، وضعیت استفاده باید تازه دریافت شود.'}</p>
   </div>
   {freshUsage&&mode==='view'&&usage.has_been_used?<details className="text-xs text-muted-foreground"><summary className="cursor-pointer py-1">محل‌های استفاده از این نسخه</summary><p className="pt-2 leading-7">عرضه {usage.usage_counts.property_files.toLocaleString('fa-IR')} · تاریخچه {usage.usage_counts.history.toLocaleString('fa-IR')} · درخواست {usage.usage_counts.inquiry_preferences.toLocaleString('fa-IR')} · مذاکره {usage.usage_counts.deals.toLocaleString('fa-IR')} · قرارداد {usage.usage_counts.contracts.toLocaleString('fa-IR')}</p></details>:null}
  </section>
  {usageError&&mode==='view'?<p role="alert" className="text-sm text-destructive">{usageError}</p>:null}
  {error?<div role="alert" className="space-y-3 text-sm text-destructive"><p>{error}</p>{conflict==='version_used'&&mode==='edit'?<Btn color="light" disabled={locked} onClick={()=>{setMode('new');setConflict('');setError('');}}>ساخت نسخه جدید با این تغییرها</Btn>:null}{conflict==='version_stale'?<p>این نسخه در جای دیگری تغییر کرده است. تغییرهای شما حفظ شده‌اند؛ پیش از ادامه، نسخه تازه را بررسی کنید.</p>:null}</div>:null}
  
  <Tabs dir="rtl" value={section} onValueChange={value=>{const action=()=>setSection(value as DealWorkspaceSection);if(inline)setPending(()=>action);else action();}}>
   <TabsList aria-label="بخش‌های نسخه معامله" className="grid h-auto w-full grid-cols-3 gap-1 rounded-xl bg-secondary/50 p-1">
    <TabsTrigger value="fields" className="min-h-11 gap-2 px-2 py-3"><FilePenLine className="size-4" aria-hidden="true"/>فرم معامله</TabsTrigger><TabsTrigger value="preview" className="min-h-11 gap-2 px-2 py-3"><Eye className="size-4" aria-hidden="true"/>پیش‌نمایش فرم</TabsTrigger><TabsTrigger value="behavior" className="min-h-11 gap-2 px-2 py-3"><UsersRound className="size-4" aria-hidden="true"/>قواعد و طرفین</TabsTrigger>
   </TabsList>
   <TabsContent value="preview" forceMount hidden={section!=="preview"} className="mt-4 space-y-4">
    <div className="flex flex-wrap gap-2" role="group" aria-label="کاربرد پیش‌نمایش"><Btn color={previewUsage==='listing'?'primary':'light'} aria-pressed={previewUsage==='listing'} onClick={()=>setPreviewUsage('listing')}>شرایط عرضه</Btn><Btn color={previewUsage==='final'?'primary':'light'} aria-pressed={previewUsage==='final'} onClick={()=>setPreviewUsage('final')}>شرایط نهایی</Btn></div>
    <div hidden={previewUsage!=='listing'}><DealTermsPreview title="پیش‌نمایش شرایط پیشنهادی فایل عرضه" fields={scopedFields(fields,'listing')}/></div><div hidden={previewUsage!=='final'}><DealTermsPreview title="پیش‌نمایش شرایط نهایی معامله" fields={scopedFields(fields,'final')}/></div>
   </TabsContent>
   <TabsContent value="fields" forceMount hidden={section!=='fields'} className="mt-4 space-y-5">
    <div><h3 className="flex items-center gap-2 font-semibold"><FilePenLine className="size-5 text-primary" aria-hidden="true"/>فیلدهای این فرم <span className="text-sm font-normal text-muted-foreground">({fields.length.toLocaleString('fa-IR')})</span></h3><p className="mt-1 text-sm leading-7 text-muted-foreground">{editable?'فیلد را انتخاب و جزئیاتش را ویرایش کنید؛ تغییرها فقط با ذخیره اعمال می‌شوند.':'جزئیات هر فیلد را ببینید؛ برای تغییر، ویرایش فرم را بزنید.'}</p></div>
    {editable?<fieldset disabled={locked} className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4"><legend className="px-2 text-sm font-semibold"><span className="inline-flex items-center gap-2"><Plus className="size-4 text-primary" aria-hidden="true"/>افزودن فیلد به فرم</span></legend><div className="min-w-0 flex-1 basis-56"><Field label="افزودن از فهرست مرکزی"><UnifiedSelect value={addId} onChange={event=>setAddId(event.target.value)} className={inputCls}><option value="">فیلد را انتخاب کنید</option>{catalog.filter(item=>item.is_active&&!fields.some(f=>f.key===item.key)).map(item=><option value={item.id} key={item.id}>{item.label} · {TYPE_LABELS[item.type]}</option>)}</UnifiedSelect></Field></div><Btn color="light" disabled={!addId||locked||inline} onClick={()=>{const item=catalog.find(item=>item.id===Number(addId));if(item){changed([...fields,{...item,definition_id:item.id,required:false}]);setSelectedKey(item.key);}setAddId('');}}>افزودن فیلد</Btn><Btn color="light" disabled={locked||inline} onClick={()=>setInline(true)}><Plus className="size-4" aria-hidden="true"/>تعریف فیلد جدید</Btn></fieldset>:null}

    <div className="grid min-w-0 gap-4 sm:grid-cols-[minmax(12rem,1fr)_minmax(0,1.7fr)]">
     <div aria-label="فیلدهای این نسخه" className="min-w-0 self-start overflow-hidden rounded-xl border border-border bg-card">{fields.map(item=><button type="button" key={item.key} disabled={locked} aria-pressed={item.key===field?.key} aria-label={`تنظیم ${item.label}`} onClick={()=>setSelectedKey(item.key)} className={`w-full border-b border-border p-4 text-start last:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${item.key===field?.key?'bg-primary/10 text-primary':'hover:bg-secondary/50'}`}><span className="block font-semibold">{item.label}</span><span className="mt-2 block text-sm text-muted-foreground">{TYPE_LABELS[item.type]} · {item.required?'الزامی':'اختیاری'} · {USAGE_NAMES[item.usage||'both']}</span></button>)}{!fields.length?<p className="p-5 text-sm text-muted-foreground">هنوز فیلدی برای این نسخه انتخاب نشده است.</p>:null}</div>
     {field&&!editable?<section aria-label={`جزئیات ${field.label}`} className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-5"><div><h4 className="break-words font-semibold">{field.label}</h4><p className="mt-1 text-sm text-muted-foreground">{TYPE_LABELS[field.type]}</p></div><dl className="grid grid-cols-2 gap-4 border-t border-border pt-4 text-sm"><div><dt className="text-muted-foreground">تکمیل فیلد</dt><dd className="mt-1 font-medium">{field.required?'الزامی':'اختیاری'}</dd></div><div><dt className="text-muted-foreground">واحد</dt><dd className="mt-1 font-medium">{field.unit||'بدون واحد'}</dd></div><div className="col-span-2"><dt className="text-muted-foreground">محل نمایش</dt><dd className="mt-1 font-medium">{USAGE_NAMES[field.usage||'both']}</dd></div></dl><div className="border-t border-border pt-4"><p className="text-xs text-muted-foreground">راهنمای تکمیل</p><p className="mt-2 break-words text-sm leading-7">{field.help_text||'برای این فیلد راهنمایی ثبت نشده است.'}</p></div></section>:field?<fieldset disabled={locked||!editable} className="min-w-0 space-y-4 rounded-xl border bg-card p-4"><legend className="sr-only">جزئیات {field.label}</legend><h4 className="font-semibold">جزئیات {field.label}</h4><Field label={`عنوان ${field.label}`}><input className={inputCls} value={field.label} onChange={event=>updateField(index,{label:event.target.value})}/></Field><p className="text-sm text-muted-foreground">{TYPE_LABELS[field.type]}</p><Field label={`واحد ${field.label}`}><input className={inputCls} disabled value={field.unit||''}/></Field><FieldHint>واحد از تعریف فیلد می‌آید؛ برای واحد متفاوت، فیلد جدید تعریف کنید.</FieldHint><label className="flex items-center gap-2 text-sm"><Checkbox className={ruleCheckboxClass} disabled={locked||!editable} checked={field.required} onCheckedChange={checked=>updateField(index,{required:checked===true})}/>تکمیل {field.label} الزامی باشد</label><Field label={`کاربرد ${field.label}`}><UnifiedSelect className={inputCls} value={field.usage||'both'} onChange={event=>updateField(index,{usage:event.target.value as FieldUsage})}>{allowedUsage.map(item=><option value={item} key={item}>{USAGE_NAMES[item]}</option>)}</UnifiedSelect></Field><Field label={`راهنمای ${field.label}`}><textarea className={`${inputCls} resize-none`} value={field.help_text||''} onChange={event=>updateField(index,{help_text:event.target.value})}/></Field>{editable?<div className="flex flex-wrap gap-2"><Btn color="light" disabled={locked||index===0} aria-label={`بالابردن ${field.label}`} onClick={()=>changed(moveField(fields,index,-1))}><ArrowUp className="size-4" aria-hidden="true"/>بالا</Btn><Btn color="light" disabled={locked||index===fields.length-1} aria-label={`پایین‌بردن ${field.label}`} onClick={()=>changed(moveField(fields,index,1))}><ArrowDown className="size-4" aria-hidden="true"/>پایین</Btn><Btn color="light" disabled={locked} aria-label={`حذف ${field.label} از این نسخه`} onClick={()=>changed(fields.filter((_,i)=>i!==index))}><Trash2 className="size-4" aria-hidden="true"/>حذف از فرم</Btn></div>:null}</fieldset>:null}
    </div>
   </TabsContent>
      <TabsContent value="behavior" forceMount hidden={section !== "behavior"} className="mt-4 space-y-5">
        <section aria-label="انتخاب نوع پایه" className="space-y-4 rounded-xl border border-border bg-card p-5">
          <div className="flex items-start gap-3"><Layers3 className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true"/><div className="min-w-0 flex-1"><h3 className="font-semibold">نوع پایه و نسخهٔ قواعد</h3><p className="mt-1 text-sm leading-7 text-muted-foreground">این انتخاب، نقش طرفین و نتیجهٔ معامله را تعیین می‌کند؛ فیلدهای فرم جداگانه تنظیم می‌شوند.</p></div><RuleHelp title="نوع پایه و نسخهٔ قواعد">نسخهٔ قواعدِ نوع پایه با نسخهٔ فرمِ نوع معامله فرق دارد. قواعد مشخص می‌کنند چه کسانی طرف معامله‌اند و پس از نهایی‌شدن چه اتفاقی می‌افتد؛ نسخهٔ فرم، فیلدهای اطلاعاتی را مشخص می‌کند. برای تغییر اتصال، ویرایش فرم را بزنید و یک نسخهٔ منتشرشده از قواعد پایه انتخاب کنید؛ تغییر فقط با ذخیرهٔ نهایی اعمال می‌شود. جزئیات قواعد در بخش «نوع‌های پایه» تنظیم می‌شوند. تنظیم ناسازگاری‌ها و کمیسیون از کارت نوع پایه انجام می‌شود و مستقل از نسخهٔ فرم است؛ کمیسیون قرارداد از اولین امضا ثابت می‌شود.</RuleHelp></div>
          {editable ? <Field label="نسخهٔ قواعد نوع پایه"><UnifiedSelect className={inputCls} disabled={locked} value={behaviorRevision || ""} onChange={event => { setBehaviorRevision(Number(event.target.value)); setDirty(true); setSaved(""); }}><option value="">انتخاب قواعد منتشرشده</option>{behaviorRevisions.filter(revision => revision.status === "PUBLISHED").map(revision => <option key={revision.id} value={revision.id}>{behaviors.find(base => base.id === revision.behavior)?.display_name} · نسخهٔ {revision.version_number.toLocaleString("fa-IR")} قواعد پایه</option>)}</UnifiedSelect></Field> : <div className="border-t border-border pt-3"><p className="font-medium">{selectedBehaviorBase?.display_name || 'نوع پایهٔ متصل به این فرم'}{selectedBehaviorRevision?.version_number != null ? ` · نسخهٔ ${selectedBehaviorRevision.version_number.toLocaleString('fa-IR')} قواعد پایه` : ''}</p><p className="mt-1 text-sm leading-7 text-muted-foreground">طرفین و اثرها از قواعد ثبت‌شده برای همین نسخهٔ فرم خوانده می‌شوند.</p></div>}
        </section>
        <section aria-label="طرفین طبق نسخه رفتار" className="space-y-4"><div className="flex items-center gap-2"><UsersRound className="size-5 text-primary" aria-hidden="true"/><h4 className="font-semibold">طرفین معامله</h4><RuleHelp title="طرفین این فرم">این نقش‌ها از نسخهٔ قواعدِ پایه می‌آیند. حداقل، تعداد افراد لازم برای هر نقش است؛ صفر یعنی اختیاری. نیازمند امضا یعنی افراد این نقش باید در روند قرارداد امضا کنند. برای تغییر تعریف نقش‌ها و تعداد افراد، قواعد نوع پایه را ویرایش کنید؛ اینجا خلاصهٔ قواعد متصل به فرم نمایش داده می‌شود.</RuleHelp></div><div className="grid gap-3 sm:grid-cols-2">{(behavior?.roles || []).map(role => <div className="rounded-xl border border-border bg-card p-4" key={role.code}><p className="text-sm leading-7">{role.label} · حداقل {role.minimum.toLocaleString("fa-IR")} مخاطب · {role.signature ? "نیازمند امضا" : "بدون الزام امضا"}</p>{role.maximum != null ? <p className="mt-1 text-xs text-muted-foreground">حداکثر {role.maximum.toLocaleString('fa-IR')} نفر</p> : null}</div>)}</div>{!behavior?.roles?.length ? <p className="text-sm text-muted-foreground">نقشی در این قواعد تعریف نشده است.</p> : null}</section>
        <section aria-label="اثرهای معامله" className="rounded-xl border border-border bg-card p-5"><div className="flex items-center gap-2"><ScrollText className="size-5 text-primary" aria-hidden="true"/><h4 className="font-semibold">اثرهای معامله</h4><RuleHelp title="اثرهای معامله">این خلاصه نشان می‌دهد پس از نهایی‌شدن معامله، مالکیت چگونه منتقل می‌شود، عرضهٔ ملک و درخواست متقاضی چه وضعیتی پیدا می‌کنند و آیا بدهی کمیسیون خودکار ایجاد می‌شود. صرف انتخاب نوع پایه این عملیات را اجرا نمی‌کند؛ عملیات هنگام نهایی‌شدن معامله و طبق قواعد ثبت‌شده انجام می‌شود.</RuleHelp></div><dl className="mt-4 grid gap-x-6 gap-y-4 text-sm md:grid-cols-2">
          <div><dt className="text-muted-foreground">مالکیت</dt><dd className="mt-1">{behavior?.ownership?.enabled ? "انتقال سهم طبق رفتار این نسخه" : "بدون انتقال خودکار"}</dd></div>
          <div><dt className="text-muted-foreground">عرضه پس از قطعی‌سازی</dt><dd className="mt-1">{({ keep: "حفظ عرضه", stop_linked: "توقف فایل مرتبط", stop_all: "توقف همه فایل‌های ملک", end_period: "پایان دوره و الزام فایل تازه" })[behavior?.ownership?.enabled ? "end_period" : behavior?.supply || "keep"]}</dd></div>
          <div><dt className="text-muted-foreground">تقاضای مرتبط</dt><dd className="mt-1">{behavior?.inquiry === "complete" ? "تکمیل می‌شود" : "باز می‌ماند"}</dd></div>
          <div><dt className="text-muted-foreground">کمیسیون</dt><dd className="mt-1">{currentCommission?.enabled ? selectedBehaviorBase?.commission_config ? "خودکار؛ طبق تنظیم مستقل کمیسیون نوع پایه" : "طبق سیاست و تقسیم بدهی این نسخه" : "بدون ایجاد خودکار کمیسیون"}</dd></div>
        </dl><p className="mt-4 text-xs text-muted-foreground">برای مدیریت جزئیات پایه‌ها، نقش‌ها، نگاشت مالی و کمیسیون از بخش «نوع‌های پایه» و برای تعریف نقش‌ها از «طرفین معامله» استفاده کنید. تغییر پایه، نسخه‌های منتشرشده قبلی را عوض نمی‌کند.</p></section>
      </TabsContent>
  </Tabs>
  {inline?<AccessibleModal open title="تعریف فیلد جدید برای این فرم" subtitle="با تأیید، فیلد به فرم جاری اضافه می‌شود؛ ثبت نهایی با ذخیرهٔ تغییرات فرم است." maxWidthClass="max-w-3xl" onClose={()=>{if(!locked)setPending(()=>()=>setInline(false));}}><CentralTermFieldForm embedded variant="local" busy={locked} onCancel={()=>setPending(()=>()=>setInline(false))} onSave={async body=>{const definition=body as NewFieldDefinition;if(fields.some(item=>item.key===definition.key))throw new Error('این نام انگلیسی در فرم وجود دارد.');const local:BuilderField={...definition,required:false,new_definition:definition,options:definition.options?.map((option,i)=>({value:option.value||`local_${definition.key}_${i}`,label:option.label}))};changed([...fields,local]);setSelectedKey(local.key);setInline(false);}}/></AccessibleModal>:null}
  {editable?<div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4"><Btn disabled={locked||!dirty||inline} onClick={()=>void save()}>{mode==='new'?'ذخیره و فعال‌سازی نسخهٔ جدید':'ذخیره تغییرات'}</Btn><Btn color="light" disabled={locked} onClick={cancel}>انصراف از ویرایش</Btn>{dirty?<span className="text-xs text-muted-foreground">تغییرها هنوز ذخیره نشده‌اند.</span>:null}</div>:null}
  {pending?<AccessibleModal open title="تغییرهای ذخیره‌نشده" onClose={()=>setPending(null)}><p className="mb-4 text-sm">تغییرهای ذخیره‌نشده کنار گذاشته شوند؟</p><div className="flex gap-2"><Btn color="light" onClick={()=>setPending(null)}>ادامه ویرایش</Btn><Btn color="danger" onClick={()=>{setInline(false);pending();setPending(null);}}>کنارگذاشتن تغییرها</Btn></div></AccessibleModal>:null}
 </Card>;
}
