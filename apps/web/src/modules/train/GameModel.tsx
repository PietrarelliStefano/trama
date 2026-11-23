/**
 * The organisation's game model (F1): principles in five phases, sub-principles one level down. A starter
 * model can be loaded and changed; names and order are the coach's.
 */
import { Button, Menu, TextDialog, useConfirm } from "@trama/ui";
import type { GamePhase, Principle, Team } from "@trama/core-data";
import { GAME_PHASES } from "@trama/method";
import { useCallback, useEffect, useState } from "react";
import { it } from "../../it";
import { core } from "../../store";

const t = it.modules.train.model;

/** One principle: its name as text; rename and delete from the «…» menu (plan 2.0, T7: no fields always open). */
function PrincipleItem({
  p,
  canEdit,
  onRename,
  onDelete,
}: {
  p: Principle;
  canEdit: boolean;
  onRename: () => void;
  onDelete: () => Promise<void>;
}) {
  const [askConfirm, confirmDialog] = useConfirm();
  return (
    <div className="principle row tight">
      <span className="grow">{p.name}</span>
      {canEdit && (
        <Menu
          label={t.actionsOf(p.name)}
          items={[
            { label: t.rename, onSelect: onRename },
            {
              label: t.remove(p.name),
              danger: true,
              onSelect: async () => {
                if (await askConfirm(t.confirmRemove(p.name), { action: it.ui.remove, danger: true })) await onDelete();
              },
            },
          ]}
        />
      )}
      {confirmDialog}
    </div>
  );
}

/** What the name dialog is for: a new principle of a phase, a new sub-principle, or a rename. */
type Naming =
  | { kind: "new"; phase: GamePhase; parentId: string | null; parentName?: string }
  | { kind: "rename"; phase: GamePhase; parentId: string | null; principle: Principle };

export function GameModel({ team, canEdit }: { team: Team; canEdit: boolean }) {
  const [principles, setPrinciples] = useState<Principle[] | null>(null);
  const [error, setError] = useState("");
  const [naming, setNaming] = useState<Naming | null>(null);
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
                    onRename={() => setNaming({ kind: "rename", phase, parentId: null, principle: p })}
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
                          onRename={() => setNaming({ kind: "rename", phase, parentId: p.id, principle: c })}
                          onDelete={() => run(() => core.deletePrinciple(c.id))}
                        />
                      ))}
                    {canEdit && (
                      <Button
                        variant="quiet"
                        size="sm"
                        aria-label={t.addSubTo(p.name)}
                        onClick={() => setNaming({ kind: "new", phase, parentId: p.id, parentName: p.name })}
                      >
                        + {t.addSub}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              {canEdit && (
                <Button
                  variant="quiet"
                  size="sm"
                  aria-label={t.addTo(t.phases[phase])}
                  onClick={() => setNaming({ kind: "new", phase, parentId: null })}
                >
                  + {t.add}
                </Button>
              )}
            </div>
          );
        })}
      </div>
      <TextDialog
        open={!!naming}
        title={
          naming?.kind === "rename"
            ? t.rename
            : naming?.parentName
              ? t.addSubTo(naming.parentName)
              : naming
                ? t.addTo(t.phases[naming.phase])
                : ""
        }
        label={naming?.kind === "rename" ? t.name : naming?.parentId ? t.addSub : t.add}
        initial={naming?.kind === "rename" ? naming.principle.name : ""}
        action={naming?.kind === "rename" ? t.rename : it.ui.add}
        onClose={() => setNaming(null)}
        onSubmit={(name) => {
          const n = naming;
          setNaming(null);
          if (!n) return;
          void run(() => save(n.phase, name, n.parentId, n.kind === "rename" ? n.principle.id : undefined));
        }}
      />
    </section>
  );
}
