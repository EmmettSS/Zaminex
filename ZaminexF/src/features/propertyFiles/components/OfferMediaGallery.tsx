import { useState } from 'react';
import { ChevronLeft, ChevronRight, Play } from 'lucide-react';
import { OfferImage } from './OfferImage';
import { AccessibleModal } from '../../crm/components/AccessibleModal';

type Media = {id: number; url: string};
const button = 'inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-border bg-card px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40';
export function OfferMediaGallery({images, videos = []}: {images: Media[]; videos?: Media[]}) {
 const items = [...images.map(item => ({...item, kind: 'image' as const})), ...videos.map(item => ({...item, kind: 'video' as const}))];
 const [index, setIndex] = useState(0);
 const [expanded, setExpanded] = useState(false);
 const [failed, setFailed] = useState(false);
 const [retry, setRetry] = useState(0);
 const position = Math.min(index, Math.max(0, items.length - 1));
 const active = items[position];
 function select(next: number) { setIndex(next); setFailed(false); }
 if (!active) return <OfferImage alt="تصویر ملک" className="aspect-[4/3] w-full"/>;
 const player = failed ? <div role="alert" className="p-6 text-center"><p>نمایش این رسانه انجام نشد. برای ویدئو، مرورگر باید قالب آن را پشتیبانی کند.</p><button type="button" className={button} onClick={() => {setFailed(false);setRetry(value => value + 1);}}>تلاش دوباره نمایش رسانه</button></div> : active.kind === 'video' ? <video key={`${active.url}:${retry}`} src={active.url} controls tabIndex={0} playsInline preload="metadata" aria-label={`ویدئوی ${position - images.length + 1} ملک`} onError={() => setFailed(true)} className={`w-full bg-black object-contain ${expanded ? 'h-[calc(100dvh-10rem)]' : 'aspect-[4/3]'}`}>مرورگر شما پخش ویدئو را پشتیبانی نمی‌کند.</video> : <button type="button" onClick={() => setExpanded(true)} aria-label="نمایش تمام صفحه تصویر" className="block w-full focus-visible:ring-2 focus-visible:ring-ring"><OfferImage src={active.url} alt={`تصویر ${position + 1} ملک`} className={`w-full bg-muted object-contain ${expanded ? 'h-[calc(100dvh-10rem)]' : 'aspect-[4/3]'}`}/></button>;
 const controls = <div className="flex flex-wrap items-center justify-between gap-2 p-3"><button type="button" aria-label="رسانه قبلی" disabled={position === 0} className={button} onClick={() => select(position - 1)}><ChevronRight size={16}/>قبلی</button><span aria-live="polite" className="text-xs text-muted-foreground">{active.kind === 'video' ? 'ویدئو' : 'تصویر'} · {(position + 1).toLocaleString('fa-IR')} از {items.length.toLocaleString('fa-IR')}</span><button type="button" aria-label="رسانه بعدی" disabled={position === items.length - 1} className={button} onClick={() => select(position + 1)}>بعدی<ChevronLeft size={16}/></button></div>;
 return <section aria-label="گالری ملک" className="border-b border-border">
  {!expanded ? player : <div className="flex aspect-[4/3] items-center justify-center bg-muted text-sm">رسانه در نمای بزرگ باز است.</div>}
  {controls}
  <div className="flex gap-2 overflow-x-auto px-3 pb-3">{items.map((item, itemIndex) => <button key={`${item.kind}:${item.id}`} type="button" aria-label={item.kind === 'video' ? `انتخاب ویدئوی ${itemIndex - images.length + 1}` : `انتخاب تصویر ${itemIndex + 1}`} aria-pressed={position === itemIndex} onClick={() => select(itemIndex)} className={`flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border-2 focus-visible:ring-2 focus-visible:ring-ring ${position === itemIndex ? 'border-primary' : 'border-border'}`}>{item.kind === 'image' ? <OfferImage src={item.url} alt="" compact className="h-full w-full object-cover"/> : <span className="flex items-center gap-1 text-xs"><Play size={16}/>ویدئو</span>}</button>)}</div>
  <div className="px-3 pb-3"><button type="button" className={`${button} w-full`} onClick={() => setExpanded(true)}>نمایش تمام صفحه</button></div>
  <AccessibleModal open={expanded} title="تصاویر و ویدئوهای ملک" onClose={() => setExpanded(false)} fullScreen>{expanded ? <div>{player}{controls}</div> : null}</AccessibleModal>
 </section>;
}
