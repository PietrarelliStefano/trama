/** The call to action of the site, by `SITE_ACCESS` (docs/BETA_INVITO.md): «Chiedi l'invito» or «Entra gratis». */
import { INVITE_PATH } from "../invite";
import { it } from "../it";
import { APP_URL, SITE_ACCESS } from "../site";

export const invitesOnly = () => SITE_ACCESS === "invite";

/** Where the main button goes: the form, or the app. */
export const ctaHref = () => (invitesOnly() ? INVITE_PATH : APP_URL);
export const ctaLabel = () => (invitesOnly() ? it.cta.invite : it.cta.start);

/** The main button with its note: «Hai un invito? Entra» (the app) or «Nessuna carta richiesta». */
export function Cta() {
  return (
    <p className="actions">
      <a className="button primary" href={ctaHref()}>
        {ctaLabel()}
      </a>
      {invitesOnly() ? (
        <a className="muted" href={APP_URL}>
          {it.cta.haveInvite}
        </a>
      ) : (
        <span className="muted">{it.cta.noCard}</span>
      )}
    </p>
  );
}
