// @vitest-environment jsdom
import {afterEach,expect,it} from 'vitest';
import {render, cleanup,fireEvent,screen,within} from '@testing-library/react';
import {IntroductionStatusFilter,useIntroductionStatus,showIntroductionViewing} from './components/IntroductionStatusFilter';
afterEach(cleanup);
const rows=[{id:1,customer_interest:'INTERESTED'},{id:2,customer_interest:'UNKNOWN'},{id:3,customer_interest:'NOT_INTERESTED'}];
function Harness({items=rows,scope='1'}:{items?:typeof rows;scope?:string}){const filter=useIntroductionStatus(items,scope);return <><IntroductionStatusFilter {...filter}/><output>{filter.rows.map(row=>row.id).join(',')}</output></>;}
it('defaults to all, retains scoped manual selection and resets on another inquiry',()=>{
 const mounted=render(<Harness/>);const group=screen.getByRole('group');
 expect(within(group).getByRole('button',{name:/همه/}).getAttribute('aria-pressed')).toBe('true');expect(screen.getByRole('status').textContent).toBe('1,2,3');
 fireEvent.click(within(group).getByRole('button',{name:/علاقه‌مندها/}));expect(screen.getByRole('status').textContent).toBe('1');
 mounted.rerender(<Harness items={[...rows,{id:4,customer_interest:'UNKNOWN'}]}/>);expect(screen.getByRole('status').textContent).toBe('1');
 mounted.rerender(<Harness scope="2"/>);expect(screen.getByRole('status').textContent).toBe('1,2,3');
});
it('hides empty categories and shows all pending and rejected records by default',()=>{
 const mounted=render(<Harness items={rows.slice(1)}/>);expect(screen.queryByRole('button',{name:/علاقه‌مندها/})).toBeNull();expect(screen.getByRole('status').textContent).toBe('2,3');
 mounted.rerender(<Harness items={rows.slice(2)}/>);expect(screen.queryByRole('button',{name:/در انتظار/})).toBeNull();expect(screen.getByRole('status').textContent).toBe('3');
});
it('only hides cancelled viewing summaries on rejected introductions and preserves other history',()=>{
 expect(showIntroductionViewing(rows[2],{result:'CANCELLED'})).toBe(false);expect(showIntroductionViewing(rows[0],{result:'CANCELLED'})).toBe(true);expect(showIntroductionViewing(rows[2],{result:'INTERESTED'})).toBe(true);
});

it('groups viewing outcomes with counts and keeps cancellation separate from rejection',()=>{
 function Visits(){const state=useIntroductionStatus([{id:1,result:'INTERESTED',completed_at:'yes'},{id:2,result:'PENDING'},{id:3,result:'CANCELLED'},{id:4,result:'NOT_INTERESTED',completed_at:'yes'}],'1','viewing');return <><IntroductionStatusFilter {...state} kind="viewing"/><output>{state.rows.map(row=>row.id).join(',')}</output></>;}
 render(<Visits/>);expect(screen.getByRole('status').textContent).toBe('1');fireEvent.click(screen.getByRole('button',{name:/در انتظار بازدید/}));expect(screen.getByRole('status').textContent).toBe('2');fireEvent.click(screen.getByRole('button',{name:/لغوشده/}));expect(screen.getByRole('status').textContent).toBe('3');fireEvent.click(screen.getByRole('button',{name:/بدون تمایل/}));expect(screen.getByRole('status').textContent).toBe('4');
});
