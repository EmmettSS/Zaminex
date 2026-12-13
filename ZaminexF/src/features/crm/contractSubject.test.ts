import {it,expect} from 'vitest';
import {contractSubject} from './lib/contractSubject';
it('builds only known registration details and preserves separated and partition references',()=>{
 const text=contractSubject({title:'آپارتمان آزمایشی',area:120,city:'ساری'},{main_plate:'۱۲',sub_plate:'۳۴',separated_from:'۵۶',partition_piece:'۷'},'فروش');
 expect(text).toContain('مفروز و مجزی از پلاک ۵۶');expect(text).toContain('قطعه تفکیکی ۷');expect(text).not.toContain('بخش ثبتی');expect(text).toContain('۱۲۰');
});

it('uses actual appraisal property specifications rather than an advertising title or unverified assurance',()=>{
 const text=contractSubject({title:'ملک صرفاً آزمایشی',property_type:'آپارتمان',usage:'مسکونی',area:120,rooms:2,floor:0,built_year:1400,address:'خیابان آزمایشی، واحد ۳',attributes:[{label:'آسانسور',value:false},{label:'پارکینگ',value:'یک واحد'}]}, {}, 'فروش');
 expect(text).toContain('آپارتمان با کاربری مسکونی');expect(text).toContain('طبقه ۰');expect(text).toContain('نشانی خیابان آزمایشی، واحد ۳');expect(text).not.toContain('آسانسور: ندارد');expect(text).not.toContain('صرفاً آزمایشی');expect(text).not.toContain('مستندات بررسی‌شده');
});

it('omits registration plates for dastdarmi even when old values exist',()=>{
 const text=contractSubject({title_type:'دستدارمی',title_number:'۱۲'},{main_plate:'۹۹',sub_plate:'۸۸'},'فروش');
 expect(text).toContain('نوع سند دستدارمی');expect(text).not.toContain('پلاک ثبتی');expect(text).toContain('شماره / شناسه سند ۱۲');
});

it.each(['فروش','اجاره','پیش‌فروش','مشارکت','معاوضه','سایر'])('excludes additional specifications for %s while keeping the main description',(family)=>{
 const text=contractSubject({rooms:5,floor:6,built_year:2025,attributes:[{label:'تعداد اتاق',value:5},{label:'آسانسور',value:true}]},{},family);
 expect(text).toContain('دارای ۵ اتاق خواب');
 expect(text).toContain('واقع در طبقه ۶');
 expect(text).toContain('سال ساخت ۲۰۲۵');
 expect(text).not.toContain('سایر مشخصات');
 expect(text).not.toContain('آسانسور');
});
