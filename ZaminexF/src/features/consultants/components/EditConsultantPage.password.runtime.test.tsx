// @vitest-environment jsdom
import React from 'react';
import {afterEach, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {EditConsultantPage} from './EditConsultantPage';
import {toast} from '../../../shared/lib/utils';
import {apiFetch} from '../../../shared/lib/apiClient';
vi.mock('../../../shared/lib/useRoles', () => ({useAssignableRoles: () => ({roles: []}), isBaseAssignableRole: () => true, roleSelectOptions: () => []}));
vi.mock('../../../shared/lib/apiClient', () => ({apiFetch: vi.fn(), readJson: async (r: any) => r.json(), apiErrorMessage: () => 'خطا', getCsrfToken: () => 'test'}));
vi.mock('../../../shared/lib/utils', async (original) => ({...await original<any>(), toast: vi.fn()}));
afterEach(() => {cleanup(); vi.clearAllMocks();});
const props = {navigate: vi.fn(), onSubmit: vi.fn(), isSubmitting: false, submitError: null, districtsList: [], role: 'admin' as any};
it('offers a separate password action only when server permits it', () => {
 const {rerender} = render(<EditConsultantPage {...props} consultant={{id: 7, full_name: 'آزمایشی', can_set_password: false} as any}/>);
 expect(screen.queryByLabelText('رمز جدید')).toBeNull();
 rerender(<EditConsultantPage {...props} consultant={{id: 7, full_name: 'آزمایشی', can_set_password: true} as any}/>);
 expect(screen.getByLabelText('رمز جدید')).toBeTruthy();
});
it('rejects mismatch locally then sends only to password endpoint and clears fields', async () => {
 vi.mocked(apiFetch).mockResolvedValue({ok: true, json: async () => ({detail: 'ok'})} as any);
 render(<EditConsultantPage {...props} consultant={{id: 7, full_name: 'آزمایشی', can_set_password: true} as any}/>);
 fireEvent.change(screen.getByLabelText('رمز جدید'), {target: {value: 'example-test-value'}});
 fireEvent.change(screen.getByLabelText('تکرار رمز جدید'), {target: {value: 'different-value'}});
 fireEvent.click(screen.getByRole('button', {name: 'تنظیم رمز جدید'}));
 expect(apiFetch).not.toHaveBeenCalled();
 expect(toast).toHaveBeenCalledWith(expect.objectContaining({type: 'error'}));
 fireEvent.change(screen.getByLabelText('تکرار رمز جدید'), {target: {value: 'example-test-value'}});
 fireEvent.click(screen.getByRole('button', {name: 'تنظیم رمز جدید'}));
 await waitFor(() => expect((screen.getByLabelText('رمز جدید') as HTMLInputElement).value).toBe(''));
 expect(vi.mocked(apiFetch).mock.calls[0][0]).toBe('/accounts/staff/7/set-password/');
 expect(props.onSubmit).not.toHaveBeenCalled();
 expect(toast).toHaveBeenCalledWith(expect.objectContaining({type: 'success'}));
 expect(screen.queryByText('رمز تغییر کرد. کارمند باید با رمز جدید دوباره وارد شود.')).toBeNull();
});
