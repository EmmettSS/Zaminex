// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {render, cleanup,fireEvent,screen} from '@testing-library/react';
import {MatchPanel} from './components/MatchPanel';
import type {MatchResult} from './lib/commercialDomain';
afterEach(cleanup);
const sale:MatchResult={property_file_id:11,title:'پیشنهاد خرید آزمایشی',deal_type:1,deal_type_name:'فروش',matched:true,match_percent:100,reasons:[],blockers:[],already_introduced:false};
const rent:MatchResult={...sale,property_file_id:22,title:'پیشنهاد اجاره آزمایشی',deal_type:2,deal_type_name:'اجاره'};
const requestedDeals=[{id:1,label:'خرید'},{id:2,label:'اجاره'},{id:3,label:'مشارکت'}];
it('separates matches by requested deal id, including an empty requested type',()=>{
 const introduce=vi.fn();
 render(<MatchPanel matches={[sale,rent]} requestedDeals={requestedDeals} offerable onIntroduce={introduce}/>);
 expect(screen.getByRole('tab',{name:'خرید (۱)'}).getAttribute('aria-selected')).toBe('true');
 expect(screen.getByText(sale.title)).toBeTruthy();expect(screen.queryByText(rent.title)).toBeNull();
 fireEvent.click(screen.getByRole('tab',{name:'اجاره (۱)'}));
 expect(screen.queryByText(sale.title)).toBeNull();expect(screen.getByText(rent.title)).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'معرفی'}));expect(introduce).toHaveBeenCalledWith(rent);
 fireEvent.click(screen.getByRole('tab',{name:'مشارکت (۰)'}));
 expect(screen.getByText('برای مشارکت فایل قابل پیشنهادی پیدا نشد')).toBeTruthy();
});
it('keeps one type simple and moves keyboard focus between multiple tabs',()=>{
 const {rerender}=render(<MatchPanel matches={[sale]} requestedDeals={[requestedDeals[0]]} offerable/>);
 expect(screen.queryByRole('tablist')).toBeNull();
 rerender(<MatchPanel matches={[sale,rent]} requestedDeals={requestedDeals} offerable/>);
 const buy=screen.getByRole('tab',{name:'خرید (۱)'});buy.focus();fireEvent.keyDown(buy,{key:'ArrowLeft'});
 expect(document.activeElement).toBe(screen.getByRole('tab',{name:'اجاره (۱)'}));
 rerender(<MatchPanel matches={[sale]} requestedDeals={[requestedDeals[0],requestedDeals[2]]} offerable/>);
 expect(screen.getByRole('tab',{name:'خرید (۱)'}).getAttribute('aria-selected')).toBe('true');
});
it('labels only the selected file and need as saving while blocking duplicate actions',()=>{
 const second={...sale,property_file_id:12,title:'فایل دوم'};
 render(<MatchPanel matches={[sale,second]} offerable onIntroduce={vi.fn()} busy pendingIntroduction={{property_file_id:11}}/>);
 expect(screen.getAllByRole('button',{name:'در حال ثبت…'})).toHaveLength(1);
 expect((screen.getByRole('button',{name:'معرفی'}) as HTMLButtonElement).disabled).toBe(true);
});
