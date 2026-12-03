/**
 * The call-up as an image (docs/SQUAD_BASE.md §4.2, F1): square or tall PNG in the «Regia» look, made on the device
 * from what the staff sees, shared with the system sheet where there is one, downloaded elsewhere. No public link,
 * no request to the network; crest and colour are remembered on this device for the team.
 */
import { CALLUP_FONTS, drawCallupCard, loadLogo, lookFrom, type CallupPlayer } from "@trama/board-export";
import type { CalendarEvent, CallupResponse, Player } from "@trama/core-data";
import { playerName } from "@trama/core-data";
import { Button, Dialog, Field, Input, Segmented, Split, TimeField } from "@trama/ui";
import { useEffect, useRef, useState } from "react";
import { FilePick } from "../../../FilePick";
import { it } from "../../../it";
import { shrinkCrest } from "../../board/ClubTheme";
import { localParts } from "../../../team/dates";

const t = it.modules.squad.callupImage;

type Format = "square" | "tall";
type Names = "short" | "full";
interface Brand {
  color?: string;
  logo?: string;
}

const SIZES: Record<Format, [number, number]> = { square: [1080, 1080], tall: [1080, 1920] };
const brandKey = (teamId: string) => `trama.callupBrand.${teamId}`;

function readBrand(teamId: string): Brand {
  try {
    const v = JSON.parse(localStorage.getItem(brandKey(teamId)) ?? "{}") as Brand;
    return {
      ...(typeof v.color === "string" ? { color: v.color } : {}),
      ...(typeof v.logo === "string" ? { logo: v.logo } : {}),
    };
  } catch {
    return {};
  }
}

function saveBrand(teamId: string, b: Brand) {
  try {
    localStorage.setItem(brandKey(teamId), JSON.stringify(b));
  } catch {
    // Storage full or blocked: the choice lasts until the window closes.
  }
}

/** «Rossi M.» or the full name. */
const nameOf = (p: Player, names: Names) =>
  names === "full" || !p.firstName?.trim() ? playerName(p) : `${p.lastName} ${p.firstName.trim()[0]!.toUpperCase()}.`;

const dmy = (iso: string) => iso.split("-").reverse().join("/");

/** The players called up (any answer but «No»), by shirt number and surname, then the guests of the match. */
export function calledPlayers(
  players: readonly Player[],
  rows: ReadonlyMap<string, { response: CallupResponse }>,
  guests: readonly Player[],
  names: Names,
): CallupPlayer[] {
  const called = players
    .filter((p) => rows.has(p.id) && rows.get(p.id)!.response !== "no")
    .sort((a, b) => (a.number ?? 999) - (b.number ?? 999) || a.lastName.localeCompare(b.lastName, "it"));
  return [
    ...called.map((p) => ({ number: p.number === null ? null : String(p.number), name: nameOf(p, names) })),
    ...guests.map((g) => ({ number: null, name: g.lastName })),
  ];
}

