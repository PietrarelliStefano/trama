/**
 * «Visti in partita» (docs/MATCH_TRAIN_COLLEGAMENTO.md R4, §5): what Trama Match counted in the last analysed
 * matches, by principle (negative and positive clips per 90 analysed minutes), the «da allenare» flag, the trend
 * match by match and the minutes trained on the principle in the cycle. No cause and effect is claimed. Until
 * Match is linked the summary of a match can be loaded from a file (`match-analysis/1`).
 */
import type { MatchAnalysis, Principle, Team } from "@trama/core-data";
import { principleTrend, seenInMatches } from "@trama/method";
import { useCallback, useEffect, useState } from "react";
import { it } from "../../it";
import { core } from "../../store";
import { resolveAnalysisFile } from "./matchImport";

const t = it.modules.train.seen;
const shortDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

function Trend({ analyses, principleId }: { analyses: MatchAnalysis[]; principleId: string }) {
  const points = principleTrend(analyses, principleId);
  const max = Math.max(1, ...points.flatMap((p) => [p.neg90, p.pos90]));
  const W = Math.max(points.length, 1) * 64;
  const H = 90;
  return (
    // With one or two matches the drawing must not grow to the width of the panel.
    <svg
      className="load-chart seen-trend"
      viewBox={`0 0 ${W} ${H + 30}`}
      style={{ maxWidth: W * 2.2 }}
      role="img"
      aria-label={t.trend}
    >
      {points.map((p, k) => {
        const x = k * 64 + 10;
        const hn = (p.neg90 / max) * H;
        const hp = (p.pos90 / max) * H;
        return (
          <g key={p.matchId}>
            <rect className="bar-negative" x={x} y={H - hn} width={18} height={hn} rx={2}>
              <title>{t.negTitle(p.neg90)}</title>
            </rect>
            <rect className="bar-positive" x={x + 20} y={H - hp} width={18} height={hp} rx={2}>
              <title>{t.posTitle(p.pos90)}</title>
            </rect>
            <text x={x + 19} y={H + 13} textAnchor="middle" className="bar-label">
              {shortDate(p.playedOn)}
            </text>
            <text x={x + 19} y={H + 26} textAnchor="middle" className="bar-label">
              {p.opponent.slice(0, 9)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function SeenInMatches({
  team,
  principles,
  trained,
  canEdit,
}: {
  team: Team;
  principles: readonly Principle[];
  /** Minutes trained by principle in the cycle shown (from the coverage). */
  trained: ReadonlyMap<string, number>;
  canEdit: boolean;
}) {
  const [analyses, setAnalyses] = useState<MatchAnalysis[] | null>(null);
  const [lastN, setLastN] = useState(3);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const reload = useCallback(() => core.listMatchAnalyses(team.id).then(setAnalyses, () => setAnalyses([])), [team.id]);
  useEffect(() => {
    void reload();
  }, [reload]);
  if (!analyses) return null;
  const name = (id: string) => principles.find((p) => p.id === id)?.name ?? "—";
  const seen = seenInMatches(analyses, lastN);

  const load = async (file: File) => {
    setError("");
    setNotice("");
    try {
      const resolved = resolveAnalysisFile(JSON.parse(await file.text()), {
        teamId: team.id,
        principles,
        newId: () => globalThis.crypto.randomUUID(),
      });
      if (!resolved) throw new Error(t.badFile);
      const result = await core.submitMatchAnalysis(resolved.payload);
      const skipped = [...resolved.unknown, ...result.rejected.map((r) => name(r.principle_id))];
      setNotice(t.loaded(resolved.payload.opponent, result.findings, skipped));
      await reload();
    } catch (e) {
      setError(e instanceof SyntaxError ? t.badFile : (e as Error).message);
    }
  };

  return (
    <section className="panel stack" aria-label={t.title}>
      <div className="row between">
        <h2>{t.title}</h2>
        {analyses.length > 0 && (
          <label className="field small">
            <span>{t.lastN}</span>
            <select value={lastN} onChange={(e) => setLastN(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <p className="muted">{analyses.length ? t.intro : t.empty}</p>
      {seen.length > 0 && (
        <div className="table-wrap">
          <table className="standings seen">
            <thead>
              <tr>
                <th>{t.principle}</th>
                <th className="num">{t.negative}</th>
                <th className="num">{t.positive}</th>
                <th className="num">{t.per90}</th>
                <th className="num">{t.trained}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {seen.map((r) => (
                <tr key={r.principleId} className={r.toTrain ? "to-train" : ""}>
                  <td>
                    <button
                      className="link"
                      aria-expanded={open === r.principleId}
                      onClick={() => setOpen(open === r.principleId ? null : r.principleId)}
                    >
                      {name(r.principleId)}
                    </button>
                  </td>
                  <td className="num">{r.negative}</td>
                  <td className="num">{r.positive}</td>
                  <td className="num">{t.perValues(r.neg90, r.pos90)}</td>
                  <td className="num">{t.minutes(Math.round(trained.get(r.principleId) ?? 0))}</td>
                  <td>{r.toTrain && <span className="badge warn">{t.toTrain}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && (
        <div className="stack tight">
          <b>{t.trendOf(name(open))}</b>
          <Trend analyses={analyses} principleId={open} />
          <p className="muted small">{t.trendNote}</p>
        </div>
      )}
      {analyses.length > 0 && (
        <details>
          <summary>{t.matches(analyses.length)}</summary>
          <ul className="seen-matches">
            {analyses.map((a) => (
              <li key={a.id} className="row tight">
                <span className="grow">
                  {shortDate(a.playedOn)} · {a.opponent}
                  {a.scoreFor !== null && a.scoreAgainst !== null ? ` · ${a.scoreFor}–${a.scoreAgainst}` : ""}
                  <span className="muted">
                    {" "}
                    ·{" "}
                    {t.analysed(
                      a.analyzedMinutes,
                      a.findings.reduce((n, f) => n + f.clipCount, 0),
                    )}
                  </span>
                </span>
                {canEdit && (
                  <button
                    className="ghost danger small"
                    aria-label={t.remove(a.opponent)}
                    onClick={async () => {
                      if (!window.confirm(t.confirmRemove(a.opponent))) return;
                      try {
                        await core.deleteMatchAnalysis(a.id);
                        await reload();
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }}
                  >
                    ✕
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {notice && <p className="notice">{notice}</p>}
      {canEdit && (
        <label className="field small">
          <span>{t.file}</span>
          <input
            type="file"
            accept="application/json,.json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void load(f);
              e.target.value = "";
            }}
          />
        </label>
      )}
    </section>
  );
}
