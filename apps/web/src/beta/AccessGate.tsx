/**
 * Invite-only beta (docs/BETA_INVITO.md, block 2): before the terms and before anything that reads a team or creates the
 * personal space, the account's access. Admitted: the suite. A player or guardian: their pages. A staff invitation waiting
 * to be accepted: through (accepting it admits the account, R5ter). Anyone else: the waiting list. Without accounts
 * (development, in-memory tests) there is nothing to check.
 */
import { Button, Field, Notice, Select, TextArea } from "@trama/ui";
import { useEffect, useState, type ReactNode } from "react";
import { it } from "../it";
import { SITE_URL } from "../modules/board/library";
import { useSession } from "../session";
import { supabase } from "../store";
import { termsLinks } from "../terms/terms";
import {
  CATEGORIES,
  EXPECTATION_MAX,
  joinWaitlist,
  leaveWaitlist,
  myAccess,
  ROLES,
  type MyAccess,
  type WaitCategory,
  type WaitForm,
  type WaitRole,
} from "./access";
import { pendingOrigin } from "./origin";

const t = it.access;

/** A staff invitation kept across the sign-in (App.tsx): accepting it admits the account. */
const staffInvitePending = (): boolean => {
  try {
    return !!localStorage.getItem("trama.invite");
  } catch {
    return false;
  }
};

const day = (iso: string) => new Date(iso).toLocaleDateString("it-IT");

export function AccessGate({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const check = !!supabase && !!user && !staffInvitePending();
  const [access, setAccess] = useState<MyAccess | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!check) return;
    let alive = true;
    setError(false);
    myAccess(supabase!).then(
      (a) => alive && setAccess(a),
      () => alive && setError(true),
    );
    return () => {
      alive = false;
    };
  }, [check, user, attempt]);

  const toPlayer = !!access && !access.admitted && access.player;
  useEffect(() => {
    if (toPlayer) location.replace("#/io");
  }, [toPlayer]);

  if (!check || access?.admitted) return <>{children}</>;
  if (error)
    return (
      <Card>
        <Notice tone="error">{t.loadError}</Notice>
        <Button onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button>
      </Card>
    );
  if (!access || toPlayer) return <p className="muted pad">{it.modules.loading}</p>;
  return <Waitlist access={access} onChange={setAccess} />;
}

/** The page of the sign-in's family (same card as the terms), with the suite's mark on top. */
function Card({ children }: { children: ReactNode }) {
  const { signOut } = useSession();
  return (
    <main className="login">
      <div className="login-card stack" aria-labelledby="access-title">
        <p className="wordmark" aria-hidden="true">
          <span className="wordmark-name">{it.suite}</span>
          <span className="wordmark-sub">{it.suiteMark}</span>
        </p>
        <h1 className="payoff" id="access-title">
          {t.title}
        </h1>
        <div className="stack">
          {children}
          <Button variant="quiet" onClick={() => void signOut()}>
            {it.signOut}
          </Button>
        </div>
      </div>
    </main>
  );
}

function Waitlist({ access, onChange }: { access: MyAccess; onChange: (a: MyAccess) => void }) {
  const { user } = useSession();
  const [form, setForm] = useState<WaitForm>({ role: "", category: "", expectation: "" });
  const [privacy, setPrivacy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const links = termsLinks(SITE_URL);
  const wait = access.waitlist;
  const email = user?.email ?? "";
  // The `?da=` of this browser, or the one the email sign-in carried in the account's metadata (other browser).
  const metaDa = user?.user_metadata?.["da"];
  const origin = pendingOrigin() ?? (typeof metaDa === "string" ? metaDa : null);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
      onChange(await myAccess(supabase!));
    } catch (e) {
      setError(t.saveError((e as Error).message));
    } finally {
      setBusy(false);
    }
  };

  if (wait?.status === "invited")
    return (
      <Card>
        <Notice>{t.invited}</Notice>
        <Button variant="primary" onClick={() => location.reload()}>
          {t.reload}
        </Button>
      </Card>
    );

  return (
    <Card>
      {wait?.status === "dismissed" ? (
        <p className="muted">{t.dismissed(day(wait.since))}</p>
      ) : wait ? (
        <Notice>{t.since(day(wait.since))}</Notice>
      ) : (
        <p className="muted">{t.intro}</p>
      )}
      {wait?.status !== "dismissed" && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => joinWaitlist(supabase!, form, origin));
          }}
        >
          <Field label={t.role}>
            <Select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value as WaitRole | "" })}
              placeholder={t.choose}
              options={ROLES.map((r) => ({ value: r, label: t.roles[r] }))}
            />
          </Field>
          <Field label={t.category}>
            <Select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value as WaitCategory | "" })}
              placeholder={t.choose}
              options={CATEGORIES.map((c) => ({ value: c, label: t.categories[c] }))}
            />
          </Field>
          <Field label={t.expectation} hint={t.expectationHint(EXPECTATION_MAX - form.expectation.length)}>
            <TextArea
              rows={3}
              maxLength={EXPECTATION_MAX}
              value={form.expectation}
              onChange={(e) => setForm({ ...form, expectation: e.target.value })}
            />
          </Field>
          <label>
            <input type="checkbox" checked={privacy} onChange={(e) => setPrivacy(e.target.checked)} /> {t.privacy}
            {" · "}
            <a href={links.privacy} target="_blank" rel="noreferrer">
              {t.privacyLink}
            </a>
          </label>
          {error && <Notice tone="error">{error}</Notice>}
          <Button type="submit" variant="primary" disabled={!privacy || busy}>
            {wait ? t.update : t.join}
          </Button>
          {wait && (
            <Button variant="quiet" disabled={busy} onClick={() => void run(() => leaveWaitlist(supabase!))}>
              {t.leave}
            </Button>
          )}
        </form>
      )}
      {email && <p className="muted">{t.otherEmail(email)}</p>}
    </Card>
  );
}
