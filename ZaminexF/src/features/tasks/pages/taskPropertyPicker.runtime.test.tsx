// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,screen} from '@testing-library/react';
import {TasksKanban} from './TasksKanban';
vi.mock('../../../shared/components/ui/PropertyCombobox',()=>({PropertyCombobox:({properties}:any)=><output data-testid="properties">{properties.map((p:any)=>p.title).join(',')}</output>}));
afterEach(cleanup);
it('keeps authorized properties available even when assigned expert differs from property consultant',()=>{
 render(<TasksKanban tasks={[]} loading={false} consultants={[]} properties={[{id:1,title:'ملک مجاز رنج',consultantId:'2'}] as any} currentUserId="1" role="admin" initialCreateOpen onCreate={vi.fn()} onStatusChange={vi.fn()} onSave={vi.fn()} onDelete={vi.fn()}/>);
 expect(screen.getByTestId('properties').textContent).toBe('ملک مجاز رنج');
});

import { renderWithPermissions as render } from "../../../shared/testing/renderWithPermissions";
