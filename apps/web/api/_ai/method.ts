/**
 * The coach's method in the AI's prompts (parity with TrainMind classic: `METODO_BASE`, `teamContext` and the
 * rules `sisRule`, `titRule`, `dayRule`, `appRule`, `designRule`, `condRule`, `staffRule`, `attRule`,
 * `finRule`, `groupRule`, `coachRule`, `numRule`, `feedbackText`). The coach's switches (Train › Metodo)
 * turn single rules off. Pure, no dependency: used by the Vercel function and tested in the app.
 */
import { PLANNING_KINDS, type AiContext, type AiKind, type AiMethod, type AiReview } from "./contract.js";

const DAYS = ["lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato", "domenica"];
const PHASE_LABEL: Record<string, string> = {
  possession: "Fase offensiva",
  non_possession: "Fase difensiva",
  transition_pos: "Transizione positiva",
  transition_neg: "Transizione negativa",
  set_pieces: "Palle inattive",
};
const PRIORITY_LABEL = { high: "alta", medium: "media", low: "bassa" } as const;
const STAGE_LABEL = { introduction: "introduzione", building: "in costruzione", consolidated: "consolidato" } as const;
const IDEA_LABEL = { yes: "sì", partly: "in parte", no: "no" } as const;
const SPACE_LABEL: Record<string, string> = {
  rondo: "Rondo",
  possession: "Possesso / gioco di posizione (senza porte)",
  tension: "Tensione (MD+2/MD+3): giochi ridotti con porte, duelli",
  endurance: "Durata (MD-3): giochi e lavori di reparto ampi",
  speed: "Velocità (MD-2): spazi ampi, pochi giocatori",
  game: "Partita finale / a tema",
};

export const METHOD_BASE = `METODOLOGIA (Periodizzazione Tattica, morfociclo standard):
- Il modello di gioco guida tutto: ogni esercizio allena principi e sotto-principi del modello, in modo specifico (con palla, avversari, direzione di gioco quando possibile).
- Alternanza orizzontale dei carichi rispetto alla partita (MD): MD+1 recupero; MD+2 / MD+3 Tensione (si contano i giorni dalla partita giocata) (spazi ridotti, alta densità di duelli, contrazioni intense, sotto-principi); MD-3 Durata (spazi ampi, numeri vicini all'11c11, grandi principi, giorno più carico); MD-2 Velocità (spazi ampi, bassa densità, esecuzioni rapide, recuperi completi, volume ridotto); MD-1 Attivazione (volume basso, palle inattive, strategia).
  Con 3 sedute: MD+2 ripresa + tensione, MD-3 durata, MD-2 velocità + palle inattive + strategia sull'avversario.
- Monitoraggio del carico con sRPE (RPE CR-10 × minuti = UA): variazioni settimanali entro il 10-15%, monotonia sotto 2.
- Progressione complessa: dal semplice al complesso, dai sotto-principi ai principi, collegando l'obiettivo settimanale alla partita precedente e all'avversario.
- Lavora sulla distanza tra il modello (VOGLIO) e il comportamento attuale (OGGI LA SQUADRA): parti dalle fasi con priorità alta, scegli sotto-principi raggiungibili da dove la squadra è oggi e costruisci esercizi in cui il comportamento voluto è conveniente e quello attuale viene punito dalle regole.`;

