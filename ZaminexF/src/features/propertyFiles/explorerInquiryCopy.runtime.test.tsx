// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import {render, cleanup, fireEvent, screen} from '@testing-library/react';
import { PropertyFileDetailModal } from './components/PropertyFileDetailModal';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('explains a standalone ticket inquiry without presenting it as a recorded introduction', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ id: 1, title: 'آزمایشی', propertyTitle: 'ملک', status: 'ACTIVE', publishChannel: 'WEBSITE', property_detail: null, attributeDetails: [], consultantName: 'کارشناس' }))));
  render(<PropertyFileDetailModal propertyFileId={1} navigate={vi.fn()} onClose={vi.fn()} />);
  expect(await screen.findByRole('heading', { name: 'استعلام فایل برای مشتری' })).toBeTruthy();
  expect(screen.getByText(/این اقدام معرفی در پرونده مشتری ثبت نمی‌کند/)).toBeTruthy();
});

it('offers a clear route from the standalone file to customer cases for a real introduction',async()=>{
 const navigate=vi.fn();
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({id:1,title:'آزمایشی',status:'ACTIVE',attributeDetails:[]}))));
 render(<PropertyFileDetailModal propertyFileId={1} navigate={navigate} onClose={vi.fn()}/>);
 fireEvent.click(await screen.findByRole('button',{name:'رفتن به پرونده متقاضی برای معرفی'}));
 expect(navigate).toHaveBeenCalledWith('crm-inquiries');
 expect((fetch as any).mock.calls.some(([,init]:any[])=>init?.method==='POST')).toBe(false);
});

it.each([{ isMine: true }, { isMine: false, isCreator: true }])(
  'hides standalone inquiry for the assigned advisor or creator (%j)',
  async (ownership) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      id: 1, title: 'فایل آزمایشی', status: 'ACTIVE', attributeDetails: [], ...ownership,
    }))));
    render(<PropertyFileDetailModal propertyFileId={1} navigate={vi.fn()} onClose={vi.fn()} />);
    await screen.findByRole('heading', { name: 'فایل آزمایشی' });
    expect(screen.queryByRole('heading', { name: 'استعلام فایل برای مشتری' })).toBeNull();
  },
);
