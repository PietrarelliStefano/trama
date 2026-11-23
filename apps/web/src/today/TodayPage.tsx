/**
 * «Oggi»: the page shared by the products. What is open (with the product's colour and a link to the right
 * place), today's session, the next match, who is there, the week in three numbers, what the matches say to
 * train and the recent boards. Details stay inside each product.
 */
import { playerName } from "@trama/core-data";
import {
  ButtonLink,
  EmptyState,
  ListRow,
  MicrocycleProfile,
  Notice,
  PageHeader,
  Section,
  Stat,
  TextLink,
} from "@trama/ui";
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
            href={d.session?.href ?? "#/settimana"}
            className={`strip-day${isToday ? " today" : ""}${past ? " past" : ""}${d.match !== null ? " match" : ""}`}
            aria-current={isToday ? "date" : undefined}
            title={d.session ? t.stripOpenSession(d.session.title ?? it.modules.train.session) : t.stripToWeek}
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

  const match = data?.nextMatch;
  return (
    <MotionConfig reducedMotion="user">
      <div className="home">
        <SuiteNav current="today" />
        {loading ? (
          <Notice>{it.modules.loading}</Notice>
        ) : !team ? (
          <EmptyState
            title={t.title}
            text={t.noTeam}
            action={
              <ButtonLink variant="primary" href="#/squadra">
                {it.modules.train.toTeam}
              </ButtonLink>
            }
          />
        ) : (
          <div className="stack page-in today">
            <PageHeader
              eyebrow={t.eyebrow(dayLabel(`${today()}T12:00:00`))}
              title={data ? t.headline(!!data.session, data.nextMatch?.days ?? null) : t.title}
              meta={team.name}
            />
            {error && <Notice tone="error">{error}</Notice>}
            {!data && !error && <Notice>{it.modules.loading}</Notice>}
            {data?.days && <WeekStrip days={data.days} />}
            {data && (
              <div className="today-cols">
                <div className="stack">
                  <Section
                    title={t.todoTitle}
                    label={t.todoTitle}
                    actions={<span>{t.todoCount(data.todos.length)}</span>}
                  >
                    {data.todos.length === 0 ? (
                      <EmptyState title={t.todoNone} />
                    ) : (
                      <ul className="todo-list">
                        {data.todos.map((x, k) => {
                          const text = todoText(x);
                          return (
                            <ListRow
                              key={k}
                              leading={<i data-product={x.product} aria-hidden="true" />}
                              title={text.title}
                              meta={`${it.nav.products[x.product]}${text.where ? ` · ${text.where}` : ""}`}
                              trailing={
                                <ButtonLink size="sm" href={x.href}>
                                  {t.open}
                                </ButtonLink>
                              }
                            />
                          );
                        })}
                      </ul>
                    )}
                  </Section>
                  {train.known && (
                    <Section title={t.session} label={t.session}>
                      {data.session ? (
                        <>
                          <p className="today-line">
                            <b>{data.session.event.title ?? it.modules.train.session}</b>
                            <span>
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
                          </p>
                          <div className="row">
                            {/* One click from Oggi to the session (plan 2.0, T5): the one amber action of the page. */}
                            <ButtonLink variant="primary" href={data.session.href}>
                              {t.openSession}
                            </ButtonLink>
                            <ButtonLink variant="quiet" href={`#/settimana/campo/${data.session.event.id}`}>
                              {t.fieldMode}
                            </ButtonLink>
                          </div>
                        </>
                      ) : (
                        <EmptyState
                          title={t.noSession}
                          action={<ButtonLink href="#/settimana">{t.toWeek}</ButtonLink>}
                        />
                      )}
                    </Section>
                  )}
                  <Section title={t.nextMatch} label={t.nextMatch}>
                    {match ? (
                      <>
                        <p className="today-line">
                          <b>
                            {match.event.match?.opponent
                              ? it.modules.squad.vs(match.event.match.opponent, match.event.match.home !== false)
                              : it.modules.squad.match}
                          </b>
                          <span>
                            {dayLabel(match.event.startsAt)} · {localParts(match.event.startsAt).time} ·{" "}
                            {t.inDays(match.days)}
                            {squad.known ? ` · ${t.matchState(match.hasLineup, match.planReady)}` : ""}
                          </span>
                        </p>
                        <div className="row">
                          <ButtonLink href={squad.known ? "#/partite" : "#/squadra/calendario"}>{t.open}</ButtonLink>
                        </div>
                      </>
                    ) : (
                      <EmptyState
                        title={t.noMatch}
                        action={<ButtonLink href="#/squadra/calendario">{t.toCalendar}</ButtonLink>}
                      />
                    )}
                  </Section>
                  {board.known && (
                    <Section title={t.boards} label={t.boards} actions={<TextLink href="#/">{t.allBoards}</TextLink>}>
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
                        <EmptyState title={t.noBoards} />
                      )}
                    </Section>
                  )}
                </div>
                <div className="stack">
                  <Section title={t.who} label={t.who} actions={<span>{t.inSquad(data.squad.total)}</span>}>
                    <div className="today-stats">
                      <Stat tone="ok" value={data.squad.available - data.squad.limited} label={t.available} />
                      <Stat
                        tone={data.squad.limited ? "warn" : "neutral"}
                        value={data.squad.limited}
                        label={t.limited}
                      />
                      <Stat
                        tone={data.squad.out.length ? "out" : "neutral"}
                        value={data.squad.out.length}
                        label={t.out}
                      />
                    </div>
                    {data.squad.out.length > 0 && (
                      <ul className="today-list">
                        {data.squad.out.map((o) => (
                          <ListRow key={o.player.id} title={playerName(o.player)} trailing={t.status[o.status]} />
                        ))}
                      </ul>
                    )}
                  </Section>
                  {(data.profile || data.position) && (
                    <Section title={t.numbers} label={t.numbers} intro={data.profile ? t.numbersIntro : undefined}>
                      {data.profile && <MicrocycleProfile days={data.profile} />}
                      <div className="today-stats">
                        {data.week && (
                          <>
                            <Stat value={data.week.real} unit="UA" label={t.loadOf(data.week.planned)} />
                            <Stat
                              value={data.week.monotony ? data.week.monotony.toFixed(1).replace(".", ",") : "—"}
                              label={t.monotony}
                            />
                          </>
                        )}
                        {data.position && (
                          <Stat value={`${data.position.pos}ª`} label={t.points(data.position.points)} />
                        )}
                      </div>
                    </Section>
                  )}
                  {data.toTrain.length > 0 && (
                    <Section
                      title={t.toTrain}
                      label={t.toTrain}
                      actions={<TextLink href="#/settimana/stagione">{t.details}</TextLink>}
                    >
                      <ul className="today-list">
                        {data.toTrain.map((s) => (
                          <ListRow
                            key={s.principleId}
                            title={data.principleNames.get(s.principleId) ?? "—"}
                            trailing={t.neg90(s.neg90)}
                          />
                        ))}
                      </ul>
                    </Section>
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
