/**
 * The admin dashboard of the beta (docs/BETA_ADMIN.md §7, phase P1): Panoramica (`#/admin`), Tester
 * (`#/admin/tester`) and the card of one tester (`#/admin/tester/<id>`). Only for the admin: the database refuses
 * everyone else anyway. Only counts and timelines: never a name of a player nor a content of the tester.
 */
import {
  ActivityStrip,
  Bars,
  Button,
  ButtonLink,
  Card,
  DataTable,
  DateField,
  EmptyState,
  Field,
  HeatGrid,
  Input,
  ListRow,
  Meter,
  Notice,
  PageHeader,
  RowList,
  Section,
  Segmented,
  Select,
  Split,
  Stack,
  Stat,
  StatGrid,
  StatusDot,
  StepTrack,
  Summary,
  Switch,
  Tabs,
  TextArea,
  TextLink,
  useConfirm,
  useToast,
  type Column,
  type Status,
} from "@trama/ui";
import { useEffect, useMemo, useState } from "react";
import { it } from "../../it";
import { useBeta } from "../../beta/beta";
import {
  adminBetaAccess,
  adminInvite,
  adminInvites,
  adminUninvite,
  adminWaitlist,
  adminWaitlistDismiss,
  adminWaitlistInvite,
  adminRequestCap,
  adminRequestDelete,
  adminRequestDismiss,
  adminRequestInvite,
  sendInviteEmail,
} from "../../beta/inviteAdmin";
import {
  CATEGORIES,
  INVITE_LINK,
  parseEmails,
  ROLES,
  validCohort,
  type AccessMode,
  type Invite,
  type WaitCategory,
  type WaitRole,
  type WaitRow,
} from "../../beta/access";
import {
  adminAiOverview,
  adminAiSetCap,
  adminBetaSet,
  adminBetaSettings,
  adminAnswer,
  adminDeleteFeedback,
  adminErrors,
  adminFeatures,
  adminGrant,
  adminInbox,
  adminOverview,
  adminSurvey,
  adminSetTester,
  adminTester,
  adminTesters,
  screenshotUrl,
  STEP_KEYS,
  type ErrorGroup,
  type Features,
  type FeedbackStatus,
  type GrantModule,
  type GrantTier,
  type InboxItem,
  type Overview,
  type Survey,
  type TesterDetail,
  type TesterRow,
} from "../../beta/api";
import {
  activated,
  fromMonday,
  funnel,
  heatLevels,
  productOf,
  stepsDone,
  testerState,
  visits,
  watchList,
  type TesterState,
} from "../../beta/logic";
import { SuiteNav } from "../../SuiteNav";
import { dmy, eventLabel, hm, originLabel, when } from "./format";

const a = it.admin;

/** «oggi», «ieri», «lun» or «17/11», without the time. */
const dayOf = (iso: string, now: Date) => when(iso, now).replace(/ \d\d:\d\d$/, "");

const STATUS: Record<TesterState, Status> = {
  active: "ok",
  new: "none",
  declining: "warn",
  stopped: "out",
  paused: "none",
  left: "none",
};

function useHash(): string {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return hash;
}

function useLoad<T>(load: () => Promise<T>, deps: readonly unknown[]): { data: T | null; error: string } {
  const [state, setState] = useState<{ data: T | null; error: string }>({ data: null, error: "" });
  useEffect(() => {
    let live = true;
    setState((s) => ({ data: s.data, error: "" }));
    load().then(
      (data) => live && setState({ data, error: "" }),
      (e: Error) => live && setState({ data: null, error: e.message }),
    );
    return () => {
      live = false;
    };
  }, deps);
  return state;
}

const stepTrack = (row: Pick<TesterRow, "steps">) => {
  const done = stepsDone(row.steps);
  return (
    <StepTrack
      label={a.stepsLabel(done, activated(row.steps))}
      steps={STEP_KEYS.map((k) => ({ label: a.steps[k], done: row.steps[k] !== null, key: k === "weekPlanned" }))}
    />
  );
};

type View = "overview" | "testers" | "invites" | "features" | "funnel" | "inbox" | "errors" | "tester";

/** The sections of the dashboard and their addresses (`#/admin/<path>`). */
const SECTIONS: readonly { view: Exclude<View, "tester">; path: string; label: string }[] = [
  { view: "overview", path: "", label: a.overview },
  { view: "testers", path: "tester", label: a.testers },
  { view: "invites", path: "inviti", label: a.invitesNav },
  { view: "features", path: "funzioni", label: a.features },
  { view: "funnel", path: "imbuto", label: a.funnel },
  { view: "inbox", path: "segnalazioni", label: a.inbox },
  { view: "errors", path: "errori", label: a.errors },
];

export default function AdminPage() {
  const hash = useHash();
  const beta = useBeta();
  const detail = /^#\/admin\/tester\/([\w-]+)/.exec(hash)?.[1];
  const section = /^#\/admin\/([a-z]+)/.exec(hash)?.[1] ?? "";
  const view: View = detail ? "tester" : (SECTIONS.find((x) => x.path === section)?.view ?? "overview");

  return (
    <div className="home">
      <SuiteNav current="admin" />
      {!beta.loaded ? (
        <Notice>{it.modules.loading}</Notice>
      ) : !beta.admin ? (
        <EmptyState title={a.nav} text={a.notAdmin} />
      ) : (
        <Stack>
          {view !== "tester" && (
            <>
              <PageHeader
                eyebrow={a.eyebrow}
                title={SECTIONS.find((x) => x.view === view)?.label ?? a.overview}
                meta={a.excluded}
              />
              <Tabs
                label={a.navLabel}
                value={view}
                tabs={SECTIONS.map((x) => ({
                  value: x.view,
                  label: x.label,
                  href: x.path ? `#/admin/${x.path}` : "#/admin",
                }))}
              />
            </>
          )}
          {view === "overview" && <OverviewView />}
          {view === "testers" && <TestersView />}
          {view === "invites" && <InvitesView />}
          {view === "features" && <FeaturesView />}
          {view === "funnel" && <FunnelView />}
          {view === "inbox" && <InboxView />}
          {view === "errors" && <ErrorsView />}
          {view === "tester" && detail && <TesterView key={detail} userId={detail} />}
        </Stack>
      )}
    </div>
  );
}

// ── Inviti (docs/BETA_INVITO.md) ──────────────────────────────────────────

const shortDay = (iso: string) => new Date(iso).toLocaleDateString("it-IT");

