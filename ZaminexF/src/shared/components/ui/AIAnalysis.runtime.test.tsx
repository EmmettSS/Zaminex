// @vitest-environment jsdom
import {afterEach, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {PermissionProvider} from '../../lib/permissions';
import {AIAnalysis} from './AIAnalysis';

afterEach(() => {cleanup(); vi.unstubAllGlobals();});
const form = (permissions = ['property.view']) => <PermissionProvider permissions={permissions}><AIAnalysis entity="property" id={7} title="تحلیل آزمایشی"/></PermissionProvider>;
const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), {status});
it('never sends analysis for a disabled section or absent permission', async () => {
 const fetch = vi.fn(async () => response({property: false, staff: true})); vi.stubGlobal('fetch', fetch);
 const view = render(form([])); expect(fetch).not.toHaveBeenCalled();
 view.rerender(form()); await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
 expect(screen.queryByText('تحلیل آزمایشی')).toBeNull();
 expect(fetch.mock.calls.some(c => String(c[0]).includes('/ai/property/'))).toBe(false);
});
it('loads enabled analysis and removes it when settings change', async () => {
 let enabled = true;
 const fetch = vi.fn(async (url) => response(String(url).includes('ai-availability') ? {property: enabled, staff: false} : {summary: 'نتیجه آزمایشی', positives: [], negatives: []}));
 vi.stubGlobal('fetch', fetch); render(form());
 await screen.findByText('نتیجه آزمایشی');
 enabled = false; fireEvent(window, new Event('zaminex:ai-settings-changed'));
 await waitFor(() => expect(screen.queryByText('نتیجه آزمایشی')).toBeNull());
 expect(fetch.mock.calls.filter(c => String(c[0]).includes('/ai/property/'))).toHaveLength(1);
});
it('fails closed on availability errors and retries without analysis on failure', async () => {
 const fetch = vi.fn().mockResolvedValueOnce(response({}, 500)).mockResolvedValueOnce(response({property: false, staff: true}));
 vi.stubGlobal('fetch', fetch); render(form());
 fireEvent.click(await screen.findByRole('button', {name: 'تلاش دوباره'}));
 await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
 expect(fetch.mock.calls.some(c => String(c[0]).includes('/ai/property/'))).toBe(false);
});
it('revocation removes existing analysis without another request', async () => {
 const fetch = vi.fn(async (url) => response(String(url).includes('ai-availability') ? {property: true, staff: false} : {summary: 'نتیجه آزمایشی', positives: [], negatives: []}));
 vi.stubGlobal('fetch', fetch); const view = render(form());
 await screen.findByText('نتیجه آزمایشی');
 view.rerender(form([])); expect(screen.queryByText('نتیجه آزمایشی')).toBeNull();
 expect(fetch).toHaveBeenCalledTimes(2);
});
it('ignores a stale availability response after revocation', async () => {
 let finish: (r: Response) => void = () => {};
 const fetch = vi.fn(() => new Promise<Response>(resolve => {finish = resolve;}));
 vi.stubGlobal('fetch', fetch); const view = render(form());
 view.rerender(form([])); finish(response({property: true}));
 await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
 expect(screen.queryByText('تحلیل آزمایشی')).toBeNull();
});
