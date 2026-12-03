/**
 * The suite's select (plan of the looks, E8; decided by Stefano, 27/11): on a computer a list drawn like the
 * rest of the suite, on a phone (≤ 640 px) the system's menu, which is easier to use there. One component that
 * chooses by itself; same props as a `<select>` with `options`, so the pages do not change.
 */
import { Check, ChevronDown } from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type KeyboardEvent,
  type SelectHTMLAttributes,
} from "react";
import { breakpoints } from "@trama/tokens";
import { cx } from "./base";

export interface Option<V extends string = string> {
  value: V;
  label: string;
}

/** The id of the label of the `Field` around a control, so a control that is not a form element can point to it. */
export const FieldLabelContext = createContext<string | undefined>(undefined);

const PHONE = `(max-width: ${breakpoints.phone}px)`;
const subscribe = (change: () => void) => {
  const q = window.matchMedia(PHONE);
  q.addEventListener("change", change);
  return () => q.removeEventListener("change", change);
};
/** True on a phone; also on the server and where there is no `matchMedia` (the native select is the safe one). */
function usePhone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => typeof window.matchMedia !== "function" || window.matchMedia(PHONE).matches,
    () => true,
  );
}

type SelectProps<V extends string> = SelectHTMLAttributes<HTMLSelectElement> & {
  options?: readonly Option<V>[];
  placeholder?: string;
};

export function Select<V extends string = string>(props: SelectProps<V>) {
  const phone = usePhone();
  const { options, placeholder, className, children, ...rest } = props;
  // A list of <option> children or a multiple select stay native: the list takes `options`.
  if (phone || !options || children || rest.multiple)
    return (
      <select {...rest} className={cx("tu-input", "tu-select", className)}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options?.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
        {children}
      </select>
    );
  return <ListSelect {...props} options={options} />;
}

const TYPEAHEAD_MS = 600;

function ListSelect<V extends string>({
  options,
  placeholder,
  className,
  value,
  defaultValue,
  onChange,
  disabled,
  name,
  id,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
}: SelectProps<V> & { options: readonly Option<V>[] }) {
  const all: Option<string>[] =
    placeholder !== undefined ? [{ value: "", label: placeholder }, ...options] : [...options];
  const [own, setOwn] = useState(String(defaultValue ?? all[0]?.value ?? ""));
  const current = value !== undefined ? String(value) : own;
  const selected = Math.max(
    0,
    all.findIndex((o) => o.value === current),
  );
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(selected);
  const typed = useRef({ text: "", at: 0 });
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const fieldLabel = useContext(FieldLabelContext);
  const base = useId();
  const listId = `${base}-list`;
  const optionId = (i: number) => `${base}-o${i}`;

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!list.current?.contains(t) && !button.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  useEffect(() => {
    if (open) list.current?.querySelector(`#${CSS.escape(optionId(active))}`)?.scrollIntoView?.({ block: "nearest" });
  }, [open, active]);

  const choose = (i: number) => {
    const next = all[i];
    setOpen(false);
    button.current?.focus();
    if (!next || next.value === current) return;
    setOwn(next.value);
    // The pages read `e.target.value`, as from a <select>.
    const target = { value: next.value, name: name ?? "" };
    onChange?.({ target, currentTarget: target } as unknown as ChangeEvent<HTMLSelectElement>);
  };
  const show = (i: number) => {
    setActive(i);
    setOpen(true);
  };
  /** Search by letters: the next option whose label starts with what was typed in the last instant. */
  const search = (key: string) => {
    const now = Date.now();
    const t = typed.current;
    t.text = now - t.at > TYPEAHEAD_MS ? key : t.text + key;
    t.at = now;
    const from = open ? active : selected;
    // The same letter again («m», «m») cycles through the options that start with it, as in the system's select.
    const same = [...t.text].every((c) => c === t.text[0]);
    const q = (same ? t.text[0]! : t.text).toLocaleLowerCase("it");
    const start = same ? from + 1 : from;
    for (let k = 0; k < all.length; k++) {
      const i = (start + k) % all.length;
      if (all[i]!.label.toLocaleLowerCase("it").startsWith(q)) return open ? setActive(i) : choose(i);
    }
  };
  const keys = (e: KeyboardEvent<HTMLButtonElement>) => {
    const last = all.length - 1;
    // Moving with the keys ends a search by letters.
    if (e.key.length !== 1) typed.current = { text: "", at: 0 };
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        if (e.altKey || !open) return show(selected);
        return setActive(Math.min(last, active + 1));
      case "ArrowUp":
        e.preventDefault();
        if (!open) return show(selected);
        if (e.altKey) return choose(active);
        return setActive(Math.max(0, active - 1));
      case "Home":
        e.preventDefault();
        return open ? setActive(0) : show(0);
      case "End":
        e.preventDefault();
        return open ? setActive(last) : show(last);
      case "Enter":
      case " ":
        if (e.key === " " && Date.now() - typed.current.at < TYPEAHEAD_MS) {
          e.preventDefault();
          return search(" ");
        }
        e.preventDefault();
        return open ? choose(active) : show(selected);
      case "Escape":
        if (!open) return;
        e.preventDefault();
        return setOpen(false);
      case "Tab":
        if (open) choose(active);
        return;
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          search(e.key);
        }
    }
  };

  return (
    <span className={cx("tu-listselect", className)}>
      <button
        ref={button}
        id={id}
        type="button"
        role="combobox"
        className="tu-input tu-select tu-listselect-button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? optionId(active) : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabel ? undefined : (ariaLabelledBy ?? fieldLabel)}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show(selected))}
        onKeyDown={keys}
      >
        <span className="tu-listselect-value">{all[selected]?.label ?? ""}</span>
        <ChevronDown className="tu-icon" aria-hidden="true" />
      </button>
      {name && <input type="hidden" name={name} value={current} />}
      <ul ref={list} id={listId} role="listbox" className="tu-listselect-list" hidden={!open} tabIndex={-1}>
        {all.map((o, i) => (
          <li
            key={o.value}
            id={optionId(i)}
            role="option"
            data-value={o.value}
            aria-selected={i === selected}
            className={cx("tu-listselect-option", i === active && "is-active")}
            // The focus stays on the button (aria-activedescendant).
            onMouseDown={(e) => e.preventDefault()}
            onMouseEnter={() => setActive(i)}
            onClick={(e) => {
              // Inside a Field's <label>: without this the label would pass the click on to the button and reopen.
              e.preventDefault();
              choose(i);
            }}
          >
            <span>{o.label}</span>
            {i === selected && <Check className="tu-icon" aria-hidden="true" />}
          </li>
        ))}
      </ul>
    </span>
  );
}
