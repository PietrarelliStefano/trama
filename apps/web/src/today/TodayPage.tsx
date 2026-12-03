/**
 * «Oggi»: the page shared by the products. The week as one thread (identity 3.0, choice c1: the days with their
 * load, sessions and match, the figures beside it), then today's session and what is open, who is there, the next
 * match, what the matches say to train and the recent boards. No stat tiles. Details stay inside each product.
 */
import { playerName } from "@trama/core-data";
import {
  ButtonLink,
  CardGrid,
  EmptyState,
  ListRow,
  MediaLink,
  MicrocycleProfile,
  Notice,
  PageHeader,
  RowList,
  Section,
  Split,
  StatusDot,
  Summary,
  TextLink,
} from "@trama/ui";
import { MotionConfig } from "motion/react";
import { useEffect, useState } from "react";
import { it } from "../it";
import { matchHref } from "../links";
import { useEntitlement } from "../rights";
import { useSession } from "../session";
import { SuiteNav } from "../SuiteNav";
import { dayLabel, localParts, today } from "../team/dates";
import { useTeam } from "../team/team";
import { useOrgFeatures } from "../players/features";
import { loadToday, type TodayData } from "./today";
import { TodoSection } from "./TodoSection";

const t = it.home;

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
            {/* Identity 3.0 (c1, «il filo»): the week as one line from Monday to Sunday, its figures beside it. */}
            {data?.profile && (
              <Section title={t.strip} label={t.strip}>
                <MicrocycleProfile
                  days={data.profile}
                  height={104}
                  note={data.week ? t.weekNote(data.week.real, data.week.planned, data.week.monotony) : undefined}
                />
              </Section>
            )}
            {data && (
              <Split
                wide
                aside={
                  <>
                    <Section title={t.who} label={t.who} actions={<span>{t.inSquad(data.squad.total)}</span>}>
                      <div className="row">
                        <StatusDot status="ok" label={t.whoOk(data.squad.available - data.squad.limited)} />
                        <StatusDot
                          status={data.squad.limited ? "warn" : "none"}
                          label={t.whoLimited(data.squad.limited)}
                        />
                        <StatusDot
                          status={data.squad.out.length ? "out" : "none"}
                          label={t.whoOut(data.squad.out.length)}
                        />
                      </div>
                      {data.squad.out.length > 0 && (
                        <RowList>
                          {data.squad.out.map((o) => (
                            <ListRow key={o.player.id} title={playerName(o.player)} trailing={t.status[o.status]} />
                          ))}
                        </RowList>
                      )}
                    </Section>
                    <Section title={t.nextMatch} label={t.nextMatch}>
                      {match ? (
                        <>
                          <Summary
                            title={
                              match.event.match?.opponent
                                ? it.modules.squad.vs(match.event.match.opponent, match.event.match.home !== false)
                                : it.modules.squad.match
                            }
                            meta={[
                              `${dayLabel(match.event.startsAt)} · ${localParts(match.event.startsAt).time} · ${t.inDays(match.days)}`,
                              squad.known ? t.matchState(match.hasLineup, match.planReady) : "",
                              data.position ? t.position(data.position.pos, data.position.points) : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          />
                          <div className="row">
                            <ButtonLink
                              href={
                                squad.known
                                  ? // The first step still open for this match, else its plan.
                                    (data.todos.find(
                                      (x) => x.product === "squad" && x.key.endsWith(`:${match.event.id}`),
                                    )?.href ?? matchHref(match.event.id, "piano"))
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
                  <TodoSection key={team.id} teamId={team.id} items={data.todos} rows={data.todoRows} />
                </div>
              </Split>
            )}
            {data && board.known && (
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
        )}
      </div>
    </MotionConfig>
  );
}
