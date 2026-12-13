import {afterEach, expect, it, vi} from 'vitest';
import {startInboxRealtime} from './inboxRealtime';
class Source {
 static instances: Source[]=[];
 listeners: Record<string, () => void>={};
 onerror: (()=>void)|null=null;
 close=vi.fn();
 constructor(public url:string){Source.instances.push(this);}
 addEventListener(name:string, handler:()=>void){this.listeners[name]=handler;}
 emit(name:string){this.listeners[name]?.();}
}
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();Source.instances=[];});
it('refreshes on ready and changes without polling while healthy',async()=>{
 vi.useFakeTimers();vi.stubGlobal('EventSource',Source);
 const refresh=vi.fn(async()=>{});
 const stop=startInboxRealtime(refresh);
 Source.instances[0].emit('ready');
 await vi.advanceTimersByTimeAsync(250);
 expect(refresh).toHaveBeenCalledTimes(1);
 for(let i=0;i<4;i++){Source.instances[0].emit('heartbeat');await vi.advanceTimersByTimeAsync(20000);}
 expect(refresh).toHaveBeenCalledTimes(1);
 Source.instances[0].emit('changed');Source.instances[0].emit('changed');
 await vi.advanceTimersByTimeAsync(250);
 expect(refresh).toHaveBeenCalledTimes(2);
 stop();expect(Source.instances[0].close).toHaveBeenCalled();
});
it('uses temporary polling on failure and stops it when reconnected',async()=>{
 vi.useFakeTimers();vi.stubGlobal('EventSource',Source);
 const refresh=vi.fn(async()=>{});const stop=startInboxRealtime(refresh);
 Source.instances[0].onerror?.();
 await vi.advanceTimersByTimeAsync(30000);
 expect(refresh.mock.calls.length).toBeGreaterThanOrEqual(2);
 Source.instances.at(-1)!.emit('ready');await vi.advanceTimersByTimeAsync(250);
 const count=refresh.mock.calls.length;
 for(let i=0;i<3;i++){Source.instances.at(-1)!.emit('heartbeat');await vi.advanceTimersByTimeAsync(20000);}
 expect(refresh).toHaveBeenCalledTimes(count);
 stop();await vi.advanceTimersByTimeAsync(60000);expect(refresh).toHaveBeenCalledTimes(count);
});
it('falls back when EventSource is unavailable',async()=>{
 vi.useFakeTimers();vi.stubGlobal('EventSource',undefined);
 const refresh=vi.fn(async()=>{});const stop=startInboxRealtime(refresh);
 await vi.advanceTimersByTimeAsync(5000);expect(refresh).toHaveBeenCalledTimes(2);stop();
});
it('falls back when the stream opens but sends no ready or heartbeat',async()=>{
 vi.useFakeTimers();vi.stubGlobal('EventSource',Source);
 const refresh=vi.fn(async()=>{});const stop=startInboxRealtime(refresh);
 await vi.advanceTimersByTimeAsync(45000);
 expect(Source.instances[0].close).toHaveBeenCalled();expect(refresh).toHaveBeenCalledTimes(1);stop();
});
it('stops reconnect and fallback after revoked authentication',async()=>{
 vi.useFakeTimers();vi.stubGlobal('EventSource',Source);
 const expired=vi.fn();const refresh=vi.fn(async()=>{});const stop=startInboxRealtime(refresh,expired);
 Source.instances[0].emit('ready');await vi.advanceTimersByTimeAsync(250);
 Source.instances[0].emit('auth-expired');
 expect(expired).toHaveBeenCalledOnce();expect(Source.instances[0].close).toHaveBeenCalled();
 await vi.advanceTimersByTimeAsync(90000);expect(Source.instances).toHaveLength(1);expect(refresh).toHaveBeenCalledTimes(1);stop();
});
it('ignores callbacks from a closed stream after reconnect',async()=>{
 vi.useFakeTimers();vi.stubGlobal('EventSource',Source);
 const refresh=vi.fn(async()=>{});const stop=startInboxRealtime(refresh);
 const old=Source.instances[0];old.onerror?.();await vi.advanceTimersByTimeAsync(3000);
 const current=Source.instances.at(-1)!;current.emit('ready');await vi.advanceTimersByTimeAsync(250);
 old.onerror?.();old.emit('changed');await vi.advanceTimersByTimeAsync(250);
 expect(current.close).not.toHaveBeenCalled();stop();
});
it('retries a failed REST snapshot even while SSE heartbeats remain healthy',async()=>{
 vi.useFakeTimers();vi.stubGlobal('EventSource',Source);
 const refresh=vi.fn().mockRejectedValueOnce(new Error('temporary API outage')).mockResolvedValue(undefined);
 const stop=startInboxRealtime(refresh);
 Source.instances[0].emit('ready');await vi.advanceTimersByTimeAsync(250);
 expect(refresh).toHaveBeenCalledTimes(1);
 await vi.advanceTimersByTimeAsync(3000);
 expect(refresh).toHaveBeenCalledTimes(2);
 Source.instances[0].emit('heartbeat');await vi.advanceTimersByTimeAsync(20000);
 expect(refresh).toHaveBeenCalledTimes(2);stop();
});
