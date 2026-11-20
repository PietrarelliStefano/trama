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
      {/* docs/BRAND.md §10 «Regia»: the pitch in perspective with the Faro on one player, decorative only. */}
      <div className="login-pitch" aria-hidden="true">
        <svg viewBox="0 0 105 68" preserveAspectRatio="none">
          <defs>
            <pattern id="login-stripes" width="10.5" height="68" patternUnits="userSpaceOnUse">
              <rect className="grass" width="10.5" height="68" />
              <rect className="grass-stripe" width="5.25" height="68" />
            </pattern>
            <radialGradient id="login-faro">
              <stop className="faro-core" offset="0" />
              <stop className="faro-edge" offset="1" />
            </radialGradient>
          </defs>
          <rect width="105" height="68" fill="url(#login-stripes)" />
          <g className="lines">
            <line x1="52.5" y1="0" x2="52.5" y2="68" />
            <circle cx="52.5" cy="34" r="9.15" />
          </g>
          <circle cx="52.5" cy="22" r="10" fill="url(#login-faro)" />
          <circle className="focus-ring" cx="52.5" cy="22" r="3" />
          <circle className="player" cx="52.5" cy="22" r="1.8" />
        </svg>
      </div>
      <div className="login-card stack">
        {/* docs/BRAND.md §6 and §10: TRAMA on an amber block cut on the right, FOOTBALL on a dark bar below. */}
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