const DESIGN = `PRINCIPI DI PROGETTAZIONE (basati sull'evidenza, obbligatori):
- Forme di gioco prima di tutto: nella parte centrale privilegia esercizi con avversari, direzione e decisioni (apprendimento rappresentativo: si trasferisce in partita ciò che si allena con gli stessi stimoli di gara). Esercitazioni analitiche senza opposizione solo brevi e collegate al gioco che segue.
- Usa i vincoli in modo intenzionale, sapendo cosa producono:
  · numero di giocatori e dimensioni sono i vincoli più potenti: spazi e numeri ridotti = più azioni tecniche e duelli; spazi ampi = più ampiezza, profondità, distanze tra squadre e corsa;
  · forma del campo: più lungo che largo = verticalità e attacco della profondità; più largo = ampiezza e cambi di fronte; accorciare la lunghezza aiuta la compattezza tra i reparti;
  · tocchi: 2 tocchi = circolazione rapida e smarcamento continuo con pressione gestibile; 1 tocco aumenta il coinvolgimento ma anche errori e palle perse (evitalo quando l'obiettivo è la fiducia); gioco libero = più azioni individuali, dribbling e 1c1;
  · superiorità numerica e jolly: favoriscono azioni collettive (appoggi, coperture, combinazioni) e la costruzione, ma abbassano l'intensità fisica e rendono il gioco più posizionale; parità numerica = più duelli, penetrazione e intensità; inferiorità per chi difende = difesa compatta e scalate;
  · obiettivi: porte con portiere = finalizzazione realistica (servono spazi più grandi); porticine = attacco degli spazi e cambi di fronte con meno corsa; meta o zona da raggiungere in conduzione = progressione e attacco della profondità; senza porte = conservazione e riaggressione;
  · punteggi e regole speciali premiano il comportamento voluto (es. recupero entro 5" = punti) e puniscono quello attuale;
  · fuorigioco quando si lavora su linea difensiva, profondità e tempi di inserimento.
- Progressione: tra un blocco e l'altro cambia un vincolo alla volta, dal semplice al complesso, invece di ripetere identico.
- Esercizi a step: per transizioni e situazioni progressive proponi UN esercizio con 2-3 step (es. 1c0 → 1c1 → 2c1; 3c3 → 4c4 → 5c5) compilando "steps" con titolo, giocatori e descrizione di ogni fase; lo schema mostra il primo step. Se l'esercizio non è progressivo lascia "steps" vuoto.
- Conduzione del mister: poche indicazioni e brevi, domande guida durante le pause (es. "dove c'era lo spazio?"), lascia giocare durante i blocchi.
- Per ogni esercizio compila "constraints": le regole usate e l'effetto atteso in campo (es. "2 tocchi → circolazione veloce; campo lungo 40x30 → attacco della profondità; gol doppio dopo recupero in 5" → riaggressione").`;

const rule = (m: AiMethod | null | undefined, key: string) => !m || m.rules[key] !== false;

function trainingDays(ctx: AiContext): number[] {
  return [...new Set(ctx.week.events.filter((e) => e.kind === "training").map((e) => e.day))].sort();
}

function matchDay(ctx: AiContext): number | null {
  const m = ctx.week.events.find((e) => e.kind === "match");
  return m ? m.day : null;
}

function teamBlock(ctx: AiContext, m: AiMethod): string {
  const systems = m.systems.length
    ? m.systems.map((s) => `${s.name}${s.use ? ` (${s.use})` : ""}, stato: ${STAGE_LABEL[s.stage]}`).join("; ")
    : "non indicati";
  const days = trainingDays(ctx);
  const lines = [
    `SQUADRA: ${ctx.team.category ?? "categoria non indicata"}${m.level ? `, livello ${m.level}` : ""}. Sistemi di gioco: ${systems}.`,
    days.length ? `Allenamenti di questa settimana: ${days.map((d) => DAYS[d]).join(", ")}.` : "",
    m.facilities ? `Strutture: ${m.facilities}.` : "",
  ];
  if (m.gameModel)
    lines.push(
      `MODELLO DI GIOCO DEL MISTER (riferimento per OGNI seduta ed esercizio; i principi valgono contro qualsiasi modulo avversario; usa le sue parole esatte per regole e codici verbali):\n${m.gameModel}`,
    );
  if (m.sessionStructure)
    lines.push(`STRUTTURA DELLA SEDUTA (da rispettare salvo diversa indicazione):\n${m.sessionStructure}`);
  const rank = { high: 0, medium: 1, low: 2 } as const;
  const phases = Object.keys(PHASE_LABEL).sort(
    (a, b) => rank[m.phases[a]?.priority ?? "medium"] - rank[m.phases[b]?.priority ?? "medium"],
  );
  if (phases.some((k) => m.phases[k]?.want || m.phases[k]?.today))
    lines.push(
      `SINTESI PER FASE: COME L'ALLENATORE VUOLE GIOCARE E COMPORTAMENTO ATTUALE DELLA SQUADRA, per fase, ordinati per priorità:\n${phases
        .map(
          (k) =>
            `- ${PHASE_LABEL[k]} [priorità ${PRIORITY_LABEL[m.phases[k]?.priority ?? "medium"]}]\n  VOGLIO: ${m.phases[k]?.want || "non specificato"}\n  OGGI LA SQUADRA: ${m.phases[k]?.today || "non descritto"}`,
        )
        .join("\n")}`,
    );
  if (m.notes) lines.push(`Note dell'allenatore: ${m.notes}`);
  if (m.referenceCoach || m.referencePrinciples)
    lines.push(
      `ALLENATORE DI RIFERIMENTO${m.referenceCoach ? `: ${m.referenceCoach}` : ""}. Struttura la settimana e scegli gli esercizi secondo i suoi principi, adattandoli a livello, numeri e risorse di questa squadra.${m.referencePrinciples ? ` Principi indicati dal mister: ${m.referencePrinciples}.` : ""} Usa solo elementi che conosci con sicurezza e che sono documentati; non attribuirgli esercizi inventati.`,
    );
  return lines.filter(Boolean).join("\n");
}

