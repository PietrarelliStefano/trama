/**
 * The only page shown before signing in (decision of 20/11/2026): the suite's mark, its payoff and
 * «Continua con Google». Nothing of the app is visible until the account is known.
 */

const PRODUCTS = [
  { key: "train", icon: trainIcon },
  { key: "squad", icon: squadIcon },
  { key: "board", icon: boardIcon },
] as const;

/** One pass of the pitch, then it stays still: lines drawn, the Faro on a player, a dashed run to a teammate. */
const ease = [0.22, 1, 0.36, 1] as const;
const draw = (delay: number, duration = 0.9) => ({
  initial: { pathLength: 0, opacity: 0 },
  animate: { pathLength: 1, opacity: 1 },
  transition: { delay, duration, ease },
});
const appear = (delay: number) => ({
  initial: { opacity: 0, scale: 0.6 },
  animate: { opacity: 1, scale: 1 },
  transition: { delay, duration: 0.45, ease },
  style: { transformBox: "fill-box" as const, originX: 0.5, originY: 0.5 },
});
import boardIcon from "@trama/tokens/icons/board-icon-mono.svg?raw";
import squadIcon from "@trama/tokens/icons/squad-icon-mono.svg?raw";
import trainIcon from "@trama/tokens/icons/train-icon-mono.svg?raw";
import { motion, MotionConfig } from "motion/react";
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
    <MotionConfig reducedMotion="user">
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
              <motion.line x1="52.5" y1="0" x2="52.5" y2="68" {...draw(0.1)} />
              <motion.circle cx="52.5" cy="34" r="9.15" {...draw(0.25)} />
            </g>
            <motion.circle cx="52.5" cy="22" r="10" fill="url(#login-faro)" {...appear(0.8)} />
            <clipPath id="login-run-reveal">
              <motion.rect
                x="53"
                y="20"
                height="16"
                initial={{ width: 0 }}
                animate={{ width: 18 }}
                transition={{ delay: 1.2, duration: 0.7, ease }}
              />
            </clipPath>
            <path className="run" d="M54.5 23.5 Q 62 32 68.5 30.5" clipPath="url(#login-run-reveal)" />
            <motion.circle className="focus-ring" cx="52.5" cy="22" r="3" {...appear(0.95)} />
            <motion.circle className="player" cx="52.5" cy="22" r="1.8" {...appear(0.6)} />
            <motion.circle className="player" cx="70" cy="30" r="1.8" {...appear(0.7)} />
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
        <ul className="login-apps" aria-label={it.loginProducts}>
          {PRODUCTS.map((x) => (
            <li key={x.key} data-product={x.key}>
              <span className="login-app-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: x.icon }} />
              {it.suite} {it.nav.products[x.key]}
            </li>
          ))}
        </ul>
      </main>
    </MotionConfig>
  );
}
