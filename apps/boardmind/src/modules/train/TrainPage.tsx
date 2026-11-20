/** Trama Train: the week of training (block 5 of docs/ARCHITETTURA.md §6). Shown only with a train right. */
import { it } from "../../it";
import { SuiteNav } from "../../SuiteNav";

export default function TrainPage() {
  return (
    <div className="home">
      <SuiteNav current="train" />
      <header className="top">
        <h1 className="team-name">{it.modules.train.title}</h1>
      </header>
      <p className="muted">{it.modules.train.intro}</p>
    </div>
  );
}
