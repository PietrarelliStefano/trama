/** Creates a read-only link (Train F5) and shows it with copy and revoke. */
import { Select } from "@trama/ui";
import { useState } from "react";
import { it } from "../../it";
import { core } from "../../store";

const t = it.modules.train.share;

export const sharedUrl = (slug: string) => `${location.origin}${location.pathname}#/condivisa/${slug}`;

export function ShareButton({
  kind,
  targetId,
  options,
  label,
}: {
  kind: "session" | "week";
  targetId: string;
  /** For a session: the groups ({ value: group id or "", label }). For a week: one fixed ref. */
  options: { value: string; label: string }[];
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [ref, setRef] = useState(options[0]?.value ?? "");
  const [slug, setSlug] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  if (!open) return <button onClick={() => setOpen(true)}>{label}</button>;
  return (
    <div className="share-box stack tight">
      {!slug ? (
        <div className="row">
          {options.length > 1 && (
            <label className="field small">
              <span>{t.forWhom}</span>
              <Select value={ref} onChange={(e) => setRef(e.target.value)}>
                {options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </label>
          )}
          <button
            className="primary"
            onClick={async () => {
              setError("");
              try {
                setSlug(await core.createShare(kind, targetId, ref || null));
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            {t.create}
          </button>
          <button className="ghost" onClick={() => setOpen(false)}>
            {it.cancel}
          </button>
        </div>
      ) : (
        <>
          <label className="field">
            <span>{t.link}</span>
            <input readOnly value={sharedUrl(slug)} onFocus={(e) => e.target.select()} />
          </label>
          <div className="row">
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(sharedUrl(slug));
                  setCopied(true);
                } catch {
                  setCopied(false);
                }
              }}
            >
              {copied ? t.copied : t.copy}
            </button>
            <a className="button ghost" href={sharedUrl(slug)} target="_blank" rel="noreferrer">
              {t.openLink}
            </a>
            <button
              className="ghost danger"
              onClick={async () => {
                await core.revokeShare(slug);
                setSlug(null);
                setOpen(false);
              }}
            >
              {t.revoke}
            </button>
          </div>
          <p className="muted small">{t.expires}</p>
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
