import {Time24Input} from "./Time24Input";
import {formatJalaliDateTime} from "../../lib/jdate";
import React, { useEffect, useRef, useState } from "react";
import { JalaliDateInput } from "./JalaliDateInput";
import { localDateTimeParts, localDateTimeToIso } from "../../lib/dateTime";

type Props = {
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  compact?: boolean;
};

function JalaliDateTimeInput({ name, label, value, onChange, required = false, compact = false }: Props) {
  const [parts, setParts] = useState(() => localDateTimeParts(value));
  const [currentValue, setCurrentValue] = useState(value);

  const emittedValue = useRef<string | null>(null);
  useEffect(() => {
    // Keep incomplete local edits when the parent echoes our own empty value.
    if (emittedValue.current === value) { emittedValue.current = null; return; }
    setParts(localDateTimeParts(value));
    setCurrentValue(value);
  }, [value]);

  const updateDate = (date: string) => {
    const next = { ...parts, date };
    setParts(next);
    const nextValue = localDateTimeToIso(next.date, next.time);
    setCurrentValue(nextValue);
    emittedValue.current = nextValue;
    onChange(nextValue);
  };

  const updateTime = (time: string) => {
    const next = { ...parts, time };
    setParts(next);
    const nextValue = localDateTimeToIso(next.date, next.time);
    setCurrentValue(nextValue);
    emittedValue.current = nextValue;
    onChange(nextValue);
  };

  return (
    // `flex-wrap` instead of a rigid two-column grid: the date field carries its own 13rem
    // minimum, so inside a narrower cell (a half-width form track, a detail panel) the rigid pair
    // needed ~20.5rem and spilled over its neighbour. Now the clock drops to a second, tidy row
    // instead of overlapping the fields next to it.
    <div className={compact ? "grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(6rem,0.6fr)] items-start gap-2" : "flex flex-wrap items-end gap-2"}>
      <div className={compact ? "min-w-0" : "min-w-[13rem] flex-1"}>
        <JalaliDateInput
          label={label}
          value={parts.date}
          onChange={updateDate}
          required={required}
        />
      </div>
      <div className={compact ? "min-w-0" : "w-44 max-w-full shrink-0"}><Time24Input label="ساعت" value={parts.time} onChange={updateTime} required={required}/></div>
      <input type="hidden" name={name} value={currentValue} />
      {currentValue ? <p className="col-span-full w-full text-xs text-muted-foreground">زمان انتخاب‌شده: <span dir="rtl">{formatJalaliDateTime(currentValue).full}</span> (ساعت تهران)</p> : null}
    </div>
  );
}

export { JalaliDateTimeInput };
