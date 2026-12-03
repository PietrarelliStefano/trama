/**
 * «Video della partita» in the session (docs/PIANO_GIOCATORI.md §6): the staff uploads up to 6 MP4 clips of 30 seconds
 * for a group of the session. Shown only with the `clips` switch on; the database checks limits and rights again.
 */
import { Button, FieldRow, Input, Notice, Section, Select } from "@trama/ui";
import type { SessionClip, Team } from "@trama/core-data";
import { useCallback, useEffect, useState } from "react";
import { it } from "../it";
import { players } from "../store";
import { ClipPlayer } from "./ClipPlayer";
import { useOrgFeatures } from "./features";

const t = it.players;
const MAX_BYTES = 25_000_000;

/** Duration of a video file in seconds, read by the browser. */
function durationOf(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    const url = URL.createObjectURL(file);
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(v.duration);
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(t.clipNotMp4));
    };
    v.src = url;
  });
}

const day = (iso: string) =>
  new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));

function Release({ orgId }: { orgId: string }) {
  const [at, setAt] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState("");
  useEffect(() => {
    void players.videoRelease(orgId).then(setAt, () => setAt(null));
  }, [orgId]);
  if (at === undefined) return null;
  const set = async (confirmed: boolean) => {
    setError("");
    try {
      await players.confirmVideoRelease(orgId, confirmed);
      setAt(await players.videoRelease(orgId));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <div className="stack tight">
      {at ? (
        <FieldRow>
          <span className="muted">{t.clipsReleased(day(at))}</span>
          <Button variant="quiet" onClick={() => void set(false)}>
            {t.clipsUnconfirm}
          </Button>
        </FieldRow>
      ) : (
        <>
          <Notice>{t.clipsStaffOnly}</Notice>
          <p className="muted small">{t.clipsReleaseText}</p>
          <FieldRow>
            <Button onClick={() => void set(true)}>{t.clipsConfirm}</Button>
          </FieldRow>
        </>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}

export function SessionClips({
  eventId,
  team,
  groups,
  canEdit,
}: {
  eventId: string;
  team: Team;
  groups: { id: string; name: string }[];
  canEdit: boolean;
}) {
  const on = useOrgFeatures(team.orgId).includes("clips");
  const [clips, setClips] = useState<SessionClip[]>([]);
  const [title, setTitle] = useState("");
  const [group, setGroup] = useState(groups[0]?.id ?? "main");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    try {
      setClips(await players.sessionClips(eventId));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [eventId]);
  useEffect(() => {
    if (on) void reload();
  }, [on, reload]);
  if (!on) return null;
  const groupName = (id: string) => groups.find((g) => g.id === id)?.name ?? id;
  return (
    <Section title={t.clipsTitle} intro={t.clipsIntro}>
      <Release orgId={team.orgId} />
      {clips.length === 0 && <p className="muted">{t.clipsNone}</p>}
      {clips.map((c) => (
        <article key={c.id} className="stack tight" aria-label={c.title}>
          <FieldRow>
            <b>{c.title}</b>
            <span className="muted small">{t.clipMeta(c.durationS, groupName(c.groupId))}</span>
            {canEdit && (
              <Button
                variant="quiet"
                aria-label={t.clipDelete(c.title)}
                onClick={async () => {
                  setError("");
                  try {
                    await players.deleteSessionClip(c.id);
                    await reload();
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              >
                ✕
              </Button>
            )}
          </FieldRow>
          <ClipPlayer title={c.title} path={c.path} />
        </article>
      ))}
      {canEdit && clips.length < 6 && (
        <form
          className="stack tight"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!file) return;
            setError("");
            if (file.type !== "video/mp4") return setError(t.clipNotMp4);
            if (file.size > MAX_BYTES) return setError(t.clipTooBig);
            setBusy(true);
            try {
              const seconds = await durationOf(file);
              if (seconds > 30.5) throw new Error(t.clipTooLong);
              await players.addSessionClip(team.orgId, eventId, file, {
                title: title.trim(),
                groupId: group,
                durationS: Math.min(30, seconds),
              });
              setTitle("");
              setFile(null);
              await reload();
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <FieldRow>
            <label className="field">
              <span>{t.clipTitle}</span>
              <Input value={title} maxLength={80} required onChange={(e) => setTitle(e.target.value)} />
            </label>
            {groups.length > 1 && (
              <label className="field">
                <span>{t.clipGroup}</span>
                <Select value={group} onChange={(e) => setGroup(e.target.value)}>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            <label className="field">
              <span>{t.clipFile}</span>
              <Input type="file" accept="video/mp4" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
          </FieldRow>
          <FieldRow>
            <Button type="submit" variant="primary" disabled={busy || !file}>
              {busy ? t.clipUploading : t.clipAdd}
            </Button>
          </FieldRow>
        </form>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </Section>
  );
}
