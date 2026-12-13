import {expect,it} from 'vitest';
import {getNavigationGroups,getSettingsEntries} from './navigation';
import {ALL_PERMISSION_CODES} from './permissions';
const roles=['admin','internal_manager','general_manager'] as const;
it.each(roles)('uses the same complete base data order for %s with equal grants',role=>{
 const expected=['manage-districts','manage-channels','manage-property-types','manage-attributes','crm-deal-types','settings-contract-templates'];
 const groups=getNavigationGroups(role,ALL_PERMISSION_CODES);
 const index=groups.findIndex(g=>g.heading==='اطلاعات پایه');
 expect(groups[index].items.map(i=>i.page)).toEqual(expected);
 expect(groups[index+1].id).toBe('support');
 expect(getSettingsEntries(role,ALL_PERMISSION_CODES).filter(i=>expected.includes(i.page))).toEqual([]);
});
it.each(roles)('keeps individual grants and revocation authoritative for %s',role=>{
 const grants=['basics.manage','basics.attributes','basics.property_types'];
 const group=getNavigationGroups(role,grants).find(g=>g.heading==='اطلاعات پایه');
 expect(group?.items.map(i=>i.page)).toEqual(['manage-districts','manage-property-types','manage-attributes']);
 expect(getNavigationGroups(role,[]).some(g=>g.heading==='اطلاعات پایه')).toBe(false);
 expect(getNavigationGroups(role,null).some(g=>g.heading==='اطلاعات پایه')).toBe(false);
});
