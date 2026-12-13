// @vitest-environment jsdom
import React from 'react';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {LoadingState} from './LoadingState';
afterEach(()=>{cleanup();vi.useRealTimers();});
it('announces honest loading and lets the user pause and resume motion',()=>{
 render(<LoadingState label="در حال دریافت آمار داشبورد…" layout="dashboard"/>);
 expect(screen.getByRole('status').textContent).toContain('در حال دریافت آمار داشبورد…');
 expect(screen.queryByRole('progressbar')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'توقف حرکت'}));
 expect(screen.getByRole('button',{name:'ادامه حرکت'}).getAttribute('aria-pressed')).toBe('true');
 fireEvent.click(screen.getByRole('button',{name:'ادامه حرکت'}));
 expect(screen.getByRole('button',{name:'توقف حرکت'}).getAttribute('aria-pressed')).toBe('false');
});
it('offers a real retry only after a slow wait and prevents overlapping retries',async()=>{
 vi.useFakeTimers();let resolve!:()=>void;
 const retry=vi.fn(()=>new Promise<void>(done=>{resolve=done;}));
 render(<LoadingState label="در حال دریافت اطلاعات" onRetry={retry}/>);
 expect(screen.queryByRole('button',{name:'دریافت دوباره'})).toBeNull();
 act(()=>{vi.advanceTimersByTime(8000);});
 const button=screen.getByRole('button',{name:'دریافت دوباره'});
 fireEvent.click(button);fireEvent.click(button);
 expect(retry).toHaveBeenCalledTimes(1);
 expect(screen.getByRole('button',{name:'در حال درخواست…'}).hasAttribute('disabled')).toBe(true);
 await act(async()=>{resolve();});
 expect(screen.queryByRole('button',{name:'دریافت دوباره'})).toBeNull();
});
it('does not invent a retry action without a callback, even after a long wait',()=>{
 vi.useFakeTimers();render(<LoadingState label="در حال بارگذاری بخش…"/>);
 act(()=>{vi.advanceTimersByTime(8000);});
 expect(screen.getByText('دریافت اطلاعات بیشتر از معمول طول کشیده است.')).toBeTruthy();
 expect(screen.queryByRole('button',{name:'دریافت دوباره'})).toBeNull();
});
