/**
 * «Oggi»: the page shared by the products. What is open (with the product's colour and a link to the right
 * place), today's session, the next match, who is there, the week in three numbers, what the matches say to
 * train and the recent boards. Details stay inside each product.
 */
import { playerName } from "@trama/core-data";
import { motion, MotionConfig } from "motion/react";
import { useEffect, useState } from "react";
import { it } from "../it";
import { useEntitlement } from "../rights";
import { useSession } from "../session";
import { SuiteNav } from "../SuiteNav";
import { dayLabel, localParts, today } from "../team/dates";
import { useTeam } from "../team/team";
import { loadToday, type TodayData, type TodayDay, type Todo } from "./today";

const t = it.home;

function todoText(x: Todo): { title: string; where: string } {
  const where = x.name ? t.whereMatch(x.name) : "";
  switch (x.kind) {
    case "callups":
      return { title: x.count ? t.todo.callupsPending(x.count) : t.todo.callupsNone, where };
    case "lineup":
      return { title: t.todo.lineup, where };
    case "plan":
      return { title: t.todo.plan, where };
    case "session":
      return { title: t.todo.session, where: t.whereToday };
    case "rpe":
      return { title: t.todo.rpe(x.count ?? 0), where: x.name ? t.whereSession(x.name) : "" };
    case "review":
      return { title: t.todo.review, where };
    case "attendance":
      return { title: t.todo.attendance(x.count ?? 1), where: x.name ? t.whereSession(x.name) : "" };
    case "result":
      return { title: t.todo.result(x.count ?? 1), where };
    case "emptyWeek":
      return { title: t.todo.emptyWeek(x.count ?? 1), where: "" };
  }
}

/**
 * The coming week at a glance, from today: what each day is (MD), the session or the match.
 * The days come in one after the other, left to right, like the week itself.
 */
const weekdayOf = (date: string) => {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return (new Date(y, m - 1, d).getDay() + 6) % 7;
};

function WeekStrip({ days }: { days: TodayDay[] }) {
  const now = today();
  return (
    <nav className="today-strip" aria-label={t.strip}>
      {days.map((d, k) => {
        const past = d.date < now;
        const isToday = d.date === now;
        return (
          <motion.a
            key={d.date}
            href="#/settimana"
            className={`strip-day${isToday ? " today" : ""}${past ? " past" : ""}${d.match !== null ? " match" : ""}`}
            aria-current={isToday ? "date" : undefined}
            title={t.stripToWeek}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.04 * k, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="strip-head">
              <span className="wd">{isToday ? t.title : it.modules.train.days[weekdayOf(d.date)]}</span>
              {d.md && <span className="md-chip">{d.md}</span>}
            </span>
            <span className="dnum">{Number(d.date.slice(8))}</span>
            {d.match !== null ? (
              <span className="strip-what">
                <b>{t.stripMatch}</b>
                {d.match && <small>{d.match}</small>}
              </span>
            ) : d.session ? (
              <span className={`strip-what ${d.session.kind ?? ""}`}>
                <b>{d.session.title ?? it.modules.train.session}</b>
                {d.session.rpe ? (
                  <small className="rpe">
                    <span className="rpe-meter" aria-hidden="true">
                      <i style={{ width: `${d.session.rpe * 10}%` }} />
                    </span>
                    RPE {d.session.rpe}
                  </small>
                ) : null}
              </span>
            ) : (
              <span className="strip-what rest">
                <small>{t.stripRest}</small>
              </span>
            )}
          </motion.a>
        );
      })}
    </nav>
  );
}

