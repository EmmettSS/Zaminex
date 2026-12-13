export const registrationLabels:Record<string,string>={main_plate:'پلاک ثبتی اصلی',sub_plate:'پلاک ثبتی فرعی',registry_section:'بخش ثبتی',separated_from:'مفروز و مجزی از پلاک',partition_piece:'قطعه تفکیکی'};
const fa=(value:unknown)=>String(value).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
export function contractSubject(property:Record<string,any>,registration:Record<string,string>,title:string){
 const parts=[`موضوع قرارداد ${title} عبارت است از ${property.property_type||property.propertyType||'ملک با نوع ثبت‌نشده'}${property.usage?` با کاربری ${property.usage}`:''}`];
 if(property.area!=null)parts.push(`به مساحت ${fa(property.area)} متر مربع`);
 if(property.rooms!=null)parts.push(`دارای ${fa(property.rooms)} اتاق خواب`);
 if(property.floor!=null)parts.push(`واقع در طبقه ${fa(property.floor)}`);
 if(property.built_year!=null)parts.push(`سال ساخت ${fa(property.built_year)}`);
 const location=[property.city,property.district,property.neighborhood].filter(Boolean);if(location.length)parts.push(`در محدوده ${[...new Set(location)].join('، ')}`);
 if(property.address?.trim())parts.push(`به نشانی ${property.address.trim()}`);
 if(property.postal_code?.trim())parts.push(`با کدپستی ${fa(property.postal_code.trim())}`);
 for(const [key,label] of Object.entries(registrationLabels))if(property.title_type!=="دستدارمی"&&registration[key]?.trim())parts.push(`${label} ${fa(registration[key].trim())}`);
 for(const [key,label] of [['title_type','نوع سند'],['title_number','شماره / شناسه سند'],['registry_area','حوزه ثبتی'],...(property.title_type==='تک برگ'?[['title_unique','شماره یکتای سند']]:[]),...(['تک برگ','دفترچه‌ای'].includes(property.title_type)?[['title_series','سری سند'],['title_year','سال سند']]:[])])if(property[key]?.trim())parts.push(`${label} ${fa(property[key].trim())}`);
 return parts.join('، ')+'.';
}
