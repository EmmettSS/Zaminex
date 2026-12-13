import {expect,it} from 'vitest';
import {sectionText} from './lib/contractLayout';
it('fills only known fields and shows missing labels without inventing contract information',()=>{
 const section={key:'delivery',title:'تحویل و تنظیم سند',fields:[{key:'notary_number',label:'شماره دفترخانه',type:'text'},{key:'handover_date',label:'تاریخ تحویل',type:'date'}],template:'دفترخانه {{notary_number}}؛ تحویل {{handover_date}}'};
 expect(sectionText(section,{notary_number:'۱۲'})).toContain('دفترخانه ۱۲');
 expect(sectionText(section,{notary_number:'۱۲'})).toContain('[تاریخ تحویل: ثبت نشده]');
 expect(sectionText(section,{notary_number:'۱۲',handover_date:'2026-11-06'})).not.toContain('ثبت نشده');
});
