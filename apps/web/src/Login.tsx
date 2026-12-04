/**
 * The only page shown before signing in (decision of 20/11/2026): the suite's mark, its payoff, «Continua con Google» and,
 * since the public beta, the link by email. Nothing of the app is visible until the account is known.
 */
import googleG from "@trama/tokens/icons/google-g.svg";
import { Button, Notice } from "@trama/ui";
import { motion, MotionConfig } from "motion/react";
import { lazy, Suspense, useState } from "react";
import { it } from "./it";
import { chromeIntent, inAppBrowser } from "./login/inAppBrowser";
import { EmailSignIn } from "./login/EmailSignIn";
import { SITE_URL } from "./modules/board/library";
import { useSession } from "./session";

/** The pitch and its action load after the page: the button is there before the board engine. */
const LoginPitch = lazy(() => import("./login/LoginPitch"));

export function Login() {
  const session = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Instagram's link in bio opens here, inside the app: Google refuses to sign in there (disallowed_useragent), so the link by
  // email comes first and Google moves under «Altri modi per entrare» (docs/PIANO_BETA_PUBBLICA.md, block 2).
  const [inApp] = useState(() => inAppBrowser(navigator.userAgent));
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

  // The standard Google button, as on every site with Google sign-in (Stefano, 24/11): white, grey border, the G in its
  // colours and «Continua con Google» (Google's branding guidelines; docs/BRAND.md §6).
  const googleButton = (
    <button type="button" className="google-button" onClick={google} disabled={busy}>
      <img className="google-g" src={googleG} alt="" width={24} height={24} />
      <span>{inApp ? it.inApp.tryAnyway : it.signInGoogle}</span>
    </button>
  );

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
          {/* The beta is on invitation (docs/BETA_INVITO.md): who has none asks on the site, without an account. */}
          <p className="muted">
            {it.loginInvite}{" "}
            <a href={`${SITE_URL || "https://tramafootball.com"}/invito`} target="_blank" rel="noreferrer">
              {it.loginInviteLink}
            </a>
          </p>
          {reason && <Notice tone="error">{it.signInError(reason)}</Notice>}
          {inApp ? (
            <div className="stack">
              <p className="muted">{it.email.inAppHint(inApp.app)}</p>
              <EmailSignIn primary />
              <details>
                <summary>{it.email.otherWays}</summary>
                <div className="stack" role="region" aria-label={it.inApp.title(inApp.app)}>
                  <Notice tone="warn">
                    <strong>{it.inApp.title(inApp.app)}.</strong> {it.inApp.text}{" "}
                    {inApp.os === "ios" ? it.inApp.ios(inApp.app) : it.inApp.android}
                  </Notice>
                  {intent && (
                    <a className="button" href={intent}>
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
                  {googleButton}
                </div>
              </details>
            </div>
          ) : (
            <div className="stack">
              {googleButton}
              <p className="muted">{it.email.or}</p>
              <EmailSignIn primary={false} />
            </div>
          )}
        </motion.div>
      </main>
    </MotionConfig>
  );
}
