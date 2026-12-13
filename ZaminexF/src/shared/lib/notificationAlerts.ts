import {notificationTargetLabel, notificationTargetPath, openWorkPath, resolveNotificationTarget} from './notificationTarget';
import type {ToastItem} from './utils';

type InboxNotice = {id: number | string; title?: string; message?: string; isRead?: boolean; is_read?: boolean; read?: boolean; metadata?: Record<string, unknown>};
type ShowToast = (item: Omit<ToastItem, 'id'>) => void;

/** One tracker per authenticated account. REST snapshots remain authoritative. */
export function createNotificationAlerts(userId: string, show: ShowToast, openInbox: () => void) {
  let initialized = false;
  let historyFloor = 0;
  const seen = new Set<number>();
  return (notices: InboxNotice[]) => {
    const fresh = notices.filter(note => Number.isSafeInteger(Number(note.id)) && Number(note.id) > historyFloor && !seen.has(Number(note.id)));
    fresh.forEach(note => seen.add(Number(note.id)));
    if (!initialized) {
      initialized = true;
      // The oldest item in the initial page separates history from live arrivals.
      historyFloor = fresh.length ? Math.min(...fresh.map(note => Number(note.id))) : 0;
      return;
    }
    if (seen.size > 5000) {
      const retained = [...seen].sort((a,b) => b-a).slice(0,2500);
      historyFloor = Math.max(historyFloor, retained[retained.length - 1]);
      seen.clear(); retained.forEach(id => seen.add(id));
    }
    const incoming = fresh.filter(note => !(note.isRead ?? note.is_read ?? note.read) && String(note.metadata?.actor_id ?? '') !== userId)
      .sort((a, b) => Number(b.id) - Number(a.id));
    for (const note of incoming.slice(0, 2)) {
      const target = resolveNotificationTarget(note);
      const path = notificationTargetPath(target);
      const message = [note.title, note.message].filter(Boolean).join('\n');
      show({type:'info', message:message || 'اعلان تازه دارید.', action:{label:notificationTargetLabel(target) || 'مشاهده اعلان‌ها', onClick:() => path ? openWorkPath(path) : openInbox()}});
    }
    if (incoming.length > 2) show({type:'info',message:`${(incoming.length - 2).toLocaleString('fa-IR')} اعلان تازه دیگر دارید.`,action:{label:'مشاهده اعلان‌ها',onClick:openInbox}});
  };
}
