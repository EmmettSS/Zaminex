// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { useErrorState } from './useErrorState';
import { ToastContainer } from '../components/ui/ToastContainer';
afterEach(cleanup);
function Form() {
  const [, setError] = useErrorState('');
  return <button onClick={() => setError('انتخاب کارشناس الزامی است')}>ثبت</button>;
}
it('announces the same failed action again after manual dismissal', () => {
  render(<><Form /><ToastContainer /></>);
  fireEvent.click(screen.getByText('ثبت'));
  expect(screen.getByRole('alert')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'بستن پیام' }));
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.click(screen.getByText('ثبت'));
  expect(screen.getByRole('alert')).toBeTruthy();
});
