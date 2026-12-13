// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,screen,waitFor,within} from '@testing-library/react';
import {InquiryRegisterPage} from './pages/InquiryRegisterPage';
import type {Role} from '../../shared/lib/types';
afterEach(()=>{cleanup();vi.unstubAllGlobals();window.localStorage.clear();});
const json=(v:unknown)=>new Response(JSON.stringify(v));
it.each([
 ['admin',false,false,false], // both general and internal manager use admin in presentation.py
 ['range_manager',false,false,false],
 ['consultant',true,false,false],
 ['consultant',false,true,false],
 ['consultant',false,false,true],
] as const)('shows reception for role=%s automatic=%s historicalAutomatic=%s only when applicable',async(role,automatic,historicalAutomatic,expected)=>{
 vi.stubGlobal('fetch',vi.fn(async(input)=>{
  const path=String(input).split('?')[0];if (path.includes("/scopes/registration-options/")) return json({restricted:false,ranges:[]});
  if(path.endsWith('/workflow-settings/policy/'))return json({auto_accept_property_leads:false,auto_accept_inquiries:automatic});
  if(path==='/crm/api/inquiries/42/')return json({id:42,code:'I-42',contact_name:'آزمایشی',lead_status:'ACCEPTED',acceptance_status:'ACCEPTED',assigned_to:7,stage:'matching',status:'ACTIVE',version:1,lead_auto_accepted:historicalAutomatic,needs_confirmed_at:'2026-11-02',preferences:[]});
  return json([]);
 }));
 render(<InquiryRegisterPage csrfToken="" role={role as Role} currentUserId="7" recordId="42" navigate={()=>undefined}/>);
 await screen.findByText('کد: I-42');
 const nav=screen.getByRole('navigation',{name:'مراحل درخواست متقاضی'});
 await waitFor(()=>expect(Boolean(within(nav).queryByRole('button',{name:'مشاهده مرحله تأیید و ارجاع مدیر رنج'}))).toBe(expected));
 expect(within(nav).getAllByRole('button')).toHaveLength(expected?6:5);
 expect(within(nav).getByRole('button',{name:'مشاهده مرحله مذاکره'})).toBeTruthy();
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";
