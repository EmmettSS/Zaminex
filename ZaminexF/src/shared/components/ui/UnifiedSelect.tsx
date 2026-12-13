import {createPortal} from "react-dom";
import {AccessibleModal} from "./AccessibleModal";
import React, { useLayoutEffect, useRef, useState } from "react";
import * as Select from "@radix-ui/react-select";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "../../../app/components/ui/utils";

type Option = { value: string; label: string; disabled: boolean };

/** Keeps the real select as the form/event owner; Radix owns the visible popup. */
export function UnifiedSelect({ children, className, style, id, onChange, onInvalid, selectAll = false, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { selectAll?: boolean }) {
  const native = useRef<HTMLSelectElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [options, setOptions] = useState<Option[]>([]);
  const [selected, setSelected] = useState("");
  const [selectedValues, setSelectedValues] = useState<string[]>([]);
  const [invalid, setInvalid] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [query, setQuery] = useState("");
  const normalize = (text: string) => text.replace(/ي/g, "ی").replace(/ك/g, "ک").trim().toLocaleLowerCase("fa");
  const hasSelection = props.multiple ? selectedValues.some(value => value !== "") : selected !== "";
  const valueClassName = cn("min-w-0 truncate", hasSelection ? "text-foreground" : "text-muted-foreground");
  const longList = options.filter(option => option.value !== "").length > 4;
  const choose = (option: Option) => {
    const element = native.current;
    if (!element || option.disabled) return;
    if (props.multiple) { for (const row of element.options) if (row.value === option.value) row.selected = !row.selected; }
    else element.value = option.value;
    element.dispatchEvent(new Event("change", { bubbles: true }));
    if (!props.multiple) { setDialogOpen(false); setQuery(""); }
  };
  const selectable = options.filter(option => !option.disabled && option.value !== "");
  const allSelected = selectable.length > 0 && selectable.every(option => selectedValues.includes(option.value));
  const toggleAll = () => {
    const element = native.current;
    if (!element) return;
    for (const row of element.options) if (selectable.some(option => option.value === row.value)) row.selected = !allSelected;
    element.dispatchEvent(new Event("change", { bubbles: true }));
  };
  // A wrapping label also contains the visible trigger and hidden native options.
  // Read its caption without copying control values into the dialog title.
  const labelCaption = trigger.current?.labels?.[0]?.cloneNode(true) as HTMLElement | undefined;
  labelCaption?.querySelectorAll("button, select, input, textarea").forEach(control => control.remove());
  const labelledBy = props["aria-labelledby"]?.split(/\s+/).map(labelId =>
    trigger.current?.ownerDocument.getElementById(labelId)?.textContent?.trim()
  ).filter(Boolean).join(" ");
  const dialogLabel = labelledBy || props["aria-label"] || labelCaption?.textContent?.trim() || "انتخاب گزینه";

  const sync = () => {
    const element = native.current;
    if (!element) return;
    const next = Array.from(element.options, option => ({ value: option.value, label: option.label, disabled: option.disabled || (option.parentElement instanceof HTMLOptGroupElement && option.parentElement.disabled) }));
    setOptions(current => JSON.stringify(current) === JSON.stringify(next) ? current : next);
    setSelected(element.value);
    const values = Array.from(element.selectedOptions, option => option.value);
    setSelectedValues(current => JSON.stringify(current) === JSON.stringify(values) ? current : values);
  };
  useLayoutEffect(sync);
  useLayoutEffect(() => {
    const form = native.current?.form;
    const reset = () => queueMicrotask(() => { sync(); setInvalid(false); });
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, []);

  return <>
    {longList ? <>
      <button ref={trigger} type="button" role={props.multiple ? undefined : "combobox"} aria-haspopup="dialog" aria-expanded={dialogOpen} id={id} style={style} disabled={props.disabled}
        aria-label={props["aria-label"]} aria-labelledby={props["aria-labelledby"]} aria-describedby={props["aria-describedby"]} aria-required={props.required} aria-invalid={invalid || props["aria-invalid"]}
        onClick={() => setDialogOpen(true)} onKeyDown={event => { if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) { event.preventDefault(); setDialogOpen(true); } }}
        className={cn("flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-xl border border-input bg-input-background px-3.5 py-2.5 text-start text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed aria-invalid:border-destructive",className,"disabled:opacity-100")}>
        <span className={valueClassName}>{props.multiple ? options.filter(option=>selectedValues.includes(option.value)).map(option=>option.label).join("، ") || "انتخاب کنید" : options.find(option=>option.value===selected)?.label || "انتخاب کنید"}</span><ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true"/>
      </button>
      {createPortal(<AccessibleModal open={dialogOpen} title={dialogLabel} onClose={()=>{setDialogOpen(false);setQuery("");}} maxWidthClass="max-w-xl">
        <div className="space-y-4"><input type="search" aria-label="جست‌وجوی گزینه‌ها" value={query} onChange={event=>setQuery(event.target.value)} placeholder="جست‌وجوی گزینه‌ها…" className="min-h-11 w-full rounded-xl border border-input bg-input-background px-3.5 text-sm outline-none focus:ring-2 focus:ring-ring"/>
        {props.multiple && selectAll ? <button type="button" disabled={!selectable.length} onClick={toggleAll} className="min-h-11 rounded-xl border border-border px-4 text-sm">{allSelected ? "لغو انتخاب همه" : "انتخاب همه"}</button> : null}
        <div role="listbox" onKeyDown={event=>{if(event.key==="Escape"){event.preventDefault();event.stopPropagation();setDialogOpen(false);setQuery("");}}} aria-label={dialogLabel} aria-multiselectable={props.multiple || undefined} className="max-h-80 space-y-1 overflow-auto">{options.filter(option=>normalize(option.label).includes(normalize(query))).map((option,index)=><button key={`${index}:${option.value}`} type="button" role="option" aria-selected={props.multiple?selectedValues.includes(option.value):selected===option.value} disabled={option.disabled} onClick={()=>choose(option)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-start text-sm hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring aria-selected:bg-primary/10 disabled:opacity-50"><span>{option.label}</span>{(props.multiple?selectedValues.includes(option.value):selected===option.value)?<Check className="size-4 shrink-0 text-primary" aria-hidden="true"/>:null}</button>)}{!options.some(option=>normalize(option.label).includes(normalize(query)))?<p className="p-3 text-sm text-muted-foreground">گزینه‌ای یافت نشد.</p>:null}</div>
        {props.multiple?<button type="button" onClick={()=>{setDialogOpen(false);setQuery("");}} className="min-h-11 rounded-xl bg-primary px-5 text-sm text-primary-foreground">تأیید انتخاب‌ها</button>:null}</div>
      </AccessibleModal>,trigger.current?.closest('[role="dialog"]') || document.body)}
    </> : props.multiple ? <Menu.Root dir="rtl">
      <Menu.Trigger asChild><button ref={trigger} type="button" id={id} style={style} disabled={props.disabled}
        aria-label={props["aria-label"]} aria-labelledby={props["aria-labelledby"]} aria-describedby={props["aria-describedby"]}
        aria-required={props.required} aria-invalid={invalid || props["aria-invalid"]}
        title={options.filter(option => selectedValues.includes(option.value)).map(option => option.label).join("، ") || props.title}
        className={cn("flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-xl border border-input bg-input-background px-3.5 py-2.5 text-start text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed aria-invalid:border-destructive", className, "disabled:opacity-100")}>
        <span className={valueClassName}>{options.filter(option => selectedValues.includes(option.value)).map(option => option.label).join("، ") || "انتخاب کنید"}</span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
      </button></Menu.Trigger>
      <Menu.Portal><Menu.Content align="start" sideOffset={4} collisionPadding={8}
        className="z-[200] max-h-[min(20rem,var(--radix-dropdown-menu-content-available-height))] min-w-[var(--radix-dropdown-menu-trigger-width)] max-w-[min(32rem,var(--radix-dropdown-menu-content-available-width))] overflow-y-auto rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg">
        {selectAll && selectable.length ? <Menu.Item onSelect={event=>{event.preventDefault();toggleAll();}} className="min-h-10 cursor-default rounded-lg px-3 py-2 text-sm outline-none data-[highlighted]:bg-accent">{allSelected ? "لغو انتخاب همه" : "انتخاب همه"}</Menu.Item> : null}
        {options.length ? options.map(option => <Menu.CheckboxItem key={option.value} checked={selectedValues.includes(option.value)} disabled={option.disabled}
          onSelect={event => event.preventDefault()}
          onCheckedChange={checked => {
            const element = native.current;
            if (!element) return;
            for (const row of element.options) if (row.value === option.value) row.selected = Boolean(checked);
            element.dispatchEvent(new Event("change", { bubbles: true }));
          }}
          className="relative flex min-h-10 cursor-default items-center rounded-lg py-2 ps-9 pe-3 text-sm outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50">
          <Menu.ItemIndicator className="absolute start-3"><Check className="size-4 text-primary" /></Menu.ItemIndicator>{option.label}
        </Menu.CheckboxItem>) : <p className="px-3 py-2 text-sm text-muted-foreground">گزینه‌ای موجود نیست</p>}
      </Menu.Content></Menu.Portal>
    </Menu.Root> : <Select.Root dir="rtl" disabled={props.disabled} value={String(options.findIndex(option => option.value === selected))}
      onValueChange={index => {
        const element = native.current;
        if (!element || !options[Number(index)]) return;
        element.value = options[Number(index)].value;
        element.dispatchEvent(new Event("change", { bubbles: true }));
      }}>
      <Select.Trigger ref={trigger} id={id} style={style} title={props.title}
        aria-label={props["aria-label"]} aria-labelledby={props["aria-labelledby"]} aria-describedby={props["aria-describedby"]}
        aria-required={props.required} aria-invalid={invalid || props["aria-invalid"]}
        className={cn("flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-xl border border-input bg-input-background px-3.5 py-2.5 text-start text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed aria-invalid:border-destructive", className, "disabled:opacity-100")}>
        <span className={valueClassName}>{options.find(option => option.value === selected)?.label || "انتخاب کنید"}</span>
        <Select.Icon asChild><ChevronDown className="size-4 shrink-0 text-muted-foreground" /></Select.Icon>
      </Select.Trigger>
      <Select.Portal><Select.Content position="popper" sideOffset={4} collisionPadding={8}
        className="z-[200] max-h-[min(20rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] max-w-[min(32rem,var(--radix-select-content-available-width))] overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-lg">
        <Select.ScrollUpButton className="flex justify-center py-1"><ChevronUp className="size-4" /></Select.ScrollUpButton>
        <Select.Viewport className="p-1.5">{options.map((option, index) => <Select.Item key={`${index}:${option.value}`} value={String(index)} disabled={option.disabled}
          className="relative flex min-h-10 cursor-default items-center rounded-lg py-2 ps-9 pe-3 text-sm outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[state=checked]:font-semibold data-[disabled]:pointer-events-none data-[disabled]:opacity-50">
          <Select.ItemIndicator className="absolute start-3"><Check className="size-4 text-primary" /></Select.ItemIndicator>
          <Select.ItemText>{option.label}</Select.ItemText>
        </Select.Item>)}</Select.Viewport>
        <Select.ScrollDownButton className="flex justify-center py-1"><ChevronDown className="size-4" /></Select.ScrollDownButton>
      </Select.Content></Select.Portal>
    </Select.Root>}
    <select {...props} ref={native} tabIndex={-1} aria-hidden="true"
      className="sr-only bg-input-background" style={{ position: "absolute" }}
      onChange={event => { sync(); setInvalid(false); onChange?.(event); }}
      onInvalid={event => { event.preventDefault(); setInvalid(true); trigger.current?.focus(); onInvalid?.(event); }}>
      {children}
    </select>
  </>;
}
