// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { AppraisalDeadline } from './AppraisalDeadline';
afterEach(cleanup);
it('labels an unfinished appraisal with an expired deadline', () => {
  render(<AppraisalDeadline record={{stage:'appraisal', due_at:'2020-01-01T00:00:00Z'}} />);
  expect(screen.getByText('مهلت کارشناسی گذشته')).toBeTruthy();
});
it('does not mark completed, unassigned, future or missing deadlines as overdue', () => {
  for (const record of [
    {stage:'listing', due_at:'2020-01-01T00:00:00Z'},
    {stage:'assignment', due_at:'2020-01-01T00:00:00Z'},
    {stage:'appraisal', due_at:'2999-01-01T00:00:00Z'},
    {stage:'appraisal', due_at:null},
    {stage:'appraisal', due_at:'invalid'},
  ]) {
    const view = render(<AppraisalDeadline record={record} />);
    expect(screen.queryByText('مهلت کارشناسی گذشته')).toBeNull();
    view.unmount();
  }
});
