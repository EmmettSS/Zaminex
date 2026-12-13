// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,render,screen} from '@testing-library/react';
import {MyTasksPage} from './MyTasksPage';
afterEach(cleanup);
it('does not describe a failed request as an empty successful task list',async()=>{
 render(<MyTasksPage tasks={[]} consultantId="1" role="admin" onLoad={vi.fn(async()=>{throw new Error('خطای آزمایشی دریافت');})} onSave={vi.fn()} onStatusChange={vi.fn()} onDelete={vi.fn()}/>);
 expect(await screen.findByText('خطای آزمایشی دریافت')).toBeTruthy();
 expect(screen.queryByText('وظیفه‌ای نیست')).toBeNull();
});
