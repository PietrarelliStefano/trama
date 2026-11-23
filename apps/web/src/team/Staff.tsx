/**
 * Staff of the team (F11): members with their access role and staff function, and invitation links (no
 * email needed: whoever opens the link signed in joins the team). The database decides who may change what
 * (owner, or coach for the non-owners of their team). Built only with @trama/ui (plan 2.0, T3).
 */
import { STAFF_FUNCTIONS, type InviteInfo, type Member, type StaffFunction, type Team } from "@trama/core-data";
import { Button, DataTable, Field, FieldRow, Input, Notice, Section, Select, useConfirm, type Column } from "@trama/ui";
import { useCallback, useEffect, useState } from "react";
import { it } from "../it";
import { useSession } from "../session";
import { core } from "../store";

const t = it.team.staff;
const ROLES = ["coach", "staff", "viewer"] as const;
type Role = (typeof ROLES)[number];
const ROLE_OPTIONS = ROLES.map((r) => ({ value: r, label: t.roles[r] }));
const FUNCTION_OPTIONS = STAFF_FUNCTIONS.map((f) => ({ value: f, label: t.functions[f] }));

export const inviteUrl = (slug: string) => `${location.origin}${location.pathname}#/invito/${slug}`;

export function Staff({ team }: { team: Team }) {
  const [askConfirm, confirmDialog] = useConfirm();
  const { user } = useSession();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [role, setRole] = useState<Role>("staff");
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

  const nameOf = (m: Member) => (m.userId === (user?.id ?? "local-user") ? t.you : (m.displayName ?? t.member));
  const columns: Column<Member>[] = [
    { key: "name", header: t.member, primary: true, cell: nameOf },
    {
      key: "role",
      header: t.role,
      cell: (m) =>
        m.role === "owner" ? (
          t.roles.owner
        ) : (
          <Select
            aria-label={t.roleOf(m.displayName ?? t.member)}
            options={ROLE_OPTIONS}
            value={m.role}
            onChange={(e) => void run(() => core.updateMember(m.id, { role: e.target.value as Role }))}
          />
        ),
    },
    {
      key: "function",
      header: t.function,
      cell: (m) =>
        m.role === "owner" ? (
          m.staffFunction ? (
            t.functions[m.staffFunction]
          ) : (
            "—"
          )
        ) : (
          <Select
            aria-label={t.functionOf(m.displayName ?? t.member)}
            placeholder="—"
            options={FUNCTION_OPTIONS}
            value={m.staffFunction ?? ""}
            onChange={(e) =>
              void run(() =>
                core.updateMember(m.id, { staffFunction: (e.target.value || null) as StaffFunction | null }),
              )
            }
          />
        ),
    },
    {
      key: "actions",
      header: "",
      actions: true,
      cell: (m) =>
        m.role !== "owner" && (
          <Button
            variant="quiet"
            size="sm"
            onClick={async () =>
              (await askConfirm(t.confirmRemove, { action: it.ui.takeOff, danger: true })) &&
              void run(() => core.removeMember(m.id))
            }
          >
            {t.remove}
          </Button>
        ),
    },
  ];

  return (
    <>
      <Section title={t.title} label={t.title} intro={t.intro}>
        {seats?.seats != null && (
          <Notice tone={seats.used >= seats.seats ? "warn" : "info"}>{t.seats(seats.used, seats.seats)}</Notice>
        )}
        {error && <Notice tone="error">{error}</Notice>}
        <DataTable label={t.title} rows={members ?? []} rowKey={(m) => m.id} columns={columns} />
      </Section>
      <Section title={t.invite}>
        {!link ? (
          <FieldRow>
            <Field label={t.role}>
              <Select options={ROLE_OPTIONS} value={role} onChange={(e) => setRole(e.target.value as Role)} />
            </Field>
            <Field label={t.function}>
              <Select
                placeholder="—"
                options={FUNCTION_OPTIONS}
                value={fn}
                onChange={(e) => setFn(e.target.value as StaffFunction | "")}
              />
            </Field>
            <Button
              variant="primary"
              onClick={() =>
                void run(async () => setLink(inviteUrl(await core.createInvite(team.id, role, fn || null))))
              }
            >
              {t.createInvite}
            </Button>
          </FieldRow>
        ) : (
          <>
            <Field label={t.inviteLink} hint={t.inviteHint}>
              <Input readOnly value={link} onFocus={(e) => e.target.select()} />
            </Field>
            <FieldRow>
              <Button onClick={() => void navigator.clipboard.writeText(link).catch(() => undefined)}>{t.copy}</Button>
              <Button
                variant="quiet"
                onClick={() =>
                  void run(async () => {
                    await core.revokeInvite(link.split("/").pop()!);
                    setLink(null);
                  })
                }
              >
                {t.revoke}
              </Button>
              <Button variant="quiet" onClick={() => setLink(null)}>
                {t.another}
              </Button>
            </FieldRow>
          </>
        )}
      </Section>
      {confirmDialog}
    </>
  );
}

/** Page of an invitation: shows team and role, then joins (the user is signed in). */
export function AcceptInvite({ slug, onDone }: { slug: string; onDone: () => void }) {
  const [info, setInfo] = useState<InviteInfo | null | undefined>(undefined);
  const [error, setError] = useState("");
  useEffect(() => {
    void core.inviteInfo(slug).then(setInfo, () => setInfo(null));
  }, [slug]);
  if (info === undefined) return <Notice>{it.modules.loading}</Notice>;
  return (
    <Section title={t.acceptTitle}>
      {info ? (
        <>
          <p>
            {t.acceptText(info.team, t.roles[info.role], info.staffFunction ? t.functions[info.staffFunction] : null)}
          </p>
          {error && <Notice tone="error">{error}</Notice>}
          <FieldRow>
            <Button
              variant="primary"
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
            </Button>
            <Button variant="quiet" onClick={onDone}>
              {it.cancel}
            </Button>
          </FieldRow>
        </>
      ) : (
        <>
          <p>{t.gone}</p>
          <Button onClick={onDone}>{t.toApp}</Button>
        </>
      )}
    </Section>
  );
}