function InvitesView() {
  const [reload, setReload] = useState(0);
  return (
    <>
      <InviteList reload={reload} onChange={() => setReload((x) => x + 1)} />
      <WaitList reload={reload} onChange={() => setReload((x) => x + 1)} />
    </>
  );
}

function InviteList({ reload, onChange }: { reload: number; onChange: () => void }) {
  const toast = useToast();
  const [ask, confirmDialog] = useConfirm();
  const list = useLoad(adminInvites, [reload]);
  const [emails, setEmails] = useState("");
  const [cohort, setCohort] = useState("ondata-1");
  const [note, setNote] = useState("");
  const [send, setSend] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (list.error) return <Notice tone="error">{a.loadError(list.error)}</Notice>;
  const rows = list.data;
  if (!rows) return <Notice>{it.modules.loading}</Notice>;

  const resend = async (email: string) => {
    try {
      await sendInviteEmail(email);
      toast(a.inviteSent(email));
    } catch (e) {
      toast(a.inviteSendError((e as Error).message));
    }
  };
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(INVITE_LINK);
      toast(a.inviteLinkCopied);
    } catch {
      toast(INVITE_LINK);
    }
  };

  const add = async () => {
    const { valid, invalid } = parseEmails(emails);
    if (invalid.length) return setError(a.inviteInvalid(invalid.join(", ")));
    if (!valid.length) return setError(a.inviteEmailsHint);
    if (!validCohort(cohort)) return setError(a.inviteCohortInvalid);
    setBusy(true);
    setError("");
    try {
      const r = await adminInvite(valid, cohort, note.trim() || null);
      // The access email only to the new ones: who was already invited gets «Rimanda l'invito» from the list.
      const failed: string[] = [];
      if (send) for (const email of r.added) await sendInviteEmail(email).catch(() => failed.push(email));
      toast(
        failed.length
          ? a.inviteSendFailed(failed.join(", "))
          : a.inviteAdded(r.added.length, r.existing.length, send && r.added.length > 0),
      );
      setEmails("");
      setNote("");
      onChange();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (email: string) => {
    if (!(await ask(a.inviteRemoveConfirm(email), { danger: true }))) return;
    try {
      await adminUninvite(email);
      toast(a.inviteRemoved);
      onChange();
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const columns: Column<Invite>[] = [
    { key: "email", header: a.inviteCols.email, cell: (r) => r.email, primary: true },
    { key: "cohort", header: a.inviteCols.cohort, cell: (r) => r.cohort },
    { key: "invited", header: a.inviteCols.invited, cell: (r) => shortDay(r.invitedAt) },
    {
      key: "state",
      header: a.inviteCols.state,
      cell: (r) => (r.usedAt ? a.inviteUsed(shortDay(r.usedAt)) : a.inviteWaiting),
    },
    {
      key: "actions",
      header: "",
      actions: true,
      cell: (r) =>
        r.used ? null : (
          <>
            <Button variant="quiet" onClick={() => void resend(r.email)}>
              {a.inviteResend}
            </Button>{" "}
            <Button variant="quiet" onClick={() => void remove(r.email)}>
              {a.inviteRemove}
            </Button>
          </>
        ),
    },
  ];
  return (
    <Section title={a.invitesTitle} intro={a.invitesIntro(rows.filter((r) => r.used).length, rows.length)}>
      <Field label={a.inviteEmails} hint={a.inviteEmailsHint} error={error || undefined}>
        <TextArea rows={3} value={emails} onChange={(e) => setEmails(e.target.value)} />
      </Field>
      <Field label={a.inviteCohort} hint={a.inviteCohortHint}>
        <Input value={cohort} onChange={(e) => setCohort(e.target.value.trim().toLowerCase())} />
      </Field>
      <Field label={a.inviteNote}>
        <Input value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <Switch checked={send} onChange={setSend} label={a.inviteSendNow} />
      <p>
        <Button disabled={busy} onClick={() => void add()}>
          {a.inviteAdd}
        </Button>{" "}
        <Button variant="quiet" onClick={() => void copyLink()}>
          {a.inviteCopyLink}
        </Button>
      </p>
      <DataTable
        label={a.invitesTitle}
        columns={columns}
        rows={rows}
        rowKey={(r) => r.email}
        rowTone={(r) => (r.used ? "muted" : undefined)}
        empty={<EmptyState title={a.inviteNone} />}
      />
      {confirmDialog}
    </Section>
  );
}

function WaitList({ reload, onChange }: { reload: number; onChange: () => void }) {
  const toast = useToast();
  const [ask, confirmDialog] = useConfirm();
  const [role, setRole] = useState<WaitRole | "">("");
  const [category, setCategory] = useState<WaitCategory | "">("");
  const [cohort, setCohort] = useState("ondata-2");
  const list = useLoad(() => adminWaitlist(role || null, category || null), [role, category, reload]);
  if (list.error) return <Notice tone="error">{a.loadError(list.error)}</Notice>;
  const rows = list.data;
  if (!rows) return <Notice>{it.modules.loading}</Notice>;
  const acc = it.access;

  const act = async (action: () => Promise<void>, done: string) => {
    try {
      await action();
      toast(done);
      onChange();
    } catch (e) {
      toast((e as Error).message);
    }
  };
  /** Among the invited (account row or request from the site), then the access email: the person is in with the link. */
  const invite = (r: WaitRow) => {
    if (!validCohort(cohort)) return toast(a.inviteCohortInvalid);
    void act(async () => {
      if (r.kind === "account" && r.userId) await adminWaitlistInvite(r.userId, cohort);
      else await adminRequestInvite(r.email, cohort);
      await sendInviteEmail(r.email).catch((e: Error) => {
        throw new Error(a.inviteSendError(e.message));
      });
    }, a.waitInvited(r.email));
  };
  const dismiss = (r: WaitRow) =>
    void act(
      () => (r.kind === "account" && r.userId ? adminWaitlistDismiss(r.userId) : adminRequestDismiss(r.email)),
      a.waitDismissed,
    );
  const remove = async (r: WaitRow) => {
    if (!(await ask(a.waitDeleteConfirm(r.email), { danger: true }))) return;
    void act(() => adminRequestDelete(r.email), a.waitDeleted);
  };

  const columns: Column<WaitRow>[] = [
    {
      key: "person",
      header: a.waitCols.person,
      primary: true,
      cell: (r) => (
        <>
          {r.email}
          <span className="muted">
            {" "}
            · {r.kind === "site" ? a.waitFromSite : r.fromSite ? a.waitFromBoth : a.waitFromApp}
          </span>
          {r.expectation && <span className="muted"> · {r.expectation}</span>}
        </>
      ),
    },
    {
      key: "profile",
      header: a.waitCols.profile,
      cell: (r) =>
        [r.role && acc.roles[r.role], r.category && acc.categories[r.category]].filter(Boolean).join(" · ") || "—",
    },
    { key: "origin", header: a.waitCols.origin, cell: (r) => r.origin ?? "—" },
    { key: "when", header: a.waitCols.when, cell: (r) => shortDay(r.createdAt) },
    { key: "state", header: a.waitCols.state, cell: (r) => a.waitStates[r.status] },
    {
      key: "actions",
      header: "",
      actions: true,
      cell: (r) => (
        <>
          {r.status === "waiting" && (
            <>
              <Button onClick={() => invite(r)}>{a.waitInvite}</Button>{" "}
              <Button variant="quiet" onClick={() => dismiss(r)}>
                {a.waitDismiss}
              </Button>{" "}
            </>
          )}
          {r.kind === "site" && (
            <Button variant="quiet" onClick={() => void remove(r)}>
              {a.waitDelete}
            </Button>
          )}
        </>
      ),
    },
  ];
  return (
    <Section title={a.waitTitle} intro={a.waitIntro(rows.filter((r) => r.status === "waiting").length)}>
      <Field label={a.waitRole}>
        <Select
          value={role}
          onChange={(e) => setRole(e.target.value as WaitRole | "")}
          placeholder={a.waitAllRoles}
          options={ROLES.map((r) => ({ value: r, label: acc.roles[r] }))}
        />
      </Field>
      <Field label={a.waitCategory}>
        <Select
          value={category}
          onChange={(e) => setCategory(e.target.value as WaitCategory | "")}
          placeholder={a.waitAllCategories}
          options={CATEGORIES.map((c) => ({ value: c, label: acc.categories[c] }))}
        />
      </Field>
      <Field label={a.waitCohort} hint={a.inviteCohortHint}>
        <Input value={cohort} onChange={(e) => setCohort(e.target.value.trim().toLowerCase())} />
      </Field>
      <DataTable
        label={a.waitTitle}
        columns={columns}
        rows={rows}
        rowKey={(r) => r.userId ?? `site:${r.email}`}
        rowTone={(r) => (r.status === "waiting" ? undefined : "muted")}
        empty={<EmptyState title={a.waitNone} />}
      />
      <RequestCap reload={reload} />
      {confirmDialog}
    </Section>
  );
}

/** How many requests an hour the site takes in all (a reel that spreads: raise it). */
function RequestCap({ reload }: { reload: number }) {
  const toast = useToast();
  const beta = useLoad(adminBetaSettings, [reload]);
  const [cap, setCap] = useState("");
  const [error, setError] = useState("");
  const current = beta.data?.requestCap;
  useEffect(() => {
    if (current !== undefined) setCap(String(current));
  }, [current]);
  if (current === undefined) return null;
  const save = async () => {
    const n = Number(cap);
    if (!Number.isInteger(n) || n < 0 || n > 10000) return setError(a.requestCapInvalid);
    setError("");
    try {
      await adminRequestCap(n);
      toast(a.requestCapSaved);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Field label={a.requestCap} hint={a.requestCapHint} error={error || undefined}>
      <Input inputMode="numeric" value={cap} onChange={(e) => setCap(e.target.value)} onBlur={() => void save()} />
    </Field>
  );
}

// ── Panoramica ──────────────────────────────────────────────────────────

function OverviewView() {
  const [days, setDays] = useState("7");
  const overview = useLoad(() => adminOverview(Number(days)), [days]);
  const testers = useLoad(adminTesters, []);
  const o = overview.data;
  if (overview.error) return <Notice tone="error">{a.loadError(overview.error)}</Notice>;
  if (!o) return <Notice>{it.modules.loading}</Notice>;
  return (
    <>
      <Segmented
        label={a.period}
        value={days}
        onChange={setDays}
        options={[7, 28, 90].map((d) => ({ value: String(d), label: a.periods[d]! }))}
      />
      <Numbers o={o} />
      <Split
        wide
        aside={
          <Section title={a.productsTitle} intro={a.productsIntro}>
            {(["train", "board", "ai", "squad"] as const).map((p) => (
              <Meter
                key={p}
                label={a.products[p]}
                value={o.products[p]}
                max={o.testers}
                display={a.nOfM(o.products[p], o.testers)}
                product={p === "ai" ? "slate" : p}
              />
            ))}
          </Section>
        }
      >
        <Daily o={o} />
      </Split>
      <Split
        wide
        aside={
          <Section title={a.watchTitle}>
            <Watch testers={testers.data ?? []} errors24={o.errors24} />
          </Section>
        }
      >
        <Cohorts o={o} />
      </Split>
      <SurveySection />
      <PublicBeta />
      <AiCosts />
    </>
  );
}

/** The ISO end of a day in Rome (23:59:59 of `day`), as the database keeps the end of the beta. */
const endOfDay = (day: string) => new Date(`${day}T23:59:59`).toISOString();

/**
 * The public beta (docs/PIANO_BETA_PUBBLICA.md, block 4): open or closed for new organisations, the end of the `beta` rights
 * (applied at once to all of them) and the monthly AI credits per person.
 */
function PublicBeta() {
  const toast = useToast();
  const [reload, setReload] = useState(0);
  const beta = useLoad(adminBetaSettings, [reload]);
  const [open, setOpen] = useState(true);
  const [until, setUntil] = useState("");
  const [credits, setCredits] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const d = beta.data;
  useEffect(() => {
    if (!d) return;
    setOpen(d.open);
    setUntil(d.until ? isoDay(d.until) : "");
    setCredits(String(d.aiCredits));
  }, [d]);
  if (beta.error) return <Notice tone="error">{a.loadError(beta.error)}</Notice>;
  if (!d) return null;
  const save = async () => {
    const n = Number(credits);
    if (!Number.isInteger(n) || n < 0 || n > 1000) return setError(a.betaCreditsInvalid);
    setBusy(true);
    setError("");
    try {
      await adminBetaSet(open, until ? endOfDay(until) : null, n);
      toast(a.betaSaved);
      setReload((x) => x + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const setMode = async (mode: AccessMode) => {
    if (mode === d.accessMode || busy) return;
    setBusy(true);
    try {
      await adminBetaAccess(mode);
      toast(a.accessSaved(mode === "open"));
      setReload((x) => x + 1);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section title={a.betaTitle} intro={a.betaIntro(d.orgs)}>
      <Field label={a.accessMode} hint={a.accessModeHint}>
        <Segmented
          label={a.accessMode}
          value={d.accessMode}
          onChange={(m) => void setMode(m as AccessMode)}
          options={(["invite", "open"] as const).map((m) => ({ value: m, label: a.accessModes[m] }))}
        />
      </Field>
      <Switch checked={open} onChange={setOpen} label={a.betaOpen} />
      <Field label={a.betaUntil} hint={a.betaUntilHint}>
        <DateField value={until} onChange={setUntil} aria-label={a.betaUntil} />
      </Field>
      <Field label={a.betaCredits} hint={a.betaCreditsHint} error={error || undefined}>
        <Input inputMode="numeric" value={credits} onChange={(e) => setCredits(e.target.value)} />
      </Field>
      <p>
        <Button disabled={busy} onClick={() => void save()}>
          {a.betaSave}
        </Button>
      </p>
    </Section>
  );
}

/** «2027-06-30» of an ISO time, in the calendar day of this browser (the admin is in Rome). */
const isoDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const euro = (n: number) => n.toLocaleString("it-IT", { style: "currency", currency: "EUR" });

/** What the AI cost this month, by plan, and the cap of the free plan (migration 20261125150000_ai_credits). */
function AiCosts() {
  const toast = useToast();
  const [reload, setReload] = useState(0);
  const ai = useLoad(adminAiOverview, [reload]);
  const [cap, setCap] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const d = ai.data;
  useEffect(() => {
    if (d) setCap(String(d.freeCapEur).replace(".", ","));
  }, [d]);
  if (ai.error) return <Notice tone="error">{a.loadError(ai.error)}</Notice>;
  if (!d) return null;
  const save = async () => {
    const eur = Number(cap.replace(",", "."));
    if (!Number.isFinite(eur) || eur < 0 || eur > 10000) return setError(a.aiCapInvalid);
    setBusy(true);
    setError("");
    try {
      await adminAiSetCap(eur);
      toast(a.aiCapSaved);
      setReload((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const plans = ["free", "pro", "club", "admin", "other"].filter((p) => d.byPlan[p]);
  return (
    <Section title={a.aiTitle} intro={`${a.aiIntro} ${a.aiResets(dmy(d.resets).slice(0, 5))}`}>
      <Meter
        label={a.aiFree}
        value={Math.min(d.freeSpentEur, d.freeCapEur)}
        max={Math.max(d.freeCapEur, 0.01)}
        display={a.aiSpent(euro(d.freeSpentEur), euro(d.freeCapEur))}
        product="slate"
      />
      {plans.length > 0 && (
        <StatGrid>
          {plans.map((p) => (
            <Stat
              key={p}
              value={euro(d.byPlan[p]!.costEur)}
              label={`${a.aiPlans[p] ?? p} · ${a.aiPlanUnit(d.byPlan[p]!.requests, d.byPlan[p]!.users)}`}
            />
          ))}
        </StatGrid>
      )}
      <Field label={a.aiCap} hint={a.aiCapHint} error={error || undefined}>
        <Input inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value)} />
      </Field>
      <p>
        <Button disabled={busy} onClick={() => void save()}>
          {a.aiCapSave}
        </Button>
      </p>
    </Section>
  );
}

function Numbers({ o }: { o: Overview }) {
  return (
    <StatGrid>
      <Stat
        value={o.active}
        unit={a.ofTotal(o.testers)}
        label={`${a.activeTesters(o.days)} (${a.deltaShort(o.active - o.activePrev)})`}
        tone={o.active >= o.activePrev ? "ok" : "warn"}
      />
      <Stat
        value={o.activated}
        unit={o.testers ? `${Math.round((100 * o.activated) / o.testers)}%` : undefined}
        label={a.activated}
      />
      <Stat value={o.feedbackNew} label={a.feedbackNew} />
      <Stat
        value={o.errors24}
        unit={a.errorUsers(o.errorUsers24)}
        label={a.errors24}
        tone={o.errors24 ? "out" : "neutral"}
      />
    </StatGrid>
  );
}

function Daily({ o }: { o: Overview }) {
  const max = Math.max(1, ...o.daily.map((d) => d.n));
  const ticks = o.daily.filter((_, i) => i % 7 === 0).map((d) => dmy(d.day).slice(0, 5));
  return (
    <Section title={a.dailyTitle} intro={`${a.dailyIntro} ${a.sunday}`}>
      <Bars
        label={a.dailyLabel(max)}
        max={max}
        ticks={[...ticks, a.today]}
        bars={o.daily.map((d) => ({ key: d.day, value: d.n, highlight: new Date(`${d.day}T12:00:00`).getDay() === 0 }))}
      />
    </Section>
  );
}

function Cohorts({ o }: { o: Overview }) {
  type Row = Overview["cohorts"][number];
  const columns: Column<Row>[] = [
    { key: "week", header: a.cohortWeek, primary: true, cell: (r) => dmy(r.week) },
    { key: "n", header: a.cohortN, numeric: true, cell: (r) => r.n },
    ...[0, 1, 2, 3, 4].map((k): Column<Row> => ({
      key: `s${k}`,
      header: a.cohortCell(k),
      numeric: true,
      cell: (r) => (r.cells[k] === null || r.cells[k] === undefined ? "" : `${r.cells[k]}%`),
    })),
  ];
  return (
    <Section title={a.cohortsTitle} intro={a.cohortsIntro}>
      <DataTable label={a.cohortsTitle} columns={columns} rows={o.cohorts} rowKey={(r) => r.week} empty={<p>—</p>} />
    </Section>
  );
}

function Watch({ testers, errors24 }: { testers: readonly TesterRow[]; errors24: number }) {
  const list = watchList(testers, errors24, new Date());
  if (!list.length) return <p className="muted">{a.watchEmpty}</p>;
  return (
    <RowList label={a.watchTitle}>
      {list.map((w, i) =>
        w.kind === "errors" ? (
          <ListRow
            key="errors"
            href="#/admin/errori"
            leading={<StatusDot status="out" label="" />}
            title={a.watchErrors(w.errors ?? 0)}
            trailing={a.errors}
          />
        ) : (
          <ListRow
            key={w.userId ?? i}
            href={`#/admin/tester/${w.userId}`}
            leading={<StatusDot status={w.kind === "stopped" ? "out" : "warn"} label="" />}
            title={w.kind === "stopped" ? a.watchStopped(w.name ?? "", w.days ?? null) : a.watchDeclining(w.name ?? "")}
            meta={w.next ? a.stepAt(a.steps[w.next]) : undefined}
            trailing={a.open}
          />
        ),
      )}
    </RowList>
  );
}

// ── Tester ──────────────────────────────────────────────────────────────

type StateFilter = "all" | "active" | "new" | "declining" | "stopped";

function TestersView() {
  const { data, error } = useLoad(adminTesters, []);
  const [query, setQuery] = useState("");
  const [state, setState] = useState<StateFilter>("all");
  const [cohort, setCohort] = useState("");
  const [origin, setOrigin] = useState("");
  const now = useMemo(() => new Date(), []);
  const rows = useMemo(() => (data ?? []).map((t) => ({ ...t, state: testerState(t, now) })), [data, now]);
  type Row = (typeof rows)[number];
  const cohorts = [...new Set(rows.map((r) => r.cohort))].sort();
  const origins = [...new Set(rows.map((r) => r.origin ?? "-"))].sort();
  const count = (s: StateFilter) => (s === "all" ? rows.length : rows.filter((r) => r.state === s).length);
  const q = query.trim().toLowerCase();
  const shown = rows.filter(
    (r) =>
      (state === "all" || r.state === state) &&
      (!cohort || r.cohort === cohort) &&
      (!origin || (r.origin ?? "-") === origin) &&
      (!q || [r.name, r.email, ...r.orgs].some((x) => x.toLowerCase().includes(q))),
  );

  const columns: Column<Row>[] = [
    {
      key: "tester",
      header: a.cols.tester,
      primary: true,
      cell: (r) => (
        <Summary
          title={<TextLink href={`#/admin/tester/${r.userId}`}>{r.name}</TextLink>}
          meta={[...r.orgs, r.cohort, r.optedOut ? a.optedOut : ""].filter(Boolean).join(" · ")}
        />
      ),
    },
    {
      key: "state",
      header: a.cols.state,
      cell: (r) => <StatusDot status={STATUS[r.state]} label={a.states[r.state]} />,
    },
    { key: "origin", header: a.cols.origin, cell: (r) => originLabel(r.origin, r.originDetail) },
    { key: "last", header: a.cols.lastSeen, cell: (r) => when(r.lastSeen, now) },
    {
      key: "days",
      header: a.cols.days,
      cell: (r) => <ActivityStrip days={r.days} label={a.daysLabel(r.activeDays)} />,
    },
    { key: "steps", header: a.cols.steps, cell: stepTrack },
    {
      key: "products",
      header: a.cols.products,
      cell: (r) => r.products.map((p) => a.eventProducts[p]).join(" · ") || "—",
    },
    { key: "devices", header: a.cols.devices, cell: (r) => r.devices.map((d) => a.devices[d]).join(", ") || "—" },
    { key: "feedback", header: a.cols.feedback, numeric: true, cell: (r) => r.feedbackOpen || "—" },
  ];

  if (error) return <Notice tone="error">{a.loadError(error)}</Notice>;
  if (!data) return <Notice>{it.modules.loading}</Notice>;
  return (
    <>
      <Field label={a.search}>
        <Input
          type="search"
          placeholder={a.searchPlaceholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </Field>
      <Segmented
        label={a.state}
        value={state}
        onChange={setState}
        options={(["all", "active", "new", "declining", "stopped"] as const).map((s) => ({
          value: s,
          label: `${s === "all" ? a.all : a.states[s]} · ${count(s)}`,
        }))}
      />
      <Field label={a.cohort}>
        <Select
          value={cohort}
          onChange={(e) => setCohort(e.target.value)}
          placeholder={a.allCohorts}
          options={cohorts.map((c) => ({ value: c, label: c }))}
        />
      </Field>
      <Field label={a.origin}>
        <Select
          value={origin}
          onChange={(e) => setOrigin(e.target.value)}
          placeholder={a.allOrigins}
          options={origins.map((o) => ({
            value: o,
            label: `${o === "-" ? a.originUnknown : a.origins[o as keyof typeof a.origins]} · ${rows.filter((r) => (r.origin ?? "-") === o).length}`,
          }))}
        />
      </Field>
      <DataTable
        label={a.testers}
        columns={columns}
        rows={shown}
        rowKey={(r) => r.userId}
        empty={<EmptyState title={a.noTesters} />}
        rowTone={(r) => (r.state === "stopped" ? "warn" : r.state === "left" ? "muted" : undefined)}
      />
      <p className="muted">{a.stepsLegend}</p>
    </>
  );
}

// ── Scheda del tester ───────────────────────────────────────────────────

function TesterView({ userId }: { userId: string }) {
  const [reload, setReload] = useState(0);
  const { data, error } = useLoad(() => adminTester(userId), [userId, reload]);
  if (error) return <Notice tone="error">{a.loadError(error)}</Notice>;
  if (!data) return <Notice>{it.modules.loading}</Notice>;
  const p = data.profile;
  const now = new Date();
  const state = testerState(
    {
      status: p.status,
      joinedAt: p.joinedAt,
      lastSeen: data.timeline[0]?.at ?? p.lastSignIn,
      activeDays: data.heat.slice(-14).filter((d) => d.n > 0).length,
    },
    now,
  );
  const orgLine = data.orgs.map((o) => [o.name, ...o.teams].join(" · ")).join(" — ");

  return (
    <>
      <TextLink href="#/admin/tester">← {a.back}</TextLink>
      <PageHeader
        eyebrow={a.eyebrow}
        title={p.name}
        meta={
          <>
            <StatusDot status={STATUS[state]} label={a.states[state]} /> {p.email} · {orgLine} · {p.cohort} ·{" "}
            {a.joined(dmy(p.joinedAt), a.sources[p.source])} ·{" "}
            {p.noticeSeenAt ? a.noticeSeen(dmy(p.noticeSeenAt)) : a.noticeNotSeen}
            {p.optedOutAt ? ` · ${a.optedOut}` : ""}
            {p.origin ? ` · ${a.originLine(originLabel(p.origin, p.originDetail))}` : ""}
          </>
        }
        actions={<ButtonLink href={`mailto:${p.email}`}>{a.write}</ButtonLink>}
      />

      <Split
        aside={
          <Section title={a.stepsTitle}>
            <RowList label={a.stepsTitle}>
              {STEP_KEYS.map((k) => (
                <ListRow
                  key={k}
                  leading={<StatusDot status={data.steps[k] ? "ok" : "none"} label="" />}
                  title={a.steps[k]}
                  trailing={data.steps[k] ? dmy(data.steps[k]!) : "—"}
                />
              ))}
            </RowList>
          </Section>
        }
      >
        <Section title={a.countsTitle} intro={a.countsIntro}>
          <StatGrid>
            {(Object.keys(a.counts) as (keyof typeof a.counts)[]).map((k) => (
              <Stat key={k} value={data.counts[k]} label={a.counts[k]} />
            ))}
          </StatGrid>
          <RowList label={a.rights}>
            {data.orgs.map((o) => (
              <ListRow
                key={o.name}
                title={o.name}
                meta={
                  o.rights.length
                    ? o.rights.map((r) => `${r.module} ${r.active ? (a.tiers[r.tier] ?? r.tier) : a.off}`).join(" · ")
                    : a.noRights
                }
              />
            ))}
          </RowList>
        </Section>
      </Split>

      <Split
        aside={
          <Section title={a.featuresTitle}>
            {data.features.length ? (
              data.features
                .slice(0, 10)
                .map((f) => (
                  <Meter
                    key={f.name}
                    label={a.events[f.name] ?? f.name}
                    value={f.n}
                    max={data.features[0]!.n}
                    product={
                      productOf(f.name) === "other" || productOf(f.name) === "ai"
                        ? "slate"
                        : (productOf(f.name) as "train")
                    }
                  />
                ))
            ) : (
              <p className="muted">{a.featuresEmpty}</p>
            )}
            {data.devices.length > 0 && (
              <p className="muted">
                {a.devicesTitle}:{" "}
                {data.devices
                  .map((d) => `${a.devices[d.device]}${d.standalone ? ` (${a.installed})` : ""} ${d.n}`)
                  .join(" · ")}
              </p>
            )}
          </Section>
        }
      >
        <Section title={a.heatTitle} intro={a.heatIntro}>
          <HeatGrid
            label={a.heatLabel(data.heat.filter((d) => d.n > 0).length)}
            weekdays={a.weekdaysShort}
            levels={heatLevels(fromMonday(data.heat).map((d) => d.n))}
          />
        </Section>
      </Split>

      <Section title={a.timelineTitle} intro={a.timelineIntro}>
        {data.timeline.length ? (
          visits(data.timeline).map((v) => {
            const title = a.visit(
              dayOf(v.from, now),
              hm(v.from),
              hm(v.to),
              v.minutes,
              v.device ? a.devices[v.device] : "—",
            );
            return (
              <RowList key={v.session} label={title}>
                <ListRow title={<b>{title}</b>} />
                {v.events.map((e, i) => (
                  <ListRow
                    key={`${e.at}-${i}`}
                    leading={hm(e.at)}
                    title={eventLabel(e.name, e.props)}
                    meta={a.eventProducts[productOf(e.name)] || undefined}
                  />
                ))}
              </RowList>
            );
          })
        ) : (
          <p className="muted">{a.timelineEmpty}</p>
        )}
      </Section>

      <Split
        aside={
          <Section title={a.errorsTitle}>
            {data.errors.length ? (
              <RowList label={a.errorsTitle}>
                {data.errors.map((e) => (
                  <ListRow key={e.fingerprint} title={e.message} meta={`${a.errorTimes(e.n)} · ${when(e.last, now)}`} />
                ))}
              </RowList>
            ) : (
              <p className="muted">{a.errorsEmpty}</p>
            )}
          </Section>
        }
      >
        <Section title={a.feedbackTitle}>
          {data.feedback.length ? (
            <RowList label={a.feedbackTitle}>
              {data.feedback.map((f) => (
                <ListRow
                  key={f.id}
                  title={f.body}
                  meta={[it.beta.kinds[f.kind], when(f.at, now), f.route ?? "", it.beta.status[f.status]]
                    .filter(Boolean)
                    .join(" · ")}
                />
              ))}
            </RowList>
          ) : (
            <p className="muted">{a.feedbackEmpty}</p>
          )}
        </Section>
      </Split>
      <TesterSurvey userId={userId} />
      <Grants detail={data} onSaved={() => setReload((n) => n + 1)} />
      <Manage detail={data} onSaved={() => setReload((n) => n + 1)} />
    </>
  );
}

function Manage({ detail, onSaved }: { detail: TesterDetail; onSaved: () => void }) {
  const toast = useToast();
  const p = detail.profile;
  const [cohort, setCohort] = useState(p.cohort);
  const [status, setStatus] = useState(p.status);
  const [note, setNote] = useState(p.note ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await adminSetTester(p.userId, { cohort, status, note });
      toast(a.saved);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section title={a.manage}>
      <Field label={a.cohort} error={error || undefined}>
        <Input value={cohort} maxLength={30} onChange={(e) => setCohort(e.target.value)} />
      </Field>
      <Field label={a.statusLabel}>
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
          options={(["active", "paused", "left"] as const).map((s) => ({ value: s, label: a.testerStatus[s] }))}
        />
      </Field>
      <Field label={a.noteLabel}>
        <TextArea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <p>
        <Button variant="primary" disabled={busy} onClick={() => void save()}>
          {a.save}
        </Button>
      </p>
    </Section>
  );
}

// ── P2: modules, features, funnel, inbox, errors ────────────────────────

const GRANT_MODULES: readonly GrantModule[] = ["train", "board", "squad"];

function Grants({ detail, onSaved }: { detail: TesterDetail; onSaved: () => void }) {
  const toast = useToast();
  const orgs = detail.orgs.filter((o) => o.id);
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  if (!orgs.length) return null;
  const key = (org: string, m: GrantModule) => `${org}|${m}`;
  const apply = async (org: string) => {
    setError("");
    try {
      for (const m of GRANT_MODULES) {
        const v = choice[key(org, m)];
        if (v === undefined) continue;
        await adminGrant(org, m, v === "" ? null : (v as GrantTier));
      }
      setChoice({});
      toast(a.grantDone);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Section title={a.grantTitle} intro={a.grantIntro}>
      {error && <Notice tone="error">{error}</Notice>}
      {orgs.map((o) => (
        <Card key={o.id} title={o.name}>
          {GRANT_MODULES.map((m) => {
            const right = o.rights.find((r) => r.module === m);
            const manual = right?.source === "manual";
            return (
              <Field
                key={m}
                label={a.grantModules[m]}
                hint={
                  right
                    ? a.grantCurrent(
                        right.active ? (a.tiers[right.tier] ?? right.tier) : a.off,
                        manual,
                        right.source === "beta",
                      )
                    : a.off
                }
              >
                <Select
                  value={choice[key(o.id!, m)] ?? (manual ? right!.tier : "")}
                  onChange={(e) => setChoice((c) => ({ ...c, [key(o.id!, m)]: e.target.value }))}
                  options={[
                    { value: "", label: a.grantPlan },
                    ...(["free", "pro", "club"] as const).map((tier) => ({
                      value: tier,
                      label: a.tiers[tier] ?? tier,
                    })),
                  ]}
                />
              </Field>
            );
          })}
          <p>
            <Button variant="primary" onClick={() => void apply(o.id!)}>
              {a.grantApply}
            </Button>
          </p>
        </Card>
      ))}
    </Section>
  );
}

function FeaturesView() {
  const [days, setDays] = useState("28");
  const { data, error } = useLoad(() => adminFeatures(Number(days)), [days]);
  if (error) return <Notice tone="error">{a.loadError(error)}</Notice>;
  if (!data) return <Notice>{it.modules.loading}</Notice>;
  type Row = Features["features"][number];
  const unused = data.features.filter((f) => f.users === 0).length;
  const columns: Column<Row>[] = [
    { key: "name", header: a.featureCols.name, primary: true, cell: (r) => a.events[r.name] ?? r.name },
    { key: "product", header: a.featureCols.product, cell: (r) => a.eventProducts[productOf(r.name)] || "—" },
    {
      key: "users",
      header: a.featureCols.users,
      cell: (r) => (
        <Meter
          label=""
          value={r.users}
          max={data.testers}
          display={a.nOfM(r.users, data.testers)}
          product={
            productOf(r.name) === "train" || productOf(r.name) === "board" || productOf(r.name) === "squad"
              ? (productOf(r.name) as GrantModule)
              : "slate"
          }
        />
      ),
    },
    { key: "total", header: a.featureCols.total, numeric: true, cell: (r) => r.total },
    { key: "median", header: a.featureCols.median, numeric: true, cell: (r) => String(r.median).replace(".", ",") },
  ];
  return (
    <>
      <Segmented
        label={a.period}
        value={days}
        onChange={setDays}
        options={[7, 28, 90].map((d) => ({ value: String(d), label: a.periods[d]! }))}
      />
      <Section title={a.features} intro={a.featuresIntro}>
        {unused > 0 && <Notice tone="warn">{a.featuresUnused(unused)}</Notice>}
        <DataTable
          label={a.features}
          columns={columns}
          rows={data.features}
          rowKey={(r) => r.name}
          rowTone={(r) => (r.users === 0 ? "warn" : undefined)}
        />
      </Section>
    </>
  );
}

function FunnelView() {
  const { data, error } = useLoad(adminTesters, []);
  const [cohort, setCohort] = useState("");
  if (error) return <Notice tone="error">{a.loadError(error)}</Notice>;
  if (!data) return <Notice>{it.modules.loading}</Notice>;
  const cohorts = [...new Set(data.map((t) => t.cohort))].sort();
  const rows = data.filter((t) => t.status !== "left" && (!cohort || t.cohort === cohort));
  const steps = funnel(rows);
  return (
    <>
      <Field label={a.cohort}>
        <Select
          value={cohort}
          onChange={(e) => setCohort(e.target.value)}
          placeholder={a.allCohorts}
          options={cohorts.map((c) => ({ value: c, label: c }))}
        />
      </Field>
      <Section title={a.funnel} intro={a.funnelIntro}>
        {steps.map((st, i) => {
          const next = steps[i + 1];
          const lost = next ? st.reached - next.reached : 0;
          return (
            <div key={st.key}>
              <Meter
                label={a.steps[st.key]}
                value={st.reached}
                max={rows.length}
                display={a.nOfM(st.reached, rows.length)}
                product={st.key === "weekPlanned" ? "train" : "slate"}
              />
              <p className="muted">
                {[a.funnelDays(st.medianDays), lost > 0 ? a.funnelLost(lost) : ""].filter(Boolean).join(" · ")}
              </p>
            </div>
          );
        })}
      </Section>
    </>
  );
}

const INBOX_STATUSES: readonly FeedbackStatus[] = ["new", "read", "in_progress", "done", "dismissed"];

function InboxView() {
  const toast = useToast();
  const [ask, confirmDialog] = useConfirm();
  const [status, setStatus] = useState<FeedbackStatus | "all">("new");
  const [reload, setReload] = useState(0);
  const { data, error } = useLoad(() => adminInbox(status === "all" ? null : status), [status, reload]);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = data?.find((f) => f.id === openId) ?? null;
  if (error) return <Notice tone="error">{a.loadError(error)}</Notice>;
  if (!data) return <Notice>{it.modules.loading}</Notice>;
  return (
    <>
      <Segmented
        label={a.inboxFilter}
        value={status}
        onChange={(v) => {
          setStatus(v);
          setOpenId(null);
        }}
        options={[
          { value: "all" as const, label: a.inboxAll },
          ...INBOX_STATUSES.map((x) => ({ value: x, label: a.inboxStatus[x] })),
        ]}
      />
      <Split
        aside={
          open ? (
            <InboxItemView
              key={open.id}
              item={open}
              onSaved={(msg) => {
                toast(msg);
                setReload((n) => n + 1);
              }}
              onDelete={async () => {
                if (!(await ask(a.inboxDeleteConfirm, { danger: true }))) return;
                await adminDeleteFeedback(open.id);
                toast(a.inboxDeleted);
                setOpenId(null);
                setReload((n) => n + 1);
              }}
            />
          ) : (
            <p className="muted">{a.inboxPick}</p>
          )
        }
      >
        {data.length ? (
          <RowList label={a.inbox}>
            {data.map((f) => (
              <ListRow
                key={f.id}
                leading={
                  <StatusDot status={f.kind === "problem" ? "out" : f.status === "new" ? "warn" : "none"} label="" />
                }
                title={
                  <button type="button" className="link" onClick={() => setOpenId(f.id)} aria-pressed={f.id === openId}>
                    {f.body}
                  </button>
                }
                meta={[it.beta.kinds[f.kind], a.inboxFrom(f.name, when(f.at)), it.beta.status[f.status]].join(" · ")}
              />
            ))}
          </RowList>
        ) : (
          <EmptyState title={a.inboxEmpty} />
        )}
      </Split>
      {confirmDialog}
    </>
  );
}

function InboxItemView({
  item,
  onSaved,
  onDelete,
}: {
  item: InboxItem;
  onSaved: (msg: string) => void;
  onDelete: () => Promise<void>;
}) {
  const [reply, setReply] = useState(item.reply ?? "");
  const [status, setStatus] = useState<FeedbackStatus>(item.status === "new" ? "read" : item.status);
  const [shot, setShot] = useState<string | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (item.screenshot) void screenshotUrl(item.screenshot).then(setShot, () => setShot(null));
  }, [item.screenshot]);
  const save = async (next: FeedbackStatus) => {
    setError("");
    try {
      await adminAnswer(item.id, next, reply);
      onSaved(a.inboxSaved);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Section title={it.beta.kinds[item.kind]}>
      <p className="muted">
        <TextLink href={`#/admin/tester/${item.userId}`}>{item.name}</TextLink> · {when(item.at)}
      </p>
      <p>{item.body}</p>
      <RowList label={a.inbox}>
        <ListRow title={a.inboxPage} trailing={item.route ?? "—"} />
        <ListRow title={a.inboxVersion} trailing={item.version ?? "—"} />
        <ListRow title={a.inboxDevice} trailing={item.device ? a.devices[item.device] : "—"} />
      </RowList>
      {item.screenshot ? (
        shot ? (
          <a href={shot} target="_blank" rel="noreferrer">
            <img src={shot} alt={a.inboxScreenshot} style={{ width: "100%", height: "auto" }} />
          </a>
        ) : (
          <p className="muted">{a.inboxScreenshot}</p>
        )
      ) : (
        <p className="muted">{a.inboxNoScreenshot}</p>
      )}
      <Field label={a.inboxReply} error={error || undefined}>
        <TextArea rows={4} maxLength={2000} value={reply} onChange={(e) => setReply(e.target.value)} />
      </Field>
      <Field label={a.inboxNewStatus}>
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value as FeedbackStatus)}
          options={INBOX_STATUSES.map((x) => ({ value: x, label: it.beta.status[x] }))}
        />
      </Field>
      <p>
        <Button variant="primary" onClick={() => void save(status)}>
          {a.inboxSave}
        </Button>{" "}
        <Button variant="danger" onClick={() => void onDelete()}>
          {a.inboxDelete}
        </Button>
      </p>
    </Section>
  );
}

function ErrorsView() {
  const [days, setDays] = useState("7");
  const { data, error } = useLoad(() => adminErrors(Number(days)), [days]);
  const [openId, setOpenId] = useState<string | null>(null);
  if (error) return <Notice tone="error">{a.loadError(error)}</Notice>;
  if (!data) return <Notice>{it.modules.loading}</Notice>;
  const now = new Date();
  const open = data.find((e) => e.fingerprint === openId) ?? null;
  const columns: Column<ErrorGroup>[] = [
    {
      key: "message",
      header: a.errorCols.message,
      primary: true,
      cell: (e) => (
        <Summary
          title={
            <button
              type="button"
              className="link"
              onClick={() => setOpenId(e.fingerprint === openId ? null : e.fingerprint)}
            >
              {now.getTime() - new Date(e.first).getTime() < 86_400_000 ? `${a.errorNew} · ` : ""}
              {e.message}
            </button>
          }
          meta={a.errorWhere(e.routes.join(", "), e.browsers.join(", "))}
        />
      ),
    },
    { key: "n", header: a.errorCols.n, numeric: true, cell: (e) => e.n },
    { key: "users", header: a.errorCols.users, numeric: true, cell: (e) => e.users },
    { key: "versions", header: a.errorCols.versions, cell: (e) => e.versions.join(", ") || "—" },
    { key: "last", header: a.errorCols.last, cell: (e) => when(e.last, now) },
  ];
  return (
    <>
      <Segmented
        label={a.period}
        value={days}
        onChange={setDays}
        options={[7, 28, 90].map((d) => ({ value: String(d), label: a.periods[d]! }))}
      />
      <Section title={a.errors} intro={a.errorsIntro}>
        <DataTable
          label={a.errors}
          columns={columns}
          rows={data}
          rowKey={(e) => e.fingerprint}
          empty={<EmptyState title={a.errorsNone} />}
          rowTone={(e) => (now.getTime() - new Date(e.first).getTime() < 86_400_000 ? "warn" : undefined)}
        />
      </Section>
      {open && (
        <Section title={open.message} intro={a.errorFirst(when(open.first, now))}>
          <RowList label={a.errorTrail}>
            {open.trail.map((ev, i) => (
              <ListRow key={i} leading={hm(ev.at)} title={eventLabel(ev.name, ev.props)} meta={ev.route ?? undefined} />
            ))}
          </RowList>
          {open.stack && (
            <Field label={a.errorStack}>
              <TextArea readOnly rows={6} value={open.stack} />
            </Field>
          )}
        </Section>
      )}
    </>
  );
}

// ── P3: the question after 14 days ──────────────────────────────────────

function SurveySection() {
  const { data } = useLoad(adminSurvey, []);
  if (!data) return null;
  return (
    <Section title={a.surveyTitle} intro={a.surveyIntro}>
      {data.answered === 0 ? (
        <p className="muted">{a.surveyNone}</p>
      ) : (
        <Split
          aside={
            <RowList label={a.surveyTitle}>
              {data.answers
                .filter((x) => x.reason)
                .slice(0, 8)
                .map((x) => (
                  <ListRow
                    key={x.userId}
                    href={`#/admin/tester/${x.userId}`}
                    title={x.reason}
                    meta={`${x.name} · ${a.surveyScore(x.score)} · ${when(x.at)}`}
                  />
                ))}
            </RowList>
          }
        >
          <StatGrid>
            <Stat
              value={data.average === null ? "—" : String(data.average).replace(".", ",")}
              unit="/ 5"
              label={a.surveyAverage}
              tone={(data.average ?? 0) >= 4 ? "ok" : (data.average ?? 0) >= 3 ? "neutral" : "warn"}
            />
          </StatGrid>
          <p className="muted">{a.surveyAnswered(data.answered, data.eligible)}</p>
          {data.distribution.map((n, i) => (
            <Meter
              key={i}
              label={`${i + 1} · ${it.beta.surveyScale[i]}`}
              value={n}
              max={data.answered}
              display={a.surveyCount(n)}
              product={i >= 3 ? "train" : "slate"}
            />
          ))}
        </Split>
      )}
    </Section>
  );
}

function TesterSurvey({ userId }: { userId: string }) {
  const { data } = useLoad(adminSurvey, [userId]);
  const mine: Survey["answers"][number] | undefined = data?.answers.find((x) => x.userId === userId);
  if (!mine) return null;
  return (
    <Section title={a.surveyTitle}>
      <Summary
        title={`${a.surveyScore(mine.score)} · ${it.beta.surveyScale[mine.score - 1]}`}
        meta={[mine.reason, when(mine.at)].filter(Boolean).join(" · ")}
      />
    </Section>
  );
}