export default function TodayPage() {
  const { team, loading } = useTeam();
  const { store } = useSession();
  const train = useEntitlement("train");
  const squad = useEntitlement("squad");
  const board = useEntitlement("board");
  const [data, setData] = useState<TodayData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!team) return;
    let live = true;
    setData(null);
    loadToday(team, { train: train.known, squad: squad.known, board: board.known }, () => store.listBoards()).then(
      (d) => live && setData(d),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [team, train.known, squad.known, board.known, store]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="home">
        <SuiteNav current="today" />
        {loading ? (
          <p className="muted pad">{it.modules.loading}</p>
        ) : !team ? (
          <section className="panel stack narrow">
            <h2>{t.title}</h2>
            <p>{t.noTeam}</p>
            <p>
              <a className="button primary" href="#/squadra">
                {it.modules.train.toTeam}
              </a>
            </p>
          </section>
        ) : (
          <div className="stack page-in today">
            <header className="top">
              <div>
                <div className="eyebrow">{t.eyebrow(dayLabel(`${today()}T12:00:00`))}</div>
                <h1 className="team-name">
                  {data ? t.headline(!!data.session, data.nextMatch?.days ?? null) : t.title}
                </h1>
                <span className="muted">{team.name}</span>
              </div>
            </header>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {!data && !error && <p className="muted">{it.modules.loading}</p>}
            {data?.days && <WeekStrip days={data.days} />}
            {data && (
              <div className="today-cols">
                <div className="stack">
                  <section className="panel stack" aria-label={t.todoTitle}>
                    <div className="row between">
                      <h2>{t.todoTitle}</h2>
                      <span className="muted">{t.todoCount(data.todos.length)}</span>
                    </div>
                    {data.todos.length === 0 && <p className="muted">{t.todoNone}</p>}
                    <ul className="todo-list">
                      {data.todos.map((x, k) => {
                        const text = todoText(x);
                        return (
                          <li key={k} data-product={x.product}>
                            <i aria-hidden="true" />
                            <span>
                              <b>{text.title}</b>
                              <small>
                                {it.nav.products[x.product]}
                                {text.where ? ` · ${text.where}` : ""}
                              </small>
                            </span>
                            <a className="button" href={x.href}>
                              {t.open}
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                  <div className="today-duo">
                    {train.known && (
                      <section className="panel stack product-card" data-product="train" aria-label={t.session}>
                        <div className="row between">
                          <h2>{t.session}</h2>
                          <span className="chip">{it.nav.products.train}</span>
                        </div>
                        {data.session ? (
                          <>
                            <div>
                              <b>{data.session.event.title ?? it.modules.train.session}</b>
                              <br />
                              <span className="muted">
                                {[
                                  localParts(data.session.event.startsAt).time,
                                  data.session.event.durationMin ? `${data.session.event.durationMin}′` : "",
                                  data.session.session?.md ?? "",
                                  data.session.session?.plannedRpe ? `RPE ${data.session.session.plannedRpe}` : "",
                                  t.exercises(data.session.exercises),
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            </div>
                            <div className="row">
                              <a className="button" href="#/settimana">
                                {t.open}
                              </a>
                              <a className="button ghost" href={`#/settimana/campo/${data.session.event.id}`}>
                                {t.fieldMode}
                              </a>
                            </div>
                          </>
                        ) : (
                          <>
                            <p className="muted">{t.noSession}</p>
                            <div>
                              <a className="button" href="#/settimana">
                                {t.toWeek}
                              </a>
                            </div>
                          </>
                        )}
                      </section>
                    )}
                    <section className="panel stack product-card" data-product="squad" aria-label={t.nextMatch}>
                      <div className="row between">
                        <h2>{t.nextMatch}</h2>
                        <span className="chip">{it.nav.products.squad}</span>
                      </div>
                      {data.nextMatch ? (
                        <>
                          <div>
                            <b>
                              {data.nextMatch.event.match?.opponent
                                ? it.modules.squad.vs(
                                    data.nextMatch.event.match.opponent,
                                    data.nextMatch.event.match.home !== false,
                                  )
                                : it.modules.squad.match}
                            </b>
                            <br />
                            <span className="muted">
                              {dayLabel(data.nextMatch.event.startsAt)} ·{" "}
                              {localParts(data.nextMatch.event.startsAt).time} · {t.inDays(data.nextMatch.days)}
                            </span>
                          </div>
                          {squad.known && (
                            <span className="muted small">
                              {t.matchState(data.nextMatch.hasLineup, data.nextMatch.planReady)}
                            </span>
                          )}
                          <div>
                            <a className="button" href={squad.known ? "#/partite" : "#/squadra/calendario"}>
                              {t.open}
                            </a>
                          </div>
                        </>
                      ) : (
                        <>
                          <p className="muted">{t.noMatch}</p>
                          <div>
                            <a className="button" href="#/squadra/calendario">
                              {t.toCalendar}
                            </a>
                          </div>
                        </>
                      )}
                    </section>
                  </div>
                  {board.known && (
                    <section className="panel stack product-card" data-product="board" aria-label={t.boards}>
                      <div className="row between">
                        <h2>{t.boards}</h2>
                        <a href="#/">{t.allBoards}</a>
                      </div>
                      {data.boards.length ? (
                        <div className="today-boards">
                          {data.boards.map((b) => (
                            <a key={b.id} href={`#/b/${encodeURIComponent(b.id)}`} className="today-board">
                              <span dangerouslySetInnerHTML={{ __html: b.thumbnail }} />
                              <b>{b.title}</b>
                            </a>
                          ))}
                        </div>
                      ) : (
                        <p className="muted">{t.noBoards}</p>
                      )}
                    </section>
                  )}
                </div>
                <div className="stack">
                  <section className="panel stack" aria-label={t.who}>
                    <div className="row between">
                      <h2>{t.who}</h2>
                      <span className="muted">{t.inSquad(data.squad.total)}</span>
                    </div>
                    <div className="kpis">
                      <div className="kpi ok">
                        <b>{data.squad.available - data.squad.limited}</b>
                        <span>{t.available}</span>
                      </div>
                      <div className={`kpi${data.squad.limited ? " warn-edge" : " zero"}`}>
                        <b>{data.squad.limited}</b>
                        <span>{t.limited}</span>
                      </div>
                      <div className={`kpi${data.squad.out.length ? " bad" : " zero"}`}>
                        <b>{data.squad.out.length}</b>
                        <span>{t.out}</span>
                      </div>
                    </div>
                    {data.squad.out.length > 0 && (
                      <ul className="plain-list">
                        {data.squad.out.map((o) => (
                          <li key={o.player.id}>
                            <span>{playerName(o.player)}</span>
                            <span className="muted">{t.status[o.status]}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                  {(data.week || data.position) && (
                    <section className="panel stack numbers" aria-label={t.numbers}>
                      <h2>{t.numbers}</h2>
                      <div className="kpis">
                        {data.week && (
                          <>
                            <div className="kpi">
                              <b>{data.week.real}</b>
                              <span>{t.loadOf(data.week.planned)}</span>
                            </div>
                            <div className="kpi">
                              <b>{data.week.monotony ? data.week.monotony.toFixed(1).replace(".", ",") : "—"}</b>
                              <span>{t.monotony}</span>
                            </div>
                          </>
                        )}
                        {data.position && (
                          <div className="kpi">
                            <b>{data.position.pos}ª</b>
                            <span>{t.points(data.position.points)}</span>
                          </div>
                        )}
                      </div>
                    </section>
                  )}
                  {data.toTrain.length > 0 && (
                    <section className="panel stack" aria-label={t.toTrain}>
                      <div className="row between">
                        <h2>{t.toTrain}</h2>
                        <a href="#/settimana/stagione">{t.details}</a>
                      </div>
                      <ul className="plain-list">
                        {data.toTrain.map((s) => (
                          <li key={s.principleId}>
                            <span>{data.principleNames.get(s.principleId) ?? "—"}</span>
                            <span className="muted">{t.neg90(s.neg90)}</span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
