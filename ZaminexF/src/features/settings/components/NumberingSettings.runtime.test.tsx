import { ToastContainer } from '../../../shared/components/ui/ToastContainer';
// @vitest-environment jsdom
import {afterEach, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {PermissionProvider} from '../../../shared/lib/permissions';
import {NumberingSettings} from './NumberingSettings';
const api = vi.hoisted(() => ({apiFetch:vi.fn(), readJson:async (r:Response)=>r.json(), apiErrorMessage:(_d:unknown,f:string)=>f}));
vi.mock('../../../shared/lib/apiClient',()=>api);
afterEach(()=>{cleanup();vi.clearAllMocks();});
const view=(permissions:string[])=><PermissionProvider permissions={permissions}><NumberingSettings csrfToken=""/></PermissionProvider>;
it('does not request or show settings without permission and clears them on revoke',async()=>{
 api.apiFetch.mockResolvedValue(new Response(JSON.stringify({prefix:'ZF',nextNumber:'ZF-3334'})));
 const result=render(view([]));expect(api.apiFetch).not.toHaveBeenCalled();
 result.rerender(<><ToastContainer/>{view(['numbering.manage'])}</>);await screen.findByDisplayValue('ZF');
 result.rerender(view([]));expect(screen.queryByDisplayValue('ZF')).toBeNull();
 expect(api.apiFetch).toHaveBeenCalledTimes(1);
});
it('saves only prefix and shows the returned next number',async()=>{
 api.apiFetch.mockImplementation(async (_url:string,opts:RequestInit)=>new Response(JSON.stringify(opts.method ? {prefix:'AB',nextNumber:'AB-3334'} : {prefix:'ZF',nextNumber:'ZF-3334'})));
 render(<><ToastContainer/>{view(['numbering.manage'])}</>);const input=await screen.findByDisplayValue('ZF');
 fireEvent.change(input,{target:{value:'AB'}});fireEvent.click(screen.getByRole('button',{name:'ذخیره پیشوند'}));
 await screen.findByText('AB-3334');
 expect((await screen.findByText('پیشوند ذخیره شد.')).closest('[aria-label="پیام‌های سیستم"]')).not.toBeNull();
 expect(JSON.parse(api.apiFetch.mock.calls[1][1].body)).toEqual({prefix:'AB'});
});
it('shows load failure with retry and does not offer save on an unloaded form',async()=>{
 api.apiFetch.mockRejectedValueOnce(new Error('خطای دریافت'));
 api.apiFetch.mockResolvedValue(new Response(JSON.stringify({prefix:'ZF',nextNumber:'ZF-3334'})));
 render(<><ToastContainer/>{view(['numbering.manage'])}</>);await screen.findByText('خطای دریافت');
 expect(screen.queryByRole('button',{name:'ذخیره پیشوند'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'تلاش دوباره'}));await screen.findByDisplayValue('ZF');
 await waitFor(()=>expect(api.apiFetch).toHaveBeenCalledTimes(2));
});
