/** «Piano» in Squadra › Staff (docs/PIANO_VENDITA.md V5): the organisation's plan and the way to the page of the plans. */
import { ButtonLink, Section } from "@trama/ui";
import { it } from "../it";
import { useEntitlement } from "../rights";

const t = it.billing;

export function PlanSection() {
  const board = useEntitlement("board");
  const pro = board.active && board.tier !== null && board.tier !== "free";
  return (
    <Section title={t.section} label={t.section} intro={t.sectionIntro}>
      <p>
        <b>{pro ? t.boardPro.name : t.free.name}</b>
      </p>
      <div className="tu-actions">
        <ButtonLink href="#/piani">{t.open}</ButtonLink>
      </div>
    </Section>
  );
}
