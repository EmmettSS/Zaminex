import {UserRoundCheck,House} from 'lucide-react';
import type {Row} from '../types';
export function IntroductionAdvisors({introduction}:{introduction:Row}){
 return <div className="space-y-1 text-sm leading-6 text-muted-foreground"><p className="flex items-center gap-2"><UserRoundCheck size="1rem" aria-hidden="true" className="shrink-0"/><span className="min-w-0 truncate" title={`مشاور متقاضی: ${introduction.buyer_consultant_name||"تعیین نشده"}`}>مشاور متقاضی: <span className="font-medium">{introduction.buyer_consultant_name||'تعیین نشده'}</span></span></p><p className="flex items-center gap-2"><House size="1rem" aria-hidden="true" className="shrink-0"/><span className="min-w-0 truncate" title={`مشاور ملک: ${introduction.seller_consultant_name||"تعیین نشده"}`}>مشاور ملک: <span className="font-medium">{introduction.seller_consultant_name||'تعیین نشده'}</span></span></p></div>;
}