export function CallupImage({
  teamId,
  teamName,
  match,
  players,
  rows,
  guests,
}: {
  teamId: string;
  teamName: string;
  match: CalendarEvent;
  players: readonly Player[];
  rows: ReadonlyMap<string, { response: CallupResponse }>;
  guests: readonly Player[];
}) {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<Format>("square");
  const [names, setNames] = useState<Names>("short");
  const [meetTime, setMeetTime] = useState("");
  const [meetPlace, setMeetPlace] = useState("");
  const [brand, setBrand] = useState<Brand>(() => readBrand(teamId));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);

  const opponent = match.match?.opponent?.trim() || match.title?.trim() || "";
  const { date, time } = localParts(match.startsAt);

  const setBrandSaved = (b: Brand) => {
    setBrand(b);
    saveBrand(teamId, b);
  };

  // Draws the preview, which is also the image that is shared (same canvas, full size).
  useEffect(() => {
    if (!open) return;
    let alive = true;
    void (async () => {
      const c = canvas.current;
      if (!c) return;
      const [w, h] = SIZES[format];
      await Promise.all(CALLUP_FONTS.map((f) => document.fonts?.load(f).catch(() => [])));
      const logo = brand.logo ? await loadLogo(brand.logo) : null;
      if (!alive) return;
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      const now = localParts(new Date().toISOString());
      const day = new Date(match.startsAt).toLocaleDateString("it-IT", {
        weekday: "long",
        day: "numeric",
        month: "long",
      });
      const m = match.match;
      const competition = [m?.competition?.trim(), m?.home === undefined ? "" : m.home ? t.home : t.away]
        .filter(Boolean)
        .join(" · ");
      drawCallupCard(
        ctx,
        {
          eyebrow: t.eyebrow(teamName),
          title: opponent ? t.against(opponent) : t.noOpponent,
          when: `${day} · ${t.at(time)}`,
          details: [
            meetTime || meetPlace.trim() ? t.meet(meetTime, meetPlace.trim()) : "",
            match.location?.trim() ? t.ground(match.location.trim()) : "",
            competition,
          ],
          heading: t.heading(calledPlayers(players, rows, guests, names).length),
          players: calledPlayers(players, rows, guests, names),
          empty: t.empty,
          footer: t.footer(dmy(now.date).slice(0, 5), now.time),
        },
        w,
        h,
        lookFrom(brand.color ?? logo?.color ?? undefined, logo),
      );
    })();
    return () => {
      alive = false;
    };
  }, [open, format, names, meetTime, meetPlace, brand, match, teamName, opponent, time, players, rows, guests]);

  const share = async () => {
    const c = canvas.current;
    if (!c) return;
    setBusy(true);
    setError("");
    try {
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
      if (!blob) throw new Error(t.crestError);
      const name = t.fileName(opponent, dmy(date).replace(/\//g, "-"));
      const file = new File([blob], name, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: t.title });
          return;
        } catch (e) {
          if ((e as Error).name === "AbortError") return;
          // Sharing refused (permissions, desktop browser): fall back to the download.
        }
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button onClick={() => setOpen(true)}>{t.open}</Button>
      <Dialog
        open={open}
        title={t.title}
        size="wide"
        onClose={() => setOpen(false)}
        actions={
          <>
            <Button variant="quiet" onClick={() => setOpen(false)}>
              {t.close}
            </Button>
            <Button variant="primary" disabled={busy} onClick={() => void share()}>
              {t.share}
            </Button>
          </>
        }
      >
        <p className="muted small">{t.intro}</p>
        <Split
          aside={
            <canvas
              ref={canvas}
              role="img"
              aria-label={t.preview}
              style={{ display: "block", width: "100%", maxWidth: format === "tall" ? 260 : 360, height: "auto" }}
            />
          }
        >
          <div className="stack tight callup-brand">
            <Segmented
              label={t.format}
              value={format}
              onChange={setFormat}
              options={[
                { value: "square", label: t.square },
                { value: "tall", label: t.tall },
              ]}
            />
            <Segmented
              label={t.names}
              value={names}
              onChange={setNames}
              options={[
                { value: "short", label: t.short },
                { value: "full", label: t.full },
              ]}
            />
            <Field label={t.meetTime}>
              <TimeField value={meetTime} onChange={setMeetTime} />
            </Field>
            <Field label={t.meetPlace}>
              <Input
                value={meetPlace}
                maxLength={60}
                placeholder={t.meetPlaceHint}
                onChange={(e) => setMeetPlace(e.target.value)}
              />
            </Field>
            <Field label={t.color}>
              <input
                type="color"
                value={lookFrom(brand.color).accent.toLowerCase()}
                onChange={(e) => setBrandSaved({ ...brand, color: e.target.value.toUpperCase() })}
              />
            </Field>
            <div className="row">
              {brand.logo && <img className="crest" src={brand.logo} alt={t.crest} />}
              <FilePick
                label={t.crestChoose}
                accept="image/png,image/jpeg,image/svg+xml,image/webp"
                onFile={async (file) => {
                  try {
                    const { url, color } = await shrinkCrest(file);
                    setError("");
                    setBrandSaved(color ? { logo: url, color } : { ...brand, logo: url });
                  } catch {
                    setError(t.crestError);
                  }
                }}
              />
              {brand.logo && (
                <Button variant="quiet" onClick={() => setBrandSaved(brand.color ? { color: brand.color } : {})}>
                  {t.crestRemove}
                </Button>
              )}
            </div>
            <p className="muted small">{t.brandNote}</p>
          </div>
        </Split>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </Dialog>
    </>
  );
}
