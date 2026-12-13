// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import TasksWorkspacePage from './TasksWorkspacePage';
vi.mock('./MyTasksPage',()=>({MyTasksPage:({tasks}:any)=><output data-testid="rows">{tasks.map((t:any)=>t.title).join(',')}</output>}));
vi.mock('./TasksKanban',()=>({TasksKanban:({tasks}:any)=><output data-testid="rows">{tasks.map((t:any)=>t.title).join(',')}</output>}));
vi.mock('./TasksCalendar',()=>({TasksCalendar:({tasks}:any)=><output data-testid="rows">{tasks.map((t:any)=>t.title).join(',')}</output>}));
afterEach(()=>{cleanup();window.history.replaceState({},'','/');});
async function choose(label:string,option:string) {
 Element.prototype.scrollIntoView = vi.fn();
 fireEvent.keyDown(screen.getByRole('combobox',{name:label}),{key:'Enter'});
 const item = await screen.findByRole('option',{name:option});
 fireEvent.pointerUp(item,{pointerType:'touch'});fireEvent.click(item);
}
it('preserves source, category, team and overdue across views, without guessing unknown origin',async()=>{
 window.history.replaceState({},'','/?scope=team&overdue=1');
 const tasks=[{id:1,title:'خودم',assigneeId:1,task_type:'SITE_VISIT',origin:'self',status:'PENDING',due:'2000-01-01'},{id:2,title:'قدیمی',assigneeId:1,task_type:'SITE_VISIT',status:'PENDING',due:'2000-01-01'},{id:3,title:'مدیر',assigneeId:1,inquiryId:3,task_type:'DOCUMENT',origin:'assigned',status:'PENDING',due:'2000-01-01'}];
 render(<TasksWorkspacePage page="my-tasks" list={{tasks,role:'admin',consultantId:1,onLoad:vi.fn(async()=>tasks)} as any} board={{loading:false} as any} calendar={{} as any}/>);
 await choose('منشأ کار','ساخته خود کارشناس');
 await choose('دسته کار','کارشناسی ملک');
 for(const name of ['فهرست','تخته','تقویم']){fireEvent.click(screen.getByRole('tab',{name}));expect(screen.getByTestId('rows').textContent).toBe('خودم');}
 expect(window.location.search).toContain('overdue=1');expect(window.location.search).toContain('scope=team');
 await choose('منشأ کار','منشأ نامشخص (قدیمی)');expect(screen.getByTestId('rows').textContent).toBe('قدیمی');
 await choose('منشأ کار','واگذارشده به کارشناس');expect(screen.getByTestId('rows').textContent).toBe('');
 await choose('دسته کار','متقاضی');expect(screen.getByTestId('rows').textContent).toBe('مدیر');
});
