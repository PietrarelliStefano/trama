import { useEffect, useRef, useState } from "react";
import { it } from "./it";
import { maskHm, parseHm } from "./time";

/**
 * A time of day written as hh:mm on 24 hours, in place of `<input type="time">` (which shows the browser's
 * format, often «06:00 PM» in English). Value and onChange use "HH:MM" ("" when empty), as the time input
 * did. Put it inside a `<label>` like any input. Same specification as DateField.
 */
export function TimeField({
  value,
  onChange,
  required,
  disabled,
  id,
  name,
  className,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (hm: string) => void;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  name?: string;
  className?: string;
  "aria-label"?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(value);

  // A new value from outside replaces what is written.
  useEffect(() => {
    setText((current) => (parseHm(current) === value || (!value && !current) ? current : value));
  }, [value]);

  // The form refuses to submit while the text is not a time of day, with the reason as the message.
  useEffect(() => {
    ref.current?.setCustomValidity(text && !parseHm(text) ? it.timeInvalid : "");
  }, [text]);

  const commit = (next: string, final: boolean) => {
    setText(next);
    if (!next) return onChange("");
    // While typing only a full hh:mm counts (18:3 is still on its way to 18:30).
    if (!final && next.length < 5) return;
    const hm = parseHm(next);
    if (hm) onChange(hm);
  };

  return (
    <input
      ref={ref}
      id={id}
      name={name}
      className={`tu-input tu-time${className ? ` ${className}` : ""}`}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder={it.timePlaceholder}
      maxLength={5}
      value={text}
      required={required}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(e) => commit(maskHm(e.target.value, e.target.value.length > text.length), false)}
      onBlur={() => {
        // On leaving the field short forms become the full one: 9 → 09:00, 18:3 → 18:03.
        const hm = parseHm(text);
        if (hm) commit(hm, true);
      }}
    />
  );
}
