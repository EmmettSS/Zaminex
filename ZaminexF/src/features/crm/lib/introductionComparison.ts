import type {Row} from '../types';
export type ComparisonFeature={key:string;label:string;values:Record<string,string>};
const recorded=(value:unknown)=>value!==undefined && value!==null && value!=='' && !(Array.isArray(value)&&value.length===0);
export function featureValue(attribute:Row):string {
  const value=attribute.value;
  if(!recorded(value))return 'ثبت نشده';
  const boolean=typeof value==='boolean' || /^(boolean|bool)$/i.test(String(attribute.dataType));
  if(boolean){
    if(value===true || value==='true' || value==='1' || value===1)return 'دارد';
    if(value===false || value==='false' || value==='0' || value===0)return 'ندارد';
  }
  const display=recorded(attribute.displayValue)?String(attribute.displayValue):Array.isArray(value)?value.join('، '):typeof value==='number'?value.toLocaleString('fa-IR'):String(value);
  return attribute.unit?`${display} ${attribute.unit}`:display;
}
export function comparisonFeatures(files:Row[]):{rows:ComparisonFeature[];baselineId:string|null}{
  const rowsFor=(file:Row)=>[
    ...(file.propertyAttributeDetails||[]).map((attribute:Row)=>({...attribute,key:`property:${attribute.name}`})),
    ...(file.attributeDetails||[]).map((attribute:Row)=>({...attribute,key:`file:${attribute.name}`,displayName:`${attribute.displayName || attribute.name} (شرایط عرضه)`})),
  ].filter((attribute:Row)=>attribute.name && recorded(attribute.value));
  const ranked=files.map(file=>({file,attributes:rowsFor(file)})).sort((a,b)=>b.attributes.length-a.attributes.length);
  const union=new Map<string,string>();
  for(const entry of ranked)for(const attribute of entry.attributes)if(!union.has(attribute.key))union.set(attribute.key,attribute.displayName||attribute.name);
  return {baselineId:ranked[0]?.attributes.length?String(ranked[0].file.id):null,rows:[...union].map(([key,label])=>({key,label,values:Object.fromEntries(ranked.map(({file,attributes})=>[String(file.id),featureValue(attributes.find((attribute:Row)=>attribute.key===key)||{})]))}))};
}
export function uniqueIntroducedFiles(introductions:Row[]):Row[]{
  const files=new Map<string,Row>();
  for(const intro of [...introductions].filter(intro=>!intro.introduction_state || intro.introduction_state==='AVAILABLE').sort((a,b)=>Number(b.id)-Number(a.id))){
    const id=intro.property_file_card?.id ?? intro.property_file;
    if(id!=null && !files.has(String(id)))files.set(String(id),{...intro.property_file_card,id,title:intro.property_file_title || intro.property_file_card?.title || 'فایل عرضه',interest:intro.customer_interest,status:intro.status,introduction:intro});
  }
  return [...files.values()].filter(file=>file.status==='OPEN' && file.interest!=='NOT_INTERESTED');
}
