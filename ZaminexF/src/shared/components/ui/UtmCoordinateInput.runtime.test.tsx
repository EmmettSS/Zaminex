// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {UtmCoordinateInput} from './UtmCoordinateInput';
afterEach(cleanup);
it('opens a dialog with northern hemisphere and only applies a converted, explicit point',()=>{
 const apply=vi.fn();render(<UtmCoordinateInput onApply={apply}/>);
 fireEvent.click(screen.getByRole('button',{name:'ورود با UTM'}));
 expect(screen.getByRole('dialog',{name:'ورود مختصات UTM'})).toBeTruthy();
 expect(screen.getByRole('combobox',{name:'نیم‌کره'}).textContent).toContain('شمالی — ایران');
 fireEvent.change(screen.getByLabelText('مختصات شرقی X (متر)'),{target:{value:'500000'}});
 fireEvent.change(screen.getByLabelText('مختصات شمالی Y (متر)'),{target:{value:'0'}});
 fireEvent.click(screen.getByRole('button',{name:'تبدیل به طول و عرض جغرافیایی'}));
 expect(screen.getByRole('alert')).toBeTruthy();expect(apply).not.toHaveBeenCalled();
 fireEvent.change(screen.getByLabelText('زون UTM'),{target:{value:'39'}});
 fireEvent.click(screen.getByRole('button',{name:'تبدیل به طول و عرض جغرافیایی'}));
 expect(apply).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'استفاده از این موقعیت'}));
 expect(apply).toHaveBeenCalledWith([0,51]);expect(screen.queryByRole('dialog')).toBeNull();
});
it('invalidates the preview when edited and cancels without changing the form',()=>{
 const apply=vi.fn();render(<UtmCoordinateInput onApply={apply}/>);
 fireEvent.click(screen.getByRole('button',{name:'ورود با UTM'}));
 for(const [label,value] of [['مختصات شرقی X (متر)','500000'],['مختصات شمالی Y (متر)','0'],['زون UTM','39']])fireEvent.change(screen.getByLabelText(label),{target:{value}});
 fireEvent.click(screen.getByRole('button',{name:'تبدیل به طول و عرض جغرافیایی'}));
 fireEvent.change(screen.getByLabelText('زون UTM'),{target:{value:'40'}});
 expect(screen.queryByRole('button',{name:'استفاده از این موقعیت'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'انصراف'}));expect(apply).not.toHaveBeenCalled();
});
