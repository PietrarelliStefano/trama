import { useEffect, useRef, useState } from "react";
import { it } from "./it";
import { useSession } from "./session";

/** «Accedi»: email → link or 6-digit code in the email. No passwords. */
export function SignInDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const session = useSession();
  const ref = useRef<HTMLDialogElement>(null);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) {
      setError("");
      d.showModal();
    }
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    if (session.user && open) onClose();
  }, [session.user, open, onClose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (!sent) {
        await session.sendCode(email);
        setSent(true);
      } else {
        await session.verifyCode(email, code);
      }
    } catch (err) {
      setError(it.signInError((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="signin-title">
      <form onSubmit={submit} className="stack">
        <h2 id="signin-title">{it.signIn}</h2>
        <p className="muted">{sent ? it.codeSent(email) : it.signInIntro}</p>
        <label className="field">
          <span>{it.email}</span>
          <input
            id="signin-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            disabled={sent}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        {sent && (
          <label className="field">
            <span>{it.code}</span>
            <input
              id="signin-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="row end">
          {sent && (
            <button type="button" onClick={() => setSent(false)}>
              {it.changeEmail}
            </button>
          )}
          <button type="button" onClick={onClose}>
            {it.cancel}
          </button>
          <button type="submit" className="primary" disabled={busy}>
            {sent ? it.confirmCode : it.sendCode}
          </button>
        </div>
      </form>
    </dialog>
  );
}
