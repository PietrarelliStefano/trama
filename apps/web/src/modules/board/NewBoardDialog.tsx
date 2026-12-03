import { FORMATION_KEYS, type FormationKey } from "@trama/board-core";
import { Select } from "@trama/ui";
import type { Folder } from "@trama/board-store";
import { useEffect, useRef, useState } from "react";
import { it } from "../../it";
import { FilePick } from "../../FilePick";
import { fromTemplate, type Template } from "./templates";
import { useSession } from "../../session";
import { boardFromDraft } from "@trama/board-core";
import { useTeam } from "../../team/team";
import { boardFromText } from "../train/ai/aiClient";
import { useAi } from "../../rights";

type Kind = Template["kind"];

/** «Nuova lavagna»: title, starting point (§7.3: two formations in one step), folder. */
export function NewBoardDialog({
  open,
  folders,
  folderId,
  onClose,
  onCreated,
}: {
  open: boolean;
  folders: Folder[];
  folderId: string | null;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const { store } = useSession();
  const ref = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<Kind | "ai">("formations");
  const ai = useAi();
  const [describe, setDescribe] = useState("");
  const [working, setWorking] = useState(false);
  const { team } = useTeam();
  const [a, setA] = useState<FormationKey>("4-3-3");
  const [b, setB] = useState<FormationKey>("4-4-2");
  const [size, setSize] = useState({ w: 40, h: 30 });
  const [json, setJson] = useState("");
  const [folder, setFolder] = useState<string>(folderId ?? "");
  const [error, setError] = useState("");

  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) {
      setError("");
      setFolder(folderId ?? "");
      d.showModal();
    }
    if (!open && d.open) d.close();
  }, [open, folderId]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (kind === "ai") {
      // «Lavagna da testo»: the AI drafts entities and phases, the board engine makes and checks the document.
      if (!team) return setError(it.aiNoTeam);
      setWorking(true);
      setError("");
      try {
        const draft = await boardFromText(team.id, describe.trim());
        const doc = boardFromDraft({ ...draft, title: title.trim() || draft.title });
        const summary = await store.createBoard(doc, folder || null);
        setTitle("");
        setDescribe("");
        onCreated(summary.id);
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setWorking(false);
      }
      return;
    }
    try {
      const template: Template =
        kind === "formations"
          ? { kind, a, b }
          : kind === "rect"
            ? { kind, ...size }
            : kind === "import"
              ? { kind, json }
              : { kind };
      const doc = fromTemplate(template, title.trim() || (kind === "import" ? "" : it.untitled));
      const summary = await store.createBoard(doc, folder || null);
      setTitle("");
      onCreated(summary.id);
    } catch (err) {
      setError(kind === "import" ? it.importError : (err as Error).message);
    }
  };

  const formation = (value: FormationKey, set: (k: FormationKey) => void, label: string) => (
    <label className="field">
      <span>{label}</span>
      <Select value={value} onChange={(e) => set(e.target.value as FormationKey)}>
        {FORMATION_KEYS.map((k) => (
          <option key={k}>{k}</option>
        ))}
      </Select>
    </label>
  );

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="new-title">
      <form onSubmit={create} className="stack">
        <h2 id="new-title">{it.newBoard}</h2>
        <label className="field">
          <span>{it.title}</span>
          <input
            id="new-board-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={it.untitled}
            autoFocus
          />
        </label>
        <fieldset>
          <legend>{it.template}</legend>
          {(Object.keys(it.templates) as Kind[]).map((k) => (
            <label key={k} className="radio">
              <input type="radio" name="template" checked={kind === k} onChange={() => setKind(k)} />
              {it.templates[k]}
            </label>
          ))}
          {ai.board && (
            <label className="radio">
              <input type="radio" name="template" checked={kind === "ai"} onChange={() => setKind("ai")} />
              {it.fromAi}
            </label>
          )}
        </fieldset>
        {kind === "ai" && (
          <label className="field">
            <span>{it.aiDescribe}</span>
            <textarea
              rows={4}
              value={describe}
              maxLength={2000}
              placeholder={it.aiDescribeHint}
              onChange={(e) => setDescribe(e.target.value)}
            />
          </label>
        )}
        {kind === "formations" && (
          <div className="row">
            {formation(a, setA, it.teamA)}
            {formation(b, setB, it.teamB)}
          </div>
        )}
        {kind === "rect" && (
          <div className="row">
            <label className="field">
              <span>{it.width}</span>
              <input
                type="number"
                min={5}
                max={110}
                value={size.w}
                onChange={(e) => setSize({ ...size, w: Number(e.target.value) })}
              />
            </label>
            <label className="field">
              <span>{it.height}</span>
              <input
                type="number"
                min={4}
                max={75}
                value={size.h}
                onChange={(e) => setSize({ ...size, h: Number(e.target.value) })}
              />
            </label>
          </div>
        )}
        {kind === "import" && (
          <div className="field">
            <span>{it.file}</span>
            <FilePick
              label={it.chooseFile}
              accept="application/json,.json"
              showName
              onFile={async (f) => setJson(await f.text())}
            />
          </div>
        )}
        {folders.length > 0 && (
          <label className="field">
            <span>{it.folder}</span>
            <Select value={folder} onChange={(e) => setFolder(e.target.value)}>
              <option value="">{it.noFolder}</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </Select>
          </label>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="row end">
          <button type="button" onClick={onClose}>
            {it.cancel}
          </button>
          <button type="submit" className="primary" disabled={working || (kind === "ai" && !describe.trim())}>
            {working ? it.aiWorking : it.create}
          </button>
        </div>
      </form>
    </dialog>
  );
}
