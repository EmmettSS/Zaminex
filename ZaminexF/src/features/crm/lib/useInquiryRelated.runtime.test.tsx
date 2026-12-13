// @vitest-environment jsdom
import {cleanup, renderHook, waitFor} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import {useInquiryRelated} from './useInquiryRelated';
const response=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('isolates a failed contract request and scopes every related list to the inquiry',async()=>{
 const fetcher=vi.fn(async(input:unknown)=>{
  const url=new URL(String(input),'http://localhost');
  if(url.pathname.includes('/contracts/'))return response({detail:'قرارداد دریافت نشد'},500);
  if(url.pathname.includes('/deals/'))return response({results:[{id:11,inquiry:61}],next:null});
  return response({results:[{id:81,inquiry:61}],next:null});
 });vi.stubGlobal('fetch',fetcher);
 const {result}=renderHook(()=>useInquiryRelated('61','',1,true,{introductions:true,viewings:true,deals:true,contracts:true}));
 await waitFor(()=>expect(result.current.contracts.error).toBeTruthy());
 await waitFor(()=>expect(result.current.deals.rows).toHaveLength(1));
 expect(result.current.introductions.rows).toHaveLength(1);
 for(const [input] of fetcher.mock.calls){const url=new URL(String(input),'http://localhost');if(!url.pathname.endsWith('/matches/'))expect(url.searchParams.get('inquiry')).toBe('61');}
});
it('never requests denied related resources',async()=>{
 const fetcher=vi.fn(async(_input:unknown)=>response([]));vi.stubGlobal('fetch',fetcher);
 const {result}=renderHook(()=>useInquiryRelated('61','',1,true,{introductions:true,viewings:false,deals:false,contracts:false}));
 await waitFor(()=>expect(result.current.introductions.loading).toBe(false));
 expect(fetcher.mock.calls.every(([input])=>!String(input).match(/contracts|viewings|deals/))).toBe(true);
});
