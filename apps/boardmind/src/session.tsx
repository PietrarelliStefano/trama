/** Session: who is signed in and which archive the app uses. */
import type { BoardStore } from "@mind/board-store";
import type { User } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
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
  signOut(): Promise<void>;
}

const SessionContext = createContext<Session | null>(null);

/** The route to go back to after Google (the address Google returns to has no hash). */
const RETURN_KEY = "boardmind.signin.return";

/** Reads and removes what Google left in the address (`?code=`, `?error=`), keeping the hash. */
function takeAuthResult(): string {
  const params = new URLSearchParams(location.search);
  const error = params.get("error_description") ?? params.get("error") ?? "";
  if (!params.has("code") && !error) return "";
  let back = "";
  try {
    back = sessionStorage.getItem(RETURN_KEY) ?? "";
    sessionStorage.removeItem(RETURN_KEY);
  } catch {
    // Storage blocked: back to the list.
  }
  history.replaceState(null, "", location.pathname + (back || location.hash));
  return error;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    if (!supabase) return;
    // getSession waits for the `?code=` exchange (detectSessionInUrl) before answering.
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setLoading(false);
      setAuthError(takeAuthResult());
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  const value = useMemo<Session>(
    () => ({
      accounts: Boolean(supabase),
      user,
      loading,
      store: supabase && user ? cloudStore(supabase) : localStore,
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
      async signOut() {
        await supabase?.auth.signOut();
      },
    }),
    [user, loading, authError],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error("useSession fuori da SessionProvider");
  return s;
}
