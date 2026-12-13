import {expect,it} from 'vitest';
import {sortViewings,viewingStatus} from './lib/viewingPresentation';
it('groups pending first, completed next, cancelled last without mutating API data',()=>{
 const rows=[{id:1,completed_at:'yes',result:'INTERESTED',scheduled_at:'2026-11-03'},{id:2,result:'PENDING',scheduled_at:'2026-11-05'},{id:3,result:'CANCELLED',scheduled_at:'2026-11-01'},{id:4,result:'PENDING',scheduled_at:'2026-11-04'}];
 expect(sortViewings(rows).map(x=>x.id)).toEqual([4,2,1,3]);expect(rows.map(x=>x.id)).toEqual([1,2,3,4]);
 expect(viewingStatus(rows[0])).toEqual({label:'مورد پسند',variant:'success'});expect(viewingStatus(rows[1]).label).toBe('در انتظار بازدید');expect(viewingStatus(rows[2]).variant).toBe('muted');
 expect(viewingStatus({completed_at:'yes',result:'NOT_INTERESTED'})).toEqual({label:'بدون تمایل',variant:'danger'});
});
