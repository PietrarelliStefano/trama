/**
 * Identity 3.0, block I1 (docs/PIANO_IDENTITA.md): the comparison board. For each choice (pitch, titles, Oggi,
 * navigation, social) today's look as reference and the alternatives side by side, drawn with the real
 * components of @trama/ui and the board engine. Static page of the catalogue, never in the app.
 */
import { Segmented } from "@trama/ui";
import {
  atmosphere,
  pitch,
  reference,
  titles,
  type Atmosphere,
  type PitchName,
  type PitchStyle,
  type TitleName,
} from "@trama/tokens/identity-draft";
import { field } from "@trama/tokens";
import { useMemo, useState, type ReactNode } from "react";
import { demoBoard } from "../demoBoard";
import { it } from "./it";
import { PhoneBar, ThinColumn, TopBar } from "./nav";
import { TodayPage, WeekThread, type Layout } from "./oggi";
import { pitchSvg } from "./pitch";
import { atmosphereMeasures, pitchMeasures, skin } from "./skin";

const shot = (name: string) => new URL(`../../../../docs/identita/prima/${name}.webp`, import.meta.url).href;

type AltKey = keyof typeof it.alt;

/** One alternative: its name, the reason, the drawing, the measures. */
function Alt({
  id,
  current,
  children,
  measures,
  style,
  wide,
  combo,
}: {
  id: AltKey;
  current?: boolean;
  children: ReactNode;
  measures?: ReactNode;
  style?: React.CSSProperties;
  wide?: boolean;
  combo?: boolean;
}) {
  const a = it.alt[id];
  return (
    <article
      className={`id-alt${wide ? " id-alt--wide" : ""}${combo ? " id-alt--combo" : ""}`}
      data-alt={id}
      style={style}
    >
      <header className="id-alt-head">
        <h3 className="id-alt-name">
          {a.name}
          {current && <span className="id-badge">{it.current}</span>}
        </h3>
        <p className="id-alt-why">{a.why}</p>
      </header>
      <div className="id-alt-body">{children}</div>
      {measures && <p className="id-alt-measures">{measures}</p>}
    </article>
  );
}

function Choice({ id, children, grey }: { id: keyof typeof it.choices; children: ReactNode; grey?: boolean }) {
  const c = it.choices[id];
  return (
    <section className={`id-choice${grey ? " is-grey" : ""}`} id={`scelta-${id}`}>
      <h2 className="id-choice-title">{c.title}</h2>
      <p className="id-choice-lead">{c.lead}</p>
      <div className="id-alts">{children}</div>
    </section>
  );
}

function AtmMeasures({ atm }: { atm: Atmosphere }) {
  const m = atmosphereMeasures(atm);
  return (
    <>
      {it.m.text} {m.text}:1 · {it.m.muted} {m.muted}:1 · {it.m.amber} {m.amber}:1
    </>
  );
}

function PitchMeasures({ style }: { style: PitchStyle }) {
  const m = pitchMeasures(style);
  return (
    <span className={m.ok ? undefined : "id-fail"}>
      {it.m.numbersA} {m.a}:1 · {it.m.numbersB} {m.b}:1 · {it.m.teamsGrey} {m.grey}:1
    </span>
  );
}

