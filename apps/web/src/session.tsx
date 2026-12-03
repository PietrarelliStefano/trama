/** Session: who is signed in and which archive the app uses. */
import { clearDrafts } from "./localDrafts";
import type { BoardStore } from "@trama/board-store";
import type { User } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { keepUser } from "./authUser";
import { pendingOrigin } from "./beta/origin";
import { emailCallback } from "./login/email";
import { cloudStore, localStore, supabase } from "./store";

export interface Session {
  /** Accounts are available (Supabase configured). */
  accounts: boolean;
  user: User | null;
  /** True until the saved session has been read. */
  loading: boolean;
  store: BoardStore;
  /** Why the last sign-in failed (back from Google with an error), or "". */
  authError: string;
  /** Goes to Google to sign in; comes back to the same page. */
  signInWithGoogle(): Promise<void>;
  /** Sends the email with the link and the 6-digit code (creates the account when new). */
  signInWithEmail(email: string): Promise<void>;
  /** Signs in with the code of that email. */
  verifyEmailCode(email: string, code: string): Promise<void>;
  signOut(): Promise<void>;
}

const SessionContext = createContext<Session | null>(null);

/** The route to go back to after Google (the address Google returns to has no hash). */
const RETURN_KEY = "boardmind.signin.return";
/** The same for the email's link, in localStorage: the link may open in a new tab of the same browser. */
const EMAIL_RETURN_KEY = "trama.signin.return";

/**
 * What Google left in the address, read once when the page loads (before anything rewrites it,
 * and only once even when React runs effects twice).
 */
const callback = (() => {
  const params = new URLSearchParams(location.search);
  return {
    code: params.has("code"),
    error: params.get("error_description") ?? params.get("error") ?? "",
    // The email's link (docs/PIANO_BETA_PUBBLICA.md, block 2): verified by the app, also in another browser.
    email: emailCallback(location.search),
  };
})();

/** Removes `?code=` / `?error=` from the address and goes back to the route the sign-in started from. */
function cleanAddress(): void {
  if (!callback.code && !callback.error && !callback.email) return;
  let back = "";
  try {
    back = sessionStorage.getItem(RETURN_KEY) ?? localStorage.getItem(EMAIL_RETURN_KEY) ?? "";
    sessionStorage.removeItem(RETURN_KEY);
    localStorage.removeItem(EMAIL_RETURN_KEY);
  } catch {
    // Storage blocked: back to the list.
  }
  history.replaceState(null, "", location.pathname + (back || location.hash));
}

/** Marker for «started elsewhere», turned into words by `it.signInError`. */
export const INCOMPLETE = "sign-in incomplete";

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    if (!supabase) return;
    const db = supabase;
    // The email's link first (it needs no verifier, so it works in any browser), then the session.
    const fromEmail = callback.email
      ? db.auth
          .verifyOtp({ token_hash: callback.email.tokenHash, type: callback.email.type })
          .then(({ error }) => (error ? error.message : ""))
      : Promise.resolve("");
    // getSession waits for the `?code=` exchange (detectSessionInUrl) before answering.
    void fromEmail.then((emailError) =>
      db.auth.getSession().then(({ data }) => {
        setUser((prev) => keepUser(prev, data.session?.user ?? null));
        setLoading(false);
        const signedIn = Boolean(data.session);
        // Back from Google with a code but no session: the code could not be exchanged. Seen causes: the
        // sign-in started in another browser or app (the PKCE verifier stayed there), or a wrong
        // publishable key in the deployment (the token request gets 401).
        setAuthError(callback.error || (signedIn ? "" : emailError) || (callback.code && !signedIn ? INCOMPLETE : ""));
        cleanAddress();
      }),
    );
    const { data } = supabase.auth.onAuthStateChange((_event, session) =>
      // A token refresh (back to the tab after a while) is not a new user: nothing reloads.
      setUser((prev) => keepUser(prev, session?.user ?? null)),
    );
    return () => data.subscription.unsubscribe();
  }, []);

  // One store per signed-in user, so a re-render never hands pages a new store (they reload the data on it).
  const store = useMemo(() => (supabase && user ? cloudStore(supabase) : localStore), [user]);

  const value = useMemo<Session>(
    () => ({
      accounts: Boolean(supabase),
      user,
      loading,
      store,
      authError,
      async signInWithGoogle() {
        try {
          sessionStorage.setItem(RETURN_KEY, location.hash);
        } catch {
          // Storage blocked: after signing in the app opens on the list.
        }
        const { error } = await supabase!.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo: location.origin + location.pathname },
        });
        if (error) throw error;
      },
      async signInWithEmail(email) {
        try {
          localStorage.setItem(EMAIL_RETURN_KEY, location.hash);
        } catch {
          // Storage blocked: after signing in the app opens on «Oggi».
        }
        const origin = pendingOrigin();
        const { error } = await supabase!.auth.signInWithOtp({
          email: email.trim(),
          options: {
            shouldCreateUser: true,
            emailRedirectTo: location.origin + location.pathname,
            // The origin also in the new user's metadata: the email's link may open in another browser (block 3).
            ...(origin ? { data: { da: origin } } : {}),
          },
        });
        if (error) throw error;
      },
      async verifyEmailCode(email, code) {
        const { error } = await supabase!.auth.verifyOtp({ email: email.trim(), token: code, type: "email" });
        if (error) throw error;
        try {
          localStorage.removeItem(EMAIL_RETURN_KEY);
        } catch {
          // Nothing stored.
        }
      },
      async signOut() {
        await supabase?.auth.signOut();
        // Field mode (Train F6): nothing of the session stays on the device after logout.
        try {
          indexedDB.deleteDatabase("trama-field");
          localStorage.removeItem("trama.field.device");
          clearDrafts();
        } catch {
          // Nothing stored.
        }
      },
    }),
    [user, loading, authError, store],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error("useSession fuori da SessionProvider");
  return s;
}
