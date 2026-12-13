// @vitest-environment jsdom
import {afterEach,describe,expect,it,vi} from 'vitest';
import {render, cleanup,fireEvent,screen} from '@testing-library/react';
import {NextStepPanel} from './components/NextStepPanel';
import {stepGuidance,type InquiryRecord} from './lib/commercialDomain';
import {stageGuidanceForRole,type PropertyCaseRecord} from './lib/supplyDomain';
afterEach(cleanup);
const summary={key:'deal_result',headline:'نتیجه مذاکره را ثبت کنید',body:'مذاکره همین فایل',canAct:true,state:'action' as const,owner:'مسئول آزمایشی',dueAt:'2026-11-21T08:00:00Z',target:{page:'crm-deals' as const,id:12}};
const record={id:1,status:'ACTIVE',stage:'negotiation',next_step:summary} as unknown as InquiryRecord;
describe('case next step',()=>{
 it('uses server guidance rather than generic stage',()=>{
  expect(stepGuidance(record,'consultant','4')).toMatchObject(summary);
 });
 it('distinguishes completed records with an older server',()=>{
  expect(stepGuidance({...record,next_step:undefined,status:'COMPLETED'},'admin').headline).toContain('تکمیل');
 });
 it('does not promise an action when old response explicitly denies capability',()=>{
  expect(stepGuidance({...record,next_step:undefined,stage:'matching',can_create_introduction:false},'consultant').canAct).toBe(false);
 });
 it('uses supply server permissions instead of manager role',()=>{
  const denied={...summary,canAct:false,state:'waiting',target:null,headline:'منتظر بررسی مسئول مجاز'};
  expect(stageGuidanceForRole({next_step:denied} as unknown as PropertyCaseRecord,'admin','1').canActNow).toBe(false);
 });
 it('navigates to exact record without executing an operation',()=>{
  const navigate=vi.fn();render(<NextStepPanel guidance={summary} navigate={navigate}/>);
  expect(screen.getByText('مسئول: مسئول آزمایشی')).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'ادامه این کار'}));
  expect(navigate).toHaveBeenCalledExactlyOnceWith('crm-deals',12);
 });
 it.each(['waiting','unknown','done'] as const)('shows no command for %s',state=>{
  render(<NextStepPanel guidance={{...summary,state,canAct:false,target:null}} navigate={vi.fn()}/>);
  expect(screen.queryByRole('button')).toBeNull();
 });
});

it('opens the introduction itself through guarded query navigation',()=>{
 window.history.replaceState({},'', '/app/crm/inquiries/1/');
 const navigate=vi.fn();
 render(<NextStepPanel guidance={{...summary,target:{page:'crm-introductions',id:7,query:'introduction'}}} navigate={navigate}/>);
 fireEvent.click(screen.getByRole('button',{name:'ادامه این کار'}));
 expect(window.location.pathname).toBe('/app/crm/introductions/');
 expect(new URLSearchParams(window.location.search).get('introduction')).toBe('7');
 expect(new URLSearchParams(window.location.search).get('inquiry')).toBeNull();
 expect(navigate).not.toHaveBeenCalled();
});

it('does not show a redundant navigation button on its destination record',()=>{
 render(<NextStepPanel guidance={summary} navigate={vi.fn()} currentPage="crm-deals" currentId={12}/>);
 expect(screen.queryByRole('button')).toBeNull();
});
