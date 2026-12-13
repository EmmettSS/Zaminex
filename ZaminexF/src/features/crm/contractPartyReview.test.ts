import {describe,it,expect} from 'vitest';
import {contractMissingItems,type ContractRecord} from './lib/commercialDomain';

describe('saved contract party identity in review',()=>{
 it('uses saved contract identity for signature warnings',()=>{
  const contract={terms_snapshot:{},parties:[{id:1,contact:2,contact_name:'نام اصلی شخص',party_role:'BUYER',signature_status:'PENDING',identity_snapshot:{full_name:'نام اصلاح‌شده قرارداد'}}]} as ContractRecord;
  const warning=contractMissingItems(contract).join(' ');
  expect(warning).toContain('نام اصلاح‌شده قرارداد');
  expect(warning).not.toContain('نام اصلی شخص');
 });
});
