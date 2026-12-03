/**
 * «Oggi»: the page shared by the products. What is open (with the product's colour and a link to the right
 * place), today's session, the next match, who is there, the week in three numbers, what the matches say to
 * train and the recent boards. Details stay inside each product.
 */
import { playerName } from "@trama/core-data";
import { MD_INFO, type MdLabel } from "@trama/method";
import {
  ButtonLink,
  CardGrid,
  Chip,
  DayStrip,
  EmptyState,
  ListRow,
  MediaLink,
  MicrocycleProfile,
  Notice,
  PageHeader,
  RowList,
  RpeMeter,
  Section,
  Split,
  Stat,
  StatGrid,
  StripDay,
  StripWhat,
  Summary,
  TextLink,
  type DayKind,
} from "@trama/ui";
import { motion, MotionConfig } from "motion/react";
import { useEffect, useState } from "react";
import { it } from "../it";
import { matchHref } from "../links";
import { useEntitlement } from "../rights";
import { useSession } from "../session";
import { SuiteNav } from "../SuiteNav";
import { dayLabel, localParts, today } from "../team/dates";
import { useTeam } from "../team/team";
import { useOrgFeatures } from "../players/features";
import { loadToday, type TodayData, type TodayDay } from "./today";
import { TodoSection } from "./TodoSection";

const t = it.home;

/**
 * The coming week at a glance, from today: what each day is (MD), the session or the match.
 * The days come in one after the other, left to right, like the week itself.
 */
const weekdayOf = (date: string) => {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return (new Date(y, m - 1, d).getDay() + 6) % 7;
};

const MotionStripDay = motion.create(StripDay);
const kindOf = (md: string | null | undefined): DayKind | null =>
  md ? ((MD_INFO[md as MdLabel]?.kind as DayKind | undefined) ?? null) : null;

function WeekStrip({ days }: { days: TodayDay[] }) {
  const now = today();
  return (
    <DayStrip label={t.strip}>
      {days.map((d, k) => {
        const past = d.date < now;
        const isToday = d.date === now;
        return (
          <MotionStripDay
            key={d.date}
            href={d.session?.href ?? "#/settimana"}
            weekday={isToday ? t.title : (it.modules.train.days[weekdayOf(d.date)] ?? "")}
            day={Number(d.date.slice(8))}
            chip={d.md && <Chip kind={kindOf(d.md)}>{d.md}</Chip>}
            today={isToday}
            past={past}
            match={d.match !== null}
            title={d.session ? t.stripOpenSession(d.session.title ?? it.modules.train.session) : t.stripToWeek}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.04 * k, ease: [0.22, 1, 0.36, 1] }}
          >
            {d.match !== null ? (
              <StripWhat kind="match" title={t.stripMatch} meta={d.match || undefined} />
            ) : d.session ? (
              <StripWhat
                kind={(d.session.kind as DayKind | null) ?? null}
                title={d.session.title ?? it.modules.train.session}
                meta={d.session.rpe ? <RpeMeter value={d.session.rpe} /> : undefined}
              />
            ) : (
              <StripWhat rest meta={t.stripRest} />
            )}
          </MotionStripDay>
        );
      })}
    </DayStrip>
  );
}

export default function TodayPage() {
  const { team, loading } = useTeam();
  const club = useOrgFeatures(team?.orgId).includes("club");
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
              {...(club
                ? {
                    actions: (
                      <ButtonLink variant="quiet" href="#/societa">
                        {it.club.link}
                      </ButtonLink>
                    ),
                  }
                : {})}
            />
            {error && <Notice tone="error">{error}</Notice>}
            {!data && !error && <Notice>{it.modules.loading}</Notice>}
            {data?.days && <WeekStrip days={data.days} />}
            {data && (
              <Split
                wide
                aside={
                  <>
                    <Section title={t.who} label={t.who} actions={<span>{t.inSquad(data.squad.total)}</span>}>
                      <StatGrid>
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
                      </StatGrid>
                      {data.squad.out.length > 0 && (
                        <RowList>
                          {data.squad.out.map((o) => (
                            <ListRow key={o.player.id} title={playerName(o.player)} trailing={t.status[o.status]} />
                          ))}
                        </RowList>
                      )}
                    </Section>
                    {(data.profile || data.position) && (
                      <Section title={t.numbers} label={t.numbers} intro={data.profile ? t.numbersIntro : undefined}>
                        {data.profile && <MicrocycleProfile days={data.profile} />}
                        <StatGrid>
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
                        </StatGrid>
                      </Section>
                    )}
                    {data.toTrain.length > 0 && (
                      <Section
                        title={t.toTrain}
                        label={t.toTrain}
                        actions={<TextLink href="#/settimana/stagione">{t.details}</TextLink>}
                      >
                        <RowList>
                          {data.toTrain.map((s) => (
                            <ListRow
                              key={s.principleId}
                              title={data.principleNames.get(s.principleId) ?? "—"}
                              trailing={t.neg90(s.neg90)}
                            />
                          ))}
                        </RowList>
                      </Section>
                    )}
                  </>
                }
              >
                <div className="stack">
                  <TodoSection key={team.id} teamId={team.id} items={data.todos} rows={data.todoRows} />
                  {train.known && (
                    <Section title={t.session} label={t.session}>
                      {data.session ? (
                        <>
                          <Summary
                            title={data.session.event.title ?? it.modules.train.session}
                            meta={[
                              localParts(data.session.event.startsAt).time,
                              data.session.event.durationMin ? `${data.session.event.durationMin}′` : "",
                              data.session.session?.md ?? "",
                              data.session.session?.plannedRpe ? `RPE ${data.session.session.plannedRpe}` : "",
                              t.exercises(data.session.exercises),
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          />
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
                        <Summary
                          title={
                            match.event.match?.opponent
                              ? it.modules.squad.vs(match.event.match.opponent, match.event.match.home !== false)
                              : it.modules.squad.match
                          }
                          meta={`${dayLabel(match.event.startsAt)} · ${localParts(match.event.startsAt).time} · ${t.inDays(match.days)}${squad.known ? ` · ${t.matchState(match.hasLineup, match.planReady)}` : ""}`}
                        />
                        <div className="row">
                          <ButtonLink
                            href={
                              squad.known
                                ? // The first step still open for this match, else its plan.
                                  (data.todos.find((x) => x.product === "squad" && x.key.endsWith(`:${match.event.id}`))
                                    ?.href ?? matchHref(match.event.id, "piano"))
                                : "#/squadra/calendario"
                            }
                          >
                            {t.open}
                          </ButtonLink>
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
                        <CardGrid min={150}>
                          {data.boards.map((b) => (
                            <MediaLink
                              key={b.id}
                              href={`#/b/${encodeURIComponent(b.id)}`}
                              svg={b.thumbnail}
                              title={b.title}
                            />
                          ))}
                        </CardGrid>
                      ) : (
                        <EmptyState title={t.noBoards} />
                      )}
                    </Section>
                  )}
                </div>
              </Split>
            )}
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
