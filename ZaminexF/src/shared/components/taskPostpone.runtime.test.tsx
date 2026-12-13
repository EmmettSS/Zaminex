// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {TaskDetailModal} from './TaskDetailModal';
const {fetchMock}=vi.hoisted(()=>({fetchMock:vi.fn()}));
vi.mock('../lib/useLinkedRecord',()=>({useLinkedRecord:()=>({id:'17',record:{id:17,title:'پیگیری واقعی',status:'scheduled',type:'Call',date:'2030-01-01',canReschedule:false},loading:false,error:'',reload:vi.fn()})}));
vi.mock('../lib/apiClient',()=>({apiFetch:fetchMock,readJson:async(r:any)=>r.data}));
vi.mock('./ui/JalaliDateTimeInput',()=>({JalaliDateTimeInput:({label,value,onChange}:any)=><label>{label}<input aria-label={label} value={value} onChange={e=>onChange(e.target.value)}/></label>}));
vi.mock('./ui/JalaliDateInput',()=>({JalaliDateInput:({label,value,onChange}:any)=><label>{label}<input aria-label={label} value={value} onChange={e=>onChange(e.target.value)}/></label>}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
it('posts a new due date and reason, refreshes work without generic PATCH',async()=>{
 fetchMock.mockResolvedValue({ok:true,data:{results:[]}});const save=vi.fn(),close=vi.fn(),changed=vi.fn();window.addEventListener('work-items-changed',changed);
 render(<TaskDetailModal task={{id:9,status:'PENDING',canReschedule:true,updated_at:'version'}} onSave={save} onClose={close}/>);
 fireEvent.click(screen.getByRole('button',{name:'تعویق'}));
 fireEvent.change(screen.getByLabelText('موعد جدید'),{target:{value:'2030-12-01T06:00:00.000Z'}});fireEvent.change(screen.getByLabelText('دلیل تغییر موعد'),{target:{value:'نیاز به زمان'}});fireEvent.click(screen.getByRole('button',{name:'ثبت موعد جدید'}));
 await waitFor(()=>expect(close).toHaveBeenCalled());expect(fetchMock).toHaveBeenCalledWith('/tasks/api/tasks/9/reschedule/',expect.objectContaining({method:'POST',body:JSON.stringify({due_at:'2030-12-01T06:00:00.000Z',reason:'نیاز به زمان',expected_updated_at:'version'})}));expect(save).not.toHaveBeenCalled();expect(changed).toHaveBeenCalled();window.removeEventListener('work-items-changed',changed);
});
it('linked tasks open the actual followup with no generic task editor',()=>{
 fetchMock.mockResolvedValue({ok:true,data:{results:[]}});
 render(<TaskDetailModal task={{id:9,status:'PENDING',followupId:17}} onClose={vi.fn()} onSave={vi.fn()}/>);
 expect(screen.queryByRole('button',{name:'ذخیره تغییرات'})).toBeNull();expect(screen.queryByRole('button',{name:'تعویق'})).toBeNull();expect(screen.getAllByRole('dialog')).toHaveLength(1);expect(screen.getByRole('heading',{name:'پیگیری واقعی'})).toBeTruthy();expect(screen.getByRole('button',{name:'ثبت نتیجه'})).toBeTruthy();expect(screen.queryByRole('link',{name:'مشاهده و ثبت نتیجه پیگیری'})).toBeNull();
});
it('keeps the form open with its reason when a stale reschedule is rejected',async()=>{
 fetchMock.mockImplementation(async(url:string)=>url.endsWith('/history/')?{ok:true,data:{results:[]}}:{ok:false,data:{detail:'این کار تغییر کرده است؛ صفحه را تازه کنید.'}});
 const close=vi.fn();render(<TaskDetailModal task={{id:9,status:'PENDING',canReschedule:true}} onClose={close}/>);
 fireEvent.click(screen.getByRole('button',{name:'تعویق'}));fireEvent.change(screen.getByLabelText('موعد جدید'),{target:{value:'2030-12-01T06:00:00.000Z'}});fireEvent.change(screen.getByLabelText('دلیل تغییر موعد'),{target:{value:'علت آزمون'}});fireEvent.click(screen.getByRole('button',{name:'ثبت موعد جدید'}));
 await waitFor(()=>expect(screen.getByRole('alert').textContent).toContain('این کار تغییر کرده'));expect(close).not.toHaveBeenCalled();expect((screen.getByLabelText('دلیل تغییر موعد') as HTMLTextAreaElement).value).toBe('علت آزمون');
});

import { renderWithPermissions as render } from "../testing/renderWithPermissions";
