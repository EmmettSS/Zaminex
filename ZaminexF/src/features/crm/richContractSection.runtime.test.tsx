// @vitest-environment jsdom
import {expect,it} from 'vitest';
import {render, cleanup} from '@testing-library/react';
import {sectionDocument,type ContractLayoutSection} from './lib/contractLayout';
import {richText} from '../../shared/components/content/richText';
import {RichTextContent} from '../../shared/components/content/RichTextContent';
it('fills a placeholder split by formatting and preserves color and paragraphs',()=>{
 const section:ContractLayoutSection={key:'delivery',title:'تحویل',fields:[{key:'notary_number',label:'دفترخانه',type:'text'}],template:'دفتر {{notary_number}}\nپایان',template_document:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'دفتر '},{type:'text',text:'{{notary_',marks:[{type:'textStyle',attrs:{color:'#b91c1c'}}]},{type:'text',text:'number}}',marks:[{type:'bold'}]}]},{type:'paragraph',content:[{type:'text',text:'پایان'}]}]}};
 const doc=sectionDocument(section,{notary_number:'۱۲۳'});
 expect(richText(doc)).toBe('دفتر ۱۲۳\nپایان');
 const {container}=render(<RichTextContent document={doc} text=""/>);
 expect(container.querySelector('span')?.style.color).toBe('rgb(185, 28, 28)');
 expect(container.querySelectorAll('p')).toHaveLength(2);
 cleanup();
});
it('keeps old text-only sections printable and marks missing values',()=>{
 const section:ContractLayoutSection={key:'delivery',title:'تحویل',fields:[{key:'number',label:'دفترخانه',type:'text'}],template:'شماره {{number}}'};
 expect(richText(sectionDocument(section,{}))).toBe('شماره [دفترخانه: ثبت نشده]');
});
it('removes repeated formatted tokens without damaging surrounding prose',async()=>{
 const {replaceRichTokens}=await import('./lib/contractLayout');
 const doc={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'الف {{number}} ب {{num'},{type:'text',text:'ber}} پ',marks:[{type:'bold'}]}]}]};
 expect(richText(replaceRichTokens(doc,()=>''))).toBe('الف  ب  پ');
 expect(richText(doc)).toBe('الف {{number}} ب {{number}} پ');
});
it('builds the financial article from canonical price and payments with the configured note',async()=>{
 const {financialArticleDocument}=await import('./lib/contractSourceValues');
 const contract={id:1,deal:1,status:'DRAFT',version:1,contract_number:'TEST',terms_snapshot:{sale_price:'5000'},contract_details:{sale_unit_price_rial:'250'},payment_schedule:[{title:'قسط اول',amount:'1000',method:'TRANSFER',due_date:'2026-12-01',reference:'پیگیری آزمایشی'}],details_schema:{layout:{financial_title:'ثمن',shared_articles:{parties:{title:'طرفین',body:''},subject:{title:'موضوع',body:''},financial:{title:'ثمن',body:'تبصره مطابق نمونه'}},sections:[{key:'price',title:'ثمن',placement:'financial',template:'هر متر {{sale_unit_price_rial}} ریال، کل {{total}} ریال، پرداخت {{first}} ریال',fields:[{key:'sale_unit_price_rial',label:'قیمت متری',type:'text'},{key:'total',label:'کل',type:'text',value_source:'sale_price_rial'},{key:'first',label:'اول',type:'text',value_source:'payment_1_amount_rial'}]}]}}} as import('./lib/commercialDomain').ContractRecord;
 const text=richText(financialArticleDocument(contract));
 expect(text).toContain('هر متر 250 ریال');expect(text).toContain('۵۰٬۰۰۰ ریال');expect(text).toContain('۱۰٬۰۰۰ ریال');
 expect(text).toContain('تبصره مطابق نمونه');expect(text).toContain('پیگیری آزمایشی');
 expect(text).not.toContain('{{');
});
it('omits payment paragraphs for empty rows and includes only populated payments',async()=>{
 const {financialArticleDocument}=await import('./lib/contractSourceValues');
 const contract={id:1,deal:1,status:'DRAFT',version:1,contract_number:'TEST',terms_snapshot:{sale_price:'5000'},payment_schedule:[],details_schema:{layout:{financial_title:'ثمن',shared_articles:{financial:{title:'ثمن',body:'تبصره ثابت'}},sections:[{key:'price',title:'ثمن',placement:'financial',template:'ثمن کل {{total}} ریال\nپرداخت اول {{first}} ریال\nپرداخت دوم {{second}} ریال',fields:[{key:'total',label:'ثمن',type:'text',value_source:'sale_price_rial'},{key:'first',label:'اول',type:'text',value_source:'payment_1_amount_rial'},{key:'second',label:'دوم',type:'text',value_source:'payment_2_amount_rial'}]}]}}} as unknown as import('./lib/commercialDomain').ContractRecord;
 let text=richText(financialArticleDocument(contract));
 expect(text).toContain('ثمن کل');expect(text).toContain('تبصره ثابت');expect(text).not.toContain('پرداخت اول');expect(text).not.toContain('پرداخت دوم');
 contract.payment_schedule=[{title:'',amount:'',method:'',due_date:''}];
 expect(richText(financialArticleDocument(contract))).not.toContain('پرداخت اول');
 contract.payment_schedule=[{title:'نقدی',amount:'1000',method:'TRANSFER',due_date:'2026-12-01'}];
 text=richText(financialArticleDocument(contract));expect(text).toContain('پرداخت اول ۱۰٬۰۰۰ ریال');expect(text).not.toContain('پرداخت دوم');
});
it('allows explicitly clearing the bound date instead of restoring the previous effective timestamp',async()=>{
 const {contractSourceValues}=await import('./lib/contractSourceValues');
 const section={key:'copies',title:'نسخ',fields:[{key:'sale_effective_date',label:'تاریخ',type:'date',value_source:'effective_date'}],template:'{{sale_effective_date}}'};
 const contract={effective_at:'2026-11-08T12:00:00Z'} as import('./lib/commercialDomain').ContractRecord;
 expect(contractSourceValues(section,contract,{}).sale_effective_date).toBe('2026-11-08');
 expect(contractSourceValues(section,contract,{effective_date:''}).sale_effective_date).toBe('');
});
