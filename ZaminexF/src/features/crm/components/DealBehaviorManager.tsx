import { useErrorState } from '../../../shared/lib/useErrorState';
import { useToastFeedback } from '../../../shared/lib/useToastFeedback';
import { DealCommissionSettings, type CommissionPolicyOption } from "./DealCommissionSettings";
import { RuleConflictGroups } from "./RuleConflictGroups";
import { PartyRoleCards } from "./PartyRoleCards";
import { RuleHelp, RuleField } from "./RuleHelp";
import { DealResultRules } from "./DealResultRules";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../app/components/ui/tabs";
import { PartyRoleRuleFields, ruleCheckboxClass } from "./PartyRoleRuleFields";
import { Checkbox } from "../../../app/components/ui/checkbox";
import { Layers3, PencilLine, Plus, Power, Settings2, ShieldX, WalletCards } from "lucide-react";
import { Badge } from "../../../shared/components/ui/Badge";
import {AccessibleModal} from './AccessibleModal';
import {FieldHint} from "../../../shared/components/ui/FieldHint";
import {usePermissions} from '../../../shared/lib/permissions';
import {useEffect,useRef,useState} from 'react';
import {UnifiedSelect} from '../../../shared/components/ui/UnifiedSelect';
import {Btn,Card,Field,inputCls} from './CrmUIKit';
import {useLoad} from '../lib/useCrmLoad';
import {post,patch} from '../lib/crmApi';
import type {CentralField} from '../lib/dealFormBuilder';
import {behaviorSummary,emptyBehavior,type BehaviorBase,type BehaviorRevision,type CentralPartyRole,type DealBehaviorPolicy,type PartyRoleDefinition} from '../lib/dealBehavior';
const BASE='/crm/api/deal-behaviors/', REV='/crm/api/deal-behavior-revisions/', ROLE='/crm/api/deal-party-roles/';
export function DealBehaviorManager({csrfToken,canManage,onPublished,onDirty,catalog,view="all"}:{csrfToken:string;canManage:boolean;onPublished:()=>void;onDirty?:(dirty:boolean)=>void;catalog?:CentralField[];view?:"all"|"bases"|"roles"}) {
 const {can}=usePermissions();
 const {data,loading,error,reload}=useLoad([BASE,REV,ROLE,...(canManage?['/basics/api/term-fields/?all=1']:[]),...(canManage&&can('finance.view')?['/crm/api/commission-policies/','/crm/api/deal-types/']:[])],csrfToken);
 const bases=(data[BASE]||[]) as BehaviorBase[], revisions=(data[REV]||[]) as BehaviorRevision[], roles=(data[ROLE]||[]) as CentralPartyRole[];
 const [selected,setSelected]=useState<BehaviorRevision|null>(null),[policy,setPolicy]=useState<DealBehaviorPolicy>(emptyBehavior),[dirty,setDirty]=useState(false),[busy,setBusy]=useState(false),[failure,setFailure]=useErrorState(''),setMessage=useToastFeedback();
 const [baseModal,setBaseModal]=useState<{base:BehaviorBase;kind:'edit'|'status'|'conflicts'|'commission'}|null>(null);
 const [liveCommission,setLiveCommission]=useState<DealBehaviorPolicy['commission']>({enabled:false,allocation_mode:'per_role',debtors:[]});
 const [liveConflictGroups,setLiveConflictGroups]=useState<string[]>([]);
 const [baseDirty,setBaseDirty]=useState(false);
 const [behaviorBase,setBehaviorBase]=useState<BehaviorBase|null>(null);
 const [pendingClose,setPendingClose]=useState<'base'|'behavior'|'role'|null>(null);
 const [roleEditor,setRoleEditor]=useState<{role:PartyRoleDefinition|null;originalCode?:string;changed:boolean}|null>(null);
 const [roleFailure,setRoleFailure]=useState('');
 const [rulesSection,setRulesSection]=useState('parties');
 const [newRulesVersion,setNewRulesVersion]=useState(false);
 const savingRules=useRef(false);
 const [centralRoleDirty,setCentralRoleDirty]=useState(false);
 const hasChanges=centralRoleDirty||dirty||newRulesVersion||baseDirty||Boolean(roleEditor?.changed);
 useEffect(()=>{onDirty?.(hasChanges);return()=>onDirty?.(false);},[hasChanges,onDirty]);
 useEffect(()=>{if(!hasChanges)return;const guard=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',guard);return()=>window.removeEventListener('beforeunload',guard);},[hasChanges]);
 const [createForm,setCreateForm]=useState<'role'|'base'|null>(null);
 const [roleCode,setRoleCode]=useState(()=> 'role_'+crypto.randomUUID().replace(/-/g,''));
 const editable=canManage&&Boolean(selected&&(selected.status==='DRAFT'||selected.is_editable===true||newRulesVersion));
 function change(next:DealBehaviorPolicy){setPolicy(next);setDirty(true);setMessage('');}
 function removeRole(code:string){
  if(!editable||busy)return;
  change({...policy,roles:policy.roles.filter(role=>role.code!==code),ownership:{...policy.ownership,from_roles:policy.ownership.from_roles.filter(item=>item!==code),to_roles:policy.ownership.to_roles.filter(item=>item!==code),...(policy.ownership.positive_roles?{positive_roles:policy.ownership.positive_roles.filter(item=>item!==code)}:{})},commission:{...policy.commission,debtors:policy.commission.debtors.filter(item=>item.role!==code)}});
 }
 function chooseRole(role:CentralPartyRole){setRoleFailure('');setRoleEditor({changed:true,role:{code:role.code,label:role.display_name,group:'independent',source:'manual',minimum:0,maximum:null,required_at:'signature',signature:true,locked:false,allow_multiple_groups:false,required_fields:[]}});}
 function applyRole(){
  if(!roleEditor?.role||!editable||busy)return;
  const role=roleEditor.role;
  if(!Number.isInteger(role.minimum)||role.minimum<0||role.minimum>100||(role.maximum!==null&&(!Number.isInteger(role.maximum)||role.maximum<role.minimum||role.maximum>100))){setRoleFailure('تعداد افراد باید عدد صحیح بین صفر تا صد باشد؛ حداکثر نباید از حداقل کمتر باشد.');return;}
  if(!roleEditor.originalCode&&(!roles.some(item=>item.code===role.code&&item.is_active)||policy.roles.some(item=>item.code===role.code))){setRoleFailure('این نقش دیگر قابل افزودن نیست؛ نقش دیگری انتخاب کنید.');return;}
  change({...policy,roles:roleEditor.originalCode?policy.roles.map(item=>item.code===roleEditor.originalCode?role:item):[...policy.roles,role]});setRoleEditor(null);setRoleFailure('');
 }
 async function mutate(url:string,body:Record<string,unknown>,method:'post'|'patch'='post') {setBusy(true);setFailure('');try{const row=await(method==='post'?post:patch)(csrfToken,url,body);await reload();return row;}catch(e){setFailure(e instanceof Error?e.message:'ذخیره انجام نشد؛ ورودی‌ها حفظ شدند.');return null;}finally{setBusy(false);}}
 function open(row:BehaviorRevision){if(dirty){setFailure('ابتدا تغییرهای پیش‌نویس جاری را ذخیره یا با دکمه کنارگذاشتن پاک کنید.');return;}setSelected(row);setPolicy(structuredClone(row.policy));setFailure('');}
 function closeEditor(target:'base'|'behavior'|'role') {
  if(busy)return;
  if((target==='base'&&baseDirty)||(target==='behavior'&&dirty)||(target==='role'&&roleEditor?.changed)){setPendingClose(target);return;}
  finishClose(target);
 }
 function finishClose(target:'base'|'behavior'|'role') {
  if(target==='role'){setRoleEditor(null);setRoleFailure('');setPendingClose(null);return;}
  if(target==='base'){setBaseModal(null);setBaseDirty(false);}else{setBehaviorBase(null);setSelected(null);setDirty(false);setNewRulesVersion(false);}
  setPendingClose(null);setFailure('');
 }
 function openBehavior(base:BehaviorBase) {
  if(dirty||baseDirty)return;
  const entries=revisions.filter(row=>row.behavior===base.id).sort((a,b)=>b.version_number-a.version_number);
  const row=entries.find(item=>item.status==='DRAFT')||entries[0];
  setNewRulesVersion(false);setRulesSection('parties');setMessage('');setBehaviorBase(base);setSelected(row??null);setPolicy(row?structuredClone(row.policy):emptyBehavior());setFailure('');
 }
 async function saveRules(){
  if(!selected||!editable||savingRules.current)return;
  savingRules.current=true;
  try{
   let target=selected;
   if(newRulesVersion){
    const copied=await mutate(`${REV}${selected.id}/copy/`,{});
    if(!copied)return;
    target=copied as unknown as BehaviorRevision;
    setSelected(target);setNewRulesVersion(false);
   }
   const row=await mutate(`${REV}${target.id}/`,{policy,revision:target.revision},'patch');
   if(row){setSelected(row as unknown as BehaviorRevision);setPolicy((row as unknown as BehaviorRevision).policy);setDirty(false);setMessage((row as unknown as BehaviorRevision).status==='PUBLISHED'?'قواعد همین نسخهٔ منتشرشده اصلاح شد؛ شمارهٔ نسخه تغییر نکرد.':'قواعد ذخیره شد؛ فعال‌شدن نسخه با اعتبارسنجی و انتشار انجام می‌شود.');onPublished();}
  }finally{savingRules.current=false;}
 }
 const fields=catalog??((data['/basics/api/term-fields/?all=1']||[]) as CentralField[]);
 return <Card variant="layout" className="space-y-4">{view==='all'?<h3 className="font-bold">نوع‌های پایه و نقش‌های طرفین</h3>:null}<FieldHint>{view==='roles'?'نقش‌های طرفین قرارداد را اینجا تعریف کنید؛ این نقش‌ها با نقش و مجوز کارکنان متفاوت‌اند. نقش‌های هر پایه را در تنظیم همان پایه انتخاب کنید.':'نوع پایه، قواعد مشترک طرفین، امضا و نتیجهٔ نهایی‌شدن معامله را مشخص می‌کند. در بخش «انواع معامله»، فرم و فیلدهای هر نوع را می‌چینید و پایهٔ آن را انتخاب می‌کنید.'}</FieldHint>
 {loading?<p role="status">در حال دریافت تعریف‌ها…</p>:null}{error||failure?<p role="alert" className="text-sm text-destructive">{failure||error}</p>:null}
 {canManage?<div className="flex flex-wrap justify-end gap-2">{view!=='roles'?<Btn disabled={busy} onClick={()=>{setFailure('');setCreateForm('base');}}><span className="inline-flex items-center gap-2"><Plus className="size-4" aria-hidden="true"/>نوع پایه جدید</span></Btn>:null}{view!=='bases'?<Btn disabled={busy} onClick={()=>{setFailure('');setCreateForm('role');}}><Plus className="size-4" aria-hidden="true"/>نقش طرف قرارداد جدید</Btn>:null}</div>:null}
 {createForm?<AccessibleModal open title={createForm==='role'?'نقش طرف قرارداد جدید':'نوع پایه جدید'} onClose={()=>{if(!busy)setCreateForm(null);}}>{failure?<p role="alert" className="mb-3 text-sm text-destructive">{failure}</p>:null}{createForm==='role'?<form noValidate className="space-y-2" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget,values=new FormData(form);const title=String(values.get('role_title')||'').trim();if(!title){setFailure('نام فارسی نقش را وارد کنید.');return;}if(await mutate(ROLE,{display_name:title,code:roleCode.trim()})){setCreateForm(null);form.reset();setRoleCode('role_'+crypto.randomUUID().replace(/-/g,''));setMessage('نقش ساخته شد؛ اکنون می‌توانید آن را در تنظیم نوع پایه انتخاب کنید.');}}}><Field label="نام فارسی نقش تازه"><input className={inputCls} name="role_title"/></Field><Field label="نام انگلیسی نقش تازه"><input dir="ltr" className={inputCls} value={roleCode} onChange={e=>setRoleCode(e.target.value)}/></Field><Btn type="submit" disabled={busy}>ساخت نقش طرف قرارداد</Btn></form>:<form noValidate className="space-y-2" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget,values=new FormData(form);const title=String(values.get('base_title')||'').trim();if(!title){setFailure('نام فارسی نوع پایه را وارد کنید.');return;}const base=await mutate(BASE,{display_name:title});if(base){const row=await mutate(REV,{behavior:base.id,policy:emptyBehavior()});if(row){setBehaviorBase(base as unknown as BehaviorBase);setSelected(row as unknown as BehaviorRevision);setPolicy(emptyBehavior());setDirty(false);setCreateForm(null);form.reset();}}}}><Field label="نام فارسی نوع پایه تازه"><input className={inputCls} name="base_title"/></Field><Btn type="submit" disabled={busy||dirty}>ساخت پایه و پیش‌نویس قواعد</Btn></form>}</AccessibleModal>:null}
 {view!=='bases'?<section aria-label="نقش‌های طرفین معامله"><PartyRoleCards roles={roles} canManage={canManage} busy={busy} error={failure} onDirty={setCentralRoleDirty} onSave={async(role,body)=>{const saved=await mutate(`${ROLE}${role.id}/`,{...body,revision:role.revision},'patch');if(saved){setMessage('نقش ذخیره شد.');onPublished();}return Boolean(saved);}}/>{!loading&&!roles.length?<p className="text-sm text-muted-foreground">هنوز نقشی برای طرفین معامله تعریف نشده است.</p>:null}</section>:null}
 <div hidden={view==='roles'} className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
 {bases.map(base=>{
  const entries=revisions.filter(row=>row.behavior===base.id);
  return <Card key={base.id} className="flex min-w-0 flex-col gap-4">
   <div className="flex items-start gap-3"><span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Layers3 className="size-5" aria-hidden="true"/></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-2"><h3 className="min-w-0 flex-1 break-words text-base font-bold">{base.display_name}</h3>{canManage?<Btn color="light" disabled={busy} aria-label={`ویرایش نام ${base.display_name}`} onClick={()=>{setFailure('');setMessage('');setBaseDirty(false);setBaseModal({base,kind:'edit'});}}><span className="inline-flex items-center gap-1.5"><PencilLine className="size-4" aria-hidden="true"/>ویرایش نام</span></Btn>:null}</div><div className="mt-2"><Badge label={base.is_active?'فعال':'غیرفعال'} variant={base.is_active?'success':'muted'} dot/></div></div></div>
   <p className="break-words text-sm leading-6 text-muted-foreground">{base.description||'برای این پایه توضیحی ثبت نشده است.'}</p>
   <dl className="grid grid-cols-2 gap-3 text-sm"><div><dt className="text-xs text-muted-foreground">نسخه منتشرشده</dt><dd className="mt-1 font-semibold">{entries.filter(row=>row.status==='PUBLISHED').length.toLocaleString('fa-IR')}</dd></div><div><dt className="text-xs text-muted-foreground">پیش‌نویس</dt><dd className="mt-1 font-semibold">{entries.filter(row=>row.status==='DRAFT').length.toLocaleString('fa-IR')}</dd></div></dl>
   <div className="mt-auto grid grid-cols-2 gap-2 border-t border-border pt-3 [&>button]:w-full">
    {canManage?<><Btn color="light" disabled={busy} aria-label={`${base.is_active?'غیرفعال‌کردن':'فعال‌کردن'} ${base.display_name}`} onClick={()=>{setFailure('');setMessage('');setBaseDirty(false);setBaseModal({base,kind:'status'});}}><span className="inline-flex items-center gap-1.5"><Power className="size-4" aria-hidden="true"/>{base.is_active?'غیرفعال‌کردن':'فعال‌کردن'}</span></Btn></>:null}
    <div className={`${canManage?'':'col-span-2'} [&>button]:w-full`}><Btn disabled={busy} aria-label={`${canManage?'قواعد معامله':'مشاهده قواعد معامله'} ${base.display_name}`} onClick={()=>openBehavior(base)}><span className="inline-flex items-center gap-1.5"><Settings2 className="size-4" aria-hidden="true"/>{canManage?'قواعد معامله':'مشاهده قواعد معامله'}</span></Btn></div>
    <div className="[&>button]:w-full"><Btn color="light" disabled={busy} aria-label={`کمیسیون ${base.display_name}`} onClick={()=>{setFailure('');setBaseDirty(false);setLiveCommission(structuredClone(base.commission_config??entries.find(row=>row.status==='PUBLISHED')?.policy.commission??{enabled:false,allocation_mode:'per_role',debtors:[]}));setBaseModal({base,kind:'commission'});}}><WalletCards className="size-4" aria-hidden="true"/>کمیسیون</Btn></div>
    <div className="[&>button]:w-full"><Btn color="light" disabled={busy} aria-label={`ناسازگاری ${base.display_name}`} onClick={()=>{setFailure('');setBaseDirty(false);setLiveConflictGroups([...(base.conflict_groups??[])]);setBaseModal({base,kind:'conflicts'});}}><ShieldX className="size-4" aria-hidden="true"/>ناسازگاری</Btn></div>
   </div>
  </Card>;
 })}
 {!loading&&!bases.length?<Card><p className="text-sm text-muted-foreground">هنوز نوع پایه‌ای ساخته نشده است.</p></Card>:null}
 </div>
 {baseModal?<AccessibleModal open title={`${baseModal.kind==='commission'?'کمیسیون':baseModal.kind==='conflicts'?'ناسازگاری':baseModal.kind==='edit'?'ویرایش نام و شرح':baseModal.base.is_active?'غیرفعال‌کردن':'فعال‌کردن'} ${baseModal.base.display_name}`} onClose={()=>closeEditor('base')}>
  {failure?<p role="alert" className="mb-4 text-sm text-destructive">{failure}</p>:null}
  {baseModal.kind==='edit'?<form noValidate className="space-y-4" onChange={()=>setBaseDirty(true)} onSubmit={async e=>{
   e.preventDefault();if(busy)return;
   const values=new FormData(e.currentTarget),title=String(values.get('title')||'').trim();
   if(!title){setFailure('نام فارسی نوع پایه را وارد کنید.');return;}
   if(await mutate(`${BASE}${baseModal.base.id}/`,{revision:baseModal.base.revision,display_name:title,description:String(values.get('description')||'')},'patch')){setBaseDirty(false);setBaseModal(null);setMessage('نام و شرح پایه ذخیره شد.');onPublished();}
  }}><Field label="نام فارسی پایه"><input className={inputCls} name="title" defaultValue={baseModal.base.display_name} disabled={busy}/></Field><Field label="شرح پایه"><input className={inputCls} name="description" defaultValue={baseModal.base.description} disabled={busy}/></Field><div className="flex gap-2"><Btn type="submit" disabled={busy}>ذخیره نام و شرح پایه</Btn><Btn color="light" disabled={busy} onClick={()=>closeEditor('base')}>انصراف</Btn></div></form>:baseModal.kind==='commission'?<div className="space-y-5"><p className="text-sm leading-7 text-muted-foreground">کمیسیون مستقل از نسخهٔ قواعد قابل تغییر است. تنظیم جدید پیش از اولین امضای قرارداد خوانده می‌شود؛ قراردادهای امضاشده و مطالبات قبلی تغییر نمی‌کنند.</p><DealCommissionSettings value={liveCommission} roles={revisions.find(row=>row.behavior===baseModal.base.id&&row.status==='PUBLISHED')?.policy.roles||[]} policies={(data['/crm/api/commission-policies/']||[]) as CommissionPolicyOption[]} types={data['/crm/api/deal-types/']||[]} disabled={!canManage||busy} onChange={value=>{setLiveCommission(value);setBaseDirty(true);}}/><div className="flex gap-2 border-t border-border pt-4">{canManage?<Btn disabled={busy||!baseDirty} onClick={async()=>{const config={...liveCommission,allocation_mode:'per_role',debtors:liveCommission.debtors.map(({role,split})=>({role,split}))};if(await mutate(`${BASE}${baseModal.base.id}/`,{revision:baseModal.base.revision,commission_config:config},'patch')){setBaseDirty(false);setBaseModal(null);setMessage('تنظیم کمیسیون ذخیره شد؛ سوابق امضاشده تغییر نکردند.');onPublished();}}}>ذخیره تنظیم کمیسیون</Btn>:null}<Btn color="light" onClick={()=>closeEditor('base')}>{canManage?'انصراف':'بستن'}</Btn></div></div>:baseModal.kind==='conflicts'?<div className="space-y-5"><p className="text-sm leading-7 text-muted-foreground">این تنظیم مستقل از نسخهٔ قواعد است و پس از اتصال فرم هم قابل تغییر است. ذخیره به‌تنهایی مذاکره‌ای را نمی‌بندد؛ تنظیم فعلی در قطعی‌سازی بعدی بررسی می‌شود. قراردادهای نهایی‌شده تغییر نمی‌کنند.</p><RuleConflictGroups value={liveConflictGroups} initialValue={baseModal.base.conflict_groups??[]} bases={bases} revisions={[]} currentBaseId={baseModal.base.id} disabled={!canManage||busy} onChange={groups=>{setLiveConflictGroups(groups);setBaseDirty(true);}}/><div className="flex gap-2 border-t border-border pt-4">{canManage?<Btn disabled={busy||!baseDirty} onClick={async()=>{if(await mutate(`${BASE}${baseModal.base.id}/`,{revision:baseModal.base.revision,conflict_groups:liveConflictGroups},'patch')){setBaseDirty(false);setBaseModal(null);setMessage('ناسازگاری ذخیره شد؛ در قطعی‌سازی بعدی بررسی می‌شود.');onPublished();}}}>ذخیره ناسازگاری</Btn>:null}<Btn color="light" disabled={busy} onClick={()=>closeEditor('base')}>{canManage?'انصراف':'بستن'}</Btn></div></div>:<div className="space-y-4">
   <p className="text-sm leading-7">{baseModal.base.is_active?'با غیرفعال‌کردن این پایه، برای استفاده‌های تازه قابل انتخاب نخواهد بود. اطلاعات و نسخه‌های قبلی حفظ می‌شوند.':'این پایه برای استفاده‌های تازه دوباره قابل انتخاب می‌شود؛ انتخاب در معامله همچنان به نسخه منتشرشده نیاز دارد.'}</p>
   <div className="flex gap-2"><Btn color="light" disabled={busy} onClick={()=>closeEditor('base')}>انصراف</Btn><Btn disabled={busy} onClick={async()=>{if(await mutate(`${BASE}${baseModal.base.id}/`,{revision:baseModal.base.revision,is_active:!baseModal.base.is_active},'patch')){setBaseModal(null);setMessage('وضعیت پایه تغییر کرد.');onPublished();}}}>{baseModal.base.is_active?'غیرفعال‌کردن پایه':'فعال‌کردن پایه'}</Btn></div>
  </div>}
 </AccessibleModal>:null}
 {behaviorBase?<AccessibleModal open title={`${canManage?'قواعد معامله':'مشاهده قواعد معامله'} ${behaviorBase.display_name}`} subtitle="قواعد تا پیش از اتصال به فرم معامله قابل اصلاح‌اند؛ پس از اتصال، نسخهٔ جدید بسازید." maxWidthClass="max-w-5xl" onClose={()=>closeEditor('behavior')}>
 {failure?<p role="alert" className="mb-4 text-sm text-destructive">{failure}</p>:null}
 
 {selected?<div className="space-y-4">
 <div className="flex flex-wrap items-end justify-between gap-3"><div className="w-full max-w-sm"><Field label={`نسخهٔ قواعدِ پایهٔ «${behaviorBase.display_name}»`}><UnifiedSelect className={inputCls} value={selected.id} disabled={busy||dirty} onChange={e=>{const row=revisions.find(item=>item.id===Number(e.target.value)&&item.behavior===behaviorBase.id);if(row)open(row);}}>{[...revisions.filter(row=>row.behavior===behaviorBase.id&&row.id!==selected.id),selected].sort((a,b)=>b.version_number-a.version_number).map(row=><option key={row.id} value={row.id}>نسخهٔ {row.version_number.toLocaleString('fa-IR')} قواعدِ پایهٔ «{behaviorBase.display_name}» · {row.status==='PUBLISHED'?'منتشرشده':'پیش‌نویس'}</option>)}</UnifiedSelect></Field></div>{canManage&&!newRulesVersion?<Btn color="light" disabled={busy||dirty} onClick={()=>{setNewRulesVersion(true);setDirty(true);setMessage('نسخهٔ جدید در حال آماده‌سازی است؛ تا ذخیره، چیزی در سرور ساخته نمی‌شود.');}}>ساخت نسخهٔ جدید قواعد</Btn>:null}</div>
 {!editable?<div role="note" className="rounded-xl border border-border bg-surface-muted p-4 text-sm leading-7"><p className="font-semibold">فقط مشاهدهٔ قواعد</p><p>{!canManage?'حساب شما اجازه ویرایش این قواعد را ندارد.':selected.usage_count?`این نسخه به فرم معامله وصل شده است (${selected.usage_count.toLocaleString('fa-IR')} نسخهٔ فرم). برای تغییر، نسخهٔ جدید بسازید.`:'اطلاعات مجوز ویرایش این نسخه دریافت نشده است؛ صفحه را تازه‌سازی کنید یا نسخهٔ جدید بسازید.'}</p></div>:<p className="text-sm text-muted-foreground">{selected.status==='PUBLISHED'&&!newRulesVersion?'این نسخه هنوز به هیچ فرم معامله‌ای وصل نشده و قابل اصلاح است. ذخیره، همین نسخهٔ منتشرشده را تغییر می‌دهد؛ شمارهٔ نسخه ثابت می‌ماند.':'تغییرهای این فرم فقط با دکمهٔ «ذخیره قواعد» در سرور ذخیره می‌شوند.'}</p>}
 <Tabs dir="rtl" value={rulesSection} onValueChange={setRulesSection} activationMode="manual">
 <TabsList aria-label="بخش‌های قواعد معامله" className="grid h-auto w-full grid-cols-2 gap-1 p-1 sm:grid-cols-4"><TabsTrigger value="parties" className="min-h-11 whitespace-normal">طرفین</TabsTrigger><TabsTrigger value="result" className="min-h-11 whitespace-normal">نتیجهٔ معامله</TabsTrigger><TabsTrigger value="amounts" className="min-h-11 whitespace-normal">مبالغ و مدت</TabsTrigger><TabsTrigger value="commission" className="min-h-11 whitespace-normal">کمیسیون</TabsTrigger></TabsList>
 <TabsContent value="parties" forceMount hidden={rulesSection!=='parties'} className="pt-3">
 <section aria-label="طرفین معامله" className="space-y-3">
  <FieldHint>نقش‌های لازم برای این پایه را مشخص کنید؛ مثلاً فروشنده، خریدار یا شاهد. در جزئیات هر نقش، تعداد افراد و الزام امضا را تعیین می‌کنید. تغییر اینجا، تعریف اصلی نقش در بخش طرفین معامله را عوض نمی‌کند.</FieldHint>
  <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">طرفین معامله</h3><p className="mt-1 text-xs text-muted-foreground">نقش و تعداد افراد هر طرف را ببینید؛ جزئیات هر نقش جدا باز می‌شود.</p></div>{editable?<Btn disabled={busy} onClick={()=>{setRoleFailure('');setRoleEditor({role:null,changed:false});}}><span className="inline-flex items-center gap-2"><Plus className="size-4" aria-hidden="true"/>افزودن نقش جدید</span></Btn>:null}</div>
  {policy.roles.map((role,index)=><div key={role.code} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
   <div className="min-w-0"><h4 className="break-words font-semibold">{role.label}</h4><p className="mt-1 text-sm text-muted-foreground">{{supplier:'عرضه‌کننده',applicant:'متقاضی',independent:'همراه مستقل'}[role.group]} · حداقل {role.minimum.toLocaleString('fa-IR')} نفر{role.maximum!==null?`، حداکثر ${role.maximum.toLocaleString('fa-IR')} نفر`:''} · {role.signature?'نیازمند امضا':'بدون الزام امضا'}</p></div>
   <div className="flex flex-wrap gap-2">{editable?<Btn color="light" disabled={busy||index===0} aria-label={`بالابردن ${role.label}`} onClick={()=>{const next=[...policy.roles];[next[index-1],next[index]]=[next[index],next[index-1]];change({...policy,roles:next});}}>بالا</Btn>:null}<Btn color="light" disabled={busy} aria-label={`${editable?'ویرایش نقش':'مشاهده جزئیات نقش'} ${role.label}`} onClick={()=>{setRoleFailure('');setRoleEditor({role:structuredClone(role),originalCode:role.code,changed:false});}}>{editable?'ویرایش نقش':'مشاهده جزئیات'}</Btn>{editable?<Btn color="light" disabled={busy} aria-label={`حذف ${role.label} از این قواعد`} onClick={()=>removeRole(role.code)}>حذف از این قواعد</Btn>:null}</div>
  </div>)}
  {!policy.roles.length?<p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">هنوز نقشی به این قواعد اضافه نشده است.</p>:null}
 </section>
 </TabsContent>
 <TabsContent value="result" forceMount hidden={rulesSection!=='result'} className="pt-3">
 <DealResultRules key={selected.id} policy={policy} disabled={!editable||busy} onChange={change}/>
 </TabsContent>
 <TabsContent value="amounts" forceMount hidden={rulesSection!=='amounts'} className="pt-3">
 <fieldset className="space-y-3"><legend className="font-semibold">مبالغ و مدت معامله</legend><FieldHint>مشخص کنید هر مبلغ یا تاریخ از کدام فیلد فرم معامله خوانده شود؛ مثلاً «مبلغ کل معامله» از فیلد «ثمن معامله». برای مبلغ یا تاریخ نامرتبط، «استفاده نمی‌شود» یا «تاریخی تعیین نشده» را نگه دارید. فیلد انتخاب‌شده باید در فرم نوع معامله هم وجود داشته باشد.</FieldHint><div className="grid gap-3 md:grid-cols-3">{[['sale_price','مبلغ کل معامله'],['deposit','ودیعه'],['monthly_rent','اجاره ماهانه'],['down_payment','پیش‌پرداخت'],['owner_share','درصد سهم'],['commission_base','مبلغ مبنای کمیسیون']].map(([key,label])=><RuleField label={label} key={key}><UnifiedSelect disabled={!editable||busy} className={inputCls} value={policy.financial_mapping[key]||''} onChange={e=>{const mapping={...policy.financial_mapping};if(e.target.value)mapping[key]=e.target.value;else delete mapping[key];change({...policy,financial_mapping:mapping});}}><option value="">استفاده نمی‌شود</option>{fields.filter(f=>f.is_active&&['integer','decimal'].includes(f.type)&&f.unit===(key==='owner_share'?'درصد':'تومان')).map(f=><option key={f.key} value={f.key}>{f.label}</option>)}</UnifiedSelect></RuleField>)}{[['start','شروع مدت'],['end','پایان مدت']].map(([key,label])=><RuleField label={label} key={key}><UnifiedSelect disabled={!editable||busy} className={inputCls} value={policy.duration[key]||''} onChange={e=>{const duration={...policy.duration};if(e.target.value)duration[key]=e.target.value;else delete duration[key];change({...policy,duration});}}><option value="">تاریخی تعیین نشده</option>{fields.filter(f=>f.is_active&&f.type==='date').map(f=><option key={f.key} value={f.key}>{f.label}</option>)}</UnifiedSelect></RuleField>)}</div></fieldset>
 </TabsContent>
 <TabsContent value="commission" forceMount hidden={rulesSection!=='commission'} className="pt-3">
 <DealCommissionSettings value={behaviorBase.commission_config??policy.commission} roles={policy.roles} policies={(data['/crm/api/commission-policies/']||[]) as CommissionPolicyOption[]} types={data['/crm/api/deal-types/']||[]} disabled onChange={()=>{}}/>
 <p className="mt-3 text-xs leading-7 text-muted-foreground">این بخش خلاصهٔ کمیسیون است؛ برای تغییر از دکمهٔ مستقل «کمیسیون» روی کارت نوع پایه استفاده کنید. تنظیم مستقل برای قراردادهای بدون امضا اولویت دارد.</p>
 </TabsContent>
 </Tabs>
 <p role="status" className="rounded-xl bg-surface-muted p-3 text-sm leading-7">{behaviorSummary(policy)}</p>
 {editable?<div className="flex flex-wrap gap-2"><Btn disabled={busy||!dirty} onClick={()=>void saveRules()}>{newRulesVersion?'ذخیره نسخهٔ جدید قواعد':'ذخیره قواعد'}</Btn>{selected.status==='DRAFT'?<Btn disabled={busy||dirty||newRulesVersion||!policy.roles.length} onClick={async()=>{const row=await mutate(`${REV}${selected.id}/publish/`,{revision:selected.revision});if(row){setSelected(row as unknown as BehaviorRevision);setPolicy((row as unknown as BehaviorRevision).policy);setMessage('قواعد منتشر شد؛ اکنون آن را در نسخه معامله انتخاب کنید.');onPublished();}}}>اعتبارسنجی و انتشار قواعد</Btn>:null}<Btn color="light" disabled={busy||!dirty} onClick={()=>{setPolicy(structuredClone(selected.policy));setDirty(false);setNewRulesVersion(false);}}>کنارگذاشتن تغییرهای قواعد</Btn></div>:<p className="text-sm">{selected.status==='PUBLISHED'?'این نسخه به فرم معامله وصل است؛ برای تغییر، نسخهٔ جدید بسازید.':'این نسخه فقط قابل مشاهده است.'}</p>}</div>:<div className="space-y-4"><p className="text-sm text-muted-foreground">هنوز نسخه قواعدی برای این پایه تعریف نشده است.</p>{canManage?<Btn disabled={busy} onClick={async()=>{const row=await mutate(REV,{behavior:behaviorBase.id,policy:emptyBehavior()});if(row)open(row as unknown as BehaviorRevision);}}>ساخت پیش‌نویس قواعد</Btn>:null}</div>}
 </AccessibleModal>:null}
 {roleEditor?<AccessibleModal open title={roleEditor.originalCode?`${editable?'ویرایش نقش':'جزئیات نقش'} ${roleEditor.role?.label}`:'افزودن نقش به قواعد'} subtitle="تأیید این پنجره فقط فرم جاری را تغییر می‌دهد؛ ثبت در سرور با ذخیره قواعد انجام می‌شود." maxWidthClass="max-w-3xl" onClose={()=>closeEditor('role')}>
  {roleFailure?<p role="alert" className="mb-4 text-sm text-destructive">{roleFailure}</p>:null}
  {!roleEditor.originalCode?<section aria-label="نقش‌های قابل افزودن" className="mb-5 space-y-3"><h3 className="text-sm font-semibold">نقش مورد نظر را انتخاب کنید</h3><div className="flex flex-wrap gap-2">{roles.filter(role=>role.is_active&&!policy.roles.some(item=>item.code===role.code)).map(role=><button key={role.code} type="button" aria-pressed={roleEditor.role?.code===role.code} onClick={()=>chooseRole(role)} className="min-h-11 rounded-xl border border-border bg-card px-4 py-2 text-sm font-semibold hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary">{role.display_name}</button>)}</div>{!roles.some(role=>role.is_active&&!policy.roles.some(item=>item.code===role.code))?<p className="text-sm text-muted-foreground">نقش دیگری برای افزودن وجود ندارد. تعریف نقش تازه در تب «طرفین معامله» انجام می‌شود.</p>:null}</section>:null}
  {roleEditor.role?<PartyRoleRuleFields role={roleEditor.role} disabled={!editable||busy} onChange={next=>setRoleEditor(current=>current?.role?{...current,role:{...current.role,...next},changed:true}:current)}/>:null}
  <div className="mt-5 flex flex-wrap gap-2 border-t border-border pt-4">{editable?<Btn disabled={!roleEditor.role||busy} onClick={applyRole}>{roleEditor.originalCode?'اعمال تغییرات در فرم':'افزودن نقش به فرم'}</Btn>:null}<Btn color="light" disabled={busy} onClick={()=>closeEditor('role')}>{editable?'انصراف':'بستن جزئیات'}</Btn></div>
 </AccessibleModal>:null}
 {pendingClose?<AccessibleModal open title="تغییرهای ذخیره‌نشده" onClose={()=>setPendingClose(null)}><p className="mb-4 text-sm">با بستن پنجره، تغییرهای ذخیره‌نشده کنار گذاشته می‌شوند.</p><div className="flex gap-2"><Btn color="light" onClick={()=>setPendingClose(null)}>ادامه ویرایش</Btn><Btn color="danger" onClick={()=>finishClose(pendingClose)}>کنارگذاشتن تغییرها و بستن</Btn></div></AccessibleModal>:null}
 </Card>;
}
