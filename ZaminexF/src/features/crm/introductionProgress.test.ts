import {expect,it} from 'vitest';
import {introductionProgress} from './lib/introductionProgress';
const intro={id:1,status:'OPEN',customer_interest:'INTERESTED'};
it('shows negotiation and later deal stages for this introduction only',()=>{
 for(const [stage,label] of Object.entries({NEGOTIATION:'در حال مذاکره',AGREED:'توافق‌شده',CONTRACT:'تنظیم قرارداد',FINALIZED:'معامله نهایی‌شده',LOST:'مذاکره ناموفق'})){
 expect(introductionProgress(intro,[],[{id:4,introduction:1,stage}],true,true)).toBe(label);
 }
 expect(introductionProgress(intro,[],[{id:4,introduction:2,stage:'NEGOTIATION'}],true,true)).toBe('علاقه‌مند؛ در انتظار بازدید');
});
it('distinguishes pending and completed visits and never claims a stage on unavailable data',()=>{
 expect(introductionProgress(intro,[{id:1,introduction:1,result:'PENDING'}],[],true,true)).toBe('در انتظار بازدید');
 expect(introductionProgress(intro,[{id:1,introduction:1,result:'INTERESTED',completed_at:'yes'}],[],true,true)).toBe('بازدید پسندیده؛ در انتظار مذاکره');
 expect(introductionProgress(intro,[],[],true,false)).toBe('مرحله فعلی قابل تأیید نیست');
 expect(introductionProgress({...intro,customer_interest:'NOT_INTERESTED',status:'CLOSED'},[],[],false,false)).toBe('بسته؛ عدم علاقه');
});
