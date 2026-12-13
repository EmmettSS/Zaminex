import { expect, it } from 'vitest';
import { contactEditPhones } from './lib/contactEditPhones';
const phones = [{ phone: '02112345678', label: 'خانه', is_primary: false }, { phone: '09123456789', label: 'همراه شخصی', is_primary: true }, { phone: '09123456788', label: 'کار', is_primary: false }];
it('updates the primary phone while retaining additional numbers and labels', () => {
  expect(contactEditPhones(phones, '09123456780')).toEqual([phones[0], { ...phones[1], phone: '09123456780' }, phones[2]]);
  expect(phones[1].phone).toBe('09123456789');
});
it('removes only the edited primary and promotes a remaining number when cleared', () => {
  expect(contactEditPhones(phones, '')).toEqual([{ ...phones[0], is_primary: true }, phones[2]]);
});
it('supports empty and legacy non-primary phone lists and sends only writable fields', () => {
  expect(contactEditPhones([], '09123456789')).toEqual([{ phone: '09123456789', label: 'موبایل', is_primary: true }]);
  expect(contactEditPhones([{ id: 1, normalized_phone: 'x', phone: '02112345678', label: 'خانه', is_primary: false }], '02112345679')).toEqual([{ phone: '02112345679', label: 'خانه', is_primary: true }]);
  expect(contactEditPhones([], '')).toEqual([]);
});
