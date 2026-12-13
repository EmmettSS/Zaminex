import {expect,it} from 'vitest';
import {comparisonFeatures,featureValue,uniqueIntroducedFiles} from './lib/introductionComparison';
it('distinguishes explicit false and zero from missing information',()=>{
 expect(featureValue({value:false,dataType:'Boolean'})).toBe('ندارد');
 expect(featureValue({value:true,dataType:'Boolean'})).toBe('دارد');
 expect(featureValue({value:0,unit:'متر'})).toBe('۰ متر');
 expect(featureValue({})).toBe('ثبت نشده');
});
it('orders by the richest feature set and keeps the union including other-file-only features',()=>{
 const result=comparisonFeatures([
  {id:1,propertyAttributeDetails:[{name:'pool',displayName:'استخر',value:true}]},
  {id:2,propertyAttributeDetails:[{name:'parking',displayName:'پارکینگ',value:false},{name:'floor',displayName:'طبقه',value:0}]},
 ]);
 expect(result.baselineId).toBe('2');
 expect(result.rows.map(row=>row.label)).toEqual(['پارکینگ','طبقه','استخر']);
 expect(result.rows[0].values).toEqual({'1':'ثبت نشده','2':'ندارد'});
 expect(result.rows[2].values).toEqual({'1':'دارد','2':'ثبت نشده'});
});
it('keeps property features separate from offer terms with the same name',()=>{
 const result=comparisonFeatures([{id:1,propertyAttributeDetails:[{name:'x',displayName:'ویژگی',value:true}],attributeDetails:[{name:'x',displayName:'شرط',value:false}]}]);
 expect(result.rows).toHaveLength(2);
});
it('uses the latest introduction once for each property file',()=>{
 const files=uniqueIntroducedFiles([{id:1,status:'CLOSED',property_file:8,customer_interest:'NOT_INTERESTED'},{id:2,status:'OPEN',property_file:8,customer_interest:'INTERESTED'}]);
 expect(files).toHaveLength(1);expect(files[0].interest).toBe('INTERESTED');
});

it('includes unanswered open files and excludes rejected or closed latest introductions',()=>{
 const files=uniqueIntroducedFiles([
 {id:1,property_file:8,status:'OPEN',customer_interest:'INTERESTED'},
 {id:2,property_file:8,status:'CLOSED',customer_interest:'NOT_INTERESTED'},
 {id:3,property_file:9,status:'OPEN',customer_interest:'UNKNOWN'},
 {id:4,property_file:10,status:'CLOSED',customer_interest:'INTERESTED'},
 {id:5,property_file:11,status:'OPEN',customer_interest:'INTERESTED'},
 ]);
 expect(files.map(file=>file.id)).toEqual([11,9]);
});
it('excludes progressed and unavailable introductions from comparison', () => {
 const rows=['AVAILABLE','NEGOTIATION','CONTRACT','UNAVAILABLE','SUPERSEDED'].map((state,index)=>({id:index+1,property_file:index+1,status:'OPEN',customer_interest:'INTERESTED',introduction_state:state}));
 expect(uniqueIntroducedFiles(rows).map(file=>file.id)).toEqual([1]);
});
