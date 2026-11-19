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
  /** Sends the sign-in email (link and 6-digit code). */
  sendCode(email: string): Promise<void>;
  /** Completes sign-in with the code from the email. */
  verifyCode(email: string, code: string): Promise<void>;
  signOut(): Promise<void>;
}

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setLoading(false);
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
      async sendCode(email) {
        const { error } = await supabase!.auth.signInWithOtp({
          email: email.trim(),
          options: { emailRedirectTo: location.origin + location.pathname },
        });
        if (error) throw error;
      },
      async verifyCode(email, code) {
        const { error } = await supabase!.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
        if (error) throw error;
      },
      async signOut() {
        await supabase?.auth.signOut();
      },
    }),
    [user, loading],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error("useSession fuori da SessionProvider");
  return s;
}
