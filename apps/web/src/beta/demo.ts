/**
 * Example data for the admin pages without Supabase (development and browser tests, `trama.memory.admin`).
 * Invented testers: first name and an initial only, addresses on example.test.
 */
import type { Overview, Steps, TesterDetail, TesterRow, TimelineEvent } from "./types";

const DAY = 86_400_000;
const ago = (days: number, hour = 18) => {
  const d = new Date(Date.now() - days * DAY);
  d.setHours(hour, 30, 0, 0);
  return d.toISOString();
};
const isoDay = (days: number) => ago(days, 12).slice(0, 10);

const steps = (n: number, joined: number): Steps => {
  const at = (k: number) => (n > k ? ago(Math.max(0, joined - 2 * k)) : null);
  return {
    entered: at(0),
    teamReady: at(1),
    firstSession: at(2),
    firstBoard: at(3),
    weekPlanned: at(4),
    onField: at(5),
    habitual: at(6),
  };
};

const ROWS: [string, string, string, number, number | null, string, number, string, string, number][] = [
  ["Giulia F.", "ASD Pianello", "social-1", 15, 0, "01101110111011", 5, "train,board,ai", "phone,desktop", 1],
  [
    "Marco R.",
    "Polisportiva Rive",
    "colleghi",
    29,
    0,
    "11101111011101",
    7,
    "train,board,squad,ai",
    "tablet,desktop",
    0,
  ],
  ["Davide L.", "US Colle Alto", "colleghi", 29, 1, "10111011101110", 6, "train,board,squad", "desktop", 2],
  ["Sara P.", "Juniores Valle", "colleghi", 22, 1, "01010110101101", 5, "train,board,ai", "phone", 0],
  ["Luca B.", "ASD Borgo Est", "social-1", 15, 2, "00110101100110", 4, "train,board", "desktop", 1],
  ["Tommaso V.", "FC Sorgenti", "spontanei", 3, 3, "00000000001011", 2, "train", "phone", 0],
  ["Andrea M.", "Virtus Campi", "colleghi", 29, 8, "10000010000000", 5, "train,board,squad", "desktop,phone", 0],
  ["Fabio S.", "Real Molino", "social-1", 15, 6, "00000001000000", 3, "board", "desktop", 0],
  ["Paolo G.", "ASD Quercia", "colleghi", 29, 12, "00000000000000", 2, "train", "desktop", 0],
  ["Nicola T.", "Sporting Lago", "spontanei", 14, null, "00000000000000", 1, "", "", 0],
];

export function demoTesters(): TesterRow[] {
  return ROWS.map(([name, org, cohort, joined, last, days, n, products, devices, fb], i) => ({
    userId: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
    name,
    email: `${name.toLowerCase().replace(/[^a-z]/g, "")}@example.test`,
    cohort,
    source: cohort === "spontanei" ? "spontaneous" : "invited",
    status: "active",
    joinedAt: ago(joined),
    lastSeen: last === null ? null : ago(last),
    days: days.split("").map((c) => c === "1"),
    activeDays: days.split("").filter((c) => c === "1").length,
    optedOut: false,
    orgs: [org],
    steps: steps(n, joined),
    products: (products ? products.split(",") : []) as TesterRow["products"],
    devices: (devices ? devices.split(",") : []) as TesterRow["devices"],
    feedbackOpen: fb,
    errors7: i === 2 ? 3 : 0,
  }));
}

