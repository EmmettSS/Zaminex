// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StaffUsernameModal } from './StaffUsernameModal';
import { PermissionProvider } from '../../../shared/lib/permissions';
import { ConsultantsPage } from '../pages/ConsultantsPage';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const staff={id:'7',name:'کارمند آزمایشی',username:'old_username'};
it('submits only the selected employee username',async()=>{
 const fetcher=vi.fn(async()=>new Response(JSON.stringify({username:'new_username'})));
 vi.stubGlobal('fetch',fetcher);
 const saved=vi.fn();render(<StaffUsernameModal staff={staff} onClose={vi.fn()} onSaved={saved}/>);
 fireEvent.change(screen.getByRole('textbox',{name:'نام کاربری جدید'}),{target:{value:'new_username'}});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره نام کاربری'}));
 await waitFor(()=>expect(saved).toHaveBeenCalledWith('new_username'));
 const [url,init]=fetcher.mock.calls[0] as unknown as [string,RequestInit];
 expect(url).toBe('/accounts/staff/7/set-username/');expect(JSON.parse(String(init.body))).toEqual({username:'new_username'});
});
it('keeps the draft and modal open after duplicate rejection',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({username:['نام تکراری است']}),{status:400})));
 const saved=vi.fn();render(<StaffUsernameModal staff={staff} onClose={vi.fn()} onSaved={saved}/>);
 fireEvent.change(screen.getByRole('textbox',{name:'نام کاربری جدید'}),{target:{value:'taken_username'}});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره نام کاربری'}));
 expect(await screen.findByRole('alert')).toBeTruthy();
 expect((screen.getByRole('textbox',{name:'نام کاربری جدید'}) as HTMLInputElement).value).toBe('taken_username');
 expect(saved).not.toHaveBeenCalled();
});
it.each([['admin',['staff.username'],true],['admin',[],false],['general_manager',['staff.username'],false]] as const)('menu permission for %s %s',async(role,permissions,visible)=>{
 render(<PermissionProvider role={role} permissions={[...permissions]}><ConsultantsPage navigate={vi.fn()} consultants={[{id:7,full_name:'کارمند آزمایشی',user:{username:'old_username',role:'AGENT'},branch:'آزمایشی',is_active:true}]} loading={false} error={null} onToggleActive={vi.fn()} onDelete={vi.fn()} onEdit={vi.fn()}/></PermissionProvider>);
 const menus=screen.queryAllByRole('button').filter(button=>button.querySelector('svg') && !button.textContent?.trim());
 if(visible){expect(menus.length).toBeGreaterThan(0);fireEvent.click(menus[0]);fireEvent.click(await screen.findByText('تغییر نام کاربری'));expect(await screen.findByRole('dialog',{name:'تغییر نام کاربری'})).toBeTruthy();}
 else{if(menus[0]) fireEvent.click(menus[0]);expect(screen.queryByText('تغییر نام کاربری')).toBeNull();}
});
