// @vitest-environment jsdom
import { useEffect } from "react";
import {act, render, cleanup, waitFor} from '@testing-library/react';
import { afterEach, expect, it, vi } from "vitest";
import { useLoad } from "./useCrmLoad";

const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("never reports a missing case while switching from a loaded list to its detail", async () => {
  let finishDetail!: (response: Response) => void;
  vi.stubGlobal("fetch", vi.fn((url: string) => String(url).includes("/42/")
    ? new Promise<Response>(resolve => { finishDetail = resolve; })
    : Promise.resolve(response([{ id: 42 }]))));
  const missing = vi.fn();
  const snapshots: boolean[] = [];
  function Page({ detail }: { detail: boolean }) {
    const url = detail ? "/crm/api/property-cases/42/" : "/crm/api/property-cases/";
    const result = useLoad([url], "");
    const absent = detail && !result.loading && !result.data[url];
    snapshots.push(absent);
    useEffect(() => { if (absent) missing(); }, [absent]);
    return <div>{result.loading ? "loading" : "done"}</div>;
  }
  const view = render(<Page detail={false} />);
  await waitFor(() => expect(view.container.textContent).toBe("done"));
  view.rerender(<Page detail />);
  expect(missing).not.toHaveBeenCalled();
  expect(snapshots).not.toContain(true);
  finishDetail(response({ id: 42 }));
  await waitFor(() => expect(view.container.textContent).toBe("done"));
  expect(missing).not.toHaveBeenCalled();
});

it("still exposes a real access error after the detail request fails", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => response({ detail: "دسترسی ندارید" }, 403)));
  let state: ReturnType<typeof useLoad>;
  function Page() { state = useLoad(["/crm/api/property-cases/42/"], ""); return null; }
  render(<Page />);
  await waitFor(() => expect(state.loading).toBe(false));
  expect(state!.error).toBe("دسترسی ندارید");
});

it('starts independent resources together while keeping pagination sequential', async () => {
  let finishFirst!: (response: Response) => void;
  const fetcher = vi.fn((url: string) => String(url).includes('/42/')
    ? new Promise<Response>(resolve => { finishFirst = resolve; })
    : Promise.resolve(response([])));
  vi.stubGlobal('fetch', fetcher);
  function Page() { useLoad(['/crm/api/property-cases/42/', '/crm/api/inquiries/'], ''); return null; }
  render(<Page />);
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  finishFirst(response({id:42}));
});

it('ends an unresponsive read with an actionable error and aborts its request', async () => {
  vi.useFakeTimers();
  let signal: AbortSignal;
  vi.stubGlobal('fetch', vi.fn((_url, init) => { signal = init.signal; return new Promise<Response>(() => {}); }));
  let state!: ReturnType<typeof useLoad>;
  function Page() { state = useLoad(['/crm/api/property-cases/42/'], ''); return null; }
  const view = render(<Page />);
  try {
    await act(async () => { await vi.advanceTimersByTimeAsync(45001); });
    expect(state.loading).toBe(false);
    expect(state.error).toContain('دریافت اطلاعات بیش از حد طول کشید');
    expect(signal!.aborted).toBe(true);
  } finally { view.unmount(); vi.useRealTimers(); }
});

it('aborts replaced reads and never lets their late result overwrite the new record',async()=>{
 let finishOld!:(response:Response)=>void;let oldSignal:AbortSignal;
 vi.stubGlobal('fetch',vi.fn((url,init)=>String(url).includes('/42/')?new Promise<Response>(resolve=>{finishOld=resolve;oldSignal=init.signal;}):Promise.resolve(response({id:43}))));
 let state!:ReturnType<typeof useLoad>;
 function Page({id}:{id:number}){state=useLoad([`/crm/api/property-cases/${id}/`],'');return null;}
 const view=render(<Page id={42}/>);view.rerender(<Page id={43}/>);
 await waitFor(()=>expect(state.data['/crm/api/property-cases/43/']?.id).toBe(43));
 expect(oldSignal!.aborted).toBe(true);
 await act(async()=>{finishOld(response({id:42}));});
 expect(state.data['/crm/api/property-cases/43/']?.id).toBe(43);
 expect(state.error).toBe('');
});

it('keeps pages of one resource ordered without blocking another resource',async()=>{
 let finishPage!:(response:Response)=>void;
 const fetcher=vi.fn((url)=>String(url).includes('page=2')?new Promise<Response>(resolve=>{finishPage=resolve;}):Promise.resolve(response(String(url).includes('inquiries')?{results:[{id:1}],next:'/crm/api/inquiries/?page=2'}:[{id:9}])));
 vi.stubGlobal('fetch',fetcher);let state!:ReturnType<typeof useLoad>;
 function Page(){state=useLoad(['/crm/api/inquiries/','/crm/api/property-cases/'],'');return null;}
 render(<Page/>);
 await waitFor(()=>expect(fetcher).toHaveBeenCalledTimes(3));
 await act(async()=>{finishPage(response({results:[{id:2}],next:null}));});
 expect(state.data['/crm/api/inquiries/']).toEqual([{id:1},{id:2}]);
 expect(state.data['/crm/api/property-cases/']).toEqual([{id:9}]);
});
