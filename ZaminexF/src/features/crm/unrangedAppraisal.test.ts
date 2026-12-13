import {describe,it,expect} from 'vitest';
import {buildAppraisalSupplies, buildAppraisalWorkspace} from './lib/unrangedAppraisal';
const requirement = {deal_type_id:1,deal_type_name:'فروش',deal_type_version_id:7,terms_schema:{fields:[{key:'price',label:'قیمت',type:'integer' as const,unit:'تومان',required:true}]},ranges:[{id:3,name:'رنج آزمایشی'}]};
describe('unranged unified appraisal',()=>{
 it('selects the only range and serializes money for the pinned schema',()=>{
 expect(buildAppraisalSupplies([requirement],{1:{terms:{price:'۱٬۲۳۴'},description:'عرضه'}})).toEqual([{deal_type_id:1,sales_range_id:3,terms:{price:1234},description:'عرضه'}]);
 });
 it('requires an explicit range when more than one exists',()=>{
 expect(()=>buildAppraisalSupplies([{...requirement,ranges:[...requirement.ranges,{id:4,name:'دیگر'}]}],{1:{terms:{price:20}}})).toThrow('رنج');
 });
 it('keeps all media with the complete workspace in one request',()=>{
 const photo=new File(['photo'],'test.png',{type:'image/png'});
 const video=new File(['video'],'test.mp4',{type:'video/mp4'});
 const body=buildAppraisalWorkspace({version:4,is_complete:true,appraisal_supplies:[]},[photo],[video]);
 expect(JSON.parse(String(body.get('workspace'))).is_complete).toBe(true);
 expect(body.getAll('images')).toEqual([photo]); expect(body.getAll('videos')).toEqual([video]);
 });
});
