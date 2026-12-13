import { useState } from 'react';
import { Building2 } from 'lucide-react';

export function OfferImage({src, alt, className = '', compact = false}: {src?: string; alt: string; className?: string; compact?: boolean}) {
 const [failedSource, setFailedSource] = useState<string | null>(null);
 if (!src || failedSource === src) return <span role="img" aria-label="بدون تصویر" className={`flex flex-col items-center justify-center gap-2 bg-muted text-muted-foreground ${className}`}><Building2 size={compact ? 20 : 48} aria-hidden="true"/><span className={compact ? 'text-[0.625rem]' : 'text-sm'}>بدون تصویر</span></span>;
 return <img src={src} alt={alt} loading="lazy" onError={() => setFailedSource(src)} className={className}/>;
}
