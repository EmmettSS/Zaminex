import {expect,it} from 'vitest';
import {sortFollowupWork} from './followupWorkflow';
it('keeps pending work above newer completed and archived history without mutating input',()=>{
 const rows=[{id:1,status:'completed',updatedAt:'2030-01-03'},{id:2,status:'scheduled',updatedAt:'2030-01-01'},{id:3,status:'scheduled',is_archived:true,updatedAt:'2030-01-04'}];
 expect(sortFollowupWork(rows).map(row=>row.id)).toEqual([2,3,1]);
 expect(rows.map(row=>row.id)).toEqual([1,2,3]);
});
