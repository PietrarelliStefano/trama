/**
 * Choice c of the identity board: the «Oggi» page in three layouts, desk and phone, with the same data.
 * c1 the week's thread, c2 the day's sheet, c3 today's layout cleaned up (no stat tiles, no slanted marks).
 */
import { Button, MicrocycleProfile, StatusDot } from "@trama/ui";
import type { BoardDoc } from "@trama/board-core";
import type { PitchStyle } from "@trama/tokens/identity-draft";
import { useMemo } from "react";
import { it } from "./it";
import { pitchSvg } from "./pitch";

const d = it.demo;

export interface Day {
  day: string;
  n: number;
  md: string;
  name: string | null;
  planned: number;
  real: number | null;
  today?: boolean;
  match?: boolean;
}

export const WEEK: readonly Day[] = [
  { day: "lun", n: 30, md: "MD+1", name: null, planned: 0, real: null },
  { day: "mar", n: 1, md: "MD+2", name: "Ripresa + Tensione", planned: 600, real: 644 },
  { day: "mer", n: 2, md: "MD+3", name: null, planned: 0, real: null },
  { day: "gio", n: 3, md: "MD-3", name: "Durata", planned: 720, real: null, today: true },
  { day: "ven", n: 4, md: "MD-2", name: "Velocità", planned: 450, real: null },
  { day: "sab", n: 5, md: "MD-1", name: "Rifinitura", planned: 300, real: null },
  { day: "dom", n: 6, md: "MD", name: "Partita", planned: 495, real: null, match: true },
];

export type Layout = "c1" | "c2" | "c3";
export type Device = "desk" | "phone";

