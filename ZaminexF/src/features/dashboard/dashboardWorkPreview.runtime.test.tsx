// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,render,screen} from '@testing-library/react';
import {AdminDashboard} from './AdminDashboard';
import {ConsultantDashboard} from './pages/ConsultantDashboard';
vi.mock('../../shared/components/ui/PropertyDistributionMap',()=>({PropertyDistributionMap:()=>null}));
vi.mock('./CrmOperationsSummary',()=>({CrmOperationsSummary:()=>null}));
vi.mock('recharts',async(importOriginal)=>({...await importOriginal<any>(),ResponsiveContainer:()=>null}));
afterEach(cleanup);
vi.mock('./DashboardActions',()=>({DashboardActions:()=> <section aria-label="الان چه کاری دارم؟"><h2>الان چه کاری دارم؟</h2></section>}));
it('admin action section comes before operational metrics without a duplicate preview',()=>{
 render(<AdminDashboard kpis={{totalProperties:0,activePropertyFiles:0,openTasks:1,followUpsDue:1,consultants:1,consultantsActive:1}} navigate={vi.fn()} onRefresh={vi.fn()}/>);
 const section=screen.getByRole('region',{name:'الان چه کاری دارم؟'});
 expect(section.compareDocumentPosition(screen.getByText('کل املاک')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
 expect(screen.queryByText('کارها و پیگیری‌های نیازمند اقدام')).toBeNull();
});
it('consultant action section precedes metrics and replaces old action lists',()=>{
 render(<ConsultantDashboard navigate={vi.fn()} tasks={[]} followups={[]} consultantId="7" userName="آزمایشی" kpis={{properties:0,propertyFiles:0,openTasks:0}}/>);
 const section=screen.getByRole('region',{name:'الان چه کاری دارم؟'});
 expect(section.compareDocumentPosition(screen.getByText('پیگیری‌های پیش‌رو')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
 expect(screen.queryByText('پیگیری‌های نیازمند اقدام')).toBeNull();
 expect(screen.queryByRole('heading',{name:'وظایف من'})).toBeNull();
});
it('internal manager sees operational dashboard without the financial chart',async()=>{
 const {PermissionProvider}=await import('../../shared/lib/permissions');
 render(<PermissionProvider permissions={null} role="internal_manager"><AdminDashboard kpis={{totalProperties:0,activePropertyFiles:0,openTasks:0,followUpsDue:0,consultants:0,consultantsActive:0}} navigate={vi.fn()} onRefresh={vi.fn()} revenueMonthly={[{month:'آبان',revenue:900,count:2}]}/></PermissionProvider>);
 expect(screen.queryByText('حجم معاملات بسته‌شده')).toBeNull();
 expect(screen.queryByText(/۹۰۰/)).toBeNull();
 expect(screen.getByText('کل املاک')).toBeTruthy();
});
