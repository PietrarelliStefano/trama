/**
 * A session on its own page (plan 2.0, T6): `#/settimana/seduta/<id>`. The same parts as the panel of the
 * week (SessionPanel with ExerciseList, TeamsPanel, AttendancePanel…), with room to work; the panel stays
 * as the quick look from the week.
 */
import type { Team } from "@trama/core-data";
import { mondayOf } from "@trama/method";
import { ButtonLink, EmptyState, Notice, PageHeader } from "@trama/ui";
import { useCallback, useEffect, useState } from "react";
import { it } from "../../../it";
import { core } from "../../../store";
import { SuiteNav } from "../../../SuiteNav";
import { dayLabel, localParts } from "../../../team/dates";
import { SessionPanel } from "../SessionPanel";
import { loadWeek, type WeekData } from "../week";

const t = it.modules.train;
const s = t.sessionEdit;

export function SessionPage({ team, eventId, canEdit }: { team: Team; eventId: string; canEdit: boolean }) {
  const [week, setWeek] = useState<WeekData | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const event = (await core.listEvents(team.id)).find((e) => e.id === eventId);
      if (!event) return setMissing(true);
      setWeek(await loadWeek(team, mondayOf(localParts(event.startsAt).date)));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [team, eventId]);
  useEffect(() => {
    void load();
  }, [load]);

  const item = week?.items.find((i) => i.event.id === eventId) ?? null;
  const back = week && item ? `#/settimana/seduta/${week.monday}/${eventId}` : "#/settimana";
  const md = item?.session?.md;
  return (
    <div className="home">
      <SuiteNav current="train" />
      {error && <Notice tone="error">{error}</Notice>}
      {missing ? (
        <EmptyState title={s.missing} action={<ButtonLink href="#/settimana">{s.backToWeek}</ButtonLink>} />
      ) : !item || !week ? (
        <Notice>{it.modules.loading}</Notice>
      ) : (
        <>
          <PageHeader
            eyebrow={t.eyebrow(team.name)}
            title={item.event.title ?? t.session}
            meta={[
              dayLabel(item.event.startsAt),
              localParts(item.event.startsAt).time,
              // The MD day, unless the title already says it (TrainMind's titles often do).
              md && !(item.event.title ?? "").includes(md) ? md : "",
            ]
              .filter(Boolean)
              .join(" · ")}
            actions={<ButtonLink href={back}>{s.backToWeek}</ButtonLink>}
          />
          <SessionPanel
            item={item}
            team={team}
            canEdit={canEdit}
            onChange={() => void load()}
            onClose={() => (location.hash = back)}
            week={week}
            page
          />
        </>
      )}
    </div>
  );
}
