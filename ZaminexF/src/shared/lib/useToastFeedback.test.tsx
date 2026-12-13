// @vitest-environment jsdom
import {afterEach, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import {useToastFeedback} from './useToastFeedback';
import {ToastContainer} from '../components/ui/ToastContainer';

afterEach(cleanup);
it('uses the global outlet and reannounces the same completed action after dismissal', () => {
  function Form() {
    const notify = useToastFeedback();
    return <section aria-label="فرم آزمایشی"><button onClick={() => notify('ذخیره شد')}>ذخیره</button><button onClick={() => notify('')}>پاک‌کردن</button></section>;
  }
  render(<><ToastContainer/><Form/></>);
  fireEvent.click(screen.getByText('ذخیره'));
  expect(screen.getByText('ذخیره شد').closest('[aria-label="پیام‌های سیستم"]')).not.toBeNull();
  expect(screen.getByLabelText('فرم آزمایشی').textContent).not.toContain('ذخیره شد');
  fireEvent.click(screen.getByRole('button', {name:'بستن پیام'}));
  fireEvent.click(screen.getByText('پاک‌کردن'));
  expect(screen.queryByText('ذخیره شد')).toBeNull();
  fireEvent.click(screen.getByText('ذخیره'));
  expect(screen.getByText('ذخیره شد')).toBeTruthy();
});
it('does not send a new toast when the component merely rerenders', () => {
  const notify = vi.fn();
  function Form() {const feedback = useToastFeedback(); notify(feedback); return null;}
  const view = render(<Form/>); view.rerender(<Form/>);
  expect(notify.mock.calls[0][0]).toBe(notify.mock.calls[1][0]);
});
