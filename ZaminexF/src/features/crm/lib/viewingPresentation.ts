import type {Row} from '../types';
export function viewingStatus(viewing:Row){
 if(viewing.result==='CANCELLED')return {label:'لغوشده',variant:'muted' as const};
 if(!viewing.completed_at)return {label:'در انتظار بازدید',variant:'warning' as const};
 if(viewing.result==='INTERESTED')return {label:'مورد پسند',variant:'success' as const};
 if(viewing.result==='NOT_INTERESTED')return {label:'بدون تمایل',variant:'danger' as const};
 return {label:'نتیجه ثبت شده',variant:'muted' as const};
}
export function sortViewings(viewings:Row[]):Row[]{
 const rank=(item:Row)=>item.result==='CANCELLED'?2:item.completed_at?1:0;
 return [...viewings].sort((a,b)=>rank(a)-rank(b) || (Date.parse(a.scheduled_at)||0)-(Date.parse(b.scheduled_at)||0) || Number(a.id)-Number(b.id));
}
