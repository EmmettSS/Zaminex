import type {Row} from '../types';
export type FinancialLimits = Record<string,{min?:string|number|null;max?:string|number|null}>;
export const EXTRA_FINANCIAL_TARGETS=['down_payment','owner_share'] as const;
const defaults={down_payment:{label:'پیش‌پرداخت',unit:'تومان'},owner_share:{label:'سهم مالک',unit:'درصد'}};
export function extraFinancialFields(mapping:Record<string,string>,schema?:Row){
 return EXTRA_FINANCIAL_TARGETS.filter(target=>Boolean(mapping[target])).map(target=>{
  const field=(Array.isArray(schema?.fields)?schema.fields:[]).find((item:Row)=>item.key===mapping[target]);
  return {target,label:String(field?.label || defaults[target].label),unit:String(field?.unit || defaults[target].unit),percent:target==='owner_share'};
 });
}
export function financialLimitLabels(limits:FinancialLimits|undefined,mapping:Record<string,string>,schema?:Row){
 const format=(value:string|number)=>{const [whole,fraction]=String(value).split('.');return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g,'٬')}${fraction?`٫${fraction}`:''}`.replace(/\d/g,digit=>'۰۱۲۳۴۵۶۷۸۹'[Number(digit)]);};
 return extraFinancialFields(mapping,schema).flatMap(field=>{
  const limit=limits?.[field.target];
  if(!limit)return [];
  const min=limit.min!=null&&String(limit.min).trim()!==''?`از ${format(limit.min)}`:'';
  const max=limit.max!=null&&String(limit.max).trim()!==''?`تا ${format(limit.max)}`:'';
  return min||max?[`${field.label}: ${[min,max].filter(Boolean).join(' ')} ${field.unit}`]:[];
 });
}
