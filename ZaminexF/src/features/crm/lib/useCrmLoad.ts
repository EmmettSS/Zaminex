import { toast } from '../../../shared/lib/utils';
import { canRequestApi, getRequestAccess, subscribeRequestAccess } from "../../../shared/lib/requestPermissions";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { apiErrorMessage, apiFetch, readJson } from "../../../shared/lib/apiClient";


export function useLoad(urls: string[], csrfToken: string, deps: unknown[] = []) {
  const access = useSyncExternalStore(subscribeRequestAccess, getRequestAccess, getRequestAccess);
  const [data, setData] = useState<Record<string, any>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const requestKey = JSON.stringify([csrfToken, urls, access]);
  const [settledKey, setSettledKey] = useState<string | null>(null);
  const requestSequence = useRef(0);
  const activeController = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    activeController.current?.abort();
    const controller = new AbortController();
    activeController.current = controller;
    const requestId = ++requestSequence.current;
    setLoading(true);
    setError("");
    let deadline: ReturnType<typeof setTimeout> | undefined;
    let timedOut = false;
    let cancelRead: (() => void) | undefined;
    try {
      const out: Record<string, any> = {};
      const reads = urls.filter(url => url && canRequestApi(url)).map(async url => {
        const collected: any[] = [];
        const visited = new Set<string>();
        const initialUrl = new URL(url, window.location.origin);
        if (!initialUrl.searchParams.has("page_size")) initialUrl.searchParams.set("page_size", "100");
        let nextUrl: string | null = `${initialUrl.pathname}${initialUrl.search}`;
        while (nextUrl) {
          if (visited.has(nextUrl)) throw new Error("پاسخ صفحه‌بندی سرور معتبر نیست.");
          visited.add(nextUrl);
          const res = await apiFetch(nextUrl, { method: "GET", signal: controller.signal, notifyErrors: false }, csrfToken);
          const body = await readJson(res, {notifyErrors: false});
          if (!res.ok) throw new Error(apiErrorMessage(body, "خطا در دریافت اطلاعات"));
          if (Array.isArray(body)) {
            out[url] = body;
            nextUrl = null;
          } else if (Array.isArray(body?.results)) {
            collected.push(...body.results);
            if (!body.next) {
              out[url] = collected;
              nextUrl = null;
            } else {
              const parsedNext = new URL(body.next, window.location.origin);
              if (!parsedNext.pathname.startsWith("/")) throw new Error("پیوند صفحه‌بندی سرور معتبر نیست.");
              nextUrl = `${parsedNext.pathname}${parsedNext.search}`;
            }
          } else {
            out[url] = body;
            nextUrl = null;
          }
        }
      });
      await Promise.race([
        Promise.all(reads),
        new Promise<never>((_resolve,reject) => {
          cancelRead = () => reject(new Error("دریافت اطلاعات لغو شد."));
          controller.signal.addEventListener("abort", cancelRead, {once:true});
        }),
        new Promise<never>((_resolve, reject) => {
          deadline = setTimeout(() => {
            timedOut = true;
            reject(new Error("دریافت اطلاعات بیش از حد طول کشید؛ دوباره تلاش کنید."));
            controller.abort();
          }, 45_000);
        }),
      ]);
      if (requestId === requestSequence.current) setData(out);
    } catch (e) {
      if ((!controller.signal.aborted || timedOut) && requestId === requestSequence.current) {
        const message = e instanceof Error ? e.message : "خطا در دریافت اطلاعات";
        setError(message);
        toast({type: 'error', message: /[آ-ی]/.test(message) ? message : 'دریافت اطلاعات انجام نشد؛ دوباره تلاش کنید.'});
      }
    } finally {
      clearTimeout(deadline);
      if(cancelRead)controller.signal.removeEventListener("abort",cancelRead);
      if (requestId === requestSequence.current) {
        setSettledKey(requestKey);
        setLoading(false);
      }
    }
  }, [csrfToken, urls.join("|"), requestKey]);
  useEffect(() => {
    void load();
    return () => {
      activeController.current?.abort();
      requestSequence.current += 1;
    };
  }, [load, ...deps]);
  // A new URL must be pending on its first render, before the effect starts.
  // Otherwise detail pages briefly interpret the previous list state as a 404.
  const isCurrentRequest = settledKey === requestKey;
  return {
    data: isCurrentRequest ? data : {},
    error: isCurrentRequest ? error : "",
    loading: loading || !isCurrentRequest,
    reload: load,
    forbiddenUrls: urls.filter(url => url && !canRequestApi(url)),
  };
}
