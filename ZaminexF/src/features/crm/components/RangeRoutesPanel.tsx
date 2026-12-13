import {apiFetch,readJson,apiErrorMessage} from '../../../shared/lib/apiClient';
import {useRef,useState} from 'react';
import type {InquiryRecord} from '../lib/commercialDomain';
import {post} from '../lib/crmApi';
import {Btn} from './CrmUIKit';
import {useSavedNeedsRouting,type SavedRoutingRoute} from './useSavedNeedsRouting';

type Props={csrfToken:string;inquiryId:number;preferences?:InquiryRecord['preferences'];onChanged?:()=>void;readOnly?:boolean};

// Initial routing and later management share the inquiry's saved-needs API.
export function RangeRoutesButton({label='مدیریت ارجاع‌ها',...props}:Props&{label?:string}){
 const [request,setRequest]=useState(0);
 const source=useRef<SavedRoutingRoute[]>([]);
 const [deals,setDeals]=useState(new Map<number,string>()),[districts,setDistricts]=useState(new Map<number,string>());
 const record={id:props.inquiryId,version:0,preferences:props.preferences} as InquiryRecord;
 const url=`/crm/api/inquiries/${props.inquiryId}/routing-setup/`;
 const dialog=useSavedNeedsRouting(props.csrfToken,record,false,deals,districts,()=>props.onChanged?.(),undefined,{
  request,readOnly:!!props.readOnly,
  async load(signal){
   const result=await apiFetch(url,{signal},props.csrfToken);
   const response=await readJson(result);
   if(!result.ok)throw new Error(apiErrorMessage(response,'اطلاعات ارجاع دریافت نشد.'));
   if(!Array.isArray(response?.routes))throw new Error('اطلاعات ارجاع معتبر نیست.');
   const rows=response.routes as SavedRoutingRoute[];
   source.current=rows;
   setDeals(new Map(rows.map(row=>[row.deal_type,row.deal_type_name||'نوع معامله'])));
   setDistricts(new Map(rows.filter(row=>row.district!==null).map(row=>[row.district!,row.district_name||'محله'])));
   return props.readOnly?rows.map(row=>({...row,ranges:row.ranges.map(scope=>({...scope,mode:'waiting' as const}))})):rows;
  },
  async save(rows,choices){
   if(props.readOnly)return;
   const seen=new Set<number>();
   const decisions=[];
   for(const row of source.current){
    if(!row.route_id||seen.has(row.route_id))continue;
    seen.add(row.route_id);
    const choice=choices[`${row.preference}:${row.district??''}`];
    const range=Number(choice?.scope),agent=Number(choice?.agent);
    if(range===row.selected_range&&agent===(row.assigned_to||0))continue;
    decisions.push({route_id:row.route_id,version:row.version,responsibility_version:row.responsibility_version,...(range!==row.selected_range?{sales_range:range}:{}),assigned_to:agent});
   }
   if(decisions.length)await post(props.csrfToken,url,{mode:'manage',decisions});
  },
 });
 return <><Btn color="light" onClick={()=>setRequest(value=>value+1)}>{label}</Btn>{dialog}</>;
}
