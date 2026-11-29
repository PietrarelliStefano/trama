/**
 * Base components (plan 2.0, T3): buttons, fields, switches and segmented controls. Classes start with `tu-`
 * and the look lives in `ui.css`, which reads only the `--trama-*` variables of @trama/tokens.
 */
import type { LucideIcon } from "lucide-react";
import { MessagesSquare, Minus, Plus } from "lucide-react";
import {
  useId,
  type AnchorHTMLAttributes,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { it } from "./it";

/** Class names joined, or undefined when there are none (no empty `class=""`). */
const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ") || undefined;

export type ButtonVariant = "primary" | "secondary" | "quiet" | "danger";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** primary: the one amber action of the screen, cut on the right; secondary: bordered; quiet: text only. */
  variant?: ButtonVariant;
  size?: "md" | "sm";
  icon?: LucideIcon;
};

/**
 * An action done by the assistant (plan E2): neutral border and the assistant's icon, never amber nor blue (blue is
 * only the focus ring).
 */
export function AiButton({ className, ...rest }: Omit<ButtonProps, "icon" | "variant">) {
  return <Button {...rest} icon={MessagesSquare} className={cx("tu-btn--ai", className)} />;
}

export function Button({ variant = "secondary", size = "md", icon: Icon, className, children, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      className={cx("tu-btn", `tu-btn--${variant}`, size === "sm" && "tu-btn--sm", className)}
    >
      {Icon && <Icon className="tu-icon" aria-hidden="true" />}
      {children}
    </button>
  );
}

/** A link drawn as a button (a page to open, not an action). */
export function ButtonLink({
  variant = "secondary",
  size = "md",
  className,
  children,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: ButtonVariant; size?: "md" | "sm" }) {
  return (
    <a {...rest} className={cx("tu-btn", `tu-btn--${variant}`, size === "sm" && "tu-btn--sm", className)}>
      {children}
    </a>
  );
}

/** A link inside text or a table: the name of a player, a board. */
export function TextLink({ className, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a {...rest} className={cx("tu-link", className)} />;
}

/** A button with only an icon: the label is its accessible name and tooltip. */
export function IconButton({
  icon: Icon,
  label,
  variant = "quiet",
  className,
  ...rest
}: Omit<ButtonProps, "icon" | "children"> & { icon: LucideIcon; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={cx("tu-btn", "tu-icon-btn", `tu-btn--${variant}`, className)}
    >
      <Icon className="tu-icon" aria-hidden="true" />
    </button>
  );
}

/** A labelled control: the label wraps the control, so clicking it focuses the field. */
export function Field({
  label,
  hint,
  error,
  grow,
  wide,
  children,
  className,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  grow?: boolean;
  /** In a FormGrid, the whole row. */
  wide?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("tu-field", grow && "tu-field--grow", wide && "tu-field--wide", className)}>
      {/* The label wraps the control; hint and error stay outside, so they are not part of its name. */}
      <label className="tu-field-main">
        <span className="tu-label">{label}</span>
        {children}
      </label>
      {hint && !error && <small className="tu-hint">{hint}</small>}
      {error && (
        <small className="tu-error" role="alert">
          {error}
        </small>
      )}
    </div>
  );
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={cx("tu-input", className)} />;
}

export function TextArea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={cx("tu-input", "tu-textarea", className)} />;
}

export interface Option<V extends string = string> {
  value: V;
  label: string;
}

/** The system's select (good on phones), drawn like the other fields. */
export function Select<V extends string = string>({
  options,
  placeholder,
  className,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { options?: readonly Option<V>[]; placeholder?: string }) {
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
}

/** A number with − and + (minutes, goals, RPE): typing works too; empty is null. */
export function NumberStepper({
  value,
  onChange,
  label,
  min = 0,
  max = 999,
  step = 1,
  disabled,
  id,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  label: string;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  id?: string;
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  return (
    <span className="tu-stepper">
      <button
        type="button"
        className="tu-stepper-btn"
        aria-label={it.decrease(label)}
        disabled={disabled || (value ?? min) <= min}
        onClick={() => onChange(clamp((value ?? min) - step))}
      >
        <Minus className="tu-icon" aria-hidden="true" />
      </button>
      <input
        id={id}
        className="tu-stepper-input"
        inputMode="numeric"
        aria-label={label}
        disabled={disabled}
        value={value ?? ""}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, "");
          onChange(digits === "" ? null : clamp(Number(digits)));
        }}
      />
      <button
        type="button"
        className="tu-stepper-btn"
        aria-label={it.increase(label)}
        disabled={disabled || (value ?? min - step) >= max}
        onClick={() => onChange(clamp(value === null ? min : value + step))}
      >
        <Plus className="tu-icon" aria-hidden="true" />
      </button>
    </span>
  );
}

/** On/off that takes effect at once (not inside a form that needs «Salva»). */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      className="tu-switch"
      onClick={() => onChange(!checked)}
    >
      <span className="tu-switch-track" aria-hidden="true">
        <span className="tu-switch-thumb" />
      </span>
      <span>{label}</span>
    </button>
  );
}

/** Two to five mutually exclusive choices side by side; the chosen one in chalk (BRAND §11). */
export function Segmented<V extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly Option<V>[];
  value: V;
  onChange: (value: V) => void;
  label: string;
}) {
  const name = useId();
  return (
    <div className="tu-segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <label key={o.value} className={cx("tu-segment", o.value === value && "is-on")}>
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            onChange={() => onChange(o.value)}
          />
          <span>{o.label}</span>
        </label>
      ))}
    </div>
  );
}

export { cx };
