import { useErrorState } from "../../../shared/lib/useErrorState";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpLeft, FileSearch, Search, X } from "lucide-react";
import { apiErrorMessage, apiFetch, readJson } from "../../../shared/lib/apiClient";
import { buildAppPath } from "../../../shared/lib/appRouting";
import type { Page, Role } from "../../../shared/lib/types";
import { Btn, Card, Field, Shell, inputCls } from "../components/CrmUIKit";

type DocumentResult = {
  number: string;
  previous_number: string;
  entity_type: string;
  type_label: string;
  title: string;
  target_id: number;
  target_page: "property-detail" | "crm-property-register" | "crm-inquiry-register" | "crm-contracts" | "tickets-all" | null;
  available: boolean;
};

type Props = { role: Role; csrfToken: string; navigate: (page: Page, id?: number | string) => void };

function persistQuery(value: string) {
  const url = new URL(window.location.href);
  if (value) url.searchParams.set("q", value);
  else url.searchParams.delete("q");
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
}

export default function DocumentSearchPage({ role, csrfToken, navigate }: Props) {
  const [initialQuery] = useState(() => new URLSearchParams(window.location.search).get("q") || "");
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<DocumentResult[]>([]);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useErrorState("");
  const input = useRef<HTMLInputElement>(null);
  const pending = useRef<AbortController | null>(null);
  const requestId = useRef(0);
  const composing = useRef(false);

  const lookup = useCallback(async (value: string) => {
    pending.current?.abort();
    const id = ++requestId.current;
    const trimmed = value.trim();
    if (!trimmed) {
      setBusy(false);
      setResults([]);
      setSearched(false);
      setError("شماره سند یا پرونده را وارد کنید.");
      input.current?.focus();
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    persistQuery(trimmed);
    setBusy(true);
    setError("");
    setResults([]);
    setSearched(false);
    try {
      const response = await apiFetch(`/common/api/document-search/?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal }, csrfToken);
      const data = await readJson(response);
      if (id !== requestId.current) return;
      if (!response.ok) {
        setError(apiErrorMessage(data, "جستجو انجام نشد؛ دوباره تلاش کنید."));
        return;
      }
      if (!Array.isArray(data?.results)) {
        setError("پاسخ جستجو قابل خواندن نیست؛ دوباره تلاش کنید.");
        return;
      }
      setResults(data.results);
      setSearched(true);
    } catch {
      if (controller.signal.aborted || id !== requestId.current) return;
      setError("ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      if (id === requestId.current) setBusy(false);
    }
  }, [csrfToken]);

  useEffect(() => {
    if (initialQuery.trim()) void lookup(initialQuery);
    return () => { pending.current?.abort(); ++requestId.current; };
  }, [initialQuery, lookup, role]);

  function changeQuery(value: string) {
    pending.current?.abort();
    ++requestId.current;
    setQuery(value);
    setBusy(false);
    setResults([]);
    setError("");
    setSearched(false);
    // A cleared or edited query must not restore results for an older committed number.
    persistQuery("");
  }


  return <Shell title="جستجوی اسناد" subtitle="با شماره، سند یا پرونده‌های مجاز خود را پیدا کنید و وارد همان مورد شوید.">
    <Card>
      <form noValidate onSubmit={event => { event.preventDefault(); if (!busy && !composing.current) void lookup(query); }} className="max-w-3xl space-y-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1 basis-72">
            <Field label="شماره سند یا پرونده">
              <span className="relative block">
                <input ref={input} value={query} maxLength={60} dir="ltr" autoComplete="off" spellCheck={false}
                  aria-describedby={`document-search-help${error ? " document-search-error" : ""}`} aria-invalid={!!error}
                  placeholder="ZF-1111" onChange={event => changeQuery(event.target.value)}
                  onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }}
                  className={`${inputCls} pl-11 font-mono`} />
                {query ? <button type="button" aria-label="پاک کردن شماره" onClick={() => { changeQuery(""); input.current?.focus(); }}
                  className="absolute left-1 top-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><X size={16} aria-hidden="true" /></button> : null}
              </span>
            </Field>
          </div>
          <Btn type="submit" disabled={busy}><Search size={16} aria-hidden="true" />جستجو</Btn>
        </div>
        <p id="document-search-help" className="text-sm text-muted-foreground">شماره کامل مثل <bdi dir="ltr" className="font-mono">ZF-1111</bdi> یا فقط عدد آن را وارد کنید. شماره‌های قدیمی هم قابل جستجو هستند.</p>
        <div className="min-h-6 text-sm" aria-live="polite">
          {busy ? <p role="status">در حال جستجو…</p> : null}
          {error ? <p id="document-search-error" role="alert" className="text-destructive">{error}</p> : null}
        </div>
      </form>
    </Card>
    <section aria-label="نتیجه جستجوی اسناد" aria-busy={busy} className="mt-5 min-h-40">
      {results.map(result => <Card key={`${result.entity_type}:${result.target_id}`} className="mb-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-3"><span className="rounded-md bg-secondary px-2 py-1 text-sm font-medium">{result.type_label}</span><bdi dir="ltr" className="font-mono text-base font-semibold">{result.number}</bdi></div>
            <h2 className="break-words text-base font-semibold">{result.title}</h2>
            {result.previous_number ? <p className="text-sm text-muted-foreground">شماره قبلی: <bdi dir="ltr" className="font-mono">{result.previous_number}</bdi></p> : null}
          </div>
          {result.available && result.target_page ? <a href={buildAppPath(result.target_page, result.target_id)}
            aria-label={`باز کردن ${result.type_label} ${result.number}`}
            onClick={event => { if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return; event.preventDefault(); navigate(result.target_page!, result.target_id); }}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">باز کردن<ArrowUpLeft size={16} aria-hidden="true" /></a>
            : <p className="text-sm text-muted-foreground">این رکورد حذف شده و قابل باز کردن نیست.</p>}
        </div>
      </Card>)}
      {searched && !results.length && !busy && !error ? <p role="status" className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground bg-card">سند یا پرونده‌ای با این شماره پیدا نشد.</p> : null}
      {!searched && !busy && !error ? <div className="flex items-center gap-3 p-4 text-sm text-muted-foreground"><FileSearch size={20} aria-hidden="true" /><p>جستجو میان املاک، پرونده‌های ثبت ملک، درخواست‌های متقاضیان، قراردادها و تیکت‌ها انجام می‌شود.</p></div> : null}
    </section>
  </Shell>;
}
