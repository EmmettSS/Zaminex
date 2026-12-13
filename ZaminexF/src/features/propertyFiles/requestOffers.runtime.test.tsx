import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import {cleanup, screen, fireEvent, within, waitFor} from '@testing-library/react';
import RequestOffersPage from './pages/RequestOffersPage';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('shows the assigned advisor name, telephone action and safe offer data', async () => {
  const fetcher = vi.fn(async () => new Response(JSON.stringify({ advisor: { name: 'مشاور آزمایشی', phone: '09121234567', image: '/offers/test/advisor-photo/' }, expires_at: '2026-11-13T12:00:00Z', results: [{ id: 1, propertyType: 'آپارتمان', area: 120, district: 'ونک', city: 'تهران', dealTypeDisplay: 'فروش', salePrice: '10000000', deposit: null, monthlyRent: null, images: [] }] }), { headers: { 'Content-Type': 'application/json' } }));
  vi.stubGlobal('fetch', fetcher);
  render(<RequestOffersPage />);
  expect(await screen.findByRole('heading', { name: 'مشاور آزمایشی' })).toBeTruthy();
  expect(screen.getByRole('link', { name: '09121234567' }).getAttribute('href')).toBe('tel:09121234567');
  expect(screen.getByAltText('مشاور آزمایشی').getAttribute('src')).toContain('advisor-photo');
  expect(screen.getByText('فروش آپارتمان')).toBeTruthy();
  expect(fetcher.mock.calls[0][1]).toMatchObject({ credentials: 'same-origin', cache: 'no-store' });
  expect(document.querySelector('a[href="/property-files/explore/"]')).toBeNull();
});
it('shows an expired-link error and supports retry without revealing other lists', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
  render(<RequestOffersPage />);
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.queryByRole('link')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'تلاش دوباره' }));
  expect(await screen.findByRole('alert')).toBeTruthy();
});


const offers = {
 csrf_token: 'test-csrf', advisor: {name: 'مشاور آزمایشی', phone: '09121234567', image: null}, expires_at: '2026-11-13T12:00:00Z',
 results: [1, 2, 3, 4, 5].map(id => ({id, introduction_id: id + 10, version: 1, customer_interest: 'UNKNOWN', can_respond: true, propertyType: 'آپارتمان', area: id * 50, district: 'ونک', city: 'تهران', dealTypeDisplay: 'فروش', salePrice: String(id * 1000000), deposit: null, monthlyRent: null, images: [], details: {rooms: id, floor: 0, built_year: 1400, attributes: [{name: 'parking', displayName: 'پارکینگ', displayValue: 'دارد'}]}})),
};
it('opens property details, persists interest and filters by the saved response', async () => {
 const fetcher = vi.fn(async (_url: unknown, options?: RequestInit) => new Response(JSON.stringify(options?.method === 'POST' ? {customer_interest: 'INTERESTED', version: 2} : offers)));
 vi.stubGlobal('fetch', fetcher); render(<RequestOffersPage />);
 const article = await screen.findByRole('article', {name: 'فروش آپارتمان ۵۰ مترمربع'});
 fireEvent.click(within(article).getByText('جزئیات ملک'));
 const dialog = screen.getByRole('dialog', {name: 'جزئیات ملک'});
 expect(within(dialog).getByText('پارکینگ')).toBeTruthy();
 expect(article.querySelector('details')).toBeNull();
 fireEvent.click(within(dialog).getByRole('button', {name: 'بستن پنجره'}));
 fireEvent.click(within(article).getByRole('button', {name: 'علاقه دارم'}));
 await screen.findByText(/نظر شما برای فروش آپارتمان ثبت شد/);
 expect(fetcher.mock.calls[1][0]).toContain('/feedback/11/');
 expect(fetcher.mock.calls[1][1]).toMatchObject({method: 'POST', headers: {'X-CSRFToken': 'test-csrf'}});
 expect(JSON.parse(String(fetcher.mock.calls[1][1]?.body))).toEqual({customer_interest: 'INTERESTED', version: 1});
 const filters = screen.getByRole('group', {name: 'فیلتر علاقه‌مندی پیشنهادها'});
 fireEvent.click(within(filters).getByRole('button', {name: 'علاقه‌مندها (۱)'}));
 expect(screen.getAllByRole('article')).toHaveLength(1);
 expect(within(filters).getAllByRole('button')).toHaveLength(4);
 fireEvent.click(within(filters).getByRole('button', {name: 'عدم علاقه (۰)'}));
 expect(screen.getByText(/ملکی با این وضعیت وجود ندارد/)).toBeTruthy();
 expect(within(filters).getByRole('button', {name: 'عدم علاقه (۰)'}).getAttribute('aria-pressed')).toBe('true');
});
it('compares selected properties across filters, with missing values and a four property limit', async () => {
 vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(offers))));
 render(<RequestOffersPage />);
 await screen.findByRole('article', {name: 'فروش آپارتمان ۵۰ مترمربع'});
 const boxes = screen.getAllByRole('checkbox');
 expect(screen.queryByRole('complementary', {name: 'نوار مقایسه املاک'})).toBeNull();
 boxes.slice(0, 4).forEach(box => fireEvent.click(box));
 expect((boxes[4] as HTMLInputElement).disabled).toBe(true);
 fireEvent.click(screen.getByRole('button', {name: 'مقایسه املاک'}));
 const comparison = within(screen.getByRole('dialog', {name: 'مقایسه ملک‌ها'})).getByRole('region', {name: 'مقایسه ملک‌ها'});
 expect(within(comparison).getByRole('table')).toBeTruthy();
 expect(within(comparison).getAllByText('ثبت نشده').length).toBeGreaterThan(0);
 expect(within(comparison).getByText('پارکینگ')).toBeTruthy();
 fireEvent.click(screen.getByRole('button', {name: 'حذف ملک 1 از مقایسه'}));
 fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', {name: 'بستن پنجره'}));
 fireEvent.click(screen.getByRole('button', {name: 'پاک کردن'}));
 expect(screen.queryByRole('region', {name: 'مقایسه ملک‌ها'})).toBeNull();
});
it('preserves the previous opinion after a failed save', async () => {
 vi.stubGlobal('fetch', vi.fn(async (_url: unknown, options?: RequestInit) => options?.method === 'POST' ? new Response('', {status: 409}) : new Response(JSON.stringify(offers))));
 render(<RequestOffersPage />);
 const article = await screen.findByRole('article', {name: 'فروش آپارتمان ۵۰ مترمربع'});
 fireEvent.click(within(article).getByRole('button', {name: 'علاقه ندارم'}));
 await screen.findByRole('alert');
 await waitFor(() => expect(within(article).getByRole('button', {name: 'هنوز تصمیم نگرفته‌ام'}).getAttribute('aria-pressed')).toBe('true'));
});
it.each([['NEGOTIATION','در حال مذاکره'],['CONTRACT','در حال قرارداد']])('keeps own %s viewable with a status message replacing write actions', async (state) => {
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({...offers,results:[{...offers.results[0],introduction_state:state,can_respond:false}]}))));
 render(<RequestOffersPage/>);
 expect(await screen.findByText(new RegExp(`این ملک در همین پرونده به مرحله ${state === 'CONTRACT' ? 'قرارداد' : 'مذاکره'}`))).toBeTruthy();
 expect(screen.queryByRole('checkbox')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'جزئیات ملک'}));
 expect(screen.getByRole('dialog',{name:'جزئیات ملک'})).toBeTruthy();
 expect(screen.queryByRole('button',{name:'علاقه دارم'})).toBeNull();
});

