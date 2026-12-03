/**
 * «Mandami il link» (docs/PIANO_BETA_PUBBLICA.md, block 2): the address, then the 6-digit code of the same email. The link of
 * the email signs in too, in whatever browser it opens; the code keeps whoever is inside Instagram where they are.
 */
import { Button, Input, Notice } from "@trama/ui";
import { useEffect, useState } from "react";
import { it } from "../it";
import { useSession } from "../session";
import { cleanCode, emailErrorKey, RESEND_AFTER, validEmail } from "./email";

const reason = (err: unknown): string => {
  const msg = (err as Error).message ?? String(err);
  const key = emailErrorKey(msg);
  return key ? it.email.errors[key] : it.email.errors.other(msg);
};

export function EmailSignIn({ primary }: { primary: boolean }) {
  const session = useSession();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const send = async (to: string) => {
    if (!validEmail(to)) return setError(it.email.errors.invalid);
    setBusy(true);
    setError("");
    try {
      await session.signInWithEmail(to);
      setSentTo(to.trim());
      setWait(RESEND_AFTER);
    } catch (err) {
      setError(reason(err));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true);
    setError("");
    try {
      // Signed in: the session changes and the app replaces this page.
      await session.verifyEmailCode(sentTo, code);
    } catch (err) {
      setError(reason(err));
      setBusy(false);
    }
  };

  if (sentTo)
    return (
      <form
        className="stack"
        aria-label={it.email.codeForm}
        onSubmit={(e) => {
          e.preventDefault();
          if (code.length === 6) void verify();
        }}
      >
        <Notice tone="info">{it.email.sent(sentTo)}</Notice>
        <label className="stack">
          <span>{it.email.codeLabel}</span>
          <Input
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(cleanCode(e.target.value))}
            placeholder="123456"
          />
        </label>
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" variant="primary" disabled={busy || code.length !== 6}>
          {it.email.enter}
        </Button>
        <Button type="button" variant="quiet" disabled={busy || wait > 0} onClick={() => void send(sentTo)}>
          {wait > 0 ? it.email.resendIn(wait) : it.email.resend}
        </Button>
        <Button type="button" variant="quiet" onClick={() => (setSentTo(""), setCode(""), setError(""))}>
          {it.email.change}
        </Button>
      </form>
    );

  return (
    <form
      className="stack"
      aria-label={it.email.title}
      onSubmit={(e) => {
        e.preventDefault();
        void send(email);
      }}
    >
      <label className="stack">
        <span>{it.email.label}</span>
        <Input
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={it.email.placeholder}
        />
      </label>
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" variant={primary ? "primary" : "secondary"} disabled={busy}>
        {it.email.send}
      </Button>
    </form>
  );
}
