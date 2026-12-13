// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import TasksWorkspacePage from './TasksWorkspacePage';
import {WorkspaceDialog} from '../../../shared/components/WorkspaceDialog';
vi.mock('./MyTasksPage',()=>({MyTasksPage:({tasks}:any)=><output data-testid="list">{tasks.map((t:any)=>t.title).join(',')}</output>}));
vi.mock('./TasksKanban',()=>({TasksKanban:({tasks}:any)=><output data-testid="board">{tasks.map((t:any)=>t.title).join(',')}</output>}));
vi.mock('./TasksCalendar',()=>({TasksCalendar:({tasks}:any)=><output data-testid="calendar">{tasks.map((t:any)=>t.title).join(',')}</output>}));
afterEach(()=>{cleanup();window.history.replaceState({},'','/');});
function workspace(role='admin',consultantId:string|null='1') {
 const tasks=[{id:1,title:'کار من',assigneeId:1,status:'IN_PROGRESS',due:'2000-01-01'},{id:2,title:'کار همکار',assigneeId:2,status:'COMPLETED',due:'2000-01-01'},{id:3,title:'لغوشده',assigneeId:1,status:'CANCELLED',due:'2000-01-01'}];
 return render(<TasksWorkspacePage page="my-tasks" list={{tasks,role,consultantId,onLoad:vi.fn(async()=>tasks),onSave:vi.fn(),onDelete:vi.fn(),onStatusChange:vi.fn()} as any} board={{tasks,loading:false} as any} calendar={{tasks}}/>);
}
it.each(['admin','range_manager'])('opens board first and preserves mine/team across views for %s',(role)=>{
 workspace(role);expect(screen.getByTestId('board').textContent).toBe('کار من,لغوشده');
 fireEvent.click(screen.getByRole('button',{name:'کارهای تیمِ مجاز'}));
 fireEvent.click(screen.getByRole('tab',{name:'فهرست'}));expect(screen.getByTestId('list').textContent).toContain('کار همکار');
 fireEvent.click(screen.getByRole('tab',{name:'تقویم'}));expect(screen.getByTestId('calendar').textContent).toContain('کار همکار');
 expect(window.location.search).toContain('scope=team');
});
it('limits consultant scope and excludes closed tasks from overdue',()=>{
 window.history.replaceState({},'','/app/my-tasks/?scope=team&overdue=1');workspace('consultant');
 expect(screen.getByTestId('board').textContent).toBe('کار من');expect(screen.queryByRole('button',{name:'کارهای تیمِ مجاز'})).toBeNull();
});
it('missing user id does not expose tasks as mine',()=>{workspace('admin',null);expect(screen.getByTestId('board').textContent).toBe('');});
it('traps focus, closes with Escape and restores opener',async()=>{
 function Example(){const[open,setOpen]=React.useState(false);return <><button onClick={()=>setOpen(true)}>بازکردن</button>{open?<WorkspaceDialog title="آزمایش" onClose={()=>setOpen(false)}><input aria-label="داخل"/><button onClick={()=>setOpen(false)}>بستن</button></WorkspaceDialog>:null}</>;}
 render(<Example/>);const opener=screen.getByRole('button',{name:'بازکردن'});opener.focus();fireEvent.click(opener);
 await waitFor(()=>expect(document.activeElement).toBe(screen.getByRole('textbox',{name:'داخل'})));
 opener.focus();expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
 fireEvent.keyDown(document.activeElement!,{key:'Escape'});await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());expect(document.activeElement).toBe(opener);
});