it('shows each current district advisor when a request has multiple responsible consultants',async()=>{
 const advisors=[{name:'مشاور محله اول',phone:'09121111111',image:null},{name:'مشاور محله دوم',phone:'09122222222',image:null}];
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({...offers,advisor:null,advisors}))));
 render(<RequestOffersPage/>);
 expect(await screen.findByRole('heading',{name:'مشاور محله اول'})).toBeTruthy();
 expect(screen.getByRole('heading',{name:'مشاور محله دوم'})).toBeTruthy();
 expect(screen.getByRole('link',{name:'09122222222'}).getAttribute('href')).toBe('tel:09122222222');
});


it.each([true,false])('separates sale and rental of the same property with transaction ids=%s while retaining independent feedback and comparison',async(hasIds)=>{
 const results=[{...offers.results[0],propertyId:40,dealTypeId:hasIds?1:undefined},{...offers.results[1],propertyId:40,area:50,dealTypeId:hasIds?2:undefined,dealTypeDisplay:'رهن و اجاره',salePrice:null,deposit:'1000',monthlyRent:'100'}];
 const posts:Array<{url:string;body:unknown}>=[];
 vi.stubGlobal('fetch',vi.fn(async(url,options?:RequestInit)=>{
  if(options?.method==='POST'){posts.push({url:String(url),body:JSON.parse(String(options.body))});return new Response(JSON.stringify({customer_interest:'INTERESTED',version:2}));}
  return new Response(JSON.stringify({...offers,results}));
 }));
 render(<RequestOffersPage/>);
 const sale=await screen.findByRole('tab',{name:/فروش/});
 expect(sale.getAttribute('aria-selected')).toBe('true');
 expect(screen.getAllByRole('article')).toHaveLength(1);
 fireEvent.click(screen.getByRole('checkbox'));
 fireEvent.keyDown(sale,{key:'ArrowLeft'});
 const rental=screen.getByRole('article',{name:'رهن و اجاره آپارتمان ۵۰ مترمربع'});
 fireEvent.click(within(rental).getByRole('button',{name:'علاقه دارم'}));
 await waitFor(()=>expect(posts).toEqual([{url:expect.stringContaining('/feedback/12/'),body:{customer_interest:'INTERESTED',version:1}}]));
 fireEvent.click(within(rental).getByRole('checkbox'));
 fireEvent.click(screen.getByRole('button',{name:'مقایسه املاک'}));
 const dialog=screen.getByRole('dialog',{name:'مقایسه ملک‌ها'});
 expect(within(dialog).getByRole('button',{name:'حذف ملک 1 از مقایسه'})).toBeTruthy();
 expect(within(dialog).getByRole('button',{name:'حذف ملک 2 از مقایسه'})).toBeTruthy();
});
