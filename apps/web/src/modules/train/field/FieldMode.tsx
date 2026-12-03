/**
 * Field mode (Train F6, docs/TRAIN_STAGIONE_E_GIOCATORI.md §2 F6): the session of the day on a phone or an
 * iPad, standing on the pitch. Light theme, large targets, screen kept on. Works without network: the session
 * is kept on the device when opened online, every action goes into a queue and is applied once when the
 * network is back (`apply_field_ops`). On the device only the session's data, never wellness.
 */
import type { Team } from "@trama/core-data";
import { playerName } from "@trama/core-data";
import { readSessionDoc, type SessionDoc } from "@trama/method";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { it } from "../../../it";
import { core } from "../../../store";
import { PlayerHost } from "../../board/hosts";
import { exerciseBoard } from "../exercises";
import { DetailText } from "../ExerciseView";
import { Select, Tabs } from "@trama/ui";
import { ArrowLeft } from "lucide-react";
import { enqueue, flush, getCache, pending, setCache } from "./queue";
import { reportFieldQueue } from "../../../saves";

const t = it.modules.train.field;
type Status = "present" | "late" | "absent";
const NEXT: Record<Status, Status> = { present: "late", late: "absent", absent: "present" };
const MAX_TIMER_S = 3 * 3600;

interface FieldData {
  eventId: string;
  title: string;
  startsAt: string;
  doc: SessionDoc;
  players: { id: string; name: string; number: number | null }[];
  attendance: Record<string, { status: Status; rpe: number | null }>;
  ratings: Record<string, number>;
  timers: Record<string, { seconds: number; runningSince: number | null }>;
}

async function loadOnline(team: Team, eventId: string): Promise<FieldData> {
  const events = await core.listEvents(team.id);
  const event = events.find((e) => e.id === eventId);
  if (!event) throw new Error(t.notFound);
  const [sessions, players, attendance, ratings, timers] = await Promise.all([
    core.listSessions([eventId]),
    core.listPlayers(team.id),
    core.listAttendance(eventId),
    core.listRatings([eventId]).catch(() => []),
    core.listTimers(eventId).catch(() => []),
  ]);
  const doc = readSessionDoc(sessions[0]?.doc) ?? readSessionDoc({ schema: "session/1", items: [] })!;
  return {
    eventId,
    title: event.title ?? it.modules.train.session,
    startsAt: event.startsAt,
    doc,
    players: players.map((p) => ({ id: p.id, name: playerName(p), number: p.number })),
    attendance: Object.fromEntries(
      attendance.map((a) => [
        a.playerId,
        {
          status: (a.status === "late" ? "late" : a.status === "present" ? "present" : "absent") as Status,
          rpe: a.rpe,
        },
      ]),
    ),
    ratings: Object.fromEntries(ratings.map((r) => [r.playerId, r.value])),
    timers: Object.fromEntries(
      timers.map((x) => [`${x.groupId}:${x.itemId}`, { seconds: x.seconds, runningSince: null }]),
    ),
  };
}

