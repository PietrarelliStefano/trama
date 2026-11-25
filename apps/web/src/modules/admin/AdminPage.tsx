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
  DataTable,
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
  Tabs,
  TextArea,
  TextLink,
  useToast,
  type Column,
  type Status,
} from "@trama/ui";
import { useEffect, useMemo, useState } from "react";
import { it } from "../../it";
import { useBeta } from "../../beta/beta";
import {
  adminOverview,
  adminSetTester,
  adminTester,
  adminTesters,
  STEP_KEYS,
  type Overview,
  type TesterDetail,
  type TesterRow,
} from "../../beta/api";
import {
  activated,
  fromMonday,
  heatLevels,
  productOf,
  stepsDone,
  testerState,
  visits,
  watchList,
  type TesterState,
} from "../../beta/logic";
import { SuiteNav } from "../../SuiteNav";
import { dmy, eventLabel, hm, when } from "./format";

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

export default function AdminPage() {
  const hash = useHash();
  const beta = useBeta();
  const detail = /^#\/admin\/tester\/([\w-]+)/.exec(hash)?.[1];
  const view = detail ? "tester" : hash.startsWith("#/admin/tester") ? "testers" : "overview";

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
              <PageHeader eyebrow={a.eyebrow} title={view === "overview" ? a.overview : a.testers} meta={a.excluded} />
              <Tabs
                label={a.navLabel}
                value={view}
                tabs={[
                  { value: "overview", label: a.overview, href: "#/admin" },
                  { value: "testers", label: a.testers, href: "#/admin/tester" },
                ]}
              />
            </>
          )}
          {view === "overview" && <OverviewView />}
          {view === "testers" && <TestersView />}
          {view === "tester" && detail && <TesterView key={detail} userId={detail} />}
        </Stack>
      )}
    </div>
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
    </>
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
          <ListRow key="errors" leading={<StatusDot status="out" label="" />} title={a.watchErrors(w.errors ?? 0)} />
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
  const now = useMemo(() => new Date(), []);
  const rows = useMemo(() => (data ?? []).map((t) => ({ ...t, state: testerState(t, now) })), [data, now]);
  type Row = (typeof rows)[number];
  const cohorts = [...new Set(rows.map((r) => r.cohort))].sort();
  const count = (s: StateFilter) => (s === "all" ? rows.length : rows.filter((r) => r.state === s).length);
  const q = query.trim().toLowerCase();
  const shown = rows.filter(
    (r) =>
      (state === "all" || r.state === state) &&
      (!cohort || r.cohort === cohort) &&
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
