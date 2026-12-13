import { Clock3 } from 'lucide-react';
import { Badge } from './ui/Badge';
import { taskTiming, type TimedTask } from '../lib/taskDeadline';
import { useDeadlineClock } from '../lib/useDeadlineClock';
import { formatJalaliDateTime } from '../lib/jdate';
export function TaskDeadline({task}: {task: TimedTask}) {
  const timing=taskTiming(task,useDeadlineClock());
  const parts=formatJalaliDateTime(timing.value);
  const time=parts.time.replace(/[0-9]/g,digit=>'۰۱۲۳۴۵۶۷۸۹'[Number(digit)]);
  return <div className="space-y-1.5 text-xs">
    <div className="flex flex-wrap items-center gap-1.5 text-muted-foreground"><Clock3 size="1rem" aria-hidden="true"/><time dateTime={timing.valid ? timing.value : undefined}>{parts.date}{timing.exact ? ` · ساعت ${time} (تهران)` : ''}</time></div>
    {!timing.exact && timing.valid ? <p className="text-muted-foreground">ساعت ثبت نشده</p> : null}
    {timing.label ? <Badge label={timing.label} variant={timing.overdue?'danger':'warning'}/> : null}
    {!timing.valid ? <p className="text-muted-foreground">سررسید تعیین نشده</p> : null}
  </div>;
}
