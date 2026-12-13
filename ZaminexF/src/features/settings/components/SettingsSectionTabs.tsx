import React from 'react';

type Tab = { id: string; label: string };
export function SettingsSectionTabs({ id, label, tabs, value, onChange }: {
  id: string; label: string; tabs: readonly Tab[]; value: string; onChange: (value: string) => void;
}) {
  return <div role="tablist" aria-label={label} dir="rtl" className="flex flex-wrap gap-1 border-b border-border">
    {tabs.map((tab, index) => <button key={tab.id} type="button" role="tab" id={`${id}-${tab.id}-tab`}
      aria-controls={`${id}-${tab.id}-panel`} aria-selected={value === tab.id} tabIndex={value === tab.id ? 0 : -1}
      onClick={() => onChange(tab.id)} onKeyDown={event => {
        let next = index;
        if (event.key === 'ArrowLeft') next = (index + 1) % tabs.length;
        else if (event.key === 'ArrowRight') next = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        else return;
        event.preventDefault(); onChange(tabs[next].id);
        document.getElementById(`${id}-${tabs[next].id}-tab`)?.focus();
      }} className={`min-h-11 border-b-2 px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring ${value === tab.id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
      {tab.label}
    </button>)}
  </div>;
}
