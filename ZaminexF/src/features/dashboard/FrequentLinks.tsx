import React, {useEffect, useState} from 'react';
import {ArrowUpLeft, Building2, CalendarDays, CheckSquare, FileText, Handshake, Inbox, LayoutList, MessageSquare, Search, Users, Wallet, BellRing, BarChart3, Contact, ListChecks} from 'lucide-react';
import {apiFetch} from '../../shared/lib/apiClient';
import {buildAppPath} from '../../shared/lib/appRouting';
import {usePermissions} from '../../shared/lib/permissions';
import {Card} from '../../shared/components/ui/Card';
import type {Page,Role} from '../../shared/lib/types';
import {resolveFrequentLinks, type FrequentPage} from './frequentLinks';

const icons={
  'document-search':Search,'my-tasks':CheckSquare,'crm-inbox':Inbox,activity:BellRing,
  'crm-inquiries':Users,'crm-property-cases':FileText,'crm-contacts':Contact,
  properties:Building2,'property-files':FileText,'property-files-explore':Search,
  'crm-introductions':Handshake,'crm-viewings':CalendarDays,'follow-ups':ListChecks,
  'crm-deals':Handshake,'crm-contracts':FileText,'crm-finance':Wallet,
  'crm-reports':BarChart3,'crm-pipelines':LayoutList,consultants:Users,'tickets-received':MessageSquare,
} satisfies Record<FrequentPage, typeof Search>;

export function FrequentLinks({role,userId,navigate,csrfToken}:{role:Role;userId:string | null;navigate:(page:Page)=>void;csrfToken?:string}) {
  const {permissions}=usePermissions();
  const [ranking,setRanking]=useState<{owner:string;pages:unknown}>({owner:'',pages:[]});
  useEffect(()=>{
    if(!userId) return;
    const controller=new AbortController();
    void (async()=>{
      try{
        const response=await apiFetch('/common/api/navigation-usage/',{method:'GET',signal:controller.signal,notifyErrors:false},csrfToken);
        if(!response.ok) return;
        const body:unknown=await response.json();
        if(!controller.signal.aborted && body && typeof body==='object' && 'pages' in body){
          setRanking({owner:userId,pages:body.pages});
        }
      }catch{/* Authorized role defaults remain available when analytics is unavailable. */}
    })();
    return ()=>controller.abort();
  },[userId,role,csrfToken]);
  const links=resolveFrequentLinks(role,permissions,ranking.owner===userId ? ranking.pages : []);
  if(!userId || !links.length) return null;
  return <section aria-labelledby="frequent-links-title" className="space-y-3">
    <h2 id="frequent-links-title" className="text-base font-semibold text-foreground">دسترسی‌های پرکاربرد من</h2>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
      {links.map(entry=>{
        const Icon=icons[entry.canonicalPage];
        return <Card key={entry.page} className="p-0">
          <a href={buildAppPath(entry.page)} className="flex min-h-20 items-center gap-3 rounded-xl p-3 text-sm font-medium text-foreground transition-colors hover:bg-secondary active:bg-secondary motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            onClick={event=>{
              if(event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();navigate(entry.page);
            }}>
            <Icon size="1.125rem" className="shrink-0 text-primary" aria-hidden="true"/>
            <span className="min-w-0 flex-1 leading-6">{entry.label}</span>
            <ArrowUpLeft size="0.875rem" className="shrink-0 text-muted-foreground" aria-hidden="true"/>
          </a>
        </Card>;
      })}
    </div>
  </section>;
}