export function FieldMode({ team, eventId }: { team: Team; eventId: string }) {
  const [data, setData] = useState<FieldData | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"attendance" | "exercises" | "end">("attendance");
  const [queued, setQueued] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);
  const [rejected, setRejected] = useState<string[]>([]);
  const [now, setNow] = useState(Date.now());
  const key = `session:${eventId}`;

  // Light theme and screen on while the field mode is open.
  useEffect(() => {
    const html = document.documentElement;
    const before = html.dataset.theme;
    html.dataset.theme = "light";
    let lock: { release(): Promise<void> } | null = null;
    const nav = navigator as Navigator & {
      wakeLock?: { request(type: "screen"): Promise<{ release(): Promise<void> }> };
    };
    void nav.wakeLock?.request("screen").then(
      (l) => (lock = l),
      () => undefined,
    );
    return () => {
      if (before) html.dataset.theme = before;
      else delete html.dataset.theme;
      void lock?.release();
    };
  }, []);

  const sync = useCallback(async () => {
    try {
      if (navigator.onLine) {
        const r = await flush();
        if (r.rejected.length) setRejected((x) => [...x, ...r.rejected.map((o) => o.reason ?? "")]);
      }
    } catch {
      // No network: the queue stays.
    }
    const left = (await pending()).length;
    setQueued(left);
    // F5: the rail's indicator counts these too, and sends them when the network is back.
    reportFieldQueue(left, async () => {
      await flush();
      reportFieldQueue((await pending()).length);
    });
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const d = await loadOnline(team, eventId);
        // Timers running on this device survive a reload.
        const cached = await getCache<FieldData>(key);
        if (cached) d.timers = { ...d.timers, ...cached.timers };
        setData(d);
        await setCache(key, d);
      } catch {
        const cached = await getCache<FieldData>(key);
        if (cached) setData(cached);
        else setError(t.offlineFirst);
      }
      await sync();
    })();
    const on = () => {
      setOnline(navigator.onLine);
      void sync();
    };
    addEventListener("online", on);
    addEventListener("offline", on);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      removeEventListener("online", on);
      removeEventListener("offline", on);
      clearInterval(tick);
    };
  }, [team, eventId, key, sync]);

  const update = useCallback(
    async (fn: (d: FieldData) => FieldData, op?: Parameters<typeof enqueue>) => {
      setData((d) => {
        if (!d) return d;
        const next = fn(d);
        void setCache(key, next);
        return next;
      });
      if (op) {
        await enqueue(...op);
        await sync();
      }
    },
    [key, sync],
  );

  // A timer forgotten on stops by itself after 3 hours and goes back to the planned length (§9).
  const stopped = useRef(new Set<string>());
  useEffect(() => {
    if (!data) return;
    for (const [k, v] of Object.entries(data.timers))
      if (v.runningSince && now - v.runningSince > MAX_TIMER_S * 1000 && !stopped.current.has(k)) {
        stopped.current.add(k);
        const [groupId, itemId] = k.split(":") as [string, string];
        const item = data.doc.groups.find((g) => g.id === groupId)?.items.find((e) => e.id === itemId);
        const seconds = (item?.minutes ?? 0) * 60;
        void update(
          (d) => ({ ...d, timers: { ...d.timers, [k]: { seconds, runningSince: null } } }),
          ["timer", { eventId, itemId, groupId, seconds }],
        );
        setRejected((x) => [...x, t.timerForgotten(item?.name ?? "")]);
      }
  }, [now, data, eventId, update]);

  const groupOf = useMemo(() => {
    const m = new Map<string, string>();
    for (const g of data?.doc.groups ?? [])
      if (Array.isArray(g.playerIds)) for (const id of g.playerIds) m.set(id, g.id);
    return m;
  }, [data]);

  if (error) return <p className="error pad">{error}</p>;
  if (!data) return <p className="muted pad">{it.modules.loading}</p>;
  const here = data.players.filter((p) => {
    const s = data.attendance[p.id]?.status;
    return s === "present" || s === "late";
  });
  const elapsed = (k: string) => {
    const v = data.timers[k];
    if (!v) return 0;
    return v.seconds + (v.runningSince ? Math.floor((now - v.runningSince) / 1000) : 0);
  };
  const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  return (
    <div className="field-mode">
      <header className="field-head">
        <a href="#/settimana" className="button ghost" aria-label={it.modules.train.sessionEdit.backToWeek}>
          <ArrowLeft aria-hidden="true" />
        </a>
        <b className="grow">{data.title}</b>
        <span className={`sync ${queued ? "waiting" : "ok"}`} role="status">
          {!online ? t.offline(queued) : queued ? t.toSend(queued) : t.allSaved}
        </span>
      </header>
      {/* The same pieces as the session (plan 2.0, T6): Tabs of @trama/ui, the exercise's text of ExerciseView. */}
      <Tabs
        label={t.sections}
        value={tab}
        onChange={setTab}
        tabs={(["attendance", "exercises", "end"] as const).map((x) => ({ value: x, label: t.tabs[x] }))}
      />
      {rejected.length > 0 && (
        <div className="notice">
          {rejected.map((r, k) => (
            <p key={k}>{r}</p>
          ))}
        </div>
      )}

      {tab === "attendance" && (
        <div className="tiles">
          {data.players.map((p) => {
            const s = data.attendance[p.id]?.status;
            return (
              <div key={p.id} className={`tile ${s ?? "none"}`}>
                <button
                  className="tile-main"
                  aria-label={t.tapAttendance(p.name, s ? t.status[s] : t.notTaken)}
                  onClick={() => {
                    const next: Status = s ? NEXT[s] : "present";
                    void update(
                      (d) => ({
                        ...d,
                        attendance: { ...d.attendance, [p.id]: { status: next, rpe: d.attendance[p.id]?.rpe ?? null } },
                      }),
                      ["attendance", { eventId, playerId: p.id, status: next }],
                    );
                  }}
                >
                  <span className="tile-num">{p.number ?? ""}</span>
                  <span className="tile-name">{p.name}</span>
                  <span className="tile-status">{s ? t.status[s] : t.notTaken}</span>
                </button>
                {data.doc.groups.length > 1 && (s === "present" || s === "late") && (
                  <Select
                    aria-label={t.groupOf(p.name)}
                    value={groupOf.get(p.id) ?? "main"}
                    onChange={(e) => {
                      const groupId = e.target.value;
                      void update(
                        (d) => ({
                          ...d,
                          doc: {
                            ...d.doc,
                            groups: d.doc.groups.map((g) => ({
                              ...g,
                              playerIds: Array.isArray(g.playerIds)
                                ? [
                                    ...g.playerIds.filter((x) => x !== p.id),
                                    ...(g.id === groupId && g.id !== "main" ? [p.id] : []),
                                  ]
                                : g.playerIds,
                            })),
                          },
                        }),
                        ["group_move", { eventId, playerId: p.id, groupId }],
                      );
                    }}
                  >
                    {data.doc.groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </Select>
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === "exercises" &&
        data.doc.groups.map((g) => (
          <section key={g.id} className="stack">
            {data.doc.groups.length > 1 && <h2>{g.name}</h2>}
            {g.items.map((e) => {
              const k = `${g.id}:${e.id}`;
              const running = !!data.timers[k]?.runningSince;
              const board = exerciseBoard(e);
              const s = elapsed(k);
              return (
                <article key={k} className="field-exercise stack">
                  <div className="row between">
                    <b>{e.name}</b>
                    <span className="muted">{t.planned(e.minutes)}</span>
                  </div>
                  {board && <PlayerHost doc={board} large />}
                  <DetailText exercise={e} large />
                  <div className="row">
                    <span className="field-clock" aria-label={t.timerOf(e.name)}>
                      {clock(s)}
                    </span>
                    <button
                      className="big"
                      onClick={() => {
                        const stop = running;
                        const v = data.timers[k];
                        const seconds = Math.min(
                          MAX_TIMER_S,
                          (v?.seconds ?? 0) + (v?.runningSince ? Math.floor((Date.now() - v.runningSince) / 1000) : 0),
                        );
                        void update(
                          (d) => ({
                            ...d,
                            timers: { ...d.timers, [k]: { seconds, runningSince: stop ? null : Date.now() } },
                          }),
                          stop ? ["timer", { eventId, itemId: e.id!, groupId: g.id, seconds }] : undefined,
                        );
                      }}
                    >
                      {running ? t.pause : s ? t.resume : t.start}
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        ))}

      {tab === "end" && (
        <div className="stack">
          <h2>{t.rpe}</h2>
          {!here.length && <p className="muted">{t.noneHere}</p>}
          <ul className="field-rpe">
            {here.map((p) => {
              const a = data.attendance[p.id]!;
              const rating = data.ratings[p.id];
              return (
                <li key={p.id} className="stack tight">
                  <b>{p.name}</b>
                  <div className="rpe-grid" role="group" aria-label={t.rpeOf(p.name)}>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
                      <button
                        key={v}
                        className={a.rpe === v ? "on" : ""}
                        aria-pressed={a.rpe === v}
                        onClick={() =>
                          void update(
                            (d) => ({ ...d, attendance: { ...d.attendance, [p.id]: { ...a, rpe: v } } }),
                            ["rpe", { eventId, playerId: p.id, rpe: v }],
                          )
                        }
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                  <div className="row tight">
                    {([1, 2, 3] as const).map((v) => (
                      <button
                        key={v}
                        className={rating === v ? "on" : ""}
                        aria-pressed={rating === v}
                        aria-label={it.modules.train.sessionEdit.rateAs(
                          p.name,
                          it.modules.train.sessionEdit.rateValues[v - 1]!,
                        )}
                        onClick={() => {
                          const value = rating === v ? null : v;
                          void update(
                            (d) => {
                              const ratings = { ...d.ratings };
                              if (value) ratings[p.id] = value;
                              else delete ratings[p.id];
                              return { ...d, ratings };
                            },
                            ["rating", { eventId, playerId: p.id, value }],
                          );
                        }}
                      >
                        {it.modules.train.sessionEdit.rateValues[v - 1]}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
          <label className="field">
            <span>{t.note}</span>
            <textarea
              rows={3}
              maxLength={500}
              defaultValue={data.doc.notes ?? ""}
              onBlur={(e) => {
                const text = e.target.value;
                if (text === (data.doc.notes ?? "")) return;
                void update((d) => ({ ...d, doc: { ...d.doc, notes: text } }), ["note", { eventId, text }]);
              }}
            />
          </label>
        </div>
      )}
    </div>
  );
}
