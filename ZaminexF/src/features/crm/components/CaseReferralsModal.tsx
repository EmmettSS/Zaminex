import type {Role} from '../../../shared/lib/types';
import type {CrmNavigate} from '../types';
import {useState} from 'react';
import {usePermissions} from '../../../shared/lib/permissions';
import {AccessibleModal} from './AccessibleModal';
import {Btn} from './CrmUIKit';
import {CaseSupplyReferralsPanel} from './CaseSupplyReferralsPanel';

type CaseInfo = {code?:string;contact_name?:string;version?:number};
type SupplyDialogProps = {
 role?:Role;currentUserId?:string|number|null;caseId?:number;listingId?:number;
 closed?:boolean;caseStatus?:string;caseInfo?:CaseInfo;csrfToken:string;
 onChanged:()=>void;navigate?:CrmNavigate;
};

/** First completion and later visits share this exact frame and supply list. */
export function CaseSupplyManagementModal({open,onClose,caseId,listingId,closed=false,caseStatus,caseInfo,csrfToken,onChanged,navigate,role,currentUserId,autoOpenSupply=true,completionRangeId,panelRevision=0}:SupplyDialogProps&{open:boolean;onClose:()=>void;autoOpenSupply?:boolean;completionRangeId?:number|null;panelRevision?:number}) {
 const {can,permissions}=usePermissions();
 const listingOnly=listingId!==undefined;
 if(permissions===null || !can('listing.view') || (!listingOnly&&!caseId))return null;
 const title=listingOnly?'مدیریت فایل عرضه':'مدیریت فایل‌های عرضه';
 return <AccessibleModal open={open} title={title}
  titleAside={!listingOnly?<span className="rounded-full border border-border bg-secondary px-2.5 py-1 text-xs text-secondary-foreground">وضعیت پرونده: {({ACTIVE:'فعال',COMPLETED:'تکمیل‌شده',CLOSED:'بسته',CANCELLED:'لغوشده',DUPLICATE:'تکراری'} as Record<string,string>)[caseStatus||'']||(closed?'بسته':'فعال')}</span>:undefined}
  subtitle={!listingOnly&&closed?'پروندهٔ کارشناسی بسته شده است؛ ارجاع‌های عرضه به‌صورت مستقل مدیریت می‌شوند.':undefined}
  onClose={onClose} closeOnBackdrop={false} maxWidthClass="max-w-3xl">
  {open?<div className="space-y-4">
   {!listingOnly&&caseInfo&&can('case.view')?<section aria-label="اطلاعات پرونده" className="rounded-xl border border-border bg-secondary/30 px-4 py-3">
    <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
     <div><dt className="text-muted-foreground">کد پرونده</dt><dd className="mt-1 break-words font-semibold">{caseInfo.code||'—'}</dd></div>
     <div><dt className="text-muted-foreground">شخص مرتبط</dt><dd className="mt-1 break-words font-semibold">{caseInfo.contact_name||'—'}</dd></div>
     <div><dt className="text-muted-foreground">نسخه پرونده</dt><dd className="mt-1 font-semibold">{caseInfo.version==null?'—':caseInfo.version.toLocaleString('fa-IR')}</dd></div>
    </dl>
   </section>:null}
   <CaseSupplyReferralsPanel key={panelRevision} csrfToken={csrfToken} caseId={caseId} listingId={listingId} onChanged={onChanged} navigate={navigate} role={role} currentUserId={currentUserId} autoOpenSupply={autoOpenSupply} completionRangeId={completionRangeId}/>
  </div>:null}
 </AccessibleModal>;
}

export function CaseReferralsModal({autoOpen,triggerLabel,...props}:SupplyDialogProps&{autoOpen?:boolean;triggerLabel?:string}) {
 const {can,permissions}=usePermissions();
 const listingOnly=props.listingId!==undefined;
 const [open,setOpen]=useState(autoOpen??(listingOnly?false:props.closed??false));
 if(permissions===null || !can('listing.view') || (!listingOnly&&!props.caseId))return null;
 return <>
  <Btn color="light" onClick={()=>setOpen(true)}>{triggerLabel || (listingOnly?'مدیریت فایل عرضه':'مدیریت فایل‌های عرضه')}</Btn>
  <CaseSupplyManagementModal {...props} open={open} onClose={()=>setOpen(false)}/>
 </>;
}
