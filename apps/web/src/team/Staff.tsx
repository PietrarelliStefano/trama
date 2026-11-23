/**
 * Staff of the team (F11): members with their access role and staff function, and invitation links (no
 * email needed: whoever opens the link signed in joins the team). The database decides who may change what
 * (owner, or coach for the non-owners of their team).
 */
import { STAFF_FUNCTIONS, type InviteInfo, type Member, type StaffFunction, type Team } from "@trama/core-data";
import { useCallback, useEffect, useState } from "react";
import { it } from "../it";
import { useConfirm } from "../ui/ConfirmDialog";
import { useSession } from "../session";
import { core } from "../store";

const t = it.team.staff;
const ROLES = ["coach", "staff", "viewer"] as const;

export const inviteUrl = (slug: string) => `${location.origin}${location.pathname}#/invito/${slug}`;

export function Staff({ team }: { team: Team }) {
  const [askConfirm, confirmDialog] = useConfirm();
  const { user } = useSession();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [role, setRole] = useState<(typeof ROLES)[number]>("staff");
  const [fn, setFn] = useState<StaffFunction | "">("assistant");
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [seats, setSeats] = useState<{ used: number; seats: number | null } | null>(null);
  const reload = useCallback(async () => {
    try {
      void core.teamStaffSeats(team.id).then(setSeats, () => setSeats(null));
      const all = await core.listMembers(team.orgId);
      setMembers(
        all
          .filter((m) => m.teamId === null || m.teamId === team.id)
          .filter((m) => m.role !== "player" && m.role !== "guardian"),
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }, [team]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const run = async (fn: () => Promise<unknown>) => {
    setError("");
    try {
      await fn();
      await reload();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <section className="panel stack" aria-label={t.title}>
      <h2>{t.title}</h2>
      <p className="muted">{t.intro}</p>
      {seats?.seats != null && (
        <p className={seats.used >= seats.seats ? "notice warn" : "muted small"}>{t.seats(seats.used, seats.seats)}</p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <table className="list">
        <tbody>
          {(members ?? []).map((m) => (
            <tr key={m.id}>
              <td>{m.userId === (user?.id ?? "local-user") ? t.you : (m.displayName ?? t.member)}</td>
              <td>
                {m.role === "owner" ? (
                  t.roles.owner
                ) : (
                  <select
                    aria-label={t.roleOf(m.displayName ?? t.member)}
                    value={m.role}
                    onChange={(e) =>
                      void run(() => core.updateMember(m.id, { role: e.target.value as (typeof ROLES)[number] }))
                    }
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {t.roles[r]}
                      </option>
                    ))}
                  </select>
                )}
              </td>
              <td>
                {m.role === "owner" ? (
                  m.staffFunction ? (
                    t.functions[m.staffFunction]
                  ) : (
                    "—"
                  )
                ) : (
                  <select
                    aria-label={t.functionOf(m.displayName ?? t.member)}
                    value={m.staffFunction ?? ""}
                    onChange={(e) =>
                      void run(() =>
                        core.updateMember(m.id, { staffFunction: (e.target.value || null) as StaffFunction | null }),
                      )
                    }
                  >
                    <option value="">—</option>
                    {STAFF_FUNCTIONS.map((f) => (
                      <option key={f} value={f}>
                        {t.functions[f]}
                      </option>
                    ))}
                  </select>
                )}
              </td>
              <td>
                {m.role !== "owner" && (
                  <button
                    className="ghost danger"
                    onClick={async () =>
                      (await askConfirm(t.confirmRemove, { action: it.ui.takeOff, danger: true })) &&
                      void run(() => core.removeMember(m.id))
                    }
                  >
                    {t.remove}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>{t.invite}</h3>
      {!link ? (
        <div className="row">
          <label className="field small">
            <span>{t.role}</span>
            <select value={role} onChange={(e) => setRole(e.target.value as (typeof ROLES)[number])}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {t.roles[r]}
                </option>
              ))}
            </select>
          </label>
          <label className="field small">
            <span>{t.function}</span>
            <select value={fn} onChange={(e) => setFn(e.target.value as StaffFunction | "")}>
              <option value="">—</option>
              {STAFF_FUNCTIONS.map((f) => (
                <option key={f} value={f}>
                  {t.functions[f]}
                </option>
              ))}
            </select>
          </label>
          <button
            className="primary"
            onClick={() => void run(async () => setLink(inviteUrl(await core.createInvite(team.id, role, fn || null))))}
          >
            {t.createInvite}
          </button>
        </div>
      ) : (
        <div className="stack tight">
          <label className="field">
            <span>{t.inviteLink}</span>
            <input readOnly value={link} onFocus={(e) => e.target.select()} />
          </label>
          <div className="row">
            <button onClick={() => void navigator.clipboard.writeText(link).catch(() => undefined)}>{t.copy}</button>
            <button
              className="ghost danger"
              onClick={() =>
                void run(async () => {
                  await core.revokeInvite(link.split("/").pop()!);
                  setLink(null);
                })
              }
            >
              {t.revoke}
            </button>
            <button className="ghost" onClick={() => setLink(null)}>
              {t.another}
            </button>
          </div>
          <p className="muted small">{t.inviteHint}</p>
        </div>
      )}
      {confirmDialog}
    </section>
  );
}

/** Page of an invitation: shows team and role, then joins (the user is signed in). */
export function AcceptInvite({ slug, onDone }: { slug: string; onDone: () => void }) {
  const [info, setInfo] = useState<InviteInfo | null | undefined>(undefined);
  const [error, setError] = useState("");
  useEffect(() => {
    void core.inviteInfo(slug).then(setInfo, () => setInfo(null));
  }, [slug]);
  if (info === undefined) return <p className="muted pad">{it.modules.loading}</p>;
  return (
    <section className="panel stack narrow">
      <h1>{t.acceptTitle}</h1>
      {info ? (
        <>
          <p>
            {t.acceptText(info.team, t.roles[info.role], info.staffFunction ? t.functions[info.staffFunction] : null)}
          </p>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="row">
            <button
              className="primary"
              onClick={async () => {
                try {
                  await core.acceptInvite(slug);
                  onDone();
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              {t.accept}
            </button>
            <button className="ghost" onClick={onDone}>
              {it.cancel}
            </button>
          </div>
        </>
      ) : (
        <>
          <p>{t.gone}</p>
          <button onClick={onDone}>{t.toApp}</button>
        </>
      )}
    </section>
  );
}
