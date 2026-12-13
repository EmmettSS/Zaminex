import type {Row} from '../types';
export type RegistrationOptions = {restricted:boolean;ranges:Array<{id:number;deal_type_ids:number[];district_ids:number[]}>};
export function registrationDistricts(options:RegistrationOptions,dealId:string):number[] {
 return [...new Set(options.ranges.filter(range=>range.deal_type_ids.includes(Number(dealId))).flatMap(range=>range.district_ids))];
}
export function registrableTypes(types:Row[],options:RegistrationOptions):Row[]{
 return options.restricted ? types.filter(type=>options.ranges.some(range=>range.deal_type_ids.includes(Number(type.id))&&range.district_ids.length>0)) : types;
}
