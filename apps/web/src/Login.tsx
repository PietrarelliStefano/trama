/**
 * The only page shown before signing in (decision of 20/11/2026): the suite's mark, its payoff,
 * «Continua con Google» and the code by email. Nothing of the app is visible until the account is known.
 */
import googleG from "@trama/tokens/icons/google-g.svg";
import { Button, Notice } from "@trama/ui";
import { motion, MotionConfig } from "motion/react";
import { lazy, Suspense, useState } from "react";
import { it } from "./it";
import { EmailLogin } from "./login/EmailLogin";
import { EMAIL_LOGIN } from "./login/emailCode";
import { chromeIntent, inAppBrowser } from "./login/inAppBrowser";
import { useSession } from "./session";

/** The pitch and its action load after the page: the button is there before the board engine. */
const LoginPitch = lazy(() => import("./login/LoginPitch"));

export function Login() {
  const session = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Instagram's link in bio opens here, inside the app: Google refuses to sign in there (disallowed_useragent).
  const [inApp] = useState(() => inAppBrowser(navigator.userAgent));
  const [anyway, setAnyway] = useState(false);
  const [copied, setCopied] = useState(false);
  const intent = inApp?.os === "android" ? chromeIntent(location.href) : null;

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
          {reason && <Notice tone="error">{it.signInError(reason)}</Notice>}
          {inApp && !anyway && (
            <div className="stack" role="region" aria-label={it.inApp.title(inApp.app)}>
              <Notice tone="warn">
                <strong>{it.inApp.title(inApp.app)}.</strong> {EMAIL_LOGIN ? it.inApp.textEmail : it.inApp.text}{" "}
                {inApp.os === "ios" ? it.inApp.ios(inApp.app) : it.inApp.android}
              </Notice>
              {/* Inside Instagram the email code is the way in that works without leaving the app. */}
              {EMAIL_LOGIN && <EmailLogin open />}
              {intent && (
                <a className="button primary" href={intent}>
                  {it.inApp.openChrome}
                </a>
              )}
              <Button
                onClick={() =>
                  void navigator.clipboard?.writeText(location.href).then(
                    () => setCopied(true),
                    () => setCopied(false),
                  )
                }
              >
                {copied ? it.inApp.copied : it.inApp.copy}
              </Button>
              <Button variant="quiet" onClick={() => setAnyway(true)}>
                {it.inApp.tryAnyway}
              </Button>
            </div>
          )}
          {/* The standard Google button, as on every site with Google sign-in (Stefano, 24/11): white, grey border,
              the G in its colours and «Continua con Google» (Google's branding guidelines; docs/BRAND.md §6). */}
          {(!inApp || anyway) && (
            <button type="button" className="google-button" onClick={google} disabled={busy}>
              <img className="google-g" src={googleG} alt="" width={24} height={24} />
              <span>{it.signInGoogle}</span>
            </button>
          )}
          {EMAIL_LOGIN && (!inApp || anyway) && <EmailLogin />}
        </motion.div>
      </main>
    </MotionConfig>
  );
}
