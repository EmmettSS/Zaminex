import type {Row} from '../types';

// Progress belongs to this introduction cycle, not every file on the inquiry.
export function introductionProgress(introduction:Row,viewings:Row[],deals:Row[],viewingsReady:boolean,dealsReady:boolean):string {
 if(!dealsReady)return introduction.customer_interest==='NOT_INTERESTED'?'بسته؛ عدم علاقه':'مرحله فعلی قابل تأیید نیست';
 const relatedDeals=deals.filter(deal=>String(deal.introduction)===String(introduction.id)).sort((a,b)=>Number(b.id)-Number(a.id));
 const deal=relatedDeals.find(item=>item.stage!=='LOST') || relatedDeals[0];
 if(deal)return ({NEGOTIATION:'در حال مذاکره',AGREED:'توافق‌شده',CONTRACT:'تنظیم قرارداد',FINALIZED:'معامله نهایی‌شده',LOST:'مذاکره ناموفق'} as Record<string,string>)[deal.stage] || 'مرحله مذاکره نامشخص';
 if(introduction.customer_interest==='NOT_INTERESTED')return 'بسته؛ عدم علاقه';
 if(introduction.status==='CLOSED')return 'معرفی بسته شده';
 if(!viewingsReady)return 'مرحله فعلی قابل تأیید نیست';
 const viewing=viewings.filter(item=>String(item.introduction)===String(introduction.id) && item.result!=='CANCELLED').sort((a,b)=>Number(b.id)-Number(a.id))[0];
 if(viewing){
  if(!viewing.completed_at)return 'در انتظار بازدید';
  return viewing.result==='INTERESTED'?'بازدید پسندیده؛ در انتظار مذاکره':viewing.result==='NOT_INTERESTED'?'بازدید انجام‌شده؛ بدون تمایل':'بازدید انجام‌شده';
 }
 return introduction.customer_interest==='INTERESTED'?'علاقه‌مند؛ در انتظار بازدید':'در انتظار پاسخ متقاضی';
}
