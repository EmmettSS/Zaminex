import {useEffect,useState} from 'react';
import {listenForAppNavigation} from '../../../shared/lib/appNavigationGuard';
import {AccessibleModal} from './AccessibleModal';
import {Btn} from './CrmUIKit';

export function InquiryDraftGuard({dirty,busy}:{dirty:boolean;busy:boolean}){
 const [leave,setLeave]=useState<(()=>void)|null>(null);
 useEffect(()=>{
  if(!dirty&&!busy){setLeave(null);return;}
  const stop=listenForAppNavigation(proceed=>setLeave(()=>proceed));
  const unload=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};
  window.addEventListener('beforeunload',unload);
  return()=>{stop();window.removeEventListener('beforeunload',unload);};
 },[dirty,busy]);
 return <AccessibleModal open={Boolean(leave)} title="تغییرات ثبت نشده" onClose={()=>setLeave(null)} closeOnBackdrop={false}><div className="space-y-4"><p>{busy?'عملیات در حال ثبت است؛ تا دریافت نتیجه در همین صفحه بمانید.':'با خروج، تغییرات ثبت‌نشده این فرم کنار گذاشته می‌شوند.'}</p><div className="flex gap-2"><Btn color="light" onClick={()=>setLeave(null)}>ماندن و ادامه ویرایش</Btn><Btn color="negative" disabled={busy} onClick={()=>{const action=leave;setLeave(null);action?.();}}>خروج و کنارگذاشتن تغییرات</Btn></div></div></AccessibleModal>;
}