function systemRule(ctx: AiContext, m: AiMethod): string {
  if (!rule(m, "system") || !m.systems.length) return "";
  const crit = m.systems.map((s) => `${s.name}${s.use ? ` = ${s.use}` : ""} (${STAGE_LABEL[s.stage]})`).join("; ");
  const sp = ctx.plan?.matchSystem;
  return `SISTEMI DI GIOCO della squadra: ${crit}.
${
  sp
    ? `SISTEMA DELLA SETTIMANA: ${sp}. Tutti gli esercizi legati a un sistema (fase difensiva, prima pressione, costruzione, partite a tema) si fanno SOLO con il ${sp}: reparti, numeri e posizioni devono essere quelli del ${sp}. Non proporre lavori sull'altro sistema a meno che il mister lo chieda.`
    : "Il sistema per la partita non è ancora deciso: scegline UNO in base ai criteri d'uso indicati sopra e all'avversario, scrivi la scelta e il motivo nelle osservazioni, e usa SOLO quello per tutta la settimana."
}
Nel campo "system" di ogni esercizio scrivi il nome del sistema, oppure "entrambi" solo per esercizi che non dipendono dal sistema (rondo, possessi, transizioni a numeri ridotti). Negli schemi disponi i giocatori secondo il sistema indicato.`;
}

function startersRule(ctx: AiContext, m: AiMethod): string {
  if (!rule(m, "starters")) return "";
  const md = matchDay(ctx);
  const before = trainingDays(ctx).filter((d) => md !== null && d < md);
  if (!before.length) return "";
  const eve = Math.max(...before);
  return `SQUADRE DELLA SETTIMANA: nell'ultima seduta prima della partita (${DAYS[eve]}) le squadre sono TITOLARI contro RISERVE che simulano il sistema dell'avversario${ctx.plan?.opponentSystem ? ` (${ctx.plan.opponentSystem})` : ""}: progetta quella seduta con lavori tattici e partita titolari contro riserve. Negli altri giorni le squadre sono miste ed equilibrate.`;
}

function ideaRule(ctx: AiContext): string {
  const p = ctx.plan;
  if (!p) return "";
  return [
    p.idea ? `IDEA TATTICA DELLA PARTITA (concordata con il mister, guida tutte le sedute): ${p.idea}` : "",
    p.goal ? `OBIETTIVO DELLA SETTIMANA: ${p.goal}` : "",
    p.notes ? `NOTE DELLA SETTIMANA: ${p.notes}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function daysRule(ctx: AiContext, m: AiMethod): string {
  if (!rule(m, "days")) return "";
  const r = trainingDays(ctx)
    .filter((d) => m.dayStyles[String(d)])
    .map((d) => `${DAYS[d]}: ${m.dayStyles[String(d)]}`);
  return r.length
    ? `IMPOSTAZIONE PREFERITA DAL MISTER PER I GIORNI (rispettala, integrandola con la logica MD): ${r.join(" | ")}`
    : "";
}

