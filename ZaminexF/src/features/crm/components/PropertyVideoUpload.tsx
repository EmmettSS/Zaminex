import { useErrorState } from "../../../shared/lib/useErrorState";
import { useEffect, useState } from 'react';
import { Btn } from './CrmUIKit';

type Video = {id: number; url: string};
export function PropertyVideoUpload({files, onChange, existing, disabled, onDelete}: {files: File[]; onChange: (files: File[]) => void; existing: Video[]; disabled: boolean; onDelete: (id: number) => void}) {
 const [error, setError] = useErrorState('');
 const [previews, setPreviews] = useState<{file: File; url: string}[]>([]);
 useEffect(() => {const items = files.map(file => ({file, url: URL.createObjectURL(file)}));setPreviews(items);return () => items.forEach(item => URL.revokeObjectURL(item.url));}, [files]);
 function select(selected: File[]) {
  const errors: string[] = []; const accepted = [...files];
  for (const file of selected) {
   if (!/\.(mp4|webm)$/i.test(file.name) || !file.size || file.size > 50 * 1024 * 1024) {errors.push(`${file.name}: فقط MP4 یا WebM تا ۵۰ مگابایت مجاز است.`);continue;}
   if (accepted.some(item => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified)) continue;
   if (existing.length + accepted.length >= 3) {errors.push('حداکثر سه ویدئو برای هر ملک مجاز است.');break;}
   accepted.push(file);
  }
  setError(errors.join(' ')); onChange(accepted);
 }
 return <section className="space-y-3 rounded-xl border border-border p-3.5 bg-card" aria-label="ویدئوهای ملک">
  <h4 className="text-sm font-bold">ویدئوهای ملک</h4>
  <p className="text-xs text-muted-foreground">MP4 یا WebM؛ حداکثر ۵۰ مگابایت برای هر ویدئو و سه ویدئو برای هر ملک. ویدئوهای انتخابی هنگام ذخیره کارشناسی بارگذاری می‌شوند.</p>
  <label className="block space-y-2 text-sm"><span>انتخاب ویدئو</span><input type="file" accept="video/mp4,video/webm,.mp4,.webm" multiple disabled={disabled} onChange={event => {select(Array.from(event.target.files || []));event.currentTarget.value = '';}} className="block w-full rounded-xl border border-input p-3 text-sm bg-input-background" /></label>
  {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
  <div className="grid gap-3 sm:grid-cols-2">{existing.map((video, index) => <div key={video.id} className="space-y-2 rounded-xl border border-border p-2 bg-card"><video src={video.url} controls tabIndex={0} playsInline preload="metadata" aria-label={`ویدئوی ذخیره‌شده ${index + 1}`} className="aspect-video w-full rounded-lg bg-black"/><Btn color="light" disabled={disabled} onClick={() => onDelete(video.id)}>حذف ویدئوی ذخیره‌شده {index + 1}</Btn></div>)}{previews.map(({file, url}, index) => <div key={url} className="space-y-2 rounded-xl border border-border p-2 bg-card"><video src={url} controls tabIndex={0} playsInline preload="metadata" aria-label={`پیش‌نمایش ویدئوی ${index + 1}`} className="aspect-video w-full rounded-lg bg-black"/><p className="break-words text-xs">{file.name} — در صف بارگذاری</p><Btn color="light" disabled={disabled} onClick={() => onChange(files.filter(item => item !== file))}>حذف ویدئوی انتخابی {index + 1}</Btn></div>)}</div>
 </section>;
}
