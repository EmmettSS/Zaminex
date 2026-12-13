import {apiFetch} from './apiClient';
import {notificationTargetPath, openWorkPath, resolveNotificationTarget} from './notificationTarget';
import {toast, type ToastItem} from './utils';

type Appointment = {subject_type: string; subject_id: number | string; title: string; dueAt?: string | null; mine?: boolean};
type ShowToast = (item: Omit<ToastItem, 'id'>) => void;

export function createAppointmentReminders(show: ShowToast, seen: Set<string>, openSchedule?: () => void) {
  return (items: Appointment[], now = Date.now()) => {
    const upcoming: Appointment[] = [];
    for (const item of items) {
      const kind = item.subject_type.toUpperCase();
      const starts = Date.parse(item.dueAt || '');
      if (!item.mine || !['VIEWING', 'DEAL'].includes(kind) || !Number.isFinite(starts) || starts <= now || starts - now > 30 * 60000) continue;
      const key = `${kind}:${item.subject_id}:${item.dueAt}`;
      if (seen.has(key)) continue;
      seen.add(key); upcoming.push(item);
    }
    for (const item of upcoming.slice(0, 2)) {
      const starts = Date.parse(item.dueAt!);
      const kind = item.subject_type.toUpperCase();
      const path = notificationTargetPath(resolveNotificationTarget({metadata:{subject_type:kind,subject_id:item.subject_id}}));
      show({type:'warning',message:`${item.title}\nتا شروع حدود ${Math.ceil((starts - now) / 60000).toLocaleString('fa-IR')} دقیقه مانده است.`,
        ...(path ? {action:{label:'مشاهده',onClick:() => openWorkPath(path)}} : {})});
    }
    if (upcoming.length > 2) {
      show({type:'warning',message:`${(upcoming.length - 2).toLocaleString('fa-IR')} بازدید یا جلسه دیگر نیز تا ۳۰ دقیقه آینده دارید.`,
        ...(openSchedule ? {action:{label:'مشاهده برنامه',onClick:openSchedule}} : {})});
    }
    while (seen.size > 200) seen.delete(seen.values().next().value!);
  };
}

/** Live-tab reminders: read-only, personal appointments; nothing changes their status. */
export function startAppointmentReminders(userId: string, csrfToken: string, openSchedule?: () => void) {
  const storageKey = `zaminex:appointment-reminders:${userId}`;
  const seen = new Set<string>();
  try { const saved = JSON.parse(sessionStorage.getItem(storageKey) || '[]'); if (Array.isArray(saved)) saved.filter(v => typeof v === 'string').slice(-200).forEach(v => seen.add(v)); } catch { /* Storage may be unavailable. */ }
  const receive = createAppointmentReminders(toast, seen, openSchedule);
  let stopped = false;
  let pending = false;
  let retryAfter = 0;
  let failures = 0;
  let controller: AbortController | undefined;
  async function refresh() {
    if (stopped || pending || document.hidden || Date.now() < retryAfter) return;
    pending = true;
    controller = new AbortController();
    const timer = setTimeout(() => controller?.abort(), 10000);
    try {
      const res = await apiFetch('/crm/api/dashboard/actions/?mine=1&reminders=1', {method:'GET', signal:controller.signal}, csrfToken);
      if (!res.ok) throw new Error('Reminder snapshot unavailable');
      const body = await res.json();
      if (stopped || controller.signal.aborted) return;
      receive(Array.isArray(body.items) ? body.items : []);
      try { sessionStorage.setItem(storageKey, JSON.stringify([...seen])); } catch { /* In-memory dedup remains active. */ }
      failures = 0; retryAfter = 0;
    } catch {
      failures++;
      retryAfter = Date.now() + Math.min(60000 * 2 ** (failures - 1), 300000);
    } finally { clearTimeout(timer); pending = false; }
  }
  const update = () => { void refresh(); };
  window.addEventListener('focus', update);
  document.addEventListener('visibilitychange', update);
  window.addEventListener('zaminex:notifications-updated', update);
  const interval = setInterval(update, 60000);
  update();
  return () => {
    stopped = true; controller?.abort(); clearInterval(interval);
    window.removeEventListener('focus', update);
    document.removeEventListener('visibilitychange', update);
    window.removeEventListener('zaminex:notifications-updated', update);
  };
}
