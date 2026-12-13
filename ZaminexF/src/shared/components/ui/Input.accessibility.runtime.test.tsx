// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Input } from './Input';
import { SelectField } from './SelectField';
afterEach(cleanup);
it.each([false, true])('associates label, required state and error for textarea=%s', textarea => {
  render(<Input label="نام" value="" onChange={() => {}} textarea={textarea} required error="نام الزامی است" />);
  const field = screen.getByRole('textbox', { name: 'نام' });
  expect(screen.getByLabelText('نام', { exact: false })).toBe(field);
  expect(field.getAttribute('aria-invalid')).toBe('true');
  expect(field.getAttribute('aria-required')).toBe('true');
  expect(document.getElementById(field.getAttribute('aria-describedby')!)?.textContent).toBe('نام الزامی است');
});
it('gives separately rendered fields unique label targets and supports an external name on textarea', () => {
  render(<><Input label="نام اول" value="" onChange={() => {}} /><Input label="نام دوم" value="" onChange={() => {}} /><Input textarea ariaLabel="یادداشت" value="" onChange={() => {}} /></>);
  expect(screen.getByLabelText('نام اول').id).not.toBe(screen.getByLabelText('نام دوم').id);
  expect(screen.getByRole('textbox', { name: 'یادداشت' })).toBeTruthy();
});

it('marks guidance clearly and associates it with the field for assistive technology', () => {
  render(<Input label="تلفن" hint="شماره همراه را با ۱۱ رقم وارد کنید." value="" onChange={() => {}} />);
  const field = screen.getByLabelText('تلفن');
  const hintId = field.getAttribute('aria-describedby');
  expect(hintId).toBeTruthy();
  expect(document.getElementById(hintId!)?.textContent).toContain('شماره همراه را با ۱۱ رقم وارد کنید.');
  expect(screen.getByText('راهنما')).toBeTruthy();
});

it('keeps help and error descriptions linked to a select at the same time', () => {
  render(<SelectField label="نوع معامله" hint="این مورد را می‌توانید بعداً تغییر دهید." error="نوع معامله را انتخاب کنید." value="" onChange={() => {}} options={[]} />);
  const field = screen.getByRole('combobox', { name: 'نوع معامله' });
  const descriptions = field.getAttribute('aria-describedby')?.split(' ') ?? [];
  expect(descriptions).toHaveLength(2);
  expect(descriptions.map(id => document.getElementById(id)?.textContent).join(' ')).toContain('راهنما');
  expect(descriptions.map(id => document.getElementById(id)?.textContent).join(' ')).toContain('نوع معامله را انتخاب کنید.');
});
