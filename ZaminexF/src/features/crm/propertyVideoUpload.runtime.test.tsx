// @vitest-environment jsdom
import {useState} from 'react';
import {afterEach, expect, it, vi} from 'vitest';
import {render, cleanup, fireEvent, screen, waitFor} from '@testing-library/react';
import {PropertyVideoUpload} from './components/PropertyVideoUpload';
afterEach(() => {cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();});
it('queues supported videos, previews them and rejects unsupported files', async () => {
 vi.stubGlobal('URL', {createObjectURL: vi.fn(() => 'blob:test'), revokeObjectURL: vi.fn()});
 function Test() {const [files, setFiles] = useState<File[]>([]);return <PropertyVideoUpload files={files} onChange={setFiles} existing={[]} disabled={false} onDelete={() => undefined}/>;}
 const toastSpy = vi.spyOn(await import('../../shared/lib/utils'), 'toast');
 render(<Test/>);
 fireEvent.change(screen.getByLabelText('انتخاب ویدئو'), {target: {files: [new File(['video'], 'test.mp4', {type: 'video/mp4'}), new File(['bad'], 'bad.html')]}});
 expect(await screen.findByLabelText('پیش‌نمایش ویدئوی 1')).toBeTruthy();
 expect(screen.getByRole('alert').textContent).toContain('bad.html');
 await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({type:'error',message:expect.stringContaining('bad.html')})));
 fireEvent.click(screen.getByRole('button', {name: 'حذف ویدئوی انتخابی 1'}));
 await waitFor(() => expect(screen.queryByLabelText('پیش‌نمایش ویدئوی 1')).toBeNull());
 expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test');
});
