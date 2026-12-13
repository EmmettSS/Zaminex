// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TaskDetailModal } from "../../../shared/components/TaskDetailModal";
import { FollowUpDialog } from "./FollowUpDialog";
import { MyTasksPage } from "../../tasks/pages/MyTasksPage";
import { apiFetch } from "../../../shared/lib/apiClient";
const permission = vi.hoisted(() => ({allowed: true}));
vi.mock("../../../shared/lib/permissions", () => ({usePermissions: () => ({can: () => permission.allowed})}));
vi.mock("../../../shared/lib/apiClient", async original => ({...await original<object>(), apiFetch: vi.fn()}));
vi.mock("../../../shared/components/ui/JalaliDateTimeInput", () => ({JalaliDateTimeInput: ({label, value, onChange}: any) => <label>{label}<input value={value} onChange={event => onChange(event.target.value)}/></label>}));
const record = {id: 18, title: "تماس واقعی با مالک", type: "Call", status: "scheduled", date: "2030-01-01", canReschedule: true, probability: 0, version: 7, linkedTaskId: 9};
afterEach(() => {cleanup();vi.clearAllMocks();permission.allowed=true;});

it("opens the real followup directly from a task and reschedules inside the same single dialog", async () => {
 const close=vi.fn();
 vi.mocked(apiFetch).mockImplementation(async url => new Response(JSON.stringify(String(url).endsWith('/reschedule/') ? {id:18} : record)));
 render(<TaskDetailModal task={{id:9,title:"کار متصل",followupId:18}} onClose={close}/>);
 await screen.findByRole("heading",{name:record.title});
 expect(screen.getAllByRole("dialog")).toHaveLength(1);
 expect(vi.mocked(apiFetch).mock.calls.every(([url]) => !String(url).includes('/tasks/'))).toBe(true);
 fireEvent.click(screen.getByRole("button",{name:"تعویق"}));
 expect(screen.getAllByRole("dialog")).toHaveLength(1);
 fireEvent.change(screen.getByRole("textbox",{name:"دلیل تعویق"}),{target:{value:"مشتری زمان بیشتری خواست"}});
 fireEvent.change(screen.getByRole("textbox",{name:"زمان جدید پیگیری"}),{target:{value:"2035-01-01T05:30:00.000Z"}});
 fireEvent.click(screen.getByRole("button",{name:"ثبت تعویق"}));
 await waitFor(()=>expect(close).toHaveBeenCalled());
 expect(apiFetch).toHaveBeenCalledWith('/followups/api/followups/18/reschedule/',expect.objectContaining({method:'POST',body:JSON.stringify({scheduled_at:'2035-01-01T05:30:00.000Z',reason:'مشتری زمان بیشتری خواست',version:7})}),undefined);
});
it("retains the real result on server failure and never patches the linked task",async()=>{
 vi.mocked(apiFetch).mockResolvedValue(new Response(JSON.stringify({detail:"این پیگیری تغییر کرده است"}),{status:409}));
 const close=vi.fn();render(<FollowUpDialog id="18" record={record} onClose={close}/>);
 fireEvent.click(screen.getByRole('button',{name:'ثبت نتیجه'}));
 fireEvent.change(screen.getByRole('textbox',{name:'نتیجه پیگیری'}),{target:{value:'با مالک صحبت شد'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت نتیجه و تکمیل'}));
 expect(await screen.findByRole('alert')).toBeTruthy();
 expect((screen.getByRole('textbox',{name:'نتیجه پیگیری'}) as HTMLTextAreaElement).value).toBe('با مالک صحبت شد');
 expect(close).not.toHaveBeenCalled();
 expect(apiFetch).toHaveBeenCalledWith('/followups/api/followups/18/complete/',expect.objectContaining({body:JSON.stringify({outcome:'با مالک صحبت شد',probability:0,version:7})}),undefined);
});
it.each([false,true])("requires both global permission and the record's reschedule permission (%s)",allowed=>{
 permission.allowed=allowed;
 render(<FollowUpDialog id="18" record={{...record,canReschedule:false}} onClose={vi.fn()}/>);
 expect(screen.queryByRole('button',{name:'تعویق'})).toBeNull();
});
it("does not allow a crafted initial reschedule action when permission is missing",()=>{
 permission.allowed=false;
 render(<FollowUpDialog id="18" record={record} initialAction="reschedule" onClose={vi.fn()}/>);
 expect(screen.queryByRole('textbox',{name:'دلیل تعویق'})).toBeNull();
 expect(screen.queryByRole('button',{name:'تعویق'})).toBeNull();
});
it("puts a permitted standalone task's postpone form one click away from its list card",async()=>{
 const task={id:9,title:'کار شخصی آزمایشی',status:'PENDING',priority:'MEDIUM',assigneeId:7,canReschedule:true};
 vi.mocked(apiFetch).mockImplementation(async()=>new Response(JSON.stringify({results:[]})));
 render(<MyTasksPage tasks={[task]} consultantId="7" role="consultant" onLoad={vi.fn(async()=>[task])} onSave={vi.fn()} onStatusChange={vi.fn()} onDelete={vi.fn()}/>);
 fireEvent.click(await screen.findByRole('button',{name:'تعویق'}));
 expect(screen.getAllByRole('dialog')).toHaveLength(1);
 expect(screen.getByRole('textbox',{name:'دلیل تغییر موعد'})).toBeTruthy();
});

it("does not offer mutation controls when the exact record fails to load",()=>{
 render(<FollowUpDialog id="18" record={record} error="این پیگیری در دسترس نیست" onClose={vi.fn()}/>);
 expect(screen.getByRole('alert').textContent).toContain('در دسترس نیست');
 expect(screen.queryByRole('button',{name:'تعویق'})).toBeNull();
 expect(screen.queryByRole('button',{name:'ثبت نتیجه'})).toBeNull();
});
it('confirms deletion inside the existing task dialog and restores details on cancel',()=>{
 vi.mocked(apiFetch).mockImplementation(async()=>new Response(JSON.stringify({results:[]})));
 render(<TaskDetailModal task={{id:9,title:'کار شخصی آزمایشی',status:'PENDING'}} onClose={vi.fn()} onDelete={vi.fn()}/>);
 fireEvent.click(screen.getByRole('button',{name:'حذف وظیفه'}));
 expect(screen.getAllByRole('dialog',{hidden:true})).toHaveLength(1);
 fireEvent.click(screen.getByRole('button',{name:'انصراف'}));
 expect(screen.getByRole('heading',{name:'کار شخصی آزمایشی'})).toBeTruthy();
});
