// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ErrorBoundary, ErrorPage } from './ErrorPage';
afterEach(cleanup);
it('offers recovery for a server failure without showing internal details', () => {
  const retry = vi.fn();
  render(<ErrorPage status={503} onRetry={retry} />);
  expect(screen.getByRole('heading').textContent).toContain('سرویس موقتاً در دسترس نیست');
  expect(screen.getByRole('link', { name: 'بازگشت به خانه' }).getAttribute('href')).toBe('/');
  fireEvent.click(screen.getByRole('button', { name: 'تلاش دوباره' }));
  expect(retry).toHaveBeenCalledOnce();
});
it('catches rendering errors without exposing exception content', () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const suppressExpectedError = (event: ErrorEvent) => event.preventDefault();
  window.addEventListener('error', suppressExpectedError);
  function Broken(): React.ReactNode { throw new Error('private internal details'); }
  try {
    render(<ErrorBoundary><Broken /></ErrorBoundary>);
    expect(screen.getByRole('heading').textContent).toContain('مشکلی پیش آمد');
    expect(screen.queryByText('private internal details')).toBeNull();
  } finally { log.mockRestore(); window.removeEventListener('error', suppressExpectedError); }
});
