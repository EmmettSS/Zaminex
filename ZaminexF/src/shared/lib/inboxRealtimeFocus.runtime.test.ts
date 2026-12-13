// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {startInboxRealtime} from './inboxRealtime';
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.restoreAllMocks();});
it('polls within five seconds without SSE, pauses hidden refreshes and refreshes on focus',async()=>{
 vi.useFakeTimers();vi.stubGlobal('EventSource',undefined);let hidden=false;
 vi.spyOn(document,'hidden','get').mockImplementation(()=>hidden);
 const refresh=vi.fn(async()=>{});const stop=startInboxRealtime(refresh);
 await vi.advanceTimersByTimeAsync(0);expect(refresh).toHaveBeenCalledTimes(1);
 await vi.advanceTimersByTimeAsync(5000);expect(refresh).toHaveBeenCalledTimes(2);
 hidden=true;document.dispatchEvent(new Event('visibilitychange'));
 await vi.advanceTimersByTimeAsync(15000);expect(refresh).toHaveBeenCalledTimes(2);
 hidden=false;window.dispatchEvent(new Event('focus'));await vi.advanceTimersByTimeAsync(150);
 expect(refresh).toHaveBeenCalledTimes(3);stop();
 window.dispatchEvent(new Event('focus'));await vi.advanceTimersByTimeAsync(6000);expect(refresh).toHaveBeenCalledTimes(3);
});
it('never overlaps REST snapshots and aborts outstanding snapshot on stop',async()=>{
 vi.useFakeTimers();vi.stubGlobal('EventSource',undefined);let captured:AbortSignal|undefined;
 const refresh=vi.fn((signal:AbortSignal)=>{captured=signal;return new Promise(()=>{});});
 const stop=startInboxRealtime(refresh);await vi.advanceTimersByTimeAsync(7000);
 expect(refresh).toHaveBeenCalledOnce();stop();expect(captured?.aborted).toBe(true);
});
