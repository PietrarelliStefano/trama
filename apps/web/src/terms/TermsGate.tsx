/**
 * Before the suite opens (docs/PIANO_BETA_PUBBLICA.md, block 1): the beta's terms and the privacy notice, accepted once per
 * version. Without acceptance the app does not open. Without accounts (development, in-memory tests) there is nothing to accept.
 */
import { Button, Notice } from "@trama/ui";
import { useEffect, useState, type ReactNode } from "react";
import { it } from "../it";
import { SITE_URL } from "../modules/board/library";
import { useSession } from "../session";
import { supabase } from "../store";
import { accepted, acceptTerms, myTerms, termsLinks } from "./terms";

type State = "loading" | "ask" | "ok" | "error";

export function TermsGate({ children }: { children: ReactNode }) {
  const { user, signOut } = useSession();
  const [state, setState] = useState<State>(supabase && user ? "loading" : "ok");
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!supabase || !user) return;
    let alive = true;
    myTerms(supabase).then(
      (mine) => alive && setState(accepted(mine) ? "ok" : "ask"),
      () => alive && setState("error"),
    );
    return () => {
      alive = false;
    };
  }, [user, attempt]);

  if (state === "ok") return <>{children}</>;
  if (state === "loading") return <p className="muted pad">{it.modules.loading}</p>;

  const links = termsLinks(SITE_URL);
  const accept = async () => {
    setBusy(true);
    setError("");
    try {
      await acceptTerms(supabase!);
      setState("ok");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <main className="login">
      <div className="login-card stack" role="dialog" aria-labelledby="terms-title" aria-modal="true">
        {/* The suite's mark sets the width of the card, as on the sign-in page. */}
        <p className="wordmark" aria-hidden="true">
          <span className="wordmark-name">{it.suite}</span>
          <span className="wordmark-sub">{it.suiteMark}</span>
        </p>
        <h1 className="payoff" id="terms-title">
          {it.terms.title}
        </h1>
        <div className="stack">
          {state === "error" ? (
            <>
              <Notice tone="error">{it.terms.loadError}</Notice>
              <Button onClick={() => (setState("loading"), setAttempt((n) => n + 1))}>{it.terms.retry}</Button>
            </>
          ) : (
            <>
              <p className="muted">{it.terms.intro}</p>
              <p>
                <a href={links.terms} target="_blank" rel="noreferrer">
                  {it.terms.termsLink}
                </a>
                {" · "}
                <a href={links.privacy} target="_blank" rel="noreferrer">
                  {it.terms.privacyLink}
                </a>
              </p>
              <label>
                <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />{" "}
                {it.terms.check}
              </label>
              {error && <Notice tone="error">{it.terms.saveError(error)}</Notice>}
              <Button variant="primary" disabled={!checked || busy} onClick={() => void accept()}>
                {it.terms.accept}
              </Button>
            </>
          )}
          <Button variant="quiet" onClick={() => void signOut()}>
            {it.signOut}
          </Button>
        </div>
      </div>
    </main>
  );
}
