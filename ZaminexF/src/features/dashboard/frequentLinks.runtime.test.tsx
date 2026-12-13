// @vitest-environment jsdom
import React from 'react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {PermissionProvider, ALL_PERMISSION_CODES} from '../../shared/lib/permissions';
import {apiFetch} from '../../shared/lib/apiClient';
import {FrequentLinks} from './FrequentLinks';
import {ConsultantDashboard} from './pages/ConsultantDashboard';
vi.mock('./DashboardActions',()=>({DashboardActions:()=>null}));
vi.mock('../../shared/components/ui/PropertyDistributionMap',()=>({PropertyDistributionMap:()=>null}));
import {defaultFrequentPages, resolveFrequentLinks} from './frequentLinks';
import type {Role} from '../../shared/lib/types';
vi.mock('../../shared/lib/apiClient',()=>({apiFetch:vi.fn()}));
afterEach(()=>{cleanup();vi.resetAllMocks();});
const reply=(pages:unknown)=>({ok:true,json:async()=>({pages})});
const mount=(id='1',permissions:string[]=ALL_PERMISSION_CODES)=> <PermissionProvider permissions={permissions} role="consultant"><FrequentLinks role="consultant" userId={id} navigate={vi.fn()}/></PermissionProvider>;

describe('personal frequent links',()=>{
 it.each(['admin','general_manager','internal_manager','range_manager','consultant','finance'] as Role[])('has six role defaults for %s', role=>{
  const links=resolveFrequentLinks(role,ALL_PERMISSION_CODES,[]);
  expect(links.map(x=>x.canonicalPage)).toEqual(defaultFrequentPages[role]);
  expect(new Set(links.map(x=>x.page)).size).toBe(6);
 });
 it('filters unknown, unauthorized and duplicate rankings and resolves personal labels',()=>{
  const links=resolveFrequentLinks('consultant',['property.view'],['crm-finance','properties','properties','unknown']);
  expect(links[0].page).toBe('my-properties');
  expect(links[0].label).toBe('املاک من');
  expect(links.some(x=>x.page==='crm-finance')).toBe(false);
 });
 it('does not infer grants while permissions are unknown',()=>{
  expect(resolveFrequentLinks('consultant',null,[])).toEqual([]);
 });
 it('renders real links and uses guarded app navigation for ordinary clicks',async()=>{
  vi.mocked(apiFetch).mockResolvedValue(reply(['crm-deals']) as Response);
  const navigate=vi.fn();
  render(<PermissionProvider role="consultant" permissions={ALL_PERMISSION_CODES}><FrequentLinks role="consultant" userId="1" navigate={navigate}/></PermissionProvider>);
  await waitFor(()=>expect(screen.getAllByRole('link')[0].textContent).toContain('مذاکرات'));
  const link=screen.getByRole('link',{name:'مذاکرات'});
  expect(link.getAttribute('href')).toBe('/app/crm/deals/');
  fireEvent.click(link);expect(navigate).toHaveBeenCalledWith('crm-deals');
  navigate.mockClear();fireEvent.click(link,{ctrlKey:true});expect(navigate).not.toHaveBeenCalled();
 });
 it('keeps authorized defaults on network failure without erasing history',async()=>{
  vi.mocked(apiFetch).mockRejectedValue(new Error('offline'));
  render(mount());
  await waitFor(()=>expect(apiFetch).toHaveBeenCalledTimes(1));
  expect(screen.getAllByRole('link')).toHaveLength(6);
  expect(screen.queryByRole('alert')).toBeNull();
 });
 it('ignores late prior-account responses and removes revoked destinations immediately',async()=>{
  let resolve!:(value:Response)=>void;
  vi.mocked(apiFetch).mockReturnValueOnce(new Promise(r=>{resolve=r;}));
  const view=render(mount('1'));
  vi.mocked(apiFetch).mockResolvedValue(reply(['crm-inquiries']) as Response);
  view.rerender(mount('2'));
  await waitFor(()=>expect(screen.getAllByRole('link')[0].textContent).toContain('درخواست‌های متقاضیان'));
  resolve(reply(['crm-deals']) as Response);
  await Promise.resolve();
  expect(screen.getAllByRole('link')[0].textContent).toContain('درخواست‌های متقاضیان');
  view.rerender(mount('2',['task.manage']));
  expect(screen.queryByRole('link',{name:'درخواست‌های متقاضیان'})).toBeNull();
 });
});

it('uses the account role even when another role opens the consultant dashboard directly',async()=>{
 vi.mocked(apiFetch).mockResolvedValue(reply([]) as Response);
 render(<PermissionProvider role="range_manager" permissions={ALL_PERMISSION_CODES}><ConsultantDashboard role="range_manager" consultantId="1" userName="آزمایشی" tasks={[]} followups={[]} navigate={vi.fn()} kpis={{properties:0,propertyFiles:0,openTasks:0}}/></PermissionProvider>);
 const section=screen.getByRole('region',{name:'دسترسی‌های پرکاربرد من'});
 expect(section.querySelector('a')?.textContent).toContain('کارتابل پذیرش');
});
