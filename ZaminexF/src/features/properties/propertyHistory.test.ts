import { expect, it } from 'vitest';
import { propertyHistoryPresentation } from './propertyHistory';
it('reads review metadata using the serializer shape without guessing missing data', () => {
 expect(propertyHistoryPresentation({ kind: 'review', fromValue: 'v4', toValue: 'APPROVED', actor: 'کارشناس', createdAt: '2026-11-10T00:00:00Z' })).toEqual({ title: 'نتیجه بررسی: تأییدشده', version: '4', actor: 'کارشناس', at: '2026-11-10T00:00:00Z' });
 expect(propertyHistoryPresentation({ kind: 'review', fromValue: 'appraisal', toValue: 'UNRECOGNIZED' })).toEqual({ title: 'نتیجه بررسی: وضعیت نامشخص', version: null, actor: 'ثبت نشده', at: undefined });
});
it('supports system actor, property changes and legacy display fields', () => {
 expect(propertyHistoryPresentation({ kind: 'property', toValue: 'ACTIVE', actor: 'سامانه' }).title).toBe('تغییر وضعیت ملک: فعال');
 expect(propertyHistoryPresentation({ kind: 'transition' }).title).toBe('تغییر مرحله پرونده');
 expect(propertyHistoryPresentation({ title: 'عنوان', version: 2, at: 'زمان', reviewedBy: 'مدیر' })).toEqual({ title: 'عنوان', version: 2, at: 'زمان', actor: 'مدیر' });
});
