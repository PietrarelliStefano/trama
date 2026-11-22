/** The changes the assistant proposes at the end of an answer: listed, applied to the week only on «Applica». */
import type { Drill, Team } from "@trama/core-data";
import { addDays } from "@trama/method";
import { useState } from "react";
import type { StaffAction } from "../../../../api/_ai/contract";
import { it } from "../../../it";
import { core } from "../../../store";
import { actionLabel, applyStaffActions } from "./staffActions";

const t = it.modules.train.ai.staff;
const date = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export function StaffCard({
  team,
  monday,
  actions,
  applied,
  canApply,
  onApplied,
}: {
  team: Team;
  monday: string;
  actions: StaffAction[];
  applied: number | undefined;
  canApply: boolean;
  onApplied: (n: number) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [error, setError] = useState("");
  // All on the week after: the title says that week and the lines need not repeat it.
  const allNext = actions.every((a) => a.week === "next");
  const title = t.title(date(allNext ? addDays(monday, 7) : monday));
  return (
    <div className="staff-card stack tight" aria-label={title}>
      <b>{title}</b>
      <ul>
        {actions.map((a, k) => (
          <li key={k}>{actionLabel(a, !allNext)}</li>
        ))}
      </ul>
      {skipped.length > 0 && (
        <div className="small">
          <b>{t.skipped}:</b>
          <ul>
            {skipped.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        {applied !== undefined ? (
          <span className="staff-done">{t.applied(applied)}</span>
        ) : (
          canApply && (
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  const drills = await core.listDrills(team.orgId).catch((): Drill[] => []);
                  const r = await applyStaffActions(team, monday, actions, drills);
                  setSkipped(r.skipped);
                  onApplied(r.done);
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? t.applying : t.apply}
            </button>
          )
        )}
        <a className="button ghost" href="#/settimana">
          {t.goWeek}
        </a>
      </div>
    </div>
  );
}
