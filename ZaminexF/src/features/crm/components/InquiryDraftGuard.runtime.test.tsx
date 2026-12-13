// @vitest-environment jsdom
import {render, act,cleanup,fireEvent,screen} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {InquiryDraftGuard} from './InquiryDraftGuard';
import {requestAppNavigation} from '../../../shared/lib/appNavigationGuard';
afterEach(cleanup);
it('asks before discarding dirty inquiry inputs and preserves them on cancel',()=>{
 const proceed=vi.fn();render(<InquiryDraftGuard dirty busy={false}/>);
 act(()=>{expect(requestAppNavigation(proceed)).toBe(false);});expect(proceed).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'ماندن و ادامه ویرایش'}));expect(proceed).not.toHaveBeenCalled();
 act(()=>{requestAppNavigation(proceed);});fireEvent.click(screen.getByRole('button',{name:'خروج و کنارگذاشتن تغییرات'}));expect(proceed).toHaveBeenCalledTimes(1);
});
it('clears an obsolete prompt after saving while allowing later navigation',()=>{
 const proceed=vi.fn();const {rerender}=render(<InquiryDraftGuard dirty busy={false}/>);
 act(()=>{requestAppNavigation(proceed);});expect(screen.getByRole('dialog')).toBeTruthy();
 rerender(<InquiryDraftGuard dirty={false} busy={false}/>);
 expect(screen.queryByRole('dialog')).toBeNull();expect(proceed).not.toHaveBeenCalled();
 act(()=>{expect(requestAppNavigation(proceed)).toBe(true);});expect(proceed).toHaveBeenCalledOnce();
});
it('keeps navigation blocked while a save is still pending even when the values are clean',()=>{
 const proceed=vi.fn();render(<InquiryDraftGuard dirty={false} busy/>);
 act(()=>{expect(requestAppNavigation(proceed)).toBe(false);});expect(proceed).not.toHaveBeenCalled();
 expect((screen.getByRole('button',{name:'خروج و کنارگذاشتن تغییرات'}) as HTMLButtonElement).disabled).toBe(true);
});
