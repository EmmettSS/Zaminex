import { localDateTimeParts } from './dateTime';
export type TimedTask = {status?: string; dueAt?: string | null; due_at?: string | null; due?: string | null; due_date?: string | null; isOverdue?: boolean};
export function taskTiming(task: TimedTask, now = Date.now()) {
  const value = task.dueAt || task.due_at || task.due || task.due_date || '';
  const exact = Boolean(value && !/^\d{4}-\d{2}-\d{2}$/.test(value));
  const closed = ['COMPLETED','CANCELLED'].includes(String(task.status).toUpperCase());
  const today = localDateTimeParts(new Date(now).toISOString()).date;
  const timestamp = exact ? Date.parse(value) : NaN;
  const valid = exact ? Number.isFinite(timestamp) : /^\d{4}-\d{2}-\d{2}$/.test(value);
  const overdue = !closed && valid && (exact ? timestamp < now : value < today);
  const soon = !closed && valid && !overdue && (exact ? timestamp - now <= 86400000 : value === today);
  const difference = exact ? Math.abs(timestamp-now) : 0;
  const amount = difference >= 86400000 ? `${Math.floor(difference/86400000).toLocaleString('fa-IR')} روز` : difference >= 3600000 ? `${Math.floor(difference/3600000).toLocaleString('fa-IR')} ساعت` : `${Math.max(1,Math.ceil(difference/60000)).toLocaleString('fa-IR')} دقیقه`;
  const label = overdue ? (exact ? `${amount} عقب‌افتاده` : 'از تاریخ گذشته') : soon ? (exact ? `${amount} تا سررسید` : 'سررسید امروز') : '';
  return {value, exact: exact && valid, overdue, soon, label, valid};
}
