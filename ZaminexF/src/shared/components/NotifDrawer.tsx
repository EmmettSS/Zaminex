import { useErrorState } from "../lib/useErrorState";
import { TaskDeadline } from "./TaskDeadline";
import { persianStatus } from "./ui/StatusBadge";
import React, { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowUpLeft, BellRing, Check, CheckSquare, Clock, RefreshCw, X } from 'lucide-react';
import { apiErrorMessage, apiFetch } from '../lib/apiClient';
import { formatJalaliDT, formatJalali } from '../lib/jdate';
import { cx } from '../lib/utils';
import { notificationTargetLabel, notificationTargetPath, openWorkPath, resolveNotificationTarget } from '../lib/notificationTarget';
import { UnifiedSelect } from './ui/UnifiedSelect';
import { notificationCategory, WORK_CATEGORIES, workCategory, workOrigin } from '../lib/workItems';

type Row = Record<string, any>;
type Props = {
  open: boolean; onClose: () => void; notifications?: Row[]; csrfToken?: string;
  currentUserId?: string | number | null; canViewTasks?: boolean; canViewFollowups?: boolean; canViewActivity?: boolean;
  onRead?: (id: string | number) => void;
  onOpenTicket?: (id: string, folder?: 'sent' | 'received') => void;
  onOpenProperty?: (id: string) => void; onOpenPropertyFile?: (id: string) => void;
};
const control = 'w-full min-h-11 rounded-lg border border-input bg-input-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
function isRead(n: Row) { return Boolean(n.isRead ?? n.is_read ?? n.read); }
function originLabel(n: Row) {
  if (workOrigin(n) === 'self') return 'ساختهٔ خودم';
  if (workOrigin(n) !== 'assigned') return 'سازنده نامشخص';
  const role = n.createdByRole || n.created_by_detail?.role;
  return role === 'ADMIN' ? 'تعیین‌شده توسط مدیر سیستم' : role === 'GENERAL_MANAGER' ? 'تعیین‌شده توسط مدیر کل' : role === 'INTERNAL_MANAGER' ? 'تعیین‌شده توسط مدیر داخلی' : role === 'RANGE_MANAGER' ? 'تعیین‌شده توسط مدیر رنج' : 'واگذارشده به من';
}

