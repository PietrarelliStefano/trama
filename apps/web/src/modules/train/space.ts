/**
 * Space per player of an exercise (TrainMind's `appType`, `appOf`, `appBadge`): the area from «spazio» (or the
 * description) over the players on one field, against the range of the kind of work (Train › Metodo, «Spazio»);
 * «stretto» or «largo» outside it. Shown in the session's sheet and in the field PDF.
 */
import { parseTeams } from "@trama/lineup";
import { DEFAULT_SPACES, MD_INFO, type Exercise, type SpaceType } from "@trama/method";

/** Width and length in metres written in a text («30x20», «40 × 30 m»), or null. */
export function parseDims(text: string | undefined): [number, number] | null {
  const m = String(text ?? "").match(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)/i);
  return m ? [Number(m[1]!.replace(",", ".")), Number(m[2]!.replace(",", "."))] : null;
}

/** The kind of work of an exercise for the space ranges, or null when space per player says nothing. */
export function spaceType(e: Pick<Exercise, "name" | "players" | "phase">, md: string | null): SpaceType | null {
  const n = `${e.name ?? ""} ${e.players ?? ""}`.toLowerCase();
  if (e.phase === "attivazione" || e.phase === "condizionale") return null;
  if (
    /angol|punizion|palle inattive|piazzat|tiro|cross|finalizz|strategia 11c0|11c0|a secco|prevenzion|duell|1c1|2c1|a ondate|sprint/.test(
      n,
    )
  )
    return null;
  const kind = md ? MD_INFO[md as keyof typeof MD_INFO]?.kind : undefined;
  if (/rondo/.test(n)) return "rondo";
  if (e.phase === "finale" || /^partita/.test((e.name ?? "").toLowerCase())) return kind === "ten" ? "tension" : "game";
  if (/possess|posizional/.test(n) && !/port/.test(n)) return "possession";
  return kind === "ten" ? "tension" : kind === "dur" ? "endurance" : kind === "vel" || kind === "att" ? "speed" : null;
}

/** m² per player on one field, the players counted and the area; null when space or numbers are missing. */
export function spacePerPlayer(
  e: Pick<Exercise, "name" | "players" | "space" | "description">,
): { perPlayer: number; players: number; area: number } | null {
  const t = parseTeams(e);
  if (!t.sizes.length) return null;
  const dims = parseDims(e.space) ?? parseDims(e.description);
  if (!dims) return null;
  const area = dims[0] * dims[1];
  const g = String(e.players ?? "").toLowerCase();
  const fields = t.sizes.length >= 4 ? 2 : 1;
  const perField = t.sizes.slice(0, 2).reduce((a, b) => a + b, 0) + Math.round(t.jollies / fields);
  const keepers =
    /\+\s*p\b|portier/.test(g) &&
    !/con il preparatore/.test(g) &&
    !/rondo|possess/.test(g + (e.name ?? "").toLowerCase())
      ? 2
      : 0;
  const players = perField + keepers;
  if (!players || !area) return null;
  return { perPlayer: Math.round(area / players), players, area: Math.round(area) };
}

export interface SpaceCheck {
  perPlayer: number;
  type: SpaceType;
  range: [number, number];
  verdict: "ok" | "narrow" | "wide";
}

/** The space per player of an exercise against its range, or null when it does not apply. */
export function spaceCheck(
  e: Pick<Exercise, "name" | "players" | "space" | "description" | "phase">,
  md: string | null,
  spaces: Partial<Record<SpaceType, [number, number]>> = DEFAULT_SPACES,
): SpaceCheck | null {
  const type = spaceType(e, md);
  const s = spacePerPlayer(e);
  if (!type || !s) return null;
  const range = spaces[type] ?? DEFAULT_SPACES[type];
  const verdict = s.perPlayer < range[0] ? "narrow" : s.perPlayer > range[1] ? "wide" : "ok";
  return { perPlayer: s.perPlayer, type, range, verdict };
}
