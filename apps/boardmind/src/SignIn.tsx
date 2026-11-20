import { useEffect, useRef, useState } from "react";
import { it } from "./it";
import { useSession } from "./session";

/** «Accedi»: with a Google account only (decision of 20/11/2026). */
export function SignInDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const session = useSession();
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) {
      setError("");
      setBusy(false);
      d.showModal();
    }
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    if (session.user && open) onClose();
  }, [session.user, open, onClose]);

  const google = async () => {
    setBusy(true);
    setError("");
    try {
      // The page leaves for Google and comes back signed in.
      await session.signInWithGoogle();
    } catch (err) {
      setError(it.signInError((err as Error).message));
      setBusy(false);
    }
  };

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="signin-title">
      <div className="stack">
        <h2 id="signin-title">{it.signIn}</h2>
        <p className="muted">{it.signInIntro}</p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="row end">
          <button type="button" onClick={onClose}>
            {it.cancel}
          </button>
          <button type="button" className="primary" onClick={google} disabled={busy}>
            {it.signInGoogle}
          </button>
        </div>
      </div>
    </dialog>
  );
}
