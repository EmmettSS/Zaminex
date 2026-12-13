// @vitest-environment jsdom
import React from 'react';
import {afterEach, expect, it, vi} from 'vitest';
import {act, cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {AIDescription, makeAIDescriptionFetcher} from './AIDescription';
import {toast} from '../../lib/utils';
vi.mock('../../lib/utils', async original => ({...await original<any>(), toast: vi.fn()}));
afterEach(() => {cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals();});
const result = {summary: 'نتیجه تازه', positives: [], negatives: []};
it('aborts the old selection and ignores its late rejection', async () => {
 let rejectOld!: (e: Error) => void;
 let oldSignal: AbortSignal | undefined;
 const first = vi.fn((signal?: AbortSignal) => {oldSignal = signal; return new Promise<any>((_, reject) => {rejectOld = reject;});});
 const {rerender} = render(<AIDescription title="تحلیل" fetchFn={first} reloadKey={1}/>);
 rerender(<AIDescription title="تحلیل" fetchFn={async () => result} reloadKey={2}/>);
 await screen.findByText('نتیجه تازه');
 expect(oldSignal?.aborted).toBe(true);
 await act(async () => {rejectOld(new Error('خطای قدیمی'));});
 expect(screen.getByText('نتیجه تازه')).toBeTruthy();
 expect(toast).not.toHaveBeenCalled();
});
it('notifies once for an active HTTP failure and allows a successful retry', async () => {
 const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({detail: 'خطای تحلیل'}), {status: 502, headers: {'content-type': 'application/json'}})).mockResolvedValueOnce(new Response(JSON.stringify(result), {status: 200}));
 vi.stubGlobal('fetch', fetchMock);
 render(<AIDescription title="تحلیل" fetchFn={makeAIDescriptionFetcher('staff', 7)}/>);
 await screen.findByText('خطای تحلیل');
 await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
 fireEvent.click(screen.getByRole('button', {name: /تلاش مجدد/}));
 await screen.findByText('نتیجه تازه');
 expect(screen.queryByText('خطای تحلیل')).toBeNull();
});
it('unmount aborts a pending request without reporting a stale error', async () => {
 let signal: AbortSignal | undefined;
 const {unmount} = render(<AIDescription title="تحلیل" fetchFn={s => {signal = s; return new Promise(() => {});}}/>);
 unmount();
 expect(signal?.aborted).toBe(true);
 expect(toast).not.toHaveBeenCalled();
});
it('keeps one pending request without retrying and shows a genuine empty result as an error', async () => {
 let resolveResponse!: (response: Response) => void;
 const fetchMock = vi.fn(() => new Promise<Response>(resolve => {resolveResponse = resolve;}));
 vi.stubGlobal('fetch', fetchMock);
 const {rerender} = render(<AIDescription title="تحلیل" fetchFn={makeAIDescriptionFetcher('staff', 7)} reloadKey={7}/>);
 rerender(<AIDescription title="تحلیل" fetchFn={makeAIDescriptionFetcher('staff', 7)} reloadKey={7}/>);
 expect(screen.getByText('در حال تحلیل…')).toBeTruthy();
 expect(fetchMock).toHaveBeenCalledTimes(1);
 expect(toast).not.toHaveBeenCalled();
 await act(async () => {resolveResponse(new Response('{}', {status: 200}));});
 await screen.findByText('پاسخ تحلیل خالی است؛ نتیجه‌ای دریافت نشد.');
 expect(fetchMock).toHaveBeenCalledTimes(1);
 expect(toast).toHaveBeenCalledTimes(1);
});
it('announces a network failure only once', async () => {
 vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network')));
 render(<AIDescription title="تحلیل" fetchFn={makeAIDescriptionFetcher('staff', 7)}/>);
 await screen.findByRole('button', {name: /تلاش مجدد/});
 expect(toast).toHaveBeenCalledTimes(1);
});
it.each([null, {}, {summary:'  ',positives:[' '],negatives:[]}, {summary:'',positives:'x',negatives:[]}, {summary:'متن',positives:[{}],negatives:[]}])('rejects empty or malformed AI payload %j', async payload => {
 vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(payload), {status:200})));
 render(<AIDescription title="تحلیل" fetchFn={makeAIDescriptionFetcher('staff',7)}/>);
 await screen.findByRole('button', {name:/تلاش مجدد/});
 expect(toast).toHaveBeenCalledTimes(1);
});
it('shows a genuine provider 503 once with manual retry', async () => {
 const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify({detail:'اختلال سرویس'}), {status:503}));
 vi.stubGlobal('fetch',fetchMock);
 render(<AIDescription title="تحلیل" fetchFn={makeAIDescriptionFetcher('staff',7)}/>);
 await screen.findByText('اختلال سرویس');
 expect(screen.getByRole('button', {name:/تلاش مجدد/})).toBeTruthy();
 expect(fetchMock).toHaveBeenCalledTimes(1);
 expect(toast).toHaveBeenCalledTimes(1);
});
it('shows disabled AI only for its explicit code', async () => {
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(JSON.stringify({code:'ai_unavailable'}), {status:503})));
 render(<AIDescription title="تحلیل" fetchFn={makeAIDescriptionFetcher('staff',7)}/>);
 await screen.findByText(/برای فعال‌سازی با مدیر سیستم/);
 expect(toast).not.toHaveBeenCalled();
});
it('does not retry the AI POST after a CSRF rejection', async () => {
 const fetchMock=vi.fn().mockImplementation(async () => new Response(JSON.stringify({detail:'CSRF Failed: missing token'}), {status:403,headers:{'content-type':'application/json'}}));
 vi.stubGlobal('fetch',fetchMock);
 render(<AIDescription title="تحلیل" fetchFn={makeAIDescriptionFetcher('staff',7)}/>);
 await screen.findByRole('button',{name:/تلاش مجدد/});
 expect(fetchMock).toHaveBeenCalledTimes(1);
 expect(toast).toHaveBeenCalledTimes(1);
});
it('shows freshness dates without scheduling a refresh', async () => {
 const fetchMock=vi.fn().mockResolvedValue(new Response(JSON.stringify({...result,generated_at:'2026-11-16T10:00:00Z',next_refresh_at:'2026-11-17T10:00:00Z'}),{status:200}));
 vi.stubGlobal('fetch',fetchMock);
 render(<AIDescription title="تحلیل" fetchFn={makeAIDescriptionFetcher('staff',7)}/>);
 await screen.findByText(/زمان تهیه تحلیل:/);
 expect(screen.getByText(/زمان به‌روزرسانی بعدی:/)).toBeTruthy();
 expect(fetchMock).toHaveBeenCalledTimes(1);
});
it('preserves CSRF recovery for ordinary writes and aborts before a retry', async () => {
 const {apiFetch}=await import('../../lib/apiClient');
 const rejection=() => new Response(JSON.stringify({detail:'CSRF Failed: missing token'}),{status:403,headers:{'content-type':'application/json'}});
 const fetchMock=vi.fn().mockResolvedValueOnce(rejection()).mockResolvedValueOnce(new Response('login')).mockResolvedValueOnce(new Response('{}'));
 vi.stubGlobal('fetch',fetchMock);
 expect((await apiFetch('/ordinary/',{method:'POST'})).ok).toBe(true);
 expect(fetchMock).toHaveBeenCalledTimes(3);
 const controller=new AbortController();
 const cancelFetch=vi.fn().mockResolvedValueOnce(rejection()).mockImplementationOnce(async (_url, options) => {
   expect(options.signal).toBe(controller.signal);
   controller.abort();
   return new Response('login');
 });
 vi.stubGlobal('fetch',cancelFetch);
 await expect(apiFetch('/ordinary/',{method:'POST',signal:controller.signal})).rejects.toMatchObject({name:'AbortError'});
 expect(cancelFetch).toHaveBeenCalledTimes(2);
});
it('normalizes text and displays no blank list entries', async () => {
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(JSON.stringify({summary:'  متن تحلیل  ',positives:['  نکته  ','  '],negatives:null}),{status:200})));
 render(<AIDescription title="تحلیل" fetchFn={makeAIDescriptionFetcher('staff',7)}/>);
 await screen.findByText('متن تحلیل');
 expect(screen.getByText('نکته')).toBeTruthy();
 expect(screen.getAllByRole('listitem')).toHaveLength(1);
});
