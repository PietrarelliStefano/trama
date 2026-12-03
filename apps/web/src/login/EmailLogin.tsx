/**
 * Sign-in with a code sent by email, next to Google: the way in from Instagram's browser (Google refuses there) and
 * for coaches without a Google account. The code is typed where the request started, so it works in any browser.
 */
import { Button, Field, Input, Notice } from "@trama/ui";
import { useState, type FormEvent } from "react";
import { it } from "../it";
import { useSession } from "../session";
import { CODE_MIN, codeDigits } from "./emailCode";

const t = it.emailLogin;

export function EmailLogin({ open: startOpen = false }: { open?: boolean }) {
  const session = useSession();
  const [open, setOpen] = useState(startOpen);
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [resent, setResent] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const send = (e: FormEvent) => {
    e.preventDefault();
    const to = email.trim();
    void run(async () => {
      await session.sendEmailCode(to);
      setSentTo(to);
      setCode("");
      setResent(false);
    });
  };

  const resend = () =>
    void run(async () => {
      await session.sendEmailCode(sentTo);
      setCode("");
      setResent(true);
    });

  // On success the session arrives and the app replaces this page.
  const verify = (e: FormEvent) => {
    e.preventDefault();
    void run(() => session.verifyEmailCode(sentTo, codeDigits(code)));
  };

  if (!open)
    return (
      <Button className="email-login" onClick={() => setOpen(true)}>
        {t.open}
      </Button>
    );

  return (
    <div className="email-login tu-stack">
      {error && <Notice tone="error">{t.error(error)}</Notice>}
      {!sentTo ? (
        <form className="tu-stack" onSubmit={send}>
          <Field label={t.email}>
            <Input
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              autoFocus={!startOpen}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Button type="submit" variant="primary" disabled={busy || !email.trim()}>
            {busy ? t.sending : t.send}
          </Button>
        </form>
      ) : (
        <form className="tu-stack" onSubmit={verify}>
          <p className="muted" role="status">
            {resent ? `${t.resent} ` : ""}
            {t.sent(sentTo)} {t.spam}
          </p>
          <Field label={t.code}>
            <Input
              autoComplete="one-time-code"
              inputMode="numeric"
              autoFocus
              value={code}
              maxLength={12}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
          <Button type="submit" variant="primary" disabled={busy || codeDigits(code).length < CODE_MIN}>
            {busy ? t.verifying : t.verify}
          </Button>
          <Button variant="quiet" onClick={resend} disabled={busy}>
            {t.resend}
          </Button>
          <Button
            variant="quiet"
            onClick={() => {
              setSentTo("");
              setError("");
            }}
            disabled={busy}
          >
            {t.otherEmail}
          </Button>
        </form>
      )}
    </div>
  );
}
