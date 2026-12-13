import type { Row } from '../types';

/** Edit the displayed primary phone without dropping the person's other numbers. */
export function contactEditPhones(phones: Row[], value: string) {
  const primaryIndex = phones.findIndex(phone => phone.is_primary);
  const editIndex = primaryIndex >= 0 ? primaryIndex : 0;
  const next = phones.flatMap((item, index) => {
    const phone = index === editIndex ? value.trim() : item.phone;
    return phone ? [{ phone, label: item.label || '', is_primary: !!item.is_primary }] : [];
  });
  if (!phones.length && value.trim()) next.push({ phone: value.trim(), label: 'موبایل', is_primary: true });
  if (next.length && !next.some(item => item.is_primary)) next[0].is_primary = true;
  return next;
}
