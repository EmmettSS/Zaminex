import {useEffect, useRef} from 'react';
import {apiFetch} from '../../shared/lib/apiClient';
import {pageIsAllowed} from '../../shared/lib/permissions';
import type {Page,Role} from '../../shared/lib/types';
import {canonicalFrequentPage} from './frequentLinks';

export type NavigationUsageOptions={
  page:Page; role:Role; permissions:string[] | null; userId:string | null;
  authenticated:boolean; notFound:boolean; hasRecord:boolean; csrfToken?:string;
};
export function useNavigationUsage({page,role,permissions,userId,authenticated,notFound,hasRecord,csrfToken}:NavigationUsageOptions) {
  const last=useRef<string | null>(null);
  useEffect(()=>{
    const canonical=canonicalFrequentPage(page);
    if(!authenticated || !userId || notFound || hasRecord || !canonical){last.current=null;return;}
    if(permissions===null) return;
    if(!pageIsAllowed(page,role,permissions)){last.current=null;return;}
    const key=`${userId}:${canonical}`;
    if(last.current===key) return;
    last.current=key;
    // Navigation is already committed. Do not block it, toast, or retry telemetry.
    void apiFetch('/common/api/navigation-usage/',{
      method:'POST',body:JSON.stringify({page:canonical}),notifyErrors:false,retryCsrf:false,
    },csrfToken).catch(()=>{});
  },[page,role,permissions,userId,authenticated,notFound,hasRecord,csrfToken]);
}
