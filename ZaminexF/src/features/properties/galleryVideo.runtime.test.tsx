// @vitest-environment jsdom
import {useState} from 'react';
import {afterEach, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {GalleryTab} from './components/GalleryTab';
const api = vi.hoisted(() => ({fetch: vi.fn()}));
vi.mock('../../shared/lib/apiClient', () => ({apiFetch: api.fetch, readJson: (response: Response) => response.json(), getCsrfToken: () => 'test', apiErrorMessage: () => 'خطا'}));
afterEach(() => {cleanup();vi.clearAllMocks();});
it('uploads video from the property gallery mixed-media picker', async () => {
 api.fetch.mockImplementation(async (_url: unknown, options?: RequestInit) => new Response(JSON.stringify(options?.method === 'POST' ? [{id: 2, url: '/video/2/'}] : {videos: [{id: 1, url: '/video/1/'}]})));
 const uploadImages = vi.fn();
 function Test(){const [gallery,setGallery] = useState<unknown[]>([]);return <GalleryTab propertyId="26" gallery={gallery} setGallery={setGallery} onUploadImages={uploadImages}/>;}
 const view = render(<Test/>);
 expect(await screen.findByLabelText('ویدئوی ملک 1')).toBeTruthy();
 fireEvent.change(view.container.querySelector('input[type=file]')!, {target: {files: [new File(['bytes'], 'test.mp4', {type: 'video/mp4'})]}});
 await screen.findByLabelText('ویدئوی ملک 2');
 expect(uploadImages).not.toHaveBeenCalled();
 expect(api.fetch.mock.calls.some(([url,options]) => String(url).includes('/26/videos/') && options?.method === 'POST')).toBe(true);
 await waitFor(() => expect((screen.getByRole('button', {name: 'افزودن عکس و ویدئو'}) as HTMLButtonElement).disabled).toBe(false));
});
it('keeps the read-only property gallery free of upload and delete actions', async () => {
 api.fetch.mockResolvedValue(new Response(JSON.stringify({videos: [{id: 1, url: '/video/1/'}]})));
 render(<GalleryTab propertyId="26" gallery={[]} setGallery={() => undefined} readOnly/>);
 await screen.findByLabelText('ویدئوی ملک 1');
 expect(screen.queryByRole('button', {name: 'افزودن عکس و ویدئو'})).toBeNull();
 expect(screen.queryByRole('button', {name: 'حذف ویدئو 1'})).toBeNull();
});
