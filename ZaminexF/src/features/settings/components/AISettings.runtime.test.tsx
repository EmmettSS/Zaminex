import { ToastContainer } from '../../../shared/components/ui/ToastContainer';
// @vitest-environment jsdom
import {afterEach, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {PermissionProvider, pageIsAllowed} from '../../../shared/lib/permissions';
import {buildAppPath, parseAppLocation} from '../../../shared/lib/appRouting';
import {getSettingsEntries} from '../../../shared/lib/navigation';
import {AISettings} from './AISettings';

const payload = {ai_property_enabled: true, ai_staff_enabled: false, staff_ai_refresh_hours: 2, service_enabled: true, service_configured: true};
const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), {status});
afterEach(() => {cleanup(); vi.unstubAllGlobals();});
const form = (permissions = ['ai.manage']) => <PermissionProvider permissions={permissions}><AISettings csrfToken=""/></PermissionProvider>;

it('registers a permission-controlled tab and URL without role-based grants', () => {
 expect(getSettingsEntries('admin', []).some(e => e.page === 'settings-ai')).toBe(false);
 expect(pageIsAllowed('settings-ai', 'admin', [])).toBe(false);
 expect(getSettingsEntries('general_manager', ['ai.manage']).some(e => e.page === 'settings-ai')).toBe(true);
 expect(buildAppPath('settings-ai')).toBe('/app/settings/ai/');
 expect(parseAppLocation('/app/settings/ai/', '', 'settings-workspace').page).toBe('settings-ai');
});
it('does not request settings without permission and clears form on revocation', async () => {
 const fetch = vi.fn(async () => response(payload)); vi.stubGlobal('fetch', fetch);
 const view = render(form([])); expect(fetch).not.toHaveBeenCalled();
 view.rerender(<><ToastContainer/>{form()}</>); await screen.findByLabelText('تحلیل ملک');
 view.rerender(form([])); expect(screen.queryByLabelText('تحلیل ملک')).toBeNull();
 expect(fetch).toHaveBeenCalledTimes(1);
});
it('loads and saves separate switches and interval using only the dedicated endpoint', async () => {
 const fetch = vi.fn(async (_url, init) => response(init?.method === 'PATCH' ? {...payload, ai_property_enabled: false, staff_ai_refresh_hours: 24} : payload));
 vi.stubGlobal('fetch', fetch); render(<><ToastContainer/>{form()}</>);
 const property = await screen.findByLabelText('تحلیل ملک');
 expect((property as HTMLInputElement).checked).toBe(true);
 expect((screen.getByLabelText('تحلیل کارمندان') as HTMLInputElement).checked).toBe(false);
 fireEvent.click(property);
 fireEvent.change(screen.getByLabelText('فاصله تحلیل مجدد کارمندان (ساعت)'), {target: {value: '24'}});
 fireEvent.click(screen.getByRole('button', {name: 'ذخیره تنظیمات هوش مصنوعی'}));
 expect((await screen.findByText('تنظیمات هوش مصنوعی ذخیره شد.')).closest('[aria-label="پیام‌های سیستم"]')).not.toBeNull();
 const patch = fetch.mock.calls.find(call => call[1]?.method === 'PATCH');
 expect(JSON.parse(patch![1].body)).toEqual({ai_property_enabled: false, staff_ai_refresh_hours: 24});
 expect(fetch.mock.calls.every(call => String(call[0]).includes('/common/api/ai-settings/'))).toBe(true);
});
it('keeps unsaved edits after failure and allows retry', async () => {
 const fetch = vi.fn().mockResolvedValueOnce(response(payload)).mockResolvedValueOnce(response({detail: 'ذخیره ناموفق بود'}, 500)).mockResolvedValueOnce(response({...payload, ai_property_enabled: false}));
 vi.stubGlobal('fetch', fetch); render(<><ToastContainer/>{form()}</>);
 fireEvent.click(await screen.findByLabelText('تحلیل ملک'));
 fireEvent.click(screen.getByRole('button', {name: 'ذخیره تنظیمات هوش مصنوعی'}));
 await screen.findByText('ذخیره ناموفق بود');
 expect((screen.getByLabelText('تحلیل ملک') as HTMLInputElement).checked).toBe(false);
 fireEvent.click(screen.getByRole('button', {name: 'ذخیره تنظیمات هوش مصنوعی'}));
 expect((await screen.findByText('تنظیمات هوش مصنوعی ذخیره شد.')).closest('[aria-label="پیام‌های سیستم"]')).not.toBeNull();
});
it('recovers initial load failures and blocks invalid interval', async () => {
 const fetch = vi.fn().mockResolvedValueOnce(response({detail: 'دریافت ناموفق بود'}, 500)).mockResolvedValueOnce(response(payload));
 vi.stubGlobal('fetch', fetch); render(<><ToastContainer/>{form()}</>);
 await screen.findByText('دریافت ناموفق بود');
 fireEvent.click(screen.getByRole('button', {name: 'تلاش دوباره'}));
 await screen.findByLabelText('تحلیل ملک');
 fireEvent.change(screen.getByLabelText('فاصله تحلیل مجدد کارمندان (ساعت)'), {target: {value: '0'}});
 await waitFor(() => expect((screen.getByRole('button', {name: 'ذخیره تنظیمات هوش مصنوعی'}) as HTMLButtonElement).disabled).toBe(true));
});
