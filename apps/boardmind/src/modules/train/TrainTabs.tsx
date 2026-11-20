/** Tabs of Trama Train: the week, the season (cycles and coverage), the game model. */
import { it } from "../../it";

const t = it.modules.train.tabs;

export type TrainTab = "week" | "season" | "model" | "method" | "library" | "players";

export const trainTabOf = (hash: string): TrainTab =>
  /^#\/settimana\/stagione/.test(hash)
    ? "season"
    : /^#\/settimana\/modello/.test(hash)
      ? "model"
      : /^#\/settimana\/libreria/.test(hash)
        ? "library"
        : /^#\/settimana\/giocatori/.test(hash)
          ? "players"
          : /^#\/settimana\/metodo/.test(hash)
            ? "method"
            : "week";

export function TrainTabs({ tab }: { tab: TrainTab }) {
  const link = (id: TrainTab, href: string, label: string) => (
    <a role="tab" aria-selected={tab === id} className={tab === id ? "on" : ""} href={href}>
      {label}
    </a>
  );
  return (
    <div className="modes" role="tablist">
      {link("week", "#/settimana", t.week)}
      {link("season", "#/settimana/stagione", t.season)}
      {link("model", "#/settimana/modello", t.model)}
      {link("method", "#/settimana/metodo", t.method)}
      {link("players", "#/settimana/giocatori", t.players)}
      {link("library", "#/settimana/libreria", t.library)}
    </div>
  );
}
