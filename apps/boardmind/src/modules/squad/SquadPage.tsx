/** Trama Squad: call-ups, line-ups, results (phase C of docs/ROADMAP.md). Shown only with a squad right. */
import { it } from "../../it";
import { SuiteNav } from "../../SuiteNav";

export default function SquadPage() {
  return (
    <div className="home">
      <SuiteNav current="squad" />
      <header className="top">
        <h1 className="team-name">{it.modules.squad.title}</h1>
      </header>
      <p className="muted">{it.modules.squad.intro}</p>
    </div>
  );
}
