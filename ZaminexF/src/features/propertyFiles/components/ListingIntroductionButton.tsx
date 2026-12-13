import { useErrorState } from '../../../shared/lib/useErrorState';
import { toast } from '../../../shared/lib/utils';
import {useEffect, useRef, useState} from 'react';
import {Send} from 'lucide-react';
import {AccessibleModal} from '../../../shared/components/ui/AccessibleModal';
import {Btn} from '../../../shared/components/ui/Btn';
import {Badge} from '../../../shared/components/ui/Badge';
import {apiErrorMessage, apiFetch, readJson} from '../../../shared/lib/apiClient';
import {usePermissions} from '../../../shared/lib/permissions';
import {propertyFilePriceLabel} from '../../../shared/lib/propertyFileExplore';
import {post} from '../../crm/lib/crmApi';
import {budgetLabel, rangeLabel, type InquiryPreference, type MatchResult} from '../../crm/lib/commercialDomain';
import {useBasicsCatalog, type CatalogItem} from '../../../shared/lib/useAttributeSchema';

type Candidate = {
  id: number; code: string; contact_name: string; status: string;
  can_create_introduction: boolean; preferences?: InquiryPreference[];
  action_blocked_reasons?: {can_create_introduction?: string};
  match?: MatchResult; error?: string;
};
const PAGE_SIZE = 10;
const fa = (value: number) => value.toLocaleString('fa-IR');
async function get(url: string, signal: AbortSignal) {
  const response = await apiFetch(url, {signal, notifyErrors: false});
  const data = await readJson(response, {notifyErrors: false});
  if (!response.ok) throw new Error(apiErrorMessage(data, 'دریافت اطلاعات انجام نشد.'));
  return data;
}
function matchPrice(match?: MatchResult) {
  return propertyFilePriceLabel({
    salePrice: String(match?.snapshot?.sale_price ?? match?.sale_price ?? ''),
    deposit: String(match?.snapshot?.deposit ?? match?.deposit ?? ''),
    monthlyRent: String(match?.snapshot?.monthly_rent ?? match?.monthly_rent ?? ''),
  });
}
function NeedSummary({row, dealTypes}: {row: Candidate; dealTypes: CatalogItem[]}) {
  return <div className="mt-2 space-y-1 text-xs text-muted-foreground">
    {row.preferences?.length ? row.preferences.map((preference, index) => <p key={preference.id || index}>
      نیاز متقاضی: {dealTypes.find(type => type.id === preference.deal_type)?.displayName || 'نوع معامله ثبت‌شده'} · بودجه: {budgetLabel(preference)} · متراژ: {rangeLabel(preference.min_area, preference.max_area)} متر
    </p>) : <p>خلاصه نیاز ثبت نشده است.</p>}
  </div>;
}
function unavailable(row: Candidate) {
  if (row.status !== 'ACTIVE') return 'پرونده بسته است.';
  if (!row.can_create_introduction) return row.action_blocked_reasons?.can_create_introduction || 'ثبت معرفی برای این پرونده مجاز نیست.';
  if (row.error) return row.error;
  if (!row.match) return 'این فایل برای نوع نیاز این پرونده قابل معرفی نیست.';
  if (row.match.already_introduced) return 'قبلاً معرفی شده';
  return '';
}

export function ListingIntroductionButton({propertyFileId, title, onIntroduced}: {
  propertyFileId: string | number; title: string; onIntroduced?: () => void;
}) {
  const {can} = usePermissions();
  const [open, setOpen] = useState(false);
  if (!can('inquiry.view') || !can('introduction.manage')) return null;
  return <div className="contents" onClick={event => event.stopPropagation()}>
    <Btn size="sm" onClick={() => setOpen(true)}><Send size="1rem"/>معرفی به متقاضی</Btn>
    {open ? <ListingIntroductionDialog key={propertyFileId} propertyFileId={propertyFileId} title={title} onClose={() => setOpen(false)} onIntroduced={onIntroduced}/> : null}
  </div>;
}

