import React, { useId } from 'react';

export function SettingSwitch({ label, description, checked, disabled, onChange }: {
  label: string; description: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void;
}) {
  const descriptionId = useId();
  return <div className="flex items-center justify-between gap-5 border-b border-border py-4 last:border-b-0">
    <div className="min-w-0"><h3 className="text-sm font-semibold">{label}</h3><p id={descriptionId} className="mt-1 text-sm leading-7 text-muted-foreground">{description}</p></div>
    <div className="flex shrink-0 items-center gap-3">
      <span className="min-w-12 text-xs text-muted-foreground" aria-hidden="true">{checked ? 'فعال' : 'غیرفعال'}</span>
      <button type="button" role="switch" aria-label={label} aria-describedby={descriptionId} aria-checked={checked} disabled={disabled}
        onClick={() => onChange(!checked)} dir="ltr"
        className={`flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 ${checked ? 'border-primary bg-primary' : 'border-border bg-muted'}`}>
        <span aria-hidden="true" className={`h-5 w-5 rounded-full bg-background shadow-sm transition-transform motion-reduce:transition-none ${checked ? 'translate-x-5' : 'translate-x-0'}`} />
      </button>
    </div>
  </div>;
}
