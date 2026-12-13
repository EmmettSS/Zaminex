import { useErrorState } from "../../../shared/lib/useErrorState";
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { apiFetch, readJson, apiErrorMessage } from '../../../shared/lib/apiClient';
import { PropertyFileExplorer } from '../../propertyFiles/components/PropertyFileExplorer';
import { PropertyFileDetailModal } from '../../propertyFiles/components/PropertyFileDetailModal';
import type { Page } from '../../../shared/lib/types';
import { MatchPanel } from './MatchPanel';
import { Btn, Field, inputCls } from './CrmUIKit';
import {AccessibleModal} from './AccessibleModal';
import {UnifiedSelect} from '../../../shared/components/ui/UnifiedSelect';
import type {MatchResult} from '../lib/commercialDomain';

type Props = ComponentProps<typeof MatchPanel> & {inquiryId: number; csrfToken: string; navigate?: (page:Page,id?:string|number)=>void; blockedReason?: string; matchesLoading?: boolean; matchesError?: string; onReloadMatches?: () => void};
export function IntroductionFilePicker({inquiryId,csrfToken,navigate=()=>undefined,matchesLoading,matchesError,onReloadMatches,blockedReason,...panel}:Props) {
  const [mode,setMode]=useState('matches');
  const [needChoice,setNeedChoice]=useState<{listing:number;needs:{id:number;label:string}[]}|null>(null);
  const [chosenNeed,setChosenNeed]=useState('');
  const [detailPreference,setDetailPreference]=useState<number|undefined>();
  const [detailId,setDetailId]=useState<number|null>(null);
  const [checking,setChecking]=useState(false);
  const [error,setError]=useErrorState('');
  const controller=useRef<AbortController|null>(null);
  const sequence=useRef(0);
  useEffect(()=>{controller.current?.abort();sequence.current++;setMode('matches');setDetailId(null);setNeedChoice(null);setChosenNeed('');setChecking(false);setError('');return()=>{controller.current?.abort();sequence.current++;};},[inquiryId]);
  async function select(id:number,preference?:number) {
    if(!panel.offerable || panel.busy)return;
    controller.current?.abort();const request=new AbortController();controller.current=request;const token=++sequence.current;
    setChecking(true);setError('');
    try {
      const response=await apiFetch(`/crm/api/inquiries/${inquiryId}/available-listings/?listing_id=${id}${preference!=null?`&preference=${preference}`:''}`,{method:'GET',signal:request.signal},csrfToken);
      const result=await readJson(response);
      if(token!==sequence.current)return;
      if(!response.ok)throw new Error(apiErrorMessage(result, 'بررسی شرایط فایل انجام نشد؛ دوباره فایل را انتخاب کنید.'));
      if(!Array.isArray(result?.results))throw new Error('بررسی شرایط فایل انجام نشد؛ دوباره فایل را انتخاب کنید.');
      const candidates=(result.results as MatchResult[]).filter(item=>item.property_file_id===id);
      const identified=candidates.filter(item=>item.preference!=null);
      let inferredPreference:number|undefined;
      if(!identified.length&&panel.requestedNeeds?.length){
        const legacyNeeds=panel.requestedNeeds.filter(need=>candidates.some(item=>item.deal_type===need.deal_type));
        if(legacyNeeds.length!==1)throw new Error('نیاز این فایل مشخص نیست؛ اطلاعات را تازه کنید و دوباره تلاش کنید.');
        inferredPreference=legacyNeeds[0].id;
        if(preference!=null&&preference!==inferredPreference)throw new Error('نیاز انتخاب‌شده برای این فایل مجاز نیست.');
      }
      if(preference==null){
        const allowedIds=new Set(identified.map(item=>item.preference));
        const needed=(panel.requestedNeeds || []).filter(need=>allowedIds.has(need.id));
        const options=needed.length?needed:identified.map((item,index)=>({id:item.preference!,label:item.preference_label || `نیاز ${(index+1).toLocaleString('fa-IR')} · ${item.deal_type_name || ''}`}));
        const unique=[...new Map(options.map(need=>[need.id,need])).values()];
        if(unique.length>1){setNeedChoice({listing:id,needs:unique});setChosenNeed('');return;}
        if(unique.length===1)preference=unique[0].id;
        else preference=inferredPreference;
      }
      const found=identified.length?identified.find(item=>item.preference===preference):candidates.find(()=>preference==null||preference===inferredPreference);
      const match=found&&inferredPreference!=null?{...found,preference:inferredPreference}:found;
      if(!match)throw new Error('این فایل برای معرفی در این درخواست مجاز نیست؛ وضعیت عرضه، نوع معامله و دسترسی مسئول را بررسی کنید.');
      if(match.already_introduced){setError("این فایل قبلاً معرفی شده و معرفی آن باز است؛ از بخش معرفی‌شده‌ها ادامه دهید.");return;}
      setDetailId(null);setNeedChoice(null);panel.onIntroduce?.({...match,...(match.preference!=null?{preference_label:panel.requestedNeeds?.find(need=>need.id===match.preference)?.label || match.preference_label}:{})});
    } catch(e){if(!request.signal.aborted && token===sequence.current)setError(e instanceof Error ? e.message:'بررسی شرایط فایل انجام نشد؛ دوباره فایل را انتخاب کنید.');}
    finally {if(token===sequence.current)setChecking(false);}
  }
  const disabled=checking || panel.busy || !panel.offerable;
  return <div className="space-y-3">
    {!panel.offerable ? <p role="status" className="rounded-xl border border-border bg-muted/40 p-3 text-sm">{blockedReason || "معرفی فایل برای حساب شما در وضعیت فعلی این پرونده مجاز نیست؛ مسئول پرونده و تکمیل پذیرش و نیاز متقاضی را بررسی کنید."}</p> : null}
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="روش انتخاب فایل برای معرفی">
      {([['matches','پیشنهادهای تطبیق'],['explore','جست‌وجوی فایل‌های عرضه']] as const).map(([key,label])=><button key={key} type="button" role="tab" aria-selected={mode===key} onClick={()=>setMode(key)} className={`rounded-xl border px-3 py-2 text-sm ${mode===key?'border-primary bg-primary/10':''}`}>{label}</button>)}
    </div>
    {checking?<p role="status">در حال بررسی شرایط فایل برای این متقاضی…</p>:null}
    {error?<p role="alert">{error}</p>:null}
    {mode==='matches'?(matchesLoading?<p role="status">در حال دریافت اطلاعات این بخش…</p>:matchesError?<div role="alert"><p>اطلاعات این بخش دریافت نشد؛ این خطا به معنی خالی‌بودن پرونده نیست.</p><Btn onClick={onReloadMatches}>تلاش دوباره دریافت این بخش</Btn></div>:<MatchPanel key={inquiryId} {...panel} onView={match=>{setDetailId(match.property_file_id);setDetailPreference(match.preference);}}/>):<PropertyFileExplorer inquiryId={inquiryId} navigate={navigate} onSelectForInquiry={id=>void select(id)} selectionDisabled={disabled}/>}
    <AccessibleModal open={needChoice!==null} title="انتخاب نیاز برای معرفی" onClose={()=>{if(!checking)setNeedChoice(null);}}><div className="space-y-4">{error?<p role="alert">{error}</p>:null}<Field label="نیاز متقاضی"><UnifiedSelect aria-label="نیاز متقاضی برای معرفی" className={inputCls} value={chosenNeed} disabled={checking} onChange={event=>setChosenNeed(event.target.value)}><option value="">نیاز را انتخاب کنید</option>{needChoice?.needs.map(need=><option key={need.id} value={need.id}>{need.label}</option>)}</UnifiedSelect></Field><Btn disabled={checking||!chosenNeed} onClick={()=>{if(needChoice)void select(needChoice.listing,Number(chosenNeed));}}>ادامه معرفی برای این نیاز</Btn><Btn color="light" disabled={checking} onClick={()=>setNeedChoice(null)}>انصراف</Btn></div></AccessibleModal>
    {detailId!==null?<PropertyFileDetailModal propertyFileId={detailId} introductionState={panel.matches.find(match=>match.property_file_id===detailId&&match.preference===detailPreference)} onClose={()=>setDetailId(null)} navigate={navigate} onSelectForInquiry={id=>{setDetailId(null);void select(id,detailPreference);}} selectionDisabled={disabled}/>:null}
  </div>;
}
