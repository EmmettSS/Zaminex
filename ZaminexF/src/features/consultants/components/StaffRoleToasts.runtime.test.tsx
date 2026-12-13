// @vitest-environment jsdom
import React from 'react';
import {afterEach, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {AddConsultantPage} from './AddConsultantPage';
import {EditConsultantPage} from './EditConsultantPage';
import {toast} from '../../../shared/lib/utils';
vi.mock('../../../shared/lib/utils', async (original) => ({...await original<any>(), toast: vi.fn()}));
vi.mock('../../../shared/lib/useRoles', async (original) => ({...await original<any>(), useAssignableRoles: () => ({roles: [{code: 'GENERAL_MANAGER', name: 'مدیر کل', isCustom: false}, {code: 'CUSTOM', name: 'مسئول آزمایشی', isCustom: true}]})}));
vi.mock('../../../shared/components/ui/SelectField', () => ({SelectField: ({label, value, onChange, options}: any) => <label>{label}<select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>{options.map((o: any) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>}));
afterEach(() => {cleanup(); vi.clearAllMocks();});
const props = {navigate: vi.fn(), isSubmitting: false, submitError: null, districtsList: [], role: 'admin' as any};
it.each([['GENERAL_MANAGER', 'مدیر کل'], ['CUSTOM', 'مسئول آزمایشی']])('announces one successful registration using role %s', async (code, name) => {
 render(<AddConsultantPage {...props} onSubmit={async () => ({ok: true})}/>);
 for (const [label, value] of [['نام', 'آزمایشی'], ['نام خانوادگی', 'آزمایشی'], ['نام کاربری', 'test'], ['رمز عبور موقت', 'test-password']]) fireEvent.change(screen.getByLabelText(new RegExp(`^${label}\\s*\\*?$`)), {target: {value}});
 fireEvent.change(screen.getByLabelText('نقش'), {target: {value: code}});
 fireEvent.click(screen.getByRole('button', {name: 'ایجاد حساب'}));
 await waitFor(() => expect(toast).toHaveBeenCalledWith({type: 'success', message: `${name} با موفقیت ثبت شد.`}));
 expect(toast).toHaveBeenCalledTimes(1);
});
it.each([['GENERAL_MANAGER', 'مدیر کل'], ['CUSTOM', 'مسئول آزمایشی']])('announces successful editing using role %s', async (code, name) => {
 render(<EditConsultantPage {...props} consultant={{id: 7, full_name: 'آزمایشی', user: {role: code === 'CUSTOM' ? 'AGENT' : code}, extra_roles: code === 'CUSTOM' ? [code] : []} as any} onSubmit={async () => ({ok: true})}/>);
 fireEvent.click(screen.getByRole('button', {name: 'ذخیره تغییرات'}));
 await waitFor(() => expect(toast).toHaveBeenCalledWith({type: 'success', message: `${name} با موفقیت ویرایش شد.`}));
 expect(toast).toHaveBeenCalledTimes(1);
});
it('does not announce success on failed editing', async () => {
 render(<EditConsultantPage {...props} consultant={{id: 7, user: {role: 'GENERAL_MANAGER'}} as any} onSubmit={async () => ({ok: false})}/>);
 fireEvent.click(screen.getByRole('button', {name: 'ذخیره تغییرات'}));
 await new Promise(resolve => setTimeout(resolve, 0));
 expect(toast).not.toHaveBeenCalled();
});
