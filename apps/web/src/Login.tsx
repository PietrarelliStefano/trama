/**
 * The only page shown before signing in (decision of 20/11/2026): the suite's mark, its payoff and
 * «Continua con Google». Nothing of the app is visible until the account is known.
 */
import boardIcon from "@trama/tokens/icons/board-icon-mono.svg?raw";
import squadIcon from "@trama/tokens/icons/squad-icon-mono.svg?raw";
import trainIcon from "@trama/tokens/icons/train-icon-mono.svg?raw";
import { motion, MotionConfig } from "motion/react";
import { lazy, Suspense, useState } from "react";
import { it } from "./it";
import { useSession } from "./session";

const PRODUCTS = [
  { key: "train", icon: trainIcon },
  { key: "squad", icon: squadIcon },
  { key: "board", icon: boardIcon },
] as const;

/** The pitch and its action load after the page: the button is there before the board engine. */
const LoginPitch = lazy(() => import("./login/LoginPitch"));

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
        {/* docs/BRAND.md §10-11: the camera tilts onto the pitch, then the board engine plays one action. */}
        <Suspense fallback={null}>
          <LoginPitch />
        </Suspense>
        <motion.div
          className="login-card stack"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4, duration: 0.5 }}
        >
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
        </motion.div>
        <motion.ul
          className="login-apps"
          aria-label={it.loginProducts}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6, duration: 0.5 }}
        >
          {PRODUCTS.map((x) => (
            <li key={x.key} data-product={x.key}>
              <span className="login-app-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: x.icon }} />
              {it.suite} {it.nav.products[x.key]}
            </li>
          ))}
        </motion.ul>
      </main>
    </MotionConfig>
  );
}
