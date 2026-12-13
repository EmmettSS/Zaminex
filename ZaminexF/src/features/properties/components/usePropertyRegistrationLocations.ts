import {usePermissions} from '../../../shared/lib/permissions';
import type {LocationProvince} from '../../../shared/components/ui/LocationSelect';
import {useLoad} from '../../crm/lib/useCrmLoad';
import type {RegistrationOptions} from '../../crm/lib/registrationCoverage';

export function usePropertyRegistrationLocations(tree:LocationProvince[], operation:'property.create'|'property.edit', csrfToken?:string){
 const {can}=usePermissions();
 const url='/crm/api/scopes/registration-options/';
 const load=useLoad(can(operation)?[url]:[],csrfToken||'');
 const raw=load.data[url] as RegistrationOptions|undefined;
 const ready=can(operation) && typeof raw?.restricted==='boolean' && Array.isArray(raw.ranges);
 const allowed=new Set(ready?raw!.ranges.flatMap(range=>range.district_ids):[]);
 const unrestricted=ready && !raw!.restricted;
 const locations=unrestricted?tree:tree.map(province=>({...province,cities:province.cities.map(city=>({...city,districts:city.districts.filter(district=>allowed.has(district.id))})).filter(city=>city.districts.length>0)})).filter(province=>province.cities.length>0);
 return {
  tree:locations,
  allowsDistrict:(districtId:string)=>Boolean(ready && (unrestricted || allowed.has(Number(districtId)))),
  error:!ready?(load.loading?'در حال بررسی محدودهٔ ثبت…':'محدودهٔ ثبت دریافت نشد؛ دوباره تلاش کنید.'):!unrestricted&&!allowed.size?'محله‌ای در پوشش رنج فعال شما تعریف نشده است.':'',
  reload:load.reload,
 };
}
