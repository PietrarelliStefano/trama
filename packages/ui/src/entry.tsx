/**
 * The pages before the suite (sign-in, the beta's terms): the suite's mark sets the width of a narrow card in the
 * middle of the room above the pitch; the pitch, drawn by the board engine, sits under a veil that darkens it under
 * the texts (docs/BRAND.md §10). The stage's pieces forward their ref, so the app animates them with `motion`.
 */
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { cx } from "./base";

export function EntryPage({ children }: { children: ReactNode }) {
  return <main className="tu-entry">{children}</main>;
}

/** As wide as the mark: mark, texts and button end on the same line. */
export const EntryCard = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function EntryCard(
  { className, ...rest },
  ref,
) {
  return <div ref={ref} {...rest} className={cx("tu-entry-card", className)} />;
});

/** TRAMA on an amber block cut on the right, FOOTBALL on a dark bar below (docs/BRAND.md §6). */
export function Wordmark({
  name,
  sub,
  as: Tag = "h1",
  label,
}: {
  name: ReactNode;
  sub: ReactNode;
  /** `p` where the page's heading is something else (the terms): then the mark is not read aloud. */
  as?: "h1" | "p";
  label?: string | undefined;
}) {
  return (
    <Tag className="tu-wordmark" aria-label={Tag === "h1" ? label : undefined} aria-hidden={Tag === "p" || undefined}>
      <span className="tu-wordmark-name">{name}</span>
      <span className="tu-wordmark-sub">{sub}</span>
    </Tag>
  );
}

/** The line under the mark: the suite's promise, or the page's title. */
export function Payoff({
  as: Tag = "p",
  id,
  children,
}: {
  as?: "h1" | "p";
  id?: string | undefined;
  children: ReactNode;
}) {
  return (
    <Tag className="tu-payoff" id={id}>
      {children}
    </Tag>
  );
}

/** A quieter paragraph of the card. */
export function EntryText({ children }: { children: ReactNode }) {
  return <p className="tu-entry-text">{children}</p>;
}

/** The standard Google button (Google's branding guidelines, light version): white, grey border, the G in colour. */
export function GoogleButton({
  icon,
  onClick,
  disabled,
  children,
}: {
  /** The G, from `@trama/tokens/icons/google-g.svg`. */
  icon: string;
  onClick: () => void;
  disabled?: boolean | undefined;
  children: ReactNode;
}) {
  return (
    <button type="button" className="tu-google-button" onClick={onClick} disabled={disabled}>
      <img className="tu-google-g" src={icon} alt="" width={24} height={24} />
      <span>{children}</span>
    </button>
  );
}

/** Behind the card: the pitch and its veil, out of the reading order. */
export function EntryStage({ children }: { children: ReactNode }) {
  return (
    <div className="tu-entry-stage" aria-hidden="true">
      {children}
    </div>
  );
}

/** The pitch's frame, anchored to the bottom; the camera is its transform. */
export const EntryPitch = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function EntryPitch(
  { className, ...rest },
  ref,
) {
  return <div ref={ref} {...rest} className={cx("tu-entry-pitch", className)} />;
});

/** Darkens the pitch under the texts (gradients only to darken the pitch). */
export const EntryVeil = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function EntryVeil(
  { className, ...rest },
  ref,
) {
  return <div ref={ref} {...rest} className={cx("tu-entry-veil", className)} />;
});
