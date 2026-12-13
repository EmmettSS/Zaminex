import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {cleanup, fireEvent, screen, waitFor} from '@testing-library/react';
import { AssignmentDeadlineForm } from "./components/AssignmentDeadlineForm";
vi.mock("../../shared/components/ui/JalaliDateTimeInput", () => ({
  JalaliDateTimeInput: ({ value, onChange, label }: {value: string; onChange: (value: string) => void; label: string}) => <label>{label}<input value={value} onChange={event => onChange(event.target.value)} /></label>,
}));
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const subject = {id: 12, version: 4, assigned_to: 7, lead_status: 'ACCEPTED', status: 'ACTIVE', stage: 'appraisal'};
it.each(['property-cases', 'inquiries'] as const)('saves the manager deadline directly for %s without requesting approval', async resource => {
  const fetcher = vi.fn(async () => new Response('{}', { status: 200, headers: {'Content-Type': 'application/json'} }));
  vi.stubGlobal('fetch', fetcher);
  const onChanged = vi.fn();
  render(<AssignmentDeadlineForm csrfToken="csrf" subject={subject} resource={resource} enabled onChanged={onChanged} />);
  fireEvent.click(screen.getByRole("button",{name:"تغییر مهلت پرونده"}));
  fireEvent.change(screen.getByLabelText('مهلت جدید'), {target: {value: '2099-01-01T12:00:00Z'}});
  fireEvent.click(screen.getByRole('button', {name: 'ثبت تغییر مهلت'}));
  await waitFor(() => expect(onChanged).toHaveBeenCalledOnce());
  expect(fetcher).toHaveBeenCalledWith(`/crm/api/${resource}/12/change_deadline/`, expect.objectContaining({ method: 'POST', body: JSON.stringify({due_at: '2099-01-01T12:00:00.000Z', reason: '', version: 4}) }));
  expect(screen.getByRole('status').textContent).toContain('مهلت پرونده تغییر کرد');
});
it('hides manager actions from experts and terminal cases', () => {
  const {rerender} = render(<AssignmentDeadlineForm csrfToken="x" subject={subject} resource="inquiries" enabled={false} onChanged={() => {}} />);
  expect(screen.queryByRole('button')).toBeNull();
  rerender(<AssignmentDeadlineForm csrfToken="x" subject={{...subject, status:'CLOSED'}} resource="inquiries" enabled onChanged={() => {}} />);
  expect(screen.queryByRole('button')).toBeNull();
});
it('validates dates and preserves input when the server rejects a stale version', async () => {
  const toastSpy = vi.spyOn(await import('../../shared/lib/utils'), 'toast');
  const fetcher = vi.fn(async () => new Response(JSON.stringify({detail:'پرونده تغییر کرده است'}), {status:409, headers:{'Content-Type':'application/json'}}));
  vi.stubGlobal('fetch', fetcher);
  render(<AssignmentDeadlineForm csrfToken="x" subject={subject} resource="inquiries" enabled onChanged={() => {}} />);
  fireEvent.click(screen.getByRole('button',{name:'تغییر مهلت پرونده'}));
  fireEvent.click(screen.getByRole('button', {name:'ثبت تغییر مهلت'}));
  expect(fetcher).not.toHaveBeenCalled();
  expect(screen.getByLabelText('پیام‌های سیستم').textContent).toContain('آینده');
  await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({type:'error',message:expect.stringContaining('آینده')})));
  fireEvent.change(screen.getByLabelText('مهلت جدید'), {target:{value:'2099-01-01T12:00:00Z'}});
  fireEvent.click(screen.getByRole('button', {name:'ثبت تغییر مهلت'}));
  await waitFor(() => expect(screen.getByLabelText('پیام‌های سیستم').textContent).toContain('پرونده تغییر کرده است'));
  await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({type:'error',message:'پرونده تغییر کرده است'})));
  expect((screen.getByLabelText('مهلت جدید') as HTMLInputElement).value).toBe('2099-01-01T12:00:00Z');
});

it.each(['property-cases','inquiries'] as const)('opens a deadline modal only for permitted active cases and preserves values on cancel: %s',resource=>{
 const {rerender}=render(<AssignmentDeadlineForm csrfToken="" subject={subject} resource={resource} enabled={false} onChanged={vi.fn()}/>);
 expect(screen.queryByRole('button')).toBeNull();
 rerender(<AssignmentDeadlineForm csrfToken="" subject={subject} resource={resource} enabled onChanged={vi.fn()}/>);
 expect(screen.queryByLabelText('مهلت جدید')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'تغییر مهلت پرونده'}));
 expect(screen.getByRole('dialog',{name:'تغییر مهلت پرونده'})).toBeTruthy();
 fireEvent.change(screen.getByLabelText('مهلت جدید'),{target:{value:'2099-01-01T12:00:00Z'}});
 fireEvent.click(screen.getByRole('button',{name:'انصراف'}));
 expect(screen.queryByRole('dialog')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'تغییر مهلت پرونده'}));
 expect((screen.getByLabelText('مهلت جدید')as HTMLInputElement).value).toBe('2099-01-01T12:00:00Z');
});
