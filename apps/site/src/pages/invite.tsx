/**
 * The request for an invitation without an account (docs/BETA_INVITO.md §10): the form at /invito (a plain HTML form, also in
 * the in-app browsers, the origin added by src/client/origin.ts), the same form with what was missing, and «Sei in lista».
 */
import {
  CATEGORIES,
  EXPECTATION_MAX,
  HONEYPOT,
  INVITE_PATH,
  ROLES,
  type InviteForm,
  type InviteProblem,
} from "../invite";
import { it } from "../it";
import { APP_URL } from "../site";

const t = it.invite;

export const emptyInvite: InviteForm = { email: "", role: "", category: "", expectation: "", da: "", privacy: false };

/** `message`: what went wrong (missing fields, limit, database), shown above the button. */
export function InviteFormPage({
  form = emptyInvite,
  problems = [],
  message,
}: {
  form?: InviteForm;
  problems?: readonly InviteProblem[];
  message?: string;
}) {
  const bad = (p: InviteProblem) => problems.includes(p);
  return (
    <section className="text invite">
      <p className="eyebrow">{t.eyebrow}</p>
      <h1>{t.heading}</h1>
      <p className="lead">{t.lead}</p>
      <form className="invite-form" method="post" action={INVITE_PATH}>
        <label className="field">
          <span>{t.email}</span>
          <input
            type="email"
            name="email"
            required
            maxLength={254}
            autoComplete="email"
            inputMode="email"
            defaultValue={form.email}
            aria-invalid={bad("email") || undefined}
            aria-describedby="invite-email-hint"
          />
          <small id="invite-email-hint">{bad("email") ? t.problems.email : t.emailHint}</small>
        </label>
        <label className="field">
          <span>{t.role}</span>
          <select name="role" defaultValue={form.role}>
            <option value="">{t.choose}</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {t.roles[r]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t.category}</span>
          <select name="category" defaultValue={form.category}>
            <option value="">{t.choose}</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t.categories[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t.expectation}</span>
          <textarea name="expectation" rows={3} maxLength={EXPECTATION_MAX} defaultValue={form.expectation} />
          <small>{t.expectationHint}</small>
        </label>
        <label className="hp" aria-hidden="true">
          <span>{t.honeypot}</span>
          <input type="text" name={HONEYPOT} tabIndex={-1} autoComplete="off" />
        </label>
        <input type="hidden" name="da" value={form.da} data-origin />
        <label className="check">
          <input
            type="checkbox"
            name="privacy"
            required
            defaultChecked={form.privacy}
            aria-invalid={bad("privacy") || undefined}
          />{" "}
          <span>
            {t.privacy}
            <a href="/privacy">{t.privacyLink}</a>
          </span>
        </label>
        {(message || problems.length > 0) && (
          <p className="form-error" role="alert">
            {message ?? problems.map((p) => t.problems[p]).join(" ")}
          </p>
        )}
        <p className="actions">
          <button type="submit" className="button primary">
            {t.submit}
          </button>
        </p>
      </form>
      <p className="muted">
        {t.have} <a href={APP_URL}>{t.haveLink}</a>
      </p>
    </section>
  );
}

export function InviteDone({ email }: { email: string }) {
  return (
    <section className="text invite" aria-live="polite">
      <p className="eyebrow">{t.eyebrow}</p>
      <h1>{t.doneHeading}</h1>
      <p className="lead">{t.done(email)}</p>
      <p>{t.doneMore}</p>
      <p>
        <a href="/libreria">{t.doneLibrary}</a>
      </p>
    </section>
  );
}
