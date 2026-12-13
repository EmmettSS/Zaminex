// @vitest-environment jsdom
import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PermissionProvider, usePermissions, pageIsAllowed } from './permissions';
import type { Role, Page } from './types';
afterEach(cleanup);
function Probe() { const {can}=usePermissions(); return <div>{String(can('property_file.edit'))}</div>; }
const roles: Role[]=['range_manager','consultant','general_manager','internal_manager','finance'];
describe('employee permissions',()=>{
 for(const role of roles){
  it(`${role}: supply checkbox controls old UI callers`,()=>{
   const {rerender}=render(<PermissionProvider role={role} permissions={['property_file.edit']}><Probe/></PermissionProvider>);
   expect(screen.getByText('false')).toBeTruthy();
   rerender(<PermissionProvider role={role} permissions={['listing.edit']}><Probe/></PermissionProvider>);
   expect(screen.getByText('true')).toBeTruthy();
  });
  it(`${role}: view routes follow the actual view grants`,()=>{
   for(const [page,code] of [['properties','property.view'],['my-properties','property.view'],['property-files','listing.view'],['my-property-files','listing.view'],['property-files-explore','listing.view'],['crm-introductions','introduction.view'],['crm-viewings','viewing.view'],['crm-deals','deal.view'],['crm-contracts','contract.view'],['crm-finance','finance.view']] as [Page,string][]){
    expect(pageIsAllowed(page,role,[]),page).toBe(false);
    expect(pageIsAllowed(page,role,[code]),page).toBe(true);
   }
  });
 }
 it('does not grant access while permissions are loading',()=>{
  render(<PermissionProvider role="range_manager" permissions={null}><Probe/></PermissionProvider>);
  expect(screen.getByText('false')).toBeTruthy();
  expect(pageIsAllowed('property-files','range_manager',null)).toBe(false);
 });
});

import { getRoleNavPages } from './navPages';
for (const role of roles) {
 it(`${role}: explicitly granted destinations remain reachable through search`, () => {
  for (const [page, code] of [['crm-pipelines','pipeline.view'],['consultants','staff.manage'],['add-consultant','staff.create'],['manage-property-types','basics.property_types'],['crm-introductions','introduction.view'],['property-files-explore','listing.view'],['crm-contacts','contact.view']] as [Page,string][]) {
   expect(getRoleNavPages(role,[code]).map(item=>item.page)).toContain(page);
   expect(getRoleNavPages(role,[]).map(item=>item.page)).not.toContain(page);
  }
 });
}

for (const role of roles) {
 it(`${role}: employee writes do not grant the employee directory`, () => {
  expect(pageIsAllowed('consultants',role,['consultant.manage'])).toBe(false);
  expect(pageIsAllowed('consultants',role,['staff.manage'])).toBe(true);
  expect(pageIsAllowed('add-consultant',role,['consultant.manage'])).toBe(false);
  expect(pageIsAllowed('add-consultant',role,['staff.create'])).toBe(true);
 });
}

for (const role of roles) {
 it(`${role}: report, task and followup pages obey independent read grants`, () => {
  for (const [page,code] of [['crm-reports','report.view'],['my-tasks','task.view'],['tasks-kanban','task.view'],['tasks-calendar','task.view'],['follow-ups','followup.view'],['my-followups','followup.view']] as [Page,string][]) {
   expect(pageIsAllowed(page,role,[])).toBe(false);
   expect(pageIsAllowed(page,role,[code])).toBe(true);
  }
  expect(pageIsAllowed('manage-property-types',role,['basics.manage'])).toBe(false);
  expect(pageIsAllowed('manage-property-types',role,['basics.property_types'])).toBe(true);
 });
}