function spaceRule(m: AiMethod): string {
  if (!rule(m, "space")) return "";
  return `SPAZIO PER GIOCATORE (m² = area del campo / giocatori in quel campo, portieri inclusi se in porta; con 2 campi conta un campo): rispetta questi intervalli per tipo di lavoro: ${Object.entries(
    SPACE_LABEL,
  )
    .map(([k, l]) => `${l} ${m.spaces[k]?.[0] ?? "?"}-${m.spaces[k]?.[1] ?? "?"}`)
    .join(
      "; ",
    )}. Riferimenti: sotto ~150 m² per giocatore i giochi non riproducono la corsa ad alta velocità di gara, ~200-210 m² per lo sprint (Riboli et al. 2022, U15-U19); i giochi senza portieri richiedono meno spazio di quelli con portieri a parità di intensità. Scrivi sempre lo spazio come "AxB m" e aggiungi il calcolo, es. "30x25 m (≈ 83 m² per giocatore)".`;
}

function conditioningRule(m: AiMethod): string {
  if (!rule(m, "conditioning") || m.fitnessCoach) return "";
  if (m.sessionStructure)
    return `LAVORO CONDIZIONALE (non c'è preparatore atletico, lo pianifichi tu): segui quanto scritto nella struttura della seduta del mister per durata e posizione del lavoro condizionale; rendilo specifico del giorno MD (tensione: forza e cambi di direzione; durata: resistenza con intermittenze lunghe; velocità: sprint brevi con recuperi completi) e coerente con il carico della settimana.`;
  return `LAVORO CONDIZIONALE (non c'è preparatore atletico, lo pianifichi tu): distribuisci nella settimana forza, prevenzione, resistenza e velocità coerenti con il giorno MD, preferendo il lavoro integrato con palla (rapporto lavoro/recupero, dimensione del campo, numero di giocatori) e aggiungendo brevi blocchi a secco quando servono:
- giorno di tensione/MD+2: forza e prevenzione infortuni (es. 8-10' a secco: nordic hamstring, adduttori Copenhagen, polpacci, core, salti e atterraggi) più giochi a campo ridotto ad alta intensità;
- MD-3 (durata): resistenza specifica con blocchi lunghi in spazi ampi o intermittente a secco breve (es. 15"-15");
- MD-2: velocità e accelerazioni brevi (sprint 10-20 m con recupero completo), volume basso.
Per ogni esercizio compila "conditional" con l'obiettivo fisico e i parametri (es. "intermittente 1' lavoro/1' recupero, alta intensità").`;
}

function staffRule(ctx: AiContext, m: AiMethod): string {
  const days = ctx.plan?.goalkeeperDays ?? (m.goalkeeperCoach === "sometimes" ? m.goalkeeperDays : null);
  const gk =
    m.goalkeeperCoach === "never"
      ? "Non c'è preparatore dei portieri: ogni esercizio coinvolge i portieri con compiti da portiere (porta, uscite, prese alte, rinvii, costruzione, jolly con i piedi nei possessi)."
      : `Preparatore dei portieri: ${
          m.goalkeeperCoach === "always"
            ? "sempre presente"
            : days && days.length
              ? `presente ${days.map((d) => DAYS[d]).join(", ")}; negli altri giorni non c'è`
              : "non sempre presente, non contarci"
        }. Quando c'è, i portieri possono fare i primi 15-25' di lavoro specifico con lui e poi entrano negli esercizi. Quando NON c'è, ogni esercizio coinvolge i portieri con compiti da portiere: in porta, uscite, prese alte sui cross, rinvii e costruzione dal basso, come jolly di appoggio con i piedi nei possessi; mai portieri fermi o usati a caso come giocatori di movimento.`;
  if (!m.coachAlone) return `ORGANIZZAZIONE: ${gk}`;
  return `ORGANIZZAZIONE (vincolo obbligatorio): l'allenatore è SOLO in campo. ${gk}
- Vietati: lavori differenziati per minutaggio, compensativi, gruppi separati che richiedono un secondo allenatore.
- Tutto il gruppo lavora insieme in un unico esercizio, oppure in gruppi uguali e autogestiti con regole semplici controllabili con un colpo d'occhio da una posizione.
- SQUADRE: nei giochi a squadre usa 2 squadre (al massimo 3) per tutta la seduta; per i lavori su 2 campi ogni squadra si divide in 2 sottogruppi: non proporre 4 o più squadre indipendenti.
- MASSIMO 2 CAMPI in parallelo per i lavori a gruppi (rondo, possessi, partite a campo ridotto). Eccezione: i DUELLI (1c1, 2c1, 2c2) e i lavori a file brevi si possono organizzare su più file o corsie affiancate, visibili da una posizione. Se i giocatori sono troppi per 2 campi, aumenta i numeri per campo o usa la rotazione ogni 3-4'.
- Rotazioni ammesse: nei lavori tattici un gruppo può aspettare fuori se si alterna con chi è dentro ogni 3-4 minuti; indica chi ruota e ogni quanto.
- Pochi tempi morti: esercizi in progressione che riusano lo stesso spazio e gli stessi coni, palloni di riserva già sistemati, regole spiegate durante le pause per bere, recuperi attivi.
- Per ogni esercizio compila "setup": come preparare il campo, dove mettere i palloni, dove si posiziona l'allenatore e come passare all'esercizio successivo.`;
}