function Pitch({
  style,
  phase = 4,
  rotate = false,
  label,
}: {
  style: PitchStyle;
  phase?: number;
  rotate?: boolean;
  label: string;
}) {
  const doc = useMemo(() => demoBoard(), []);
  const svg = useMemo(() => pitchSvg(doc, style, { phase, rotate, label }), [doc, style, phase, rotate, label]);
  return <div className="id-pitch" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** b — a page head, a section, a row of data and the MD days in one title voice. */
function TitleSample({ voice }: { voice: TitleName }) {
  return (
    <div className="id-skin id-titlesample" style={skin("grafite", voice)}>
      <p className="id-crumb">{it.demo.crumbTrain}</p>
      <p className="id-h1">{it.demo.todayTitle}</p>
      <p className="id-meta">{it.demo.week}</p>
      <p className="id-h2">{it.demo.sectionLoad}</p>
      <p className="id-numbers">
        <span className="id-fig id-fig--lg">644</span> {it.demo.ofPlanned} ·{" "}
        <span className="id-fig id-fig--lg">0,4</span> {it.demo.monotonyWord}
      </p>
      <p className="id-mds">
        {["MD+2", "MD-3", "MD-2", "MD-1", "MD"].map((md) => (
          <span key={md} className="id-fig id-md">
            {md}
          </span>
        ))}
      </p>
      <p className="id-h1 id-h1--sm">{it.demo.boardPhase}</p>
    </div>
  );
}

/** e — a 9:16 export: card, the pitch turned (team A upwards), numbered banner, Faro, the mark. */
function Social({ atm, style }: { atm: Atmosphere; style: PitchStyle }) {
  const s = it.social;
  return (
    <div className="id-skin id-social" style={skin(atm, "archivo")}>
      <p className="id-social-eyebrow">{s.eyebrow}</p>
      <p className="id-social-title">{s.title}</p>
      <Pitch style={style} rotate label={s.title} />
      <div className="id-banner">
        <span className="id-banner-n id-fig">04</span>
        <span className="id-banner-bar">{s.phase}</span>
      </div>
      <p className="id-social-rule">{s.rule}</p>
      <span className="id-social-mark">{s.mark}</span>
    </div>
  );
}

/** Schematic stand-in for Cutback's app (ROADMAP §5.2): mint, white rounded cards, dark green hero, orange. */
function CutbackSketch() {
  const r = reference.cutbackApp;
  return (
    <div className="id-ref-cut" style={{ background: r.bg, color: r.text }}>
      <div className="id-ref-hero" style={{ background: r.hero, color: r.heroText }}>
        <small>{it.ref.cutToday}</small>
        <strong>{it.demo.sessionName}</strong>
        <span className="id-ref-pill" style={{ background: r.accent, color: r.heroText }}>
          {it.demo.openSession}
        </span>
      </div>
      {[0, 1].map((i) => (
        <div key={i} className="id-ref-card" style={{ background: r.card }}>
          {it.demo.todos[i]!.what}
        </div>
      ))}
    </div>
  );
}

function CutbackSocialSketch() {
  const r = reference.cutbackSocial;
  const p = reference.itaktiki;
  const style: PitchStyle = {
    ...pitch.erba,
    teamA: { primary: p.teamA, secondary: field.line, text: atmosphere.carta.panel },
    teamB: { primary: r.accent, secondary: field.line, text: atmosphere.carta.panel },
  };
  return (
    <div className="id-social id-ref-social" style={{ background: r.bg, color: r.title }}>
      <p className="id-ref-social-title">
        {it.ref.cutReel.split(" ").slice(0, 2).join(" ")}{" "}
        <span style={{ color: r.accent }}>{it.ref.cutReel.split(" ").slice(2).join(" ")}</span>
      </p>
      <Pitch style={style} rotate label={it.ref.cutReel} />
      <p className="id-ref-rules" style={{ background: r.accent }}>
        {it.ref.cutRules}
      </p>
    </div>
  );
}

function ItaktikiSketch() {
  const p = reference.itaktiki;
  const style: PitchStyle = {
    ...pitch.erba,
    base: p.grass,
    stripe: p.stripe,
    teamA: { primary: p.teamA, secondary: atmosphere.carta.panel, text: atmosphere.carta.panel },
    teamB: { primary: p.teamB, secondary: atmosphere.carta.panel, text: atmosphere.carta.panel },
  };
  return (
    <div className="id-ref-ita" style={{ background: p.bar, color: p.text }}>
      <Pitch style={style} label={it.alt.ri.name} />
    </div>
  );
}

const COMBOS: Array<{ id: AltKey; atm: Atmosphere; title: TitleName; pitch: PitchName; layout: Layout }> = [
  { id: "k1", atm: "grafite", title: "archivo", pitch: "notte", layout: "c1" },
  { id: "k2", atm: "carta", title: "schibsted", pitch: "cartaOsso", layout: "c2" },
  { id: "k3", atm: "grafite", title: "inter", pitch: "desaturato", layout: "c3" },
];

export function Identita() {
  const doc = useMemo(() => demoBoard(), []);
  const [atm, setAtm] = useState<Atmosphere>("grafite");
  const [voice, setVoice] = useState<TitleName>("archivo");
  const [field2, setField2] = useState<PitchName>("notte");
  const [grey, setGrey] = useState(false);
  const pitchStyle = pitch[field2];
  const titleOptions = (Object.keys(titles) as TitleName[]).map((v) => ({ value: v, label: v }));

  return (
    <main className="id">
      <header className="id-top-intro">
        <h1 className="id-title">{it.title}</h1>
        <p className="id-lead">{it.intro}</p>
        <p className="id-lead">{it.dataNote}</p>
        <div className="id-controls">
          <Segmented
            label={it.theme.label}
            value={atm}
            onChange={setAtm}
            options={[
              { value: "grafite", label: it.theme.dark },
              { value: "carta", label: it.theme.light },
            ]}
          />
          <Segmented label={it.controls.titles} value={voice} onChange={setVoice} options={titleOptions} />
          <Segmented
            label={it.controls.pitch}
            value={field2}
            onChange={setField2}
            options={(["notte", "cartaOsso", "cartaGrafite", "desaturato", "erba"] as PitchName[]).map((v) => ({
              value: v,
              label: v,
            }))}
          />
          <label className="id-check">
            <input type="checkbox" checked={grey} onChange={(e) => setGrey(e.target.checked)} /> {it.grey}
          </label>
        </div>
        <p className="id-small">{it.greyHint}</p>
      </header>

      <Choice id="a" grey={grey}>
        <Alt id="a0" current measures={<PitchMeasures style={pitch.erba} />}>
          <Pitch style={pitch.erba} label={it.alt.a0.name} />
        </Alt>
        <Alt id="a1" measures={<PitchMeasures style={pitch.notte} />}>
          <Pitch style={pitch.notte} label={it.alt.a1.name} />
        </Alt>
        <Alt id="a2" measures={<PitchMeasures style={pitch.cartaOsso} />}>
          <Pitch style={pitch.cartaOsso} label={it.alt.a2.name} />
        </Alt>
        <Alt id="a2g" measures={<PitchMeasures style={pitch.cartaGrafite} />}>
          <Pitch style={pitch.cartaGrafite} label={it.alt.a2g.name} />
        </Alt>
        <Alt id="a3" measures={<PitchMeasures style={pitch.desaturato} />}>
          <Pitch style={pitch.desaturato} label={it.alt.a3.name} />
        </Alt>
      </Choice>

      <Choice id="b">
        <Alt id="b0" current measures={<AtmMeasures atm="grafite" />}>
          <TitleSample voice="barlow" />
        </Alt>
        <Alt id="b1" measures={<AtmMeasures atm="grafite" />}>
          <TitleSample voice="inter" />
        </Alt>
        <Alt id="b2" measures={<AtmMeasures atm="grafite" />}>
          <TitleSample voice="schibsted" />
        </Alt>
        <Alt id="b3" measures={<AtmMeasures atm="grafite" />}>
          <TitleSample voice="archivo" />
        </Alt>
      </Choice>

      <Choice id="c">
        <Alt id="c3" current wide>
          <div className="id-devices">
            <img className="id-shot id-shot--desk" src={shot("oggi-1280-scuro")} alt={it.alt.c3.name} />
            <img className="id-shot id-shot--phone" src={shot("oggi-390-scuro")} alt={it.alt.c3.name} />
          </div>
        </Alt>
        {(["c1", "c2", "c3"] as Layout[]).map((layout) => (
          <Alt key={layout} id={layout} wide measures={<AtmMeasures atm={atm} />}>
            <div className="id-devices">
              <div className="id-skin id-desk" style={skin(atm, voice)}>
                <TodayPage layout={layout} device="desk" doc={doc} style={pitchStyle} />
              </div>
              <div className="id-skin id-phone" style={skin(atm, voice)}>
                <TodayPage layout={layout} device="phone" doc={doc} style={pitchStyle} />
                <PhoneBar />
              </div>
            </div>
          </Alt>
        ))}
      </Choice>

      <Choice id="d">
        <Alt id="d0" current wide>
          <div className="id-devices">
            <div className="id-crop id-crop--rail">
              <img src={shot("settimana-1280-scuro")} alt={it.alt.d0.name} />
            </div>
            <div className="id-crop id-crop--bar">
              <img src={shot("oggi-390-scuro")} alt={it.alt.d0.name} />
            </div>
          </div>
        </Alt>
        <Alt id="d1" wide measures={<AtmMeasures atm={atm} />}>
          <div className="id-devices">
            <div className="id-skin" style={skin(atm, voice)}>
              <ThinColumn />
            </div>
            <div className="id-skin id-phone id-phone--bar" style={skin(atm, voice)}>
              <WeekThread compact />
              <PhoneBar />
            </div>
          </div>
        </Alt>
        <Alt id="d2" wide measures={<AtmMeasures atm={atm} />}>
          <div className="id-skin" style={skin(atm, voice)}>
            <TopBar />
          </div>
        </Alt>
      </Choice>

      <Choice id="e" grey={grey}>
        <Alt id="e1" measures={<PitchMeasures style={pitch.notte} />}>
          <Social atm="grafite" style={pitch.notte} />
        </Alt>
        <Alt id="e2" measures={<PitchMeasures style={pitch.cartaOsso} />}>
          <Social atm="carta" style={pitch.cartaOsso} />
        </Alt>
        <Alt id="rc">
          <CutbackSocialSketch />
        </Alt>
      </Choice>

      <Choice id="k" grey={grey}>
        {COMBOS.map((k) => (
          <Alt key={k.id} id={k.id} combo>
            <div className="id-mini">
              <div className="id-skin id-desk" style={skin(k.atm, k.title)}>
                <TodayPage layout={k.layout} device="desk" doc={doc} style={pitch[k.pitch]} />
              </div>
            </div>
          </Alt>
        ))}
        <Alt id="rc" combo>
          <div className="id-mini id-mini--ref">
            <CutbackSketch />
          </div>
        </Alt>
        <Alt id="ri" combo>
          <div className="id-mini id-mini--ref">
            <ItaktikiSketch />
          </div>
        </Alt>
      </Choice>
    </main>
  );
}