/** Same task/followup APIs and record destinations as their full workspaces. */
function NotifDrawer({ open, onClose, notifications = [], csrfToken, currentUserId,
  canViewTasks = false, canViewFollowups = false, canViewActivity = true, onRead, onOpenTicket, onOpenProperty, onOpenPropertyFile }: Props) {
  const [tab, setTab] = useState<'notifications' | 'work'>('notifications');
  const [kind, setKind] = useState<'tasks' | 'followups'>(canViewTasks ? 'tasks' : 'followups');
  const [topic, setTopic] = useState('all');
  const [source, setSource] = useState('all');
  const [status, setStatus] = useState('open');
  const [unreadOnly, setUnreadOnly] = useState(true);
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());
  const [reading, setReading] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useErrorState('');
  const [revision, setRevision] = useState(0);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => { if (open) { opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setError(''); setPage(1); setRows([]); setTotal(null); setHasNext(false); } }, [open]);
  useEffect(() => { setPage(1); setRows([]); setTotal(null); setHasNext(false); }, [kind, source, topic, status]);
  useEffect(() => {
    if (!open || tab !== 'work') return;
    if (!currentUserId) { setError('شناسهٔ کاربر دریافت نشده؛ صفحه را تازه‌سازی کنید.'); return; }
    if (kind === 'tasks' ? !canViewTasks : !canViewFollowups) return;
    let cancelled = false;
    const params = new URLSearchParams({ page_size: '30', page: String(page), ordering: kind === 'tasks' ? 'due_date' : 'scheduled_at' });
    if (kind === 'tasks') params.set('scope', 'mine');
    else { params.set('consultantId', String(currentUserId)); params.set('archived', 'false'); }
    if (source !== 'all') params.set('origin', source);
    if (topic !== 'all') params.set('category', topic);
    if (status !== 'all') params.set('workStatus', status);
    setLoading(true); setError('');
    void apiFetch(kind === 'tasks' ? `/tasks/api/tasks/?${params}` : `/followups/api/followups/?${params}`, { method: 'GET' }, csrfToken)
      .then(async res => { const data = await res.json(); if (!res.ok) throw new Error(apiErrorMessage(data, 'دریافت کارها ناموفق بود.')); return data; })
      .then(data => { if (cancelled) return; const items = Array.isArray(data) ? data : data.results || [];
        setRows(prev => page === 1 ? items : [...prev, ...items.filter((n: Row) => !prev.some(p => String(p.id) === String(n.id)))]);
        setHasNext(Boolean(data.next)); setTotal(typeof data.count === 'number' ? data.count : items.length);
      }).catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : 'دریافت کارها ناموفق بود.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open, tab, kind, source, topic, status, page, revision, csrfToken, currentUserId, canViewTasks, canViewFollowups]);

  const handleMarkRead = async (notifId: number | string) => {
    if (reading) return;
    setReading(String(notifId)); setError('');
    try {
      const res = await apiFetch(`/common/api/notifications/${notifId}/read/`, { method: 'POST' }, csrfToken);
      if (!res.ok) throw new Error('ثبت خوانده‌شدن اعلان ناموفق بود؛ دوباره تلاش کنید.');
      setReadIds(prev => new Set(prev).add(String(notifId))); onRead?.(notifId);
    } catch (err) { setError(err instanceof Error ? err.message : 'ثبت خوانده‌شدن اعلان ناموفق بود.'); }
    finally { setReading(null); }
  };
  function openNotification(n: Row) {
    const target = resolveNotificationTarget(n);
    const path = notificationTargetPath(target);
    if (!path) { setError('این اعلان پیوند مستقیمی ندارد؛ متن آن را در همین پنل بخوانید.'); return; }
    if (!isRead(n) && !readIds.has(String(n.id))) void handleMarkRead(n.id);
    if (target.kind === 'ticket' && onOpenTicket) onOpenTicket(target.id, target.folder);
    else if (target.kind === 'propertyFile' && onOpenPropertyFile) onOpenPropertyFile(target.id);
    else if (target.kind === 'property' && onOpenProperty) onOpenProperty(target.id);
    else openWorkPath(path);
    onClose();
  }
  const shownNotices = notifications.filter(n => (topic === 'all' || notificationCategory(n) === topic) && (!unreadOnly || (!isRead(n) && !readIds.has(String(n.id)))));
  const shownRows = rows.filter(n => (topic === 'all' || workCategory(n) === topic) && (source === 'all' || workOrigin(n) === source));
  const unread = notifications.filter(n => !isRead(n) && !readIds.has(String(n.id))).length;
  return <Dialog.Root open={open} onOpenChange={value => { if (!value) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="work-drawer-overlay fixed inset-0 z-50 bg-black/40" />
      <Dialog.Content dir="rtl" onCloseAutoFocus={event => { if (opener.current?.isConnected) { event.preventDefault(); opener.current.focus(); } }} className="work-drawer fixed inset-y-0 left-0 z-50 flex w-[32rem] max-w-full flex-col bg-card text-card-foreground shadow-2xl outline-none">
        <header className="shrink-0 border-b border-border px-6 pt-6 pb-4">
          <div className="flex items-start justify-between gap-4">
            <div><Dialog.Title className="text-lg font-bold">اعلان‌ها و کارهای من</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm leading-6 text-muted-foreground">خبرها، مأموریت‌ها و پیگیری‌ها؛ هرکدام در جای مشخص.</Dialog.Description></div>
            <Dialog.Close aria-label="بستن پنل" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"><X size="1.25rem" /></Dialog.Close>
          </div>
          <div role="tablist" aria-label="بخش پنل" className="mt-5 flex gap-1 rounded-xl bg-secondary p-1">
            {(['notifications','work'] as const).map(value => <button type="button" role="tab" tabIndex={tab === value ? 0 : -1} onKeyDown={event => { if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) { event.preventDefault(); const next = event.key === "Home" ? "notifications" : event.key === "End" ? "work" : tab === "notifications" ? "work" : "notifications"; setTab(next); setTopic("all"); document.getElementById(`drawer-tab-${next}`)?.focus(); } }} key={value} id={`drawer-tab-${value}`} aria-controls={`drawer-panel-${value}`} aria-selected={tab === value} onClick={() => { setTab(value); setError(''); setTopic('all'); }} className={cx('min-h-11 flex-1 rounded-lg px-3 py-2 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-ring', tab === value ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
              {value === 'notifications' ? `اعلان‌ها${unread ? ` (${unread.toLocaleString('fa-IR')})` : ''}` : 'کارها و پیگیری‌ها'}
            </button>)}
          </div>
        </header>
        <section className="shrink-0 space-y-3 border-b border-border bg-secondary/20 px-6 py-4" aria-label="فیلترهای پنل">
          {tab === 'work' ? <div className="flex gap-2" aria-label="نوع کار">
            {canViewTasks ? <button type="button" aria-pressed={kind === 'tasks'} onClick={() => setKind('tasks')} className={cx('min-h-10 rounded-lg px-4 text-sm',kind === 'tasks' ? 'bg-primary text-primary-foreground' : 'border border-border hover:bg-secondary')}>وظایف</button> : null}
            {canViewFollowups ? <button type="button" aria-pressed={kind === 'followups'} onClick={() => setKind('followups')} className={cx('min-h-10 rounded-lg px-4 text-sm',kind === 'followups' ? 'bg-primary text-primary-foreground' : 'border border-border hover:bg-secondary')}>پیگیری‌ها</button> : null}
          </div> : null}
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-xs text-muted-foreground">موضوع<UnifiedSelect aria-label="موضوع" value={topic} onChange={e => setTopic(e.target.value)} className={control}>{WORK_CATEGORIES.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</UnifiedSelect></label>
            {tab === 'work' ? <label className="space-y-1 text-xs text-muted-foreground">تعیین‌کننده<UnifiedSelect aria-label="تعیین‌کننده" value={source} onChange={e => setSource(e.target.value)} className={control}><option value="all">همه</option><option value="self">ساختهٔ خودم</option><option value="assigned">واگذارشده به من</option><option value="unknown">سازنده نامشخص</option></UnifiedSelect></label> : <label className="flex items-center gap-2 self-end min-h-11 text-sm"><input type="checkbox" checked={unreadOnly} onChange={e => setUnreadOnly(e.target.checked)}/>فقط خوانده‌نشده</label>}
          </div>
          {tab === 'work' ? <label className="flex items-center gap-3 text-xs text-muted-foreground">زمان و وضعیت<UnifiedSelect aria-label="زمان و وضعیت" value={status} onChange={e => setStatus(e.target.value)} className={cx(control,'flex-1')}><option value="open">باز و نیازمند اقدام</option><option value="overdue">عقب‌افتاده</option><option value="today">امروز</option><option value="upcoming">آینده</option><option value="completed">انجام‌شده</option><option value="all">همه وضعیت‌ها</option></UnifiedSelect></label> : null}
        </section>
        {error ? <div className="shrink-0 border-b border-destructive/30 bg-destructive/5 px-6 py-3 text-sm text-destructive" role="alert">{error}{tab === 'work' ? <button type="button" className="mr-2 underline" onClick={() => setRevision(x=>x+1)}>تلاش دوباره</button> : null}</div> : null}
        <div id={`drawer-panel-${tab}`} role="tabpanel" aria-labelledby={`drawer-tab-${tab}`} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-2">
          {tab === 'notifications' ? <>
            <p className="py-3 text-xs text-muted-foreground">{shownNotices.length.toLocaleString('fa-IR')} اعلان در فهرست دریافت‌شده</p>
            {shownNotices.map(n => <article key={n.id} className="border-b border-border py-4 last:border-0">
              <div className="flex items-start gap-3"><BellRing size="1.125rem" className="mt-1 shrink-0 text-primary"/><div className="min-w-0 flex-1">
                <div className="flex items-start gap-2"><h3 className="flex-1 break-words text-sm font-semibold leading-6">{n.title}</h3>{!isRead(n) && !readIds.has(String(n.id)) ? <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="خوانده‌نشده"/> : null}</div>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-7 text-muted-foreground">{n.message}</p>
                <time className="mt-2 block text-xs text-muted-foreground">{formatJalaliDT(n.createdAt || n.created_at)}</time>
                <div className="mt-3 flex flex-wrap gap-3">{notificationTargetPath(resolveNotificationTarget(n)) ? <button type="button" aria-label={`مشاهده: ${n.title}`} onClick={() => openNotification(n)} className="inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-primary hover:underline"><ArrowUpLeft size="1rem"/>{notificationTargetLabel(resolveNotificationTarget(n))}</button> : null}
                  {!isRead(n) && !readIds.has(String(n.id)) ? <button type="button" disabled={reading !== null} aria-label={`خوانده‌شده: ${n.title}`} onClick={() => { void handleMarkRead(n.id); }} className="inline-flex min-h-9 items-center gap-1 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"><Check size="1rem"/>خوانده شد</button> : null}</div>
              </div></div>
            </article>)}
            {shownNotices.length === 0 ? <p className="py-12 text-center text-sm text-muted-foreground">اعلانی با این فیلترها وجود ندارد.</p> : null}
          </> : <>
            {canViewTasks || canViewFollowups ? <>
              <p className="py-3 text-xs text-muted-foreground">{total === null ? 'در حال دریافت کارهای شما…' : `${total.toLocaleString('fa-IR')} مورد در این فیلتر`} · موعد کارهای شخصی از جزئیات قابل تغییر است.</p>
              {shownRows.map(row => { const isFollowup = kind === 'followups';
                const category = WORK_CATEGORIES.find(([key])=>key===workCategory(row))?.[1] || 'سایر';
                const followupId = !isFollowup && row.followupId;
                const path = isFollowup || followupId ? `/app/my-follow-ups/?followup=${encodeURIComponent(String(followupId || row.id))}` : `/app/my-tasks/?task=${encodeURIComponent(String(row.id))}`;
                return <article key={row.id} className="border-b border-border py-4 last:border-0">
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span className="rounded-md bg-secondary px-2 py-1">{category}</span><span>{originLabel(row)}</span></div>
                  <h3 className="break-words text-sm font-semibold leading-6">{row.title}</h3>
                  <div className="mt-2">{isFollowup ? <p className="flex items-center gap-1 text-xs text-muted-foreground"><Clock size="0.875rem"/>{formatJalaliDT(row.date)} · {persianStatus(row.status)}</p> : <><TaskDeadline task={row}/><p className="mt-1 text-xs text-muted-foreground">{persianStatus(row.status)}</p></>}</div>
                  {row.creator ? <p className="mt-1 text-xs text-muted-foreground">تعیین‌کننده: {row.creator}</p> : null}
                  <button type="button" onClick={() => { openWorkPath(path); onClose(); }} className="mt-3 inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-primary hover:underline"><ArrowUpLeft size="1rem"/>{row.canReschedule ? 'مشاهده و تعویق' : 'مشاهده و اقدام'}</button>
                </article>;
              })}
              {loading ? <p className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground" role="status"><RefreshCw size="1rem" className="motion-safe:animate-spin"/>در حال دریافت…</p> : !error && shownRows.length === 0 ? <p className="py-12 text-center text-sm text-muted-foreground">کاری با این فیلترها پیدا نشد.</p> : null}
              {hasNext ? <button type="button" disabled={loading} onClick={() => setPage(p=>p+1)} className="my-4 min-h-11 w-full rounded-lg border border-border text-sm hover:bg-secondary disabled:opacity-50">نمایش موارد بیشتر</button> : null}
            </> : <p className="py-12 text-center text-sm text-muted-foreground">در نقش شما دسترسی به کارها و پیگیری‌ها فعال نیست.</p>}
          </>}
        </div>
        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-border px-6 py-4 text-xs text-muted-foreground"><span className="flex items-center gap-2"><CheckSquare size="1rem"/>فقط کارهای مربوط به شما</span>{tab !== 'notifications' || canViewActivity ? <button type="button" onClick={() => { openWorkPath(tab === 'notifications' ? '/app/activity/' : kind === 'tasks' ? '/app/my-tasks/' : '/app/my-follow-ups/'); onClose(); }} className="min-h-9 text-sm text-primary hover:underline">{tab === 'notifications' ? 'همه اعلان‌ها و سوابق' : 'بازکردن فضای کار'}</button> : null}</footer>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
export { NotifDrawer };