function ListingIntroductionDialog({propertyFileId, title, onClose, onIntroduced}: {
  propertyFileId: string | number; title: string; onClose: () => void; onIntroduced?: () => void;
}) {
  const {catalog} = useBasicsCatalog();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [rows, setRows] = useState<Candidate[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useErrorState('');
  const [selected, setSelected] = useState<Map<number, Candidate>>(new Map());
  const [saved, setSaved] = useState<Set<number>>(new Set());
  const [failures, setFailures] = useState<Record<number, string>>({});
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  
  // This synchronous lock also protects Escape/backdrop and rapid double activation.
  const writing = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(''); setRows([]);
    const params = new URLSearchParams({status: 'ACTIVE', page: String(page), page_size: String(PAGE_SIZE)});
    if (search) params.set('search', search);
    (async () => {
      try {
        const data = await get(`/crm/api/inquiries/?${params}`, controller.signal);
        const candidates: Candidate[] = (Array.isArray(data?.results) ? data.results : []).filter((row: Candidate) => row.status === 'ACTIVE');
        const checked = await Promise.all(candidates.map(async row => {
          if (!row.can_create_introduction) return row;
          try {
            const matches = await get(`/crm/api/inquiries/${row.id}/available-listings/?listing_id=${encodeURIComponent(propertyFileId)}&page_size=1`, controller.signal);
            const match = (Array.isArray(matches?.results) ? matches.results : []).find((item: MatchResult) => String(item.property_file_id) === String(propertyFileId));
            return {...row, match};
          } catch (reason) {
            return {...row, error: reason instanceof Error ? reason.message : 'بررسی فایل انجام نشد؛ تلاش دوباره را بزنید.'};
          }
        }));
        if (controller.signal.aborted) return;
        setRows(checked); setTotal(Number(data?.count || 0));
        setSelected(previous => {
          const next = new Map(previous);
          for (const row of checked) if (next.has(row.id)) {
            if (unavailable(row)) next.delete(row.id); else next.set(row.id, row);
          }
          return next;
        });
        setConfirmed(false);
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'دریافت پرونده‌ها انجام نشد.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [propertyFileId, page, search, revision]);

  const changePage = (next: number) => {setLoading(true); setPage(next);};
  const toggle = (row: Candidate) => {
    if (writing.current || unavailable(row) || saved.has(row.id)) return;
    setConfirmed(false);
    setSelected(previous => {const next = new Map(previous); if (next.has(row.id)) next.delete(row.id); else next.set(row.id, row); return next;});
  };
  const submit = async () => {
    if (writing.current || !confirmed || loading || error || selected.size === 0) return;
    writing.current = true; setBusy(true);  setFailures({});
    const completed: number[] = [];
    const failed: Record<number, string> = {};
    try {
      // Each case is independent; one rejection must not hide the others' results.
      for (const row of selected.values()) {
        if (!mounted.current) break;
        try {
          await post('', `/crm/api/inquiries/${row.id}/introduce/`, {listing_id: Number(propertyFileId)});
          completed.push(row.id);
        } catch (reason) {
          failed[row.id] = reason instanceof Error ? reason.message : 'نتیجه ثبت مشخص نشد؛ دوباره تلاش کنید.';
        }
      }
      if (!mounted.current) return;
      setSaved(previous => new Set([...previous, ...completed]));
      setSelected(previous => {const next = new Map(previous); completed.forEach(id => next.delete(id)); return next;});
      setFailures(failed);
      toast({type: completed.length ? (Object.keys(failed).length ? 'warning' : 'success') : 'error', message: completed.length ? `معرفی برای ${fa(completed.length)} پرونده ثبت شد.` : 'ثبت معرفی تأیید نشد؛ پیام هر پرونده را بررسی کنید و دوباره تلاش کنید.'});
      setConfirmed(false);
    } finally {
      writing.current = false;
      if (mounted.current) setBusy(false);
    }
    if (completed.length) onIntroduced?.();
  };
  const close = () => {if (!writing.current) onClose();};
  const selectedRows = [...selected.values()];
  return <AccessibleModal open title="معرفی به متقاضی" subtitle={title} maxWidthClass="max-w-3xl" onClose={close} closeOnBackdrop={!busy}>
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">یک یا چند پرونده باز را انتخاب کنید؛ برای هر پرونده، معرفی جداگانه ثبت می‌شود.</p>
      <form noValidate className="flex gap-2" onSubmit={event => {event.preventDefault(); if (writing.current) return; setLoading(true); setPage(1); setSearch(query.trim()); setRevision(value => value + 1);}}>
        <input aria-label="جست‌وجوی پرونده‌های باز" placeholder="نام مشتری، شماره پرونده یا شماره تماس" value={query} disabled={busy} onChange={event => setQuery(event.target.value)} className="min-w-0 flex-1 rounded-xl border border-input bg-input-background px-3 py-2 text-sm"/>
        <Btn type="submit" variant="secondary" disabled={busy}>جست‌وجو</Btn>
      </form>
      {error ? <div role="alert" className="space-y-2 text-sm text-destructive"><p>{error}</p><Btn variant="secondary" onClick={() => {setPage(1); setRevision(value => value + 1);}}>تلاش دوباره</Btn></div> : null}
      <div aria-busy={loading} className="min-h-40 space-y-2">
        {loading ? <p role="status" className="py-8 text-center text-sm text-muted-foreground">در حال بررسی پرونده‌های باز…</p> : !error && !rows.length ? <p className="py-8 text-center text-sm text-muted-foreground">پرونده باز قابل نمایشی پیدا نشد.</p> : rows.map(row => {
          const reason = saved.has(row.id) ? 'ثبت شد' : unavailable(row);
          return <div key={row.id} className="rounded-xl border border-border p-3">
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" aria-label={`انتخاب ${row.code} برای ${row.contact_name}`} className="mt-1" checked={selected.has(row.id)} disabled={busy || Boolean(reason)} onChange={() => toggle(row)}/>
              <span className="min-w-0 flex-1"><span className="font-semibold">{row.contact_name}</span><span className="mx-2 text-xs text-muted-foreground">{row.code}</span></span>
              {reason ? <span className="text-xs text-muted-foreground">{reason}</span> : <Badge label={`${fa(row.match?.match_percent ?? 0)}٪ تطبیق`} variant={row.match?.matched ? 'success' : 'warning'}/>}
            </label>
            <NeedSummary row={row} dealTypes={catalog?.dealTypes || []}/>
            {row.match && !reason ? <p className="mt-2 text-xs text-muted-foreground">{row.match.deal_type_name} · {row.match.district || 'منطقه ثبت نشده'} · {row.match.area} متر · {matchPrice(row.match)}</p> : null}
            {!reason && row.match?.blockers?.length ? <ul className="mt-2 list-inside list-disc text-xs text-muted-foreground">{row.match.blockers.map(item => <li key={item}>{item}</li>)}</ul> : null}
          </div>;
        })}
      </div>
      {!loading && !error ? <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{fa(total)} پرونده باز · صفحه {fa(page)} از {fa(Math.max(1, Math.ceil(total / PAGE_SIZE)))}</span>
        <div className="flex gap-2"><Btn size="xs" variant="secondary" disabled={busy || page <= 1} onClick={() => changePage(page - 1)}>صفحه قبل</Btn><Btn size="xs" variant="secondary" disabled={busy || page * PAGE_SIZE >= total} onClick={() => changePage(page + 1)}>صفحه بعد</Btn></div>
      </div> : null}
      {!loading && rows.some(row => row.error) ? <Btn variant="secondary" disabled={busy} onClick={() => setRevision(value => value + 1)}>تلاش دوباره</Btn> : null}
      {selectedRows.length ? <section aria-label="پرونده‌های انتخاب‌شده" className="space-y-2 rounded-xl border border-border p-3 text-sm">
        <h3 className="font-semibold">{fa(selected.size)} پرونده انتخاب‌شده</h3>
        {selectedRows.map(row => <div key={row.id} className="flex items-start justify-between gap-2"><div><p>{row.contact_name} · {row.code}</p><NeedSummary row={row} dealTypes={catalog?.dealTypes || []}/><p className="text-xs text-muted-foreground">{row.match?.deal_type_name} · {matchPrice(row.match)}</p>{row.match?.blockers?.length ? <ul className="list-inside list-disc text-xs text-muted-foreground">{row.match.blockers.map(item => <li key={item}>{item}</li>)}</ul> : null}{failures[row.id] ? <p role="alert" className="text-xs text-destructive">{failures[row.id]}</p> : null}</div><Btn size="xs" variant="ghost" disabled={busy} onClick={() => toggle(row)}>حذف از انتخاب</Btn></div>)}
        <p className="text-xs text-muted-foreground">شرایط فعلی فایل در هر معرفی ذخیره می‌شود؛ تفاوت با نیاز متقاضی، نیاز ثبت‌شده را تغییر نمی‌دهد.</p>
        <label className="flex items-start gap-2"><input type="checkbox" checked={confirmed} disabled={busy || loading} onChange={event => setConfirmed(event.target.checked)} className="mt-1"/><span>شرایط و تفاوت‌های فایل را برای پرونده‌های انتخاب‌شده بررسی کردم.</span></label>
      </section> : null}
      
      {busy ? <p role="status" className="text-xs text-muted-foreground">در حال ثبت معرفی‌ها؛ تا نمایش نتیجه منتظر بمانید.</p> : null}
      <div className="flex justify-end gap-2 border-t border-border pt-3"><Btn variant="secondary" disabled={busy} onClick={close}>بستن</Btn><Btn disabled={busy || loading || Boolean(error) || !confirmed || !selected.size} onClick={() => void submit()}>{busy ? 'در حال ثبت…' : `ثبت معرفی برای ${fa(selected.size)} پرونده`}</Btn></div>
    </div>
  </AccessibleModal>;
}