/** A smooth path through the points (Catmull-Rom as cubic Béziers), never below `floor`. */
function smooth(pts: readonly [number, number][], floor: number): string {
  if (pts.length === 0) return "";
  let path = `M${pts[0]![0]},${pts[0]![1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[i + 2] ?? p2;
    // Control points never below the base line: a day without load stays on it.
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, Math.min(floor, p1[1] + (p2[1] - p0[1]) / 6)];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, Math.min(floor, p2[1] - (p3[1] - p1[1]) / 6)];
    path += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  return path;
}

/**
 * The week as one thread (principle 2 of the plan): days as knots on a line from Monday to the match, the load
 * as the height of the thread (planned dashed, done solid up to today), the match as the amber knot. The
 * numbers stand next to the knot they belong to.
 */
export function WeekThread({ compact = false }: { compact?: boolean }) {
  const w = compact ? 358 : 720;
  const h = compact ? 150 : 190;
  const padX = compact ? 22 : 40;
  const base = h - (compact ? 44 : 52);
  const top = compact ? 34 : 40;
  const max = Math.max(...WEEK.map((x) => Math.max(x.planned, x.real ?? 0)));
  const step = (w - padX * 2) / (WEEK.length - 1);
  const y = (v: number) => base - (v / max) * (base - top);
  const planned = WEEK.map((x, i): [number, number] => [padX + i * step, y(x.planned)]);
  const todayIdx = WEEK.findIndex((x) => x.today);
  // Done: the days before today (today's session is still to do).
  const done = WEEK.slice(0, todayIdx).map((x, i): [number, number] => [padX + i * step, y(x.real ?? 0)]);
  return (
    <figure className="id-thread">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${it.demo.sectionLoad}: ${d.load}`}>
        <line className="id-thread-base" x1={padX} x2={w - padX} y1={base} y2={base} />
        <path className="id-thread-planned" d={smooth(planned, base)} />
        <path className="id-thread-done" d={smooth(done, base)} />
        {WEEK.map((x, i) => {
          const cx = padX + i * step;
          const cy = x.real !== null ? y(x.real) : y(x.planned);
          const value = x.real ?? x.planned;
          return (
            <g key={x.n}>
              {x.match ? (
                <circle className="id-knot-match" cx={cx} cy={cy} r={compact ? 7 : 9} />
              ) : (
                <circle
                  className={x.real !== null ? "id-knot-done" : x.today ? "id-knot-today" : "id-knot"}
                  cx={cx}
                  cy={cy}
                  r={x.planned || x.real ? (compact ? 4.5 : 5.5) : 3}
                />
              )}
              {value > 0 && (
                <text className="id-knot-value" x={cx} y={cy - (compact ? 11 : 14)}>
                  {value}
                </text>
              )}
              {!compact && x.name && (
                <text className="id-knot-name" x={cx} y={base + 38}>
                  {x.name}
                </text>
              )}
              <text className={x.today || x.match ? "id-knot-md is-strong" : "id-knot-md"} x={cx} y={base + 20}>
                {x.today ? `${x.md} · ${d.today}` : x.md}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="id-thread-note">
        <span className="id-key id-key--done" /> {d.done} <span className="id-key id-key--planned" /> {d.planned} ·{" "}
        <strong className="id-fig">{d.loadShort}</strong> · {d.monotony}
      </figcaption>
    </figure>
  );
}

function Thumbs({ doc, style }: { doc: BoardDoc; style: PitchStyle }) {
  const svgs = useMemo(
    () => [0, 4].map((phase, i) => pitchSvg(doc, style, { phase, label: d.boards[i]! })),
    [doc, style],
  );
  return (
    <div className="id-thumbs">
      {svgs.map((svg, i) => (
        <figure key={i}>
          <span className="id-thumb" dangerouslySetInnerHTML={{ __html: svg }} />
          <figcaption>{d.boards[i]}</figcaption>
        </figure>
      ))}
    </div>
  );
}

function Head({ title = d.todayTitle }: { title?: string }) {
  return (
    <header className="id-head">
      <p className="id-crumb">{d.crumbToday}</p>
      <h1 className="id-h1">{title}</h1>
      <p className="id-meta">{d.team}</p>
    </header>
  );
}

function H2({ children, aside }: { children: string; aside?: React.ReactNode }) {
  return (
    <div className="id-h2-row">
      <h2 className="id-h2">{children}</h2>
      {aside}
    </div>
  );
}

function Todos() {
  return (
    <ul className="id-todos">
      {d.todos.map((t) => (
        <li key={t.what}>
          <span>
            <strong>{t.what}</strong>
            <small>{t.where}</small>
          </span>
          <Button size="sm">{d.open}</Button>
        </li>
      ))}
    </ul>
  );
}

function Who() {
  return (
    <p className="id-who">
      <StatusDot status="ok" label={d.who.ok} /> <StatusDot status="warn" label={d.who.warn} />{" "}
      <StatusDot status="out" label={d.who.out} />
      <small>{d.whoNames}</small>
    </p>
  );
}

function SessionToday() {
  return (
    <div className="id-session">
      <p className="id-session-name">{d.sessionName}</p>
      <p className="id-meta">{d.sessionLine}</p>
      <div className="id-actions">
        <Button variant="primary">{d.openSession}</Button>
        <Button variant="quiet">{d.fieldMode}</Button>
      </div>
    </div>
  );
}

function NextMatch() {
  return (
    <div>
      <p className="id-strong">{d.matchLine}</p>
      <p className="id-meta">{d.matchFacts}</p>
    </div>
  );
}

function ToTrain() {
  return (
    <p className="id-totrain">
      <strong>{d.toTrain}</strong> <span className="id-meta">{d.toTrainFact}</span>
    </p>
  );
}

/** c1 — the week's thread on top, then only what is to do. */
function ThreadPage({ device, doc, style }: { device: Device; doc: BoardDoc; style: PitchStyle }) {
  const phone = device === "phone";
  return (
    <div className="id-page">
      <Head />
      <WeekThread compact={phone} />
      <div className={phone ? "id-stack" : "id-cols"}>
        <div className="id-stack">
          <section>
            <H2>{d.sectionSession}</H2>
            <SessionToday />
          </section>
          <section>
            <H2 aside={<span className="id-meta">2</span>}>{d.sectionTodo}</H2>
            <Todos />
          </section>
        </div>
        <div className="id-stack">
          <section>
            <H2>{d.sectionWho}</H2>
            <Who />
          </section>
          <section>
            <H2>{d.sectionMatch}</H2>
            <NextMatch />
          </section>
          <section>
            <H2>{d.sectionTrain}</H2>
            <ToTrain />
          </section>
        </div>
      </div>
      <section>
        <H2 aside={<a className="id-link">{d.allBoards}</a>}>{d.sectionBoards}</H2>
        <Thumbs doc={doc} style={style} />
      </section>
    </div>
  );
}

/** c2 — the day as a newspaper sheet: today's session as the article, the rest in the margin. */
function SheetPage({ device, doc, style }: { device: Device; doc: BoardDoc; style: PitchStyle }) {
  const phone = device === "phone";
  return (
    <div className="id-page id-sheet">
      <header className="id-masthead">
        <p className="id-crumb">{d.team}</p>
        <h1 className="id-h1">{d.dateTitle}</h1>
        <p className="id-dateline">
          <span className="id-fig id-md">MD-3</span> {d.matchLine}
        </p>
      </header>
      <div className={phone ? "id-stack" : "id-sheet-grid"}>
        <article className="id-article">
          <h2 className="id-h2 id-h2--lg">{d.sessionName}</h2>
          <p className="id-meta">
            {d.sessionLine} · {d.objective}
          </p>
          <ol className="id-exercises">
            {d.exercises.map((e) => (
              <li key={e.name}>
                <span>{e.name}</span>
                {e.principle && <small>{e.principle}</small>}
                <span className="id-fig">{d.minutes(e.min)}</span>
              </li>
            ))}
          </ol>
          <div className="id-actions">
            <Button variant="primary">{d.openSession}</Button>
            <Button variant="quiet">{d.fieldMode}</Button>
          </div>
        </article>
        <aside className="id-margin">
          <p className="id-margin-head">{d.margin}</p>
          <section>
            <h3 className="id-h3">{d.sectionWho}</h3>
            <Who />
          </section>
          <section>
            <h3 className="id-h3">{d.readiness}</h3>
            <p className="id-small">{d.readinessNote}</p>
          </section>
          <section>
            <h3 className="id-h3">{d.sectionTodo}</h3>
            <Todos />
          </section>
          <section>
            <h3 className="id-h3">{d.sectionLoad}</h3>
            <WeekThread compact />
          </section>
          <section>
            <h3 className="id-h3">{d.sectionTrain}</h3>
            <ToTrain />
          </section>
        </aside>
      </div>
      <section>
        <H2 aside={<a className="id-link">{d.allBoards}</a>}>{d.sectionBoards}</H2>
        <Thumbs doc={doc} style={style} />
      </section>
    </div>
  );
}

/** c3 — today's page cleaned up: the strip of days, the profile, numbers in a row instead of tiles. */
function CleanPage({ device, doc, style }: { device: Device; doc: BoardDoc; style: PitchStyle }) {
  const phone = device === "phone";
  const days = WEEK.map((x) => ({
    label: x.md,
    planned: x.planned,
    real: x.real,
    ...(x.match ? { match: true } : {}),
    ...(x.today ? { today: true } : {}),
  }));
  return (
    <div className="id-page">
      <Head />
      <ol className="id-strip">
        {WEEK.slice(phone ? 3 : 0).map((x) => (
          <li key={x.n} className={x.today ? "is-today" : x.match ? "is-match" : undefined}>
            <span className="id-strip-day">{x.today ? d.today : x.day}</span>
            <span className="id-fig id-strip-n">{x.n}</span>
            <span className="id-fig id-md">{x.md}</span>
            <span className="id-small">{x.name ?? d.rest}</span>
          </li>
        ))}
      </ol>
      <div className={phone ? "id-stack" : "id-cols"}>
        <div className="id-stack">
          <section>
            <H2 aside={<span className="id-meta">2</span>}>{d.sectionTodo}</H2>
            <Todos />
          </section>
          <section>
            <H2>{d.sectionSession}</H2>
            <SessionToday />
          </section>
          <section>
            <H2>{d.sectionMatch}</H2>
            <NextMatch />
          </section>
        </div>
        <div className="id-stack">
          <section>
            <H2>{d.sectionWho}</H2>
            <Who />
          </section>
          <section>
            <H2>{d.sectionLoad}</H2>
            <MicrocycleProfile days={days} height={phone ? 72 : 96} />
            <p className="id-numbers">
              <span className="id-fig">644</span> {d.ofPlanned} · <span className="id-fig">0,4</span> {d.monotonyWord} ·{" "}
              <span className="id-fig">2ª</span> {d.tableWord}
            </p>
          </section>
          <section>
            <H2>{d.sectionTrain}</H2>
            <ToTrain />
          </section>
        </div>
      </div>
      <section>
        <H2 aside={<a className="id-link">{d.allBoards}</a>}>{d.sectionBoards}</H2>
        <Thumbs doc={doc} style={style} />
      </section>
    </div>
  );
}

export function TodayPage({
  layout,
  device,
  doc,
  style,
}: {
  layout: Layout;
  device: Device;
  doc: BoardDoc;
  style: PitchStyle;
}) {
  const Page = layout === "c1" ? ThreadPage : layout === "c2" ? SheetPage : CleanPage;
  return <Page device={device} doc={doc} style={style} />;
}
