// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,screen} from '@testing-library/react';
import {TasksKanban} from './TasksKanban';
import {MyTasksPage} from './MyTasksPage';
vi.mock('../../../shared/lib/useLinkedRecord',()=>({useLinkedRecord:()=>({id:'18',record:{id:18,title:'تماس واقعی',type:'Call',status:'scheduled',date:'2030-01-01',canReschedule:true},loading:false,error:'',reload:vi.fn()})}));
vi.mock('../../../shared/components/ActionMenu',()=>({ActionMenu:({actions}:any)=><div>{actions.map((a:any)=><button key={a.label} onClick={a.onClick}>{a.label}</button>)}</div>}));
afterEach(cleanup);
const task={id:1,title:'کار پیگیری',status:'PENDING',priority:'MEDIUM',assigneeId:7,followupId:18};
it('kanban keeps linked tasks readable without generic completion or state moves',()=>{
 const change=vi.fn();render(<TasksKanban tasks={[task]} loading={false} consultants={[]} properties={[]} currentUserId="7" role="consultant" onCreate={vi.fn()} onStatusChange={change} onSave={vi.fn()} onDelete={vi.fn()}/>);
 expect(screen.getByText(task.title)).toBeTruthy();expect(screen.queryByRole('button',{name:'تکمیل سریع'})).toBeNull();expect(screen.queryByRole('button',{name:/→/})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'مشاهده و ویرایش'}));expect(screen.getAllByRole('dialog')).toHaveLength(1);expect(screen.getByRole('heading',{name:'تماس واقعی'})).toBeTruthy();expect(screen.getByRole('button',{name:'تعویق'})).toBeTruthy();expect(screen.queryByText('مشاهده و ثبت نتیجه پیگیری')).toBeNull();expect(change).not.toHaveBeenCalled();
});
it('list omits generic completion for a task controlled by a followup',async()=>{
 render(<MyTasksPage tasks={[task]} consultantId="7" role="consultant" onLoad={vi.fn(async()=>[task])} onSave={vi.fn()} onStatusChange={vi.fn()} onDelete={vi.fn()}/>);
 expect(await screen.findByText(task.title)).toBeTruthy();expect(screen.queryByRole('button',{name:'تکمیل'})).toBeNull();
});

it('opens the linked followup result form directly without changing task status',()=>{
 const change=vi.fn();render(<TasksKanban tasks={[task]} loading={false} consultants={[]} properties={[]} currentUserId="7" role="consultant" onCreate={vi.fn()} onStatusChange={change} onSave={vi.fn()} onDelete={vi.fn()}/>);
 fireEvent.click(screen.getByRole('button',{name:'ثبت نتیجه پیگیری'}));
 expect(screen.getAllByRole('dialog')).toHaveLength(1);
 expect(screen.getByRole('textbox',{name:'نتیجه پیگیری'})).toBeTruthy();
 expect(screen.getByRole('button',{name:'ثبت نتیجه و تکمیل'})).toBeTruthy();
 expect(change).not.toHaveBeenCalled();
});
it('does not offer result entry for a closed linked task',()=>{
 render(<TasksKanban tasks={[{...task,status:'COMPLETED'}]} loading={false} consultants={[]} properties={[]} currentUserId="7" role="consultant" onCreate={vi.fn()} onStatusChange={vi.fn()} onSave={vi.fn()} onDelete={vi.fn()}/>);
 expect(screen.queryByRole('button',{name:'ثبت نتیجه پیگیری'})).toBeNull();
});

it('opens the real followup postpone form directly when the server allows it',()=>{
 const change=vi.fn();render(<TasksKanban tasks={[{...task,followupCanReschedule:true}]} loading={false} consultants={[]} properties={[]} currentUserId="7" role="consultant" onCreate={vi.fn()} onStatusChange={change} onSave={vi.fn()} onDelete={vi.fn()}/>);
 fireEvent.click(screen.getByRole('button',{name:'تعویق'}));
 expect(screen.getAllByRole('dialog')).toHaveLength(1);
 expect(screen.getByRole('textbox',{name:'دلیل تعویق'})).toBeTruthy();
 expect(change).not.toHaveBeenCalled();
});
it('hides followup postpone when the server does not allow it',()=>{
 render(<TasksKanban tasks={[{...task,followupCanReschedule:false}]} loading={false} consultants={[]} properties={[]} currentUserId="7" role="consultant" onCreate={vi.fn()} onStatusChange={vi.fn()} onSave={vi.fn()} onDelete={vi.fn()}/>);
 expect(screen.queryByRole('button',{name:'تعویق'})).toBeNull();
 expect(screen.getByRole('button',{name:'ثبت نتیجه پیگیری'})).toBeTruthy();
});

import { renderWithPermissions as render } from "../../../shared/testing/renderWithPermissions";
