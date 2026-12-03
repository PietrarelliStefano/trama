/**
 * The suite's select (plan E8, decision of 27/11): above the phone breakpoint a list drawn by the suite (same
 * fields, same focus, the theme's colours), on a phone the system's own picker, which is handier there. One
 * component for both: the native `<select>` is always in the page and stays the source of truth (forms, `onChange`,
 * the value read by tests); the list writes to it and fires its `change` event, so callers keep `e.target.value`.
 * CSS shows one of the two (`ui.css`, breakpoint `phone` of the tokens).
 *
 * Keyboard of the list (WAI-ARIA select-only combobox): ↓ ↑ Enter Space Alt+↓ open; ↓ ↑ Home End PgUp PgDn move;
 * Enter Space choose; Esc closes; Tab chooses and moves on; a letter jumps to the next option that starts with it
 * (typed quickly, more letters).
 */
import { ChevronDown } from "lucide-react";
import {
  Children,
  Fragment,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";
import type { Option } from "./base";

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ") || undefined;

interface Item {
  value: string;
  label: string;
  disabled: boolean;
  group?: string | undefined;
}

const textOf = (node: ReactNode): string => {
  let out = "";
  Children.forEach(node, (c) => {
    if (typeof c === "string" || typeof c === "number") out += String(c);
    else if (isValidElement<{ children?: ReactNode }>(c)) out += textOf(c.props.children);
  });
  return out;
};

/** The options as the native select sees them: `<option>`, inside `<optgroup>` or fragments. */
function itemsOf(children: ReactNode, group?: string): Item[] {
  const out: Item[] = [];
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return;
    const el = c as ReactElement<{ children?: ReactNode; value?: unknown; disabled?: boolean; label?: string }>;
    if (el.type === "option") {
      const label = textOf(el.props.children);
      out.push({
        value: el.props.value === undefined ? label : String(el.props.value),
        label,
        disabled: !!el.props.disabled,
        group,
      });
    } else if (el.type === "optgroup") out.push(...itemsOf(el.props.children, el.props.label));
    else out.push(...itemsOf(el.props.children, group));
  });
  return out;
}

const hasPopover = () => typeof HTMLElement !== "undefined" && "popover" in HTMLElement.prototype;

