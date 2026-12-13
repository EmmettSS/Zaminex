// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AccessibleModal } from './AccessibleModal';
import { UnifiedSelect } from './UnifiedSelect';
afterEach(() => { cleanup(); vi.useRealTimers(); });
it('recovers keyboard focus moved outside an open dialog and restores the opener on close', () => {
  vi.useFakeTimers();
  const opener = document.createElement('button');
  document.body.append(opener); opener.focus();
  const { unmount } = render(<AccessibleModal open title="فرم" onClose={() => {}}><button>ذخیره</button></AccessibleModal>);
  vi.runOnlyPendingTimers(); opener.focus();
  fireEvent.keyDown(opener, { key: 'Tab' });
  expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
  unmount(); expect(document.activeElement).toBe(opener); opener.remove();
});
it('wraps keyboard navigation within the active modal', () => {
  vi.useFakeTimers();
  render(<AccessibleModal open title="فرم" onClose={() => {}}><button>ذخیره</button></AccessibleModal>);
  vi.runOnlyPendingTimers();
  fireEvent.keyDown(screen.getByRole('button', { name: 'بستن پنجره' }), { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'ذخیره' }));
});

it('lets Escape close a select popup before closing its containing dialog', async () => {
  Element.prototype.scrollIntoView = vi.fn();
  const close = vi.fn();
  render(<AccessibleModal open title="فرم معامله" onClose={close}><UnifiedSelect aria-label="نوع پایه" defaultValue="a"><option value="a">فروش</option><option value="b">اجاره</option></UnifiedSelect></AccessibleModal>);
  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });
  const popup = await screen.findByRole('listbox');
  fireEvent.keyDown(popup, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
  expect(close).not.toHaveBeenCalled();
  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' });
  expect(close).toHaveBeenCalledOnce();
});
