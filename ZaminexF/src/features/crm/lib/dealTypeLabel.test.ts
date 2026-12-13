import { describe, expect, it } from 'vitest';
import { dealTypeLabel } from './dealTypePresentation';

describe('Persian deal type labels', () => {
  it('translates technical names even when supplied as display names', () => {
    expect(dealTypeLabel({ name: 'sale', display_name: 'sale' })).toBe('فروش');
    expect(dealTypeLabel({ name: 'rent' })).toBe('رهن و اجاره');
    expect(dealTypeLabel({ name: 'pre_sale' })).toBe('پیش‌فروش');
    expect(dealTypeLabel({ name: 'partnership' })).toBe('مشارکت در ساخت');
  });
  it('preserves Persian names and supplies a Persian fallback', () => {
    expect(dealTypeLabel({ name: 'custom', display_name: 'فروش ویژه' })).toBe('فروش ویژه');
    expect(dealTypeLabel({ name: 'custom', id: 12 })).toBe('نوع معامله ۱۲');
    expect(dealTypeLabel({ name: 'custom' })).toBe('نوع معامله');
    expect(dealTypeLabel({ name: 'custom' })).toBe('نوع معامله');
  });
});

 it('uses the basics API displayName for existing and custom deal types', () => {
    expect(dealTypeLabel({ id: 2, name: 'mortgage_rent', displayName: 'رهن و اجاره' })).toBe('رهن و اجاره');
    expect(dealTypeLabel({ id: 20, name: 'custom', displayName: 'معامله ویژه' })).toBe('معامله ویژه');
 });