export function Select<V extends string = string>({
  options,
  placeholder,
  className,
  children,
  value,
  defaultValue,
  disabled,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { options?: readonly Option<V>[]; placeholder?: string }) {
  const nativeChildren = (
    <>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options?.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
      {children}
    </>
  );
  const items = itemsOf(nativeChildren);
  const controlled = value !== undefined;
  const [own, setOwn] = useState<string>(() =>
    defaultValue !== undefined ? String(defaultValue) : (items.find((i) => !i.disabled)?.value ?? ""),
  );
  const current = controlled ? String(value) : own;
  const chosen = items.find((i) => i.value === current) ?? (controlled ? undefined : items[0]);

  const nativeRef = useRef<HTMLSelectElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const typed = useRef({ text: "", at: 0 });
  const id = useId();
  const listId = `${id}-list`;
  const optionId = (i: number) => `${id}-o${i}`;
  // A <label> names only the first control inside it (here the button, hidden on a phone): both controls and the
  // list point at it instead, so each has the field's name whichever is shown.
  const [fieldLabel, setFieldLabel] = useState<string | undefined>(undefined);
  useLayoutEffect(() => {
    const sel = nativeRef.current;
    if (!sel || rest["aria-label"] || rest["aria-labelledby"]) return;
    const lab = sel.labels?.[0] ?? sel.closest("label");
    if (!lab) return;
    if (!lab.id) lab.id = `${id}-label`;
    setFieldLabel(lab.id);
  }, [id, rest["aria-label"], rest["aria-labelledby"]]);

  /** Writes the value into the native select and fires its change event, as a choice in the system picker does. */
  const commit = useCallback(
    (v: string) => {
      const sel = nativeRef.current;
      if (!sel) return;
      if (!controlled) setOwn(v);
      if (sel.value === v) return;
      sel.value = v;
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    },
    [controlled],
  );

  const enabled = (i: number) => !!items[i] && !items[i].disabled;
  const step = (from: number, dir: 1 | -1, by = 1) => {
    let i = from;
    let left = by;
    let last = from;
    while (left > 0) {
      i += dir;
      if (i < 0 || i >= items.length) break;
      if (enabled(i)) {
        last = i;
        left--;
      }
    }
    return last;
  };
  const first = () => step(-1, 1);
  const lastIndex = () => step(items.length, -1);

  const show = (at?: number) => {
    if (disabled) return;
    const i = items.findIndex((x) => x.value === current);
    setActive(at ?? (i >= 0 ? i : first()));
    setOpen(true);
  };
  const close = (focus = true) => {
    setOpen(false);
    if (focus) buttonRef.current?.focus();
  };
  const choose = (i: number) => {
    if (!enabled(i)) return;
    commit(items[i]!.value);
    close();
  };

  /** Next enabled option whose label starts with the letters typed in the last half second. */
  const jump = (key: string, from: number) => {
    const now = Date.now();
    const t = typed.current;
    t.text = now - t.at < 500 ? t.text + key.toLowerCase() : key.toLowerCase();
    t.at = now;
    const n = items.length;
    const start = t.text.length > 1 ? from : from + 1;
    for (let k = 0; k < n; k++) {
      const i = (start + k + n) % n;
      if (enabled(i) && items[i]!.label.toLowerCase().startsWith(t.text)) return i;
    }
    return -1;
  };

  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const k = e.key;
    if (!open) {
      if (k === "ArrowDown" || k === "ArrowUp" || k === "Enter" || k === " ") {
        e.preventDefault();
        show();
      } else if (k === "Home" || k === "End") {
        e.preventDefault();
        show(k === "Home" ? first() : lastIndex());
      } else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        // Closed, like the native control: the letter changes the value.
        const i = jump(
          k,
          items.findIndex((x) => x.value === current),
        );
        if (i >= 0) commit(items[i]!.value);
      }
      return;
    }
    if (k === "Escape" || (k === "ArrowUp" && e.altKey)) {
      // Only the list closes, not the dialog or drawer around it.
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (k === "ArrowDown") {
      e.preventDefault();
      setActive((a) => step(a, 1));
    } else if (k === "ArrowUp") {
      e.preventDefault();
      setActive((a) => step(a, -1));
    } else if (k === "Home") {
      e.preventDefault();
      setActive(first());
    } else if (k === "End") {
      e.preventDefault();
      setActive(lastIndex());
    } else if (k === "PageDown") {
      e.preventDefault();
      setActive((a) => step(a, 1, 10));
    } else if (k === "PageUp") {
      e.preventDefault();
      setActive((a) => step(a, -1, 10));
    } else if (k === "Enter" || k === " ") {
      e.preventDefault();
      choose(active);
    } else if (k === "Tab") {
      if (enabled(active)) commit(items[active]!.value);
      close(false);
    } else if (k.length === 1 && !e.ctrlKey && !e.metaKey) {
      const i = jump(k, active);
      if (i >= 0) setActive(i);
    }
  };

  /** Places the list under the button, or above it when there is more room there. */
  const place = useCallback(() => {
    const list = listRef.current;
    const btn = buttonRef.current;
    if (!list || !btn) return;
    const r = btn.getBoundingClientRect();
    const below = window.innerHeight - r.bottom;
    const room = Math.max(below, r.top) - 12;
    list.style.minWidth = `${r.width}px`;
    list.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - list.offsetWidth - 8))}px`;
    list.style.maxHeight = `${Math.min(320, room)}px`;
    if (below >= Math.min(list.scrollHeight, 320) + 12 || below >= r.top) {
      list.style.top = `${r.bottom + 4}px`;
      list.style.bottom = "";
    } else {
      list.style.top = "";
      list.style.bottom = `${window.innerHeight - r.top + 4}px`;
    }
  }, []);

  // In the top layer when the browser has it (above dialogs, never cut by a container).
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    if (!open) {
      if (hasPopover() && list.matches(":popover-open")) list.hidePopover();
      return;
    }
    if (hasPopover() && !list.matches(":popover-open")) list.showPopover();
    place();
  }, [open, place]);

  // Keep the active option in view, scrolling only the list (scrollIntoView would scroll the page too).
  useEffect(() => {
    const list = listRef.current;
    const el = open && active >= 0 ? document.getElementById(optionId(active)) : null;
    if (!list || !el) return;
    if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop;
    else if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight;
  }, [open, active]);

  // Closes on a click elsewhere; follows the button when the page scrolls or resizes.
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!listRef.current?.contains(t) && !buttonRef.current?.contains(t)) close(false);
    };
    const follow = (e: Event) => {
      if (listRef.current?.contains(e.target as Node)) return;
      place();
    };
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", follow);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", follow);
    };
  }, [open]);

  const label = rest["aria-label"];
  const labelledBy = rest["aria-labelledby"] ?? fieldLabel;
  return (
    <span className={cx("tu-select-wrap", className)}>
      <button
        ref={buttonRef}
        type="button"
        role="combobox"
        className="tu-input tu-select tu-select-button"
        aria-label={label}
        aria-labelledby={labelledBy}
        aria-describedby={rest["aria-describedby"]}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
        aria-invalid={rest["aria-invalid"]}
        aria-required={rest.required || undefined}
        title={rest.title}
        disabled={disabled}
        data-value={current}
        onClick={() => (open ? close() : show())}
        onKeyDown={onKey}
        onBlur={(e) => {
          if (open && !listRef.current?.contains(e.relatedTarget as Node)) close(false);
        }}
      >
        <span className="tu-select-value">{chosen?.label ?? ""}</span>
        <ChevronDown className="tu-icon" aria-hidden="true" />
      </button>
      <div
        ref={listRef}
        id={listId}
        role="listbox"
        className="tu-select-list"
        aria-label={label}
        aria-labelledby={labelledBy}
        tabIndex={-1}
        {...(hasPopover() ? ({ popover: "manual" } as Record<string, string>) : {})}
        hidden={!open && !hasPopover() ? true : undefined}
        data-open={open || undefined}
        // The list sits inside the field's <label>: a click in it must not reach the label, which would click the
        // button again and reopen the list.
        onClick={(e) => e.preventDefault()}
      >
        {items.map((o, i) => (
          <Fragment key={`${o.value}-${i}`}>
            {o.group && o.group !== items[i - 1]?.group && (
              <div role="presentation" className="tu-select-group">
                {o.group}
              </div>
            )}
            <div
              id={optionId(i)}
              role="option"
              className={cx("tu-select-option", i === active && "is-active")}
              aria-selected={o.value === current}
              aria-disabled={o.disabled || undefined}
              data-value={o.value}
              onPointerDown={(e) => e.preventDefault()}
              onPointerMove={() => enabled(i) && i !== active && setActive(i)}
              onClick={() => choose(i)}
            >
              {o.label || "\u00a0"}
            </div>
          </Fragment>
        ))}
      </div>
      <select
        {...rest}
        ref={nativeRef}
        aria-labelledby={labelledBy}
        value={controlled ? value : undefined}
        defaultValue={controlled ? undefined : defaultValue}
        disabled={disabled}
        className="tu-input tu-select tu-select-native"
        onChange={(e) => {
          if (!controlled) setOwn(e.target.value);
          rest.onChange?.(e);
        }}
      >
        {nativeChildren}
      </select>
    </span>
  );
}
