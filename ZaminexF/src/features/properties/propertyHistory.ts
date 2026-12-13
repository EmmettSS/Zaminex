import { persianStatus } from '../../shared/components/ui/StatusBadge';

export function propertyHistoryPresentation(entry: Record<string, unknown>) {
  const rawStatus = String(entry.toValue || entry.decision || '');
  const translatedStatus = persianStatus(rawStatus);
  const status = /[\u0600-\u06ff]/.test(translatedStatus) ? translatedStatus : '';
  const title = String(entry.title || entry.decisionDisplay || (entry.kind === 'review'
    ? `نتیجه بررسی${status ? `: ${status}` : ''}`
    : entry.kind === 'transition' ? 'تغییر مرحله پرونده'
    : entry.kind === 'property' ? `تغییر وضعیت ملک${status ? `: ${status}` : ''}`
    : status || 'رویداد بررسی'));
  const encodedVersion = entry.kind === 'review' ? /^v(\d+)$/.exec(String(entry.fromValue || ''))?.[1] : undefined;
  return {
    title,
    at: entry.at || entry.createdAt,
    version: entry.version ?? encodedVersion ?? null,
    actor: String(entry.actor || entry.reviewedBy || entry.submittedBy || 'ثبت نشده'),
  };
}
