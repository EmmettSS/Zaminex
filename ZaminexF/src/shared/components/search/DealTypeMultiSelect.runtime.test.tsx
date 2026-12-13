// @vitest-environment jsdom
import React,{useState} from 'react';
import {render,screen,fireEvent,cleanup} from '@testing-library/react';
import {it,expect,afterEach} from 'vitest';
import {DealTypeMultiSelect} from './DealTypeMultiSelect';
afterEach(cleanup);
it('selects all types and clears only its selection',()=>{
 function Example(){const [value,set]=useState('');return <><DealTypeMultiSelect value={value} onChange={set} dealTypes={[{id:1,displayName:'فروش'},{id:2,displayName:'رهن و اجاره'}]}/><output>{value}</output></>;}
 render(<Example/>);fireEvent.click(screen.getByRole('button',{name:'انتخاب همه'}));expect(screen.getByRole('status').textContent).toBe('1,2');fireEvent.click(screen.getByRole('button',{name:'پاک‌کردن نوع معامله'}));expect(screen.getByRole('status').textContent).toBe('');
});
