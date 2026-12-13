// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it} from 'vitest';
import {render, cleanup,fireEvent,screen,within} from '@testing-library/react';
import {AppraisalCompletionProgress} from './components/AppraisalCompletionProgress';
afterEach(cleanup);
it('checks only completed steps and cannot dismiss while finalization is pending',()=>{
 const view=render(<AppraisalCompletionProgress stage={0}/>);
 expect(screen.queryAllByText('انجام شد')).toHaveLength(0);
 view.rerender(<AppraisalCompletionProgress stage={2}/>);
 expect(screen.getAllByText('انجام شد')).toHaveLength(2);
 const current=screen.getByText('نهایی‌سازی ملک و ساخت فایل عرضه').closest('li')!;
 expect(within(current).getByText('در حال انجام')).toBeTruthy();
 const dialog=screen.getByRole('dialog');fireEvent.mouseDown(dialog.parentElement!);fireEvent.keyDown(document,{key:'Escape'});
 expect(screen.getByRole('dialog')).toBeTruthy();
 expect(screen.queryByRole('button',{name:'بستن'})).toBeNull();
 view.rerender(<AppraisalCompletionProgress stage={null}/>);
 expect(screen.queryByRole('dialog')).toBeNull();
});
