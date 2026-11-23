/**
 * The organisation's game model (F1): principles in five phases, sub-principles one level down. A starter
 * model can be loaded and changed; names and order are the coach's.
 */
import type { GamePhase, Principle, Team } from "@trama/core-data";
import { GAME_PHASES } from "@trama/method";
import { useCallback, useEffect, useState } from "react";
import { it } from "../../it";
import { useConfirm } from "../../ui/ConfirmDialog";
import { core } from "../../store";

const t = it.modules.train.model;

function AddRow({ label, onAdd }: { label: string; onAdd: (name: string) => Promise<void> }) {
  const [name, setName] = useState("");
  return (
    <form
      className="row tight"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        await onAdd(name.trim());
        setName("");
      }}
    >
      <input
        aria-label={label}
        placeholder={label}
        value={name}
        maxLength={80}
        onChange={(e) => setName(e.target.value)}
      />
      <button type="submit" disabled={!name.trim()}>
        +
      </button>
    </form>
  );
}

function PrincipleItem({
  p,
  canEdit,
  onSave,
  onDelete,
}: {
  p: Principle;
  canEdit: boolean;
  onSave: (name: string) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [askConfirm, confirmDialog] = useConfirm();
  const [name, setName] = useState(p.name);
  return (
    <div className="principle row tight">
      {canEdit ? (
        <input
          aria-label={t.name}
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name.trim() && name !== p.name && void onSave(name.trim())}
        />
      ) : (
        <span>{p.name}</span>
      )}
      {canEdit && (
        <button
          className="ghost danger"
          aria-label={t.remove(p.name)}
          onClick={async () =>
            (await askConfirm(t.confirmRemove(p.name), { action: it.ui.remove, danger: true })) && void onDelete()
          }
        >
          ✕
        </button>
      )}
      {confirmDialog}
    </div>
  );
}

export function GameModel({ team, canEdit }: { team: Team; canEdit: boolean }) {
  const [principles, setPrinciples] = useState<Principle[] | null>(null);
  const [error, setError] = useState("");
  const reload = useCallback(
    () => core.listPrinciples(team.orgId).then(setPrinciples, (e: Error) => setError(e.message)),
    [team.orgId],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  const run = async (fn: () => Promise<unknown>) => {
    setError("");
    try {
      await fn();
      await reload();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const save = (phase: GamePhase, name: string, parentId: string | null = null, id?: string) =>
    core.savePrinciple(
      team.orgId,
      { phase, name, parentId, sort: principles?.filter((p) => p.phase === phase).length ?? 0 },
      id,
    );

  if (!principles) return <p className="muted pad">{it.modules.loading}</p>;
  return (
    <section className="panel stack" aria-label={t.title}>
      <h2>{t.title}</h2>
      <p className="muted">{t.intro}</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!principles.length && canEdit && (
        <div className="notice stack">
          <span>{t.empty}</span>
          <div className="row">
            <button
              onClick={() =>
                run(async () => {
                  for (const phase of GAME_PHASES)
                    for (const [k, name] of t.starter[phase].entries())
                      await core.savePrinciple(team.orgId, { phase, name, sort: k });
                })
              }
            >
              {t.useStarter}
            </button>
          </div>
        </div>
      )}
      <div className="model">
        {GAME_PHASES.map((phase) => {
          const top = principles.filter((p) => p.phase === phase && !p.parentId);
          return (
            <div key={phase} className="model-phase stack">
              <h3>{t.phases[phase]}</h3>
              {top.map((p) => (
                <div key={p.id} className="stack tight principle-group">
                  <PrincipleItem
                    p={p}
                    canEdit={canEdit}
                    onSave={(name) => run(() => save(phase, name, null, p.id))}
                    onDelete={() => run(() => core.deletePrinciple(p.id))}
                  />
                  <div className="subs stack tight">
                    {principles
                      .filter((c) => c.parentId === p.id)
                      .map((c) => (
                        <PrincipleItem
                          key={c.id}
                          p={c}
                          canEdit={canEdit}
                          onSave={(name) => run(() => save(phase, name, p.id, c.id))}
                          onDelete={() => run(() => core.deletePrinciple(c.id))}
                        />
                      ))}
                    {canEdit && <AddRow label={t.addSub} onAdd={(name) => run(() => save(phase, name, p.id))} />}
                  </div>
                </div>
              ))}
              {canEdit && <AddRow label={t.add} onAdd={(name) => run(() => save(phase, name))} />}
            </div>
          );
        })}
      </div>
    </section>
  );
}