export function demoOverview(days: number): Overview {
  const vals = [2, 3, 3, 4, 2, 1, 5, 3, 4, 4, 5, 3, 2, 6, 4, 5, 4, 6, 5, 3, 7, 5, 6, 5, 7, 6, 4, 6];
  return {
    days,
    testers: 10,
    active: 6,
    activePrev: 4,
    newTesters: 1,
    activated: 4,
    feedbackNew: 4,
    feedbackNewByKind: { problem: 2, idea: 2 },
    errors24: 3,
    errorUsers24: 2,
    daily: vals.map((n, i) => ({ day: isoDay(27 - i), n })),
    products: { train: 8, board: 7, squad: 3, ai: 4 },
    cohorts: [
      { week: isoDay(28), n: 4, cells: [100, 75, 75, 50, 50] },
      { week: isoDay(21), n: 1, cells: [100, 100, 100, 100, null] },
      { week: isoDay(14), n: 4, cells: [100, 75, 50, null, null] },
      { week: isoDay(3), n: 1, cells: [100, null, null, null, null] },
    ],
  };
}

export function demoTester(userId: string): TesterDetail {
  const row = demoTesters().find((t) => t.userId === userId) ?? demoTesters()[0]!;
  const ev = (d: number, h: number, m: number, name: string, props: Record<string, unknown> = {}, session = "a") =>
    ({
      at: new Date(new Date(ago(d, h)).getTime() + m * 60_000).toISOString(),
      name,
      props,
      route: "#/settimana",
      device: session === "a" ? "phone" : "desktop",
      session: `${session}-${d}`,
    }) satisfies TimelineEvent;
  return {
    profile: {
      userId: row.userId,
      name: row.name,
      email: row.email,
      cohort: row.cohort,
      source: row.source,
      status: row.status,
      note: "Allena due squadre, usa molto il telefono a bordo campo.",
      joinedAt: row.joinedAt,
      noticeSeenAt: row.joinedAt,
      optedOutAt: null,
      lastSignIn: row.lastSeen,
    },
    orgs: [
      {
        name: row.orgs[0] ?? "",
        kind: "personal",
        teams: ["Allievi 2026/27"],
        rights: [
          { module: "board", tier: "pro", active: true },
          { module: "train", tier: "pro", active: true },
        ],
      },
    ],
    counts: { players: 22, events: 31, sessions: 9, attendance: 6, boards: 7, exports: 3, ai: 11, staff: 1 },
    steps: row.steps,
    heat: Array.from({ length: 56 }, (_, i) => {
      const weekday = new Date(Date.now() - (55 - i) * DAY).getDay();
      const base = i < 14 ? 0 : weekday === 2 || weekday === 4 ? 6 : weekday === 1 ? 3 : 0;
      return { day: isoDay(55 - i), n: base + (i % 3 === 0 && base ? 2 : 0) };
    }),
    features: [
      { name: "session.saved", n: 34 },
      { name: "week.saved", n: 21 },
      { name: "board.saved", n: 18 },
      { name: "ai.used", n: 11 },
      { name: "attendance.saved", n: 6 },
      { name: "session.printed", n: 4 },
      { name: "board.exported", n: 3 },
    ],
    devices: [
      { device: "phone", standalone: true, n: 62 },
      { device: "desktop", standalone: false, n: 38 },
    ],
    timeline: [
      ev(0, 18, 0, "app.open", { entry: "pwa" }),
      ev(0, 18, 1, "attendance.saved", { with_rpe: true }),
      ev(0, 18, 9, "board.saved"),
      ev(0, 18, 16, "board.exported", { format: "mp4" }),
      ev(0, 18, 18, "session.saved"),
      ev(1, 21, 0, "app.open", { entry: "direct" }, "b"),
      ev(1, 21, 2, "ai.used", { kind: "week", ok: true }, "b"),
      ev(1, 21, 9, "week.saved", {}, "b"),
      ev(1, 21, 15, "session.printed", {}, "b"),
      ev(1, 21, 18, "feedback.sent", { kind: "idea" }, "b"),
    ].reverse(),
    feedback: [
      {
        id: "f1",
        kind: "idea",
        body: "Mi servirebbe vedere il carico della settimana anche dalla seduta.",
        status: "read",
        route: "#/settimana",
        device: "phone",
        reply: null,
        at: ago(1, 21),
      },
    ],
    errors: [],
  };
}