function startEndRule(m: AiMethod): string {
  const out: string[] = [];
  if (rule(m, "activation") && m.activation)
    out.push(
      `Ogni seduta inizia SEMPRE con l'esercizio di attivazione di ${m.activation}' (fase "attivazione", mobilità e andature): nel giorno di tensione/MD+2 con elasticità e balzi bassi, in MD-3 con andature ampie e allunghi, in MD-2/MD-1 con frequenza e partenze reattive. Gli altri esercizi coprono i minuti restanti.`,
    );
  if (rule(m, "finalGame") && m.finalGame)
    out.push(
      `Ogni seduta TERMINA con una PARTITA (ultimo esercizio, fase "finale", nome che inizia con "Partita") di almeno ${m.finalGame}': libera o a tema su un principio della seduta o della settimana, con numeri e portieri esatti. Dopo la partita al massimo un breve defaticamento.`,
    );
  return out.join("\n");
}

function groupRule(ctx: AiContext): string {
  const a = ctx.plan?.groupState;
  const b = ctx.plan?.groupGoal;
  if (!a && !b) return "";
  return `STATO E OBIETTIVO DEL GRUPPO (oltre agli aspetti tecnico-tattici): ${a ? `stato mentale: ${a}. ` : ""}${b ? `cosa vuole ottenere il mister dal gruppo: ${b}. ` : ""}Scegli forme di esercizio, competizione, punteggi, squadre e clima della seduta adatti a questo (es. sfide a punteggio e squadre fisse per la competitività, giochi ad alta riuscita per ritrovare fiducia, esercizi cognitivi con regole che cambiano per la concentrazione).`;
}

function numbersRule(ctx: AiContext): string {
  const a = ctx.available;
  const expected = ctx.design?.expected ?? [];
  if (!a && !expected.length) return "";
  // TrainMind's «Presenti previsti»: the coach's numbers for each designed day win over today's availability.
  const who = expected.length
    ? `- Presenti previsti: ${expected.map((x) => `${DAYS[x.day]} ${x.field} giocatori di movimento + ${x.goalkeepers} portieri`).join("; ")}.`
    : `- Disponibili oggi: ${a!.field} giocatori di movimento + ${a!.goalkeepers} portieri (salvo indicazioni diverse del mister)${a!.limited ? `, di cui ${a!.limited} limitati (acciaccati o rientrati da meno di 14 giorni: carico ridotto, niente contrasti pieni)` : ""}.`;
  return `NUMERI (vincolo obbligatorio, verifica i conti prima di rispondere):
${who}
- In ogni esercizio: giocatori in campo + jolly + gruppi in rotazione = giocatori di movimento presenti quel giorno (nessuno senza compito). Dichiara dove sono i portieri (in porta, come jolly, con il preparatore).
- I reparti rispettano il sistema dell'esercizio; la squadra avversaria simulata usa il proprio sistema.
- Nel campo "players" scrivi i numeri esatti e il totale, es. "9c9 + 2 P = 20" oppure "6+P contro 6, 6 in rotazione ogni 3' = 18 + 2 P". Lo schema contiene esattamente quei giocatori.`;
}

