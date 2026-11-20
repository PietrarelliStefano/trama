/**
 * The only page shown before signing in (decision of 20/11/2026): the suite's mark, its payoff and
 * «Continua con Google». Nothing of the app is visible until the account is known.
 */
import icon from "@mind/tokens/icons/boardmind-icon.svg";
import { useState } from "react";
import { it } from "./it";
import { useSession } from "./session";

export function Login() {
  const session = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const google = async () => {
    setBusy(true);
    setError("");
    try {
      // The page leaves for Google and comes back signed in.
      await session.signInWithGoogle();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const reason = error || session.authError;
  return (
    <main className="login">
      <div className="login-card stack">
        {/* docs/BRAND.md §6: TRAMA with an amber thread, FOOTBALL smaller and spaced below. */}
        <h1 className="wordmark" aria-label={`${it.suite} ${it.suiteMark}`}>
          <span className="wordmark-name">{it.suite}</span>
          <span className="wordmark-sub">{it.suiteMark}</span>
        </h1>
        <p className="payoff">{it.payoff}</p>
        <p className="muted">{it.loginIntro}</p>
        {reason && (
          <p className="error" role="alert">
            {it.signInError(reason)}
          </p>
        )}
        <button type="button" className="primary big" onClick={google} disabled={busy}>
          {it.signInGoogle}
        </button>
      </div>
      <p className="login-app">
        <img src={icon} alt="" width={24} height={24} />
        {it.app}
      </p>
    </main>
  );
}
