// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, waitFor, fireEvent,  screen, within } from '@testing-library/react';
import { DealTypes } from './pages/DealTypesPage';
import { emptyBehavior } from './lib/dealBehavior';
const policy = emptyBehavior();
const fields = [{ id: 1, key: 'price', label: 'مبلغ آزمایشی', type: 'integer', usage: 'both', is_active: true }];
const versions = [
  { id: 10, deal_type: 1, deal_type_name: 'فروش', behavior_revision: 7, version_number: 1, status: 'DRAFT', updated_at:'t1', terms_schema: { fields: [{ ...fields[0], definition_id: 1 }] }, behavior_snapshot: policy },
  { id: 20, deal_type: 2, deal_type_name: 'اجاره', behavior_revision: 7, version_number: 1, status: 'PUBLISHED', terms_schema: { fields: [] }, behavior_snapshot: policy },
];
function setup(used = false) {
  const calls: { url: string; body: unknown }[] = [];
  let savedVersions = [...versions];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.body) calls.push({ url, body: JSON.parse(String(init.body)) });
    if (init?.method === 'POST') savedVersions = [...savedVersions, { ...versions[0], id: 11 }];
    const body = url.includes('/usage/') ? versions.map(v=>({id:v.id,updated_at:'t1',has_been_used:used,can_edit_in_place:!used,usage_counts:{property_files:0,history:0,inquiry_preferences:0,deals:0,contracts:0}})) : /deal-type-versions\/10\//.test(url) && init?.method !== 'POST' ? versions[0] : init?.method === 'POST' ? { ...versions[0], id: 11 } : url.includes('deal-type-versions') ? savedVersions
      : url.includes('deal-behavior-revisions') ? [{ id: 7, behavior: 3, version_number: 1, status: 'PUBLISHED', policy },{id:8,behavior:3,version_number:2,status:'PUBLISHED',policy}]
      : url.includes('deal-behaviors') ? [{ id: 3, display_name: 'پایه آزمایشی', is_active: true }]
      : url.includes('deal-party-roles') ? [] : url.includes('term-fields') ? fields
      : [{ id: 1, displayName: 'فروش', isActive: true }, { id: 2, displayName: 'اجاره', isActive: true }];
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }));
  render(<DealTypes csrfToken="" />);
  return calls;
}
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('starts with deal types and opens only the chosen type versions', async () => {
  setup();
  fireEvent.click(await screen.findByRole('button', { name: 'مدیریت فروش' }));
  expect(screen.queryByText(/اجاره · نسخه/)).toBeNull();
  expect(screen.queryByRole('textbox', { name: 'نام فارسی نقش تازه' })).toBeNull();
  expect(screen.queryByRole('textbox', { name: 'نام فارسی نوع معامله' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'بازگشت به انواع معامله' }));
  expect(screen.getByRole('button', { name: 'مدیریت اجاره' })).toBeTruthy();
});
it('keeps unsaved version edits when leaving is cancelled', async () => {
  setup();
  fireEvent.click(await screen.findByRole('button', { name: 'مدیریت فروش' }));
  fireEvent.click(await screen.findByRole('button', { name: 'ویرایش فرم' }));
  await screen.findByRole('button',{name:'ذخیره تغییرات'});
  fireEvent.change(screen.getByRole('textbox', { name: 'راهنمای مبلغ آزمایشی' }), { target: { value: 'حفظ شود' } });
  fireEvent.click(screen.getByRole('button', { name: 'بازگشت به انواع معامله' }));
  const dialog = screen.getByRole('dialog', { name: 'تغییرهای ذخیره‌نشده' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'ادامه ویرایش' }));
  expect((screen.getByRole('textbox', { name: 'راهنمای مبلغ آزمایشی' }) as HTMLInputElement).value).toBe('حفظ شود');
});
it('shows type creation only after an explicit action', async () => {
  setup();
  await screen.findByRole('button', { name: 'مدیریت فروش' });
  expect(screen.queryByRole('textbox', { name: 'نام فارسی نوع معامله' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'نوع معامله جدید' }));
  expect(screen.getByRole('dialog').querySelector('input[name="display_name"]')).toBeTruthy();
});
it('starts a new version for the chosen used source and saves its explicit behavior selection once', async () => {
  const calls = setup(true);
  fireEvent.click(await screen.findByRole('button', { name: 'مدیریت فروش' }));
  fireEvent.click(await screen.findByRole('button', { name: 'ساخت نسخهٔ جدید' }));
  await screen.findByRole('button',{name:'ذخیره و فعال‌سازی نسخهٔ جدید'});
  expect(calls).toEqual([]);
  fireEvent.mouseDown(screen.getByRole('tab',{name:'قواعد و طرفین'}),{button:0,ctrlKey:false});
  const select=screen.getByText('نسخهٔ قواعد نوع پایه').closest('label')!.querySelector('select.sr-only')!;
  fireEvent.change(select,{target:{value:'8'}});
  fireEvent.click(screen.getByRole('button',{name:'ذخیره و فعال‌سازی نسخهٔ جدید'}));
  await waitFor(()=>expect(calls).toContainEqual({url:'/crm/api/deal-type-versions/10/save_form/',body:expect.objectContaining({create_new_version:true,behavior_revision:8,expected_updated_at:'t1'})}));
});
it('shows the type name validation error inside its editing dialog', async () => {
  setup();
  fireEvent.click(await screen.findByRole('button', { name: 'مدیریت فروش' }));
  fireEvent.click(screen.getByRole('button', { name: 'ویرایش نام و وضعیت' }));
  const dialog = screen.getByRole('dialog', { name: 'ویرایش نوع معامله' });
  fireEvent.change(within(dialog).getByRole('textbox', { name: 'نام فارسی' }), { target: { value: '' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'ذخیره نوع معامله' }));
  expect(within(dialog).getByRole('alert').textContent).toContain('نام فارسی');
});

