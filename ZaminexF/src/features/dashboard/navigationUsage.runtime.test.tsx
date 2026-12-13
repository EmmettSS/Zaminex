// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,render} from '@testing-library/react';
import {apiFetch} from '../../shared/lib/apiClient';
import {useNavigationUsage, type NavigationUsageOptions} from './useNavigationUsage';
vi.mock('../../shared/lib/apiClient',()=>({apiFetch:vi.fn()}));
afterEach(()=>{cleanup();vi.resetAllMocks();});
const base:NavigationUsageOptions={page:'crm-inquiries',role:'consultant',permissions:['inquiry.view','deal.view'],userId:'1',authenticated:true,notFound:false,hasRecord:false};
function Harness(props:NavigationUsageOptions){useNavigationUsage(props);return null;}
it('counts committed direct entries once across StrictMode and rerenders; supports history transitions',()=>{
 vi.mocked(apiFetch).mockResolvedValue({ok:true} as Response);
 const view=render(<React.StrictMode><Harness {...base}/></React.StrictMode>);
 expect(apiFetch).toHaveBeenCalledTimes(1);
 expect(JSON.parse(vi.mocked(apiFetch).mock.calls[0][1]!.body as string)).toEqual({page:'crm-inquiries'});
 view.rerender(<React.StrictMode><Harness {...base} permissions={[...base.permissions!]}/></React.StrictMode>);
 expect(apiFetch).toHaveBeenCalledTimes(1);
 view.rerender(<React.StrictMode><Harness {...base} page="crm-deals"/></React.StrictMode>);
 view.rerender(<React.StrictMode><Harness {...base}/></React.StrictMode>);
 expect(apiFetch).toHaveBeenCalledTimes(3);
 expect(vi.mocked(apiFetch).mock.calls[0][1]).toMatchObject({notifyErrors:false,retryCsrf:false});
});
it('skips records, rejected and unauthenticated pages and does not retry failed events',async()=>{
 vi.mocked(apiFetch).mockRejectedValue(new Error('offline'));
 const view=render(<Harness {...base} hasRecord/>);
 expect(apiFetch).not.toHaveBeenCalled();
 view.rerender(<Harness {...base} notFound/>);
 view.rerender(<Harness {...base} permissions={[]}/>);
 view.rerender(<Harness {...base} authenticated={false}/>);
 expect(apiFetch).not.toHaveBeenCalled();
 view.rerender(<Harness {...base}/>);
 await Promise.resolve();
 expect(apiFetch).toHaveBeenCalledTimes(1);
 view.rerender(<Harness {...base}/>);
 expect(apiFetch).toHaveBeenCalledTimes(1);
});
