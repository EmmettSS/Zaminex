// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
vi.mock('../pages/PropertyDetail', () => ({ PropertyDetail: ({ property }: any) => <div>{property.title}</div> }));
import { PropertyDetailModal } from './PropertyDetailModal';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('loads the exact property and closes when its full view opens in a new tab', async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 25, title: 'ملک آزمایشی' }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  const close = vi.fn();
  render(<PropertyDetailModal propertyId={25} csrfToken="token" role="admin" onClose={close} navigate={() => undefined} />);
  expect(screen.getByRole('dialog', { name: 'جزئیات ملک' })).toBeTruthy();
  await screen.findByText('ملک آزمایشی');
  expect(String(fetchMock.mock.calls[0][0])).toContain('/properties/api/properties/25/');
  const full = screen.getByRole('link', { name: /مشاهده کامل/ });
  expect(full.getAttribute('href')).toBe('/app/properties/25/');
  expect(full.getAttribute('target')).toBe('_blank');
  expect(full.getAttribute('rel')).toContain('noopener');
  fireEvent.click(full);
  expect(close).toHaveBeenCalledOnce();
});
it('shows a failed request and supports retry and escape', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 403 })));
  const close = vi.fn();
  render(<PropertyDetailModal propertyId={25} csrfToken="token" role="admin" onClose={close} navigate={() => undefined} />);
  await screen.findByRole('alert');
  expect(screen.getByRole('button', { name: 'تلاش دوباره' })).toBeTruthy();
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  expect(close).toHaveBeenCalledOnce();
});

it.each([null, undefined, '', 0, 'null', 'undefined'])('does not request a property before it has an id: %s', async propertyId => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({detail:'No Property matches the given query.'}), {status:404}));
  vi.stubGlobal('fetch', fetchMock);
  render(<PropertyDetailModal propertyId={propertyId} csrfToken="token" role="admin" onClose={() => undefined} navigate={() => undefined} />);
  await screen.findByText('ملک هنوز ثبت نشده است؛ ابتدا اطلاعات کارشناسی را ذخیره کنید.');
  expect(fetchMock).not.toHaveBeenCalled();
  expect(screen.queryByRole('link', {name:/مشاهده کامل/})).toBeNull();
});

it('starts loading when the created property id arrives, and clears it when the id is removed', async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({id:25,title:'ملک تازه آزمایشی'}), {status:200}));
  vi.stubGlobal('fetch', fetchMock);
  const view = render(<PropertyDetailModal propertyId={null} csrfToken="token" role="admin" onClose={() => undefined} navigate={() => undefined} />);
  expect(fetchMock).not.toHaveBeenCalled();
  view.rerender(<PropertyDetailModal propertyId={25} csrfToken="token" role="admin" onClose={() => undefined} navigate={() => undefined} />);
  await screen.findByText('ملک تازه آزمایشی');
  expect(fetchMock).toHaveBeenCalledOnce();
  view.rerender(<PropertyDetailModal propertyId={null} csrfToken="token" role="admin" onClose={() => undefined} navigate={() => undefined} />);
  await screen.findByText('ملک هنوز ثبت نشده است؛ ابتدا اطلاعات کارشناسی را ذخیره کنید.');
  expect(screen.queryByText('ملک تازه آزمایشی')).toBeNull();
  await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
});