it('separates four settings tabs with descriptions and matching content headings', async () => {
  setup();
  await screen.findByRole('button', { name: 'مدیریت فروش' });
  expect(screen.getByRole('heading', { name: 'تنظیمات معاملات' })).toBeTruthy();
  const tabs = screen.getByRole('tablist', { name: 'بخش‌های تنظیمات معاملات' });
  expect(within(tabs).getAllByRole('tab')).toHaveLength(4);
  const choose = (name: string) => fireEvent.mouseDown(within(tabs).getByRole('tab', { name }), { button: 0, ctrlKey: false });
  expect(within(tabs).getByText('مدیریت نوع معامله و فرم‌های آن')).toBeTruthy();
  choose('نوع‌های پایه');
  expect(screen.getByRole('heading', { name: 'نوع‌های پایه' })).toBeTruthy();
  expect(await screen.findByRole('button', { name: 'نوع پایه جدید' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'نقش طرف قرارداد جدید' })).toBeNull();
  choose('طرفین معامله');
  expect(screen.getByRole('heading', { name: 'طرفین معامله' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'نقش طرف قرارداد جدید' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'نوع پایه جدید' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'ویرایش نام و شرح پایه' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'نسخه ۱ · منتشرشده' })).toBeNull();
  choose('فیلدهای مشترک');
  expect(screen.getByRole('heading', { name: 'فیلدهای مشترک' })).toBeTruthy();
  expect(screen.getByText('مبلغ آزمایشی')).toBeTruthy();
  choose('انواع معامله');
  expect(screen.getByRole('button', { name: 'مدیریت فروش' })).toBeTruthy();
});
it('keeps the active settings tab when a version has unsaved changes', async () => {
  setup();
  fireEvent.click(await screen.findByRole('button', { name: 'مدیریت فروش' }));
  fireEvent.click(await screen.findByRole('button', { name: 'ویرایش فرم' }));
  await screen.findByRole('button', { name: 'ذخیره تغییرات' });
  fireEvent.change(screen.getByRole('textbox', { name: 'راهنمای مبلغ آزمایشی' }), { target: { value: 'حفظ شود' } });
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'طرفین معامله' }), { button: 0, ctrlKey: false });
  expect(screen.getByRole('tab', { name: 'انواع معامله' }).getAttribute('aria-selected')).toBe('true');
  fireEvent.click(within(screen.getByRole('dialog', { name: 'تغییرهای ذخیره‌نشده' })).getByRole('button', { name: 'ادامه ویرایش' }));
  expect((screen.getByRole('textbox', { name: 'راهنمای مبلغ آزمایشی' }) as HTMLInputElement).value).toBe('حفظ شود');
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";
