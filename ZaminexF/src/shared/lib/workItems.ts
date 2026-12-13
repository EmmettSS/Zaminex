/** Shared presentation taxonomy; authorization remains owned by server commands. */
export const WORK_CATEGORIES = [
  ['all', 'همه موضوع‌ها'], ['appraisal', 'کارشناسی ملک'], ['property', 'ثبت ملک'],
  ['supply', 'فایل عرضه'], ['inquiry', 'متقاضی'], ['followup', 'پیگیری'], ['viewing', 'بازدید'],
  ['contract', 'مذاکره و قرارداد'], ['other', 'سایر کارها'],
] as const;
export function workCategory(item: Record<string, any>): string {
  const type = item.task_type;
  if (item.supplyFileId) return 'supply';
  if (type === 'SITE_VISIT' || type === 'INSPECTION') return 'appraisal';
  if (item.propertyCaseId || item.property_case) return 'property';
  if (item.inquiryId || item.inquiry) return 'inquiry';
  if (type === 'FOLLOW_UP' || item.date || item.scheduled_at) return 'followup';
  if (type === 'VIEWING') return 'viewing';
  if (type === 'CONTRACT' || type === 'NEGOTIATION') return 'contract';
  return 'other';
}
export function workOrigin(item: Record<string, any>): string {
  return item.origin === 'self' || item.origin === 'assigned' ? item.origin : 'unknown';
}
export function notificationCategory(item: Record<string, any>): string {
  const subject = String(item.metadata?.subject_type || '').toUpperCase();
  const type = String(item.type || item.notification_type || '');
  const subjects: Record<string, string> = {
    PROPERTY_FILE:'supply', PROPERTY:'property', PROPERTY_CASE:'property', PROPERTY_REGISTRATION_REQUEST:'property',
    INQUIRY:'inquiry', INTRODUCTION:'inquiry', VIEWING:'viewing', FOLLOWUP:'followup', TASK:'other',
    CONTRACT:'contract', DEAL:'contract', COMMISSION:'contract', PAYMENT:'contract',
  };
  if (subjects[subject]) return subjects[subject];
  if (type.startsWith('property_file_')) return 'supply';
  if (type.startsWith('followup_')) return 'followup';
  if (type.startsWith('inquiry_') || type.startsWith('introduction_')) return 'inquiry';
  if (type.startsWith('viewing_')) return 'viewing';
  if (/^(contract|deal|commission|payment)_/.test(type)) return 'contract';
  if (type.includes('appraisal')) return 'appraisal';
  if (['PROPERTY_CASE','PROPERTY_REGISTRATION_REQUEST'].includes(subject) || type.startsWith('property_')) return 'property';
  return 'other';
}
