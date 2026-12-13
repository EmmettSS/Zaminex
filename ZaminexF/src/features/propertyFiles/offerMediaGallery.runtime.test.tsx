// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import {render, cleanup, screen, fireEvent, within} from '@testing-library/react';
import {OfferMediaGallery} from './components/OfferMediaGallery';
afterEach(cleanup);
it('navigates multiple images and videos and opens the selected video in a larger player', () => {
 render(<OfferMediaGallery images={[{id: 1, url: '/first.jpg'}, {id: 2, url: '/second.jpg'}]} videos={[{id: 3, url: '/video.mp4'}]} />);
 expect(screen.getByAltText('تصویر 1 ملک').getAttribute('src')).toBe('/first.jpg');
 fireEvent.click(screen.getByRole('button', {name: 'رسانه بعدی'}));
 expect(screen.getByAltText('تصویر 2 ملک').getAttribute('src')).toBe('/second.jpg');
 fireEvent.click(screen.getByRole('button', {name: 'انتخاب ویدئوی 1'}));
 const video = screen.getByLabelText('ویدئوی 1 ملک') as HTMLVideoElement;
 expect(video.getAttribute('src')).toBe('/video.mp4');
 expect(video.controls).toBe(true); expect(video.autoplay).toBe(false);
 expect((screen.getByRole('button', {name: 'رسانه بعدی'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.click(screen.getByRole('button', {name: 'نمایش تمام صفحه'}));
 expect(within(screen.getByRole('dialog')).getByLabelText('ویدئوی 1 ملک')).toBeTruthy();
 expect(document.querySelectorAll('video')).toHaveLength(1);
});
it('supports a video-only gallery and retry after a playback error', () => {
 render(<OfferMediaGallery images={[]} videos={[{id: 3, url: '/video.webm'}]} />);
 fireEvent.error(screen.getByLabelText('ویدئوی 1 ملک'));
 expect(screen.getByRole('alert')).toBeTruthy();
 fireEvent.click(screen.getByRole('button', {name: 'تلاش دوباره نمایش رسانه'}));
 expect(screen.getByLabelText('ویدئوی 1 ملک')).toBeTruthy();
});
it('shows a stable no-image placeholder for empty and broken images without a media error', () => {
 const view = render(<OfferMediaGallery images={[]}/>);
 expect(screen.getByRole('img', {name: 'بدون تصویر'})).toBeTruthy();
 view.rerender(<OfferMediaGallery images={[{id: 1, url: '/missing.jpg'}]}/>);
 fireEvent.error(screen.getByAltText('تصویر 1 ملک'));
 expect(screen.getByRole('img', {name: 'بدون تصویر'})).toBeTruthy();
 expect(screen.queryByRole('alert')).toBeNull();
 expect(screen.queryByText('تلاش دوباره نمایش رسانه')).toBeNull();
});
