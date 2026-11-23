import { useEffect, useRef, useState } from "react";
import { it } from "../it";
import { dmyToIso, isoToDmy, maskDmy } from "./date";

/**
 * A day written as gg/mm/aaaa, in place of `<input type="date">` (which shows the browser's format,
 * often mm/dd/yyyy, and a different picker on every system). Value and onChange use ISO days
 * (yyyy-mm-dd, "" when empty), as the date input did. Put it inside a `<label>` like any input.
 * Same specification as Trama Match's DateField (decision of 23/11: separate components, one spec).
 */
export function DateField({
  value,
  onChange,
  min,
  max,
  required,
  disabled,
  id,
  name,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (iso: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  name?: string;
  "aria-label"?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(() => isoToDmy(value));

  // A new value from outside (another day picked, the form reset) replaces what is written.
  useEffect(() => {
    setText((current) => (dmyToIso(current) === value || (!value && !current) ? current : isoToDmy(value)));
  }, [value]);

  // The form refuses to submit while the text is not a day in range, with the reason as the message.
  useEffect(() => {
    ref.current?.setCustomValidity(problem(text, min, max));
  }, [text, min, max]);

  const commit = (next: string, final: boolean) => {
    setText(next);
    if (!next) return onChange("");
    // While typing only a full gg/mm/aaaa counts (01/02/20 is still on its way to 2026).
    if (!final && next.length < 10) return;
    const iso = dmyToIso(next);
    if (iso && !problem(next, min, max)) onChange(iso);
  };

  return (
    <input
      ref={ref}
      id={id}
      name={name}
      className="date-field"
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder={it.ui.datePlaceholder}
      maxLength={10}
      value={text}
      required={required}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(e) => commit(maskDmy(e.target.value, e.target.value.length > text.length), false)}
      onBlur={() => {
        // On leaving the field short forms become the full one: 1/2/26 → 01/02/2026.
        const iso = dmyToIso(text);
        if (iso) commit(isoToDmy(iso), true);
      }}
    />
  );
}

function problem(text: string, min?: string, max?: string): string {
  if (!text) return "";
  const iso = dmyToIso(text);
  if (!iso) return it.ui.dateInvalid;
  if (min && iso < min) return it.ui.dateMin(isoToDmy(min));
  if (max && iso > max) return it.ui.dateMax(isoToDmy(max));
  return "";
}
