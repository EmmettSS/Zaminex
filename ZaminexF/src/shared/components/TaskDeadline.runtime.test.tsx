// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,render,screen} from '@testing-library/react';
import {TaskDeadline} from './TaskDeadline';
afterEach(()=>{cleanup();vi.useRealTimers();});
it('shows the exact Tehran clock and automatically changes from approaching to overdue',()=>{
 vi.useFakeTimers();vi.setSystemTime(new Date('2030-01-01T02:29:00Z'));
 render(<TaskDeadline task={{status:'IN_PROGRESS',dueAt:'2030-01-01T02:30:00Z'}}/>);
 expect(screen.getByText(/ساعت ۰۶:۰۰/)).toBeTruthy();
 expect(screen.getByText(/تا سررسید/)).toBeTruthy();
 act(()=>{vi.advanceTimersByTime(120000);});
 expect(screen.getByText(/عقب‌افتاده/)).toBeTruthy();
});
it('does not fabricate a clock for legacy date-only tasks',()=>{
 render(<TaskDeadline task={{status:'PENDING',due:'2030-01-01'}}/>);
 expect(screen.getByText('ساعت ثبت نشده')).toBeTruthy();
 expect(screen.queryByText(/ساعت ۰۰/)).toBeNull();
});
it('does not warn about closed tasks even if a stale server flag is true',()=>{
 render(<TaskDeadline task={{status:'COMPLETED',dueAt:'2000-01-01T00:00:00Z',isOverdue:true}}/>);
 expect(screen.queryByText(/عقب‌افتاده/)).toBeNull();
});