/**
 * Which sessions to design and which stay (TrainMind's «Sedute da progettare»), the length of each session and the
 * free idea; only for the week proposal with the coach's choices.
 */
function designRule(ctx: AiContext, m: AiMethod | null | undefined): string {
  const d = ctx.design;
  if (!d) return "";
  const label = (day: number) => `${DAYS[day]}${ctx.week.md[day] ? ` ${ctx.week.md[day]}` : ""}`;
  const kept = ctx.week.events.filter((e) => e.kind === "training" && !d.days.includes(e.day));
  return [
    `SEDUTE DA PROGETTARE: ${d.days.map(label).join(", ") || "nessuna"}. Proponi SOLO questi giorni, una seduta per giorno.`,
    kept.length
      ? `SEDUTE CHE RESTANO COME SONO (già svolte o già decise: non riprogettarle, ma tienine conto per carico, varietà e progressione): ${kept
          .map(
            (e) =>
              `${label(e.day)}${e.meanRpe !== null ? ` (svolta, RPE ${e.meanRpe})` : ""}: ${e.title ?? e.focus ?? ""} – ${e.exercises.map((x) => x.name).join(", ")}`,
          )
          .join(" | ")}`
      : "",
    m?.sessionMinutes
      ? `DURATA: ogni seduta dura ${m.sessionMinutes}' salvo diversa indicazione del mister: le durate degli esercizi sommano a ${m.sessionMinutes}'.`
      : "",
    d.free
      ? "QUESTA VOLTA IL MISTER VUOLE UN'IDEA LIBERA: il metodo e le regole fisse sono solo un riferimento; segui prima di tutto le sue indicazioni, anche se diverse dalla struttura abituale (attivazione, partita finale, stile dei giorni, sistema)."
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** The post-match review as text (TrainMind's `feedbackText`, minutes as counts). */
export function reviewText(r: AiReview, idea: string, opponent?: string | null): string {
  const phases = Object.entries(r.phases)
    .map(([k, v]) => `${PHASE_LABEL[k] ?? k} ${v?.vote ? `${v.vote}/5` : ""}${v?.note ? ` – ${v.note}` : ""}`)
    .join("; ");
  const minutes = r.minutes
    ? ` Minuti: ${r.minutes.heavy} giocatori molto impiegati (75' o più), ${r.minutes.little} poco impiegati, ${r.minutes.none} non entrati.`
    : "";
  const lines = [
    `FEEDBACK DELLA PARTITA${opponent ? ` contro ${opponent}` : ""}: risultato ${r.goalsFor ?? "?"}-${r.goalsAgainst ?? "?"}; RPE ${r.rpe ?? "?"}; stato del gruppo: ${r.groupState || "non indicato"}.`,
    `Idea tattica${idea ? ` ("${idea}")` : ""}: ${r.idea ? IDEA_LABEL[r.idea] : "non valutata"}${r.ideaNote ? ` – ${r.ideaNote}` : ""}.`,
    `Fasi: ${phases || "non valutate"}.`,
    `Ha funzionato: ${r.worked || "-"}. Non ha funzionato: ${r.failed || "-"}. Gol: ${r.goals || "-"}.${minutes}${r.notes ? ` Note: ${r.notes}` : ""}`,
  ];
  if (r.ai)
    lines.push(
      `ANALISI DOPO LA PARTITA: ${r.ai.summary} Priorità: ${r.ai.priorities.join("; ")}. Obiettivo proposto: ${r.ai.goal}. Carico dei primi giorni: ${r.ai.load}. Indicazioni: ${r.ai.guidance}`,
    );
  return lines.join("\n");
}

/** The method block of the system prompt for a request; empty when the team has not set a method. */
/**
 * The week a request plans: for the week proposal the one after the context's week (`nextWeek`, with its own plan:
 * days, match, idea, systems, goalkeeping coach), as TrainMind reads the week being designed; otherwise the week.
 */
export function plannedView(ctx: AiContext, kind: AiKind): AiContext {
  if (kind !== "week" || !ctx.nextWeek) return ctx;
  const { plan, ...week } = ctx.nextWeek;
  return { ...ctx, week, plan: plan ?? null };
}

export function methodPrompt(context: AiContext, kind: AiKind): string {
  if (kind === "drawing") return "";
  // Rules on days, match, idea and systems read the week being planned; the feedback stays the context's.
  const ctx = plannedView(context, kind);
  const m = ctx.method;
  const planning = PLANNING_KINDS.includes(kind);
  const parts: string[] = [METHOD_BASE];
  if (m) {
    parts.push(teamBlock(ctx, m));
    if (planning) {
      parts.push(
        systemRule(ctx, m),
        startersRule(ctx, m),
        ideaRule(ctx),
        daysRule(ctx, m),
        rule(m, "evidence") ? DESIGN : "",
        spaceRule(m),
        conditioningRule(m),
        staffRule(ctx, m),
        startEndRule(m),
        groupRule(ctx),
        numbersRule(ctx),
      );
    }
  } else if (planning) parts.push(ideaRule(ctx), groupRule(ctx), numbersRule(ctx));
  if (kind === "week") parts.push(designRule(ctx, m));
  if (ctx.standings)
    parts.push(
      `CLASSIFICA${ctx.standings.updated ? ` (${ctx.standings.updated})` : ""}: ${ctx.standings.position ? `la squadra è ${ctx.standings.position}ª con ${ctx.standings.points ?? "?"} punti. ` : ""}${ctx.standings.table}`,
    );
  if (ctx.matchSeen?.length && planning)
    parts.push(
      `VISTI IN PARTITA (clip contate nell'analisi video delle ultime partite, ogni 90 minuti): ${ctx.matchSeen
        .map((s) => `${s.principle}: ${s.neg90} negative, ${s.pos90} positive${s.toTrain ? " (DA ALLENARE)" : ""}`)
        .join("; ")}. Dai la precedenza ai principi «da allenare» nella parte centrale delle sedute.`,
    );
  // The week proposal starts from the feedback of the match before it (TrainMind's «LA SETTIMANA PARTE DAL
  // FEEDBACK DELLA PARTITA PRECEDENTE»): the context's week is the week of that match.
  if (kind === "week" && context.nextWeek) {
    const match = context.week.events.find((e) => e.kind === "match");
    if (context.review)
      parts.push(
        `LA SETTIMANA PARTE DAL FEEDBACK DELLA PARTITA PRECEDENTE (è il punto di partenza della progettazione):\n${reviewText(context.review, context.plan?.idea ?? "", match?.opponent)}\nOgni seduta deve lavorare su almeno una di queste priorità (o sulle fasi con voto più basso), con i mezzi del suo giorno MD; chi ha giocato molto o ha problemi fisici va gestito nei primi giorni senza lavori differenziati. Nel razionale spiega come la settimana risponde alla partita.`,
      );
    if (context.plan?.goal) parts.push(`SETTIMANA PRECEDENTE: obiettivo "${context.plan.goal}".`);
  }
  const prev = kind === "week" && context.nextWeek ? null : ctx.previousWeek;
  if (prev && planning) {
    parts.push(
      `SETTIMANA PRECEDENTE: obiettivo "${prev.goal || "-"}".${prev.review ? `\n${reviewText(prev.review, prev.idea)}` : ""}`,
    );
  }
  // The assistant plans with the staff: the match of the week already played (its feedback) is where it starts.
  if (kind === "chat" && ctx.review) {
    const match = ctx.week.events.find((e) => e.kind === "match");
    parts.push(
      `PARTITA DI QUESTA SETTIMANA (già giocata):\n${reviewText(ctx.review, ctx.plan?.idea ?? "", match?.opponent)}`,
    );
  }
  if (kind === "review" && ctx.review) {
    const match = ctx.week.events.find((e) => e.kind === "match");
    parts.push(
      reviewText(ctx.review, ctx.plan?.idea ?? "", match?.opponent),
      `SETTIMANA APPENA CONCLUSA: obiettivo "${ctx.plan?.goal || "-"}"; sedute: ${
        ctx.week.events
          .filter((e) => e.kind === "training")
          .map((e) => `${DAYS[e.day]} ${e.md ?? ""}: ${e.title ?? e.focus ?? ""}`)
          .join(" | ") || "-"
      }.`,
    );
  }
  return parts.filter(Boolean).join("\n\n");
}
