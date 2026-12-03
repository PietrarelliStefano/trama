/**
 * Staff side of the accounts of players and guardians (docs/PIANO_GIOCATORI.md §3.3), in the player's card. Shown only
 * when the organisation has the `players` switch on; the database checks every action again.
 */
import { Button, FieldRow, ListRow, Notice, RowList, Section, useConfirm, useToast } from "@trama/ui";
import type { Player, PlayerAccounts as Accounts, PlayerRole, Team } from "@trama/core-data";
import { canOwnAccount, romeYear } from "@trama/core-data";
import { useCallback, useEffect, useState } from "react";
import { it } from "../it";
import { players } from "../store";
import { useOrgFeatures } from "./features";

const t = it.players;
export const playerInviteUrl = (slug: string) => `${location.origin}${location.pathname}#/giocatore/${slug}`;
const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

export function PlayerAccounts({ team, player, canEdit }: { team: Team; player: Player; canEdit: boolean }) {
  const features = useOrgFeatures(team.orgId);
  const [data, setData] = useState<Accounts | null>(null);
  const [error, setError] = useState("");
  const [askConfirm, confirmDialog] = useConfirm();
  const toast = useToast();
  const on = features.includes("players");
  const reload = useCallback(async () => {
    try {
      const all = await players.accounts(team.id);
      setData(all.find((a) => a.playerId === player.id) ?? null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [team.id, player.id]);
  useEffect(() => {
    if (on) void reload();
  }, [on, reload]);
  if (!on) return null;
  const act = (fn: () => Promise<unknown>) => async () => {
    setError("");
    try {
      await fn();
      await reload();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const invite = (role: PlayerRole) => act(() => players.createInvite(player.id, role));
  const selfOk = canOwnAccount(player.birthYear, romeYear());
  return (
    <Section title={t.section} intro={t.sectionIntro}>
      {error && <Notice tone="error">{error}</Notice>}
      {data && !data.accounts.length && <p className="muted">{t.noAccounts}</p>}
      <RowList label={t.section}>
        {data?.accounts.map((a) => (
          <ListRow
            key={`${a.role}-${a.userId}`}
            title={a.name ?? t.roleNames[a.role]}
            meta={t.roleNames[a.role]}
            trailing={
              canEdit && (
                <Button
                  variant="quiet"
                  onClick={act(async () => {
                    if (await askConfirm(t.confirmUnlink, { action: t.unlink, danger: true }))
                      await players.revokeAccess(player.id, a.userId);
                  })}
                >
                  {t.unlink}
                </Button>
              )
            }
          />
        ))}
        {data?.invites.map((i) => (
          <ListRow
            key={i.slug}
            title={t.link(t.roles[i.role] ?? i.role)}
            meta={t.until(dmy(i.expiresAt))}
            trailing={
              <FieldRow>
                <Button
                  onClick={() =>
                    void navigator.clipboard?.writeText(playerInviteUrl(i.slug)).then(
                      () => toast(t.copied),
                      () => undefined,
                    )
                  }
                >
                  {t.copy}
                </Button>
                {canEdit && (
                  <Button variant="quiet" onClick={act(() => players.revokeInvite(i.slug))}>
                    {t.revokeLink}
                  </Button>
                )}
              </FieldRow>
            }
          />
        ))}
      </RowList>
      <h3>{t.consentsTitle}</h3>
      {!data?.consents.length && <p className="muted">{t.noConsents}</p>}
      <RowList label={t.consentsTitle}>
        {data?.consents.map((c) => (
          <ListRow
            key={c.kind}
            title={t.kinds[c.kind]}
            meta={`${t.grantedAs[c.grantedAs]} · ${dmy(c.grantedAt)} · ${t.version(c.policyVersion)}`}
          />
        ))}
      </RowList>
      {canEdit && (
        <>
          {!selfOk && <p className="muted">{t.selfTooYoung}</p>}
          <FieldRow>
            <Button onClick={invite("guardian")}>{t.inviteGuardian}</Button>
            {selfOk && <Button onClick={invite("player")}>{t.inviteSelf}</Button>}
          </FieldRow>
        </>
      )}
      {confirmDialog}
    </Section>
  );
}
