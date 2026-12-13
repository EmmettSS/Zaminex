type Work={id?:string|number;status?:string;is_archived?:boolean;updatedAt?:string;createdAt?:string;date?:string};
export function sortFollowupWork<T extends Work>(rows:T[]):T[]{
 return [...rows].sort((a,b)=>{
  const open=(row:T)=>row.status==='scheduled'&&!row.is_archived;
  if(open(a)!==open(b))return open(a)?-1:1;
  const time=(row:T)=>new Date(row.updatedAt||row.createdAt||row.date||0).getTime()||0;
  return time(b)-time(a)||String(b.id??'').localeCompare(String(a.id??''));
 });
}
