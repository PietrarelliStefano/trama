# BoardMind: documento di progettazione

> Stato: **bozza v0.1, in approvazione** (decisi: app React + TS, solo italiano). Ultimo aggiornamento: 18 novembre 2026.
> Suite Mind: BoardMind (accento gesso `#E5E8EC`, icona freccia curva, vedi `brand/BRAND.md` di TrainMind).

---

## 1. Obiettivo

BoardMind è la **lavagna tattica animata a fasi** della suite Mind.

L'allenatore posiziona giocatori e materiale in una fase, li sposta nella fase successiva, e BoardMind anima il passaggio da una fase all'altra. Non ci sono timeline né keyframe da gestire.

BoardMind è sia un **prodotto a sé** (venduto da solo, con un piano gratuito) sia il **motore grafico comune** della suite:

| Chi lo usa | Per cosa |
|---|---|
| BoardMind (app) | lavagne tattiche, spiegazioni animate, export video |
| TrainMind | disegno degli esercizi (sostituisce `board.js`), PDF da campo |
| ClubMind (futuro) | preparazione partita, formazioni, palle inattive |
| MatchMind | «Da partita a lavagna»: un'azione vera trasformata in fasi (sezione 11) |
| Social | video verticali di tattica disegnata (nessun problema di diritti TV) |
| Ebook | board vettoriali per PDF A4 |

### Principi guida
- **Un documento, tante uscite.** La stessa lavagna dà anteprima, MP4, PNG, SVG, PDF e link condiviso. Quello che si vede è quello che si esporta.
- **Fasi, non keyframe.** L'utente pensa per situazioni di gioco. Il motore calcola i movimenti.
- **Metri, non pixel.** Tutte le coordinate sono in metri sul campo: le lavagne si possono stampare, misurare e confrontare con il tracking di MatchMind.
- **Motore senza framework.** Il nucleo è TypeScript puro, usabile da TrainMind (JS senza framework), da MatchMind (React) e da un renderer headless.
- **Export nel browser.** L'MP4 si codifica sul dispositivo (WebCodecs): zero costi di server per video.

---

## 2. Ambito

### v0.1 (MVP)
- Campi: intero 105×68, metà campo, zona area, spazio rettangolare a misura (da 5×4 a 110×75 m).
- Elementi: giocatori di 2 squadre + jolly, portieri, pallone, coni, porte, porticine, sagome.
- Fasi: aggiungi, duplica, elimina, riordina; durata per fase; animazione lineare con ritardi per giocatore.
- Disegno: frecce passaggio, corsa, conduzione (ondulata), pressing, lancio; zone (rettangolo, ellisse, poligono); linee; testo.
- Riproduzione: play/pausa, fase per fase, velocità 0,5×–2×, fasi precedenti in trasparenza (onion skin).
- Export: MP4 16:9 e 9:16 a 1080p30, PNG per fase, JSON.
- Salvataggio: account (Supabase UE), cartelle, duplicazione.
- Modelli: 10 moduli di base per la squadra e l'avversario.

### v0.2
- Link condiviso in sola lettura con player (`/b/<slug>`), modalità presentazione a schermo intero.
- PDF A4 (una pagina per fase o striscia di fasi), SVG vettoriale per gli ebook.
- Percorsi curvi (punto di controllo per giocatore e fase), telecamera che segue la palla o un riquadro.
- Formati 1:1 e 4:5, 1080p60, marchio e colori del club, sottotitolo per fase.
- Rosa: nomi, numeri e foto dalla rosa della squadra (dati comuni della suite, vedi `TRAINMIND_SCORPORO.md`).

### v0.3 e oltre
- Vista televisiva inclinata (prospettiva).
- Nota vocale registrata sulla lavagna (stile Team Talk), con export MP4 audio incluso.
- Lavagna generata dall'AI da una descrizione testuale (estensione dello `SCHEMA_SPEC` di TrainMind, con le fasi).
- «Da partita a lavagna» da MatchMind.
- Render headless per la pipeline dei contenuti social.

### Fuori ambito
- Tracking video (è di MatchMind).
- Editor video generico.
- Collaborazione in tempo reale sulla stessa lavagna (forse più avanti; il modello dati non la impedisce).

---

## 3. Architettura

### 3.1 Pacchetti

Monorepo `mind` (pnpm workspaces), con pacchetti condivisi tra le app della suite:

```
mind/
  packages/
    board-core/      TS puro: modello, validazione, migrazioni, interpolazione, scena
    board-render/    backend Canvas2D e SVG della scena; proiezione per la vista inclinata
    board-export/    MP4 (WebCodecs + mp4-muxer), PNG, SVG, PDF
    board-editor/    editor come Web Component <mind-board-editor> (senza framework)
    board-player/    player in sola lettura <mind-board-player>, leggero (per link e siti)
    tokens/          colori e caratteri della suite (da brand/tokens.css)
  apps/
    boardmind/       app web (React + TS + Vite), PWA
    web-player/      pagina pubblica dei link condivisi
```

**Perché Web Component per l'editor:** TrainMind oggi è JS senza framework, MatchMind è React. Un custom element funziona in tutti e due senza riscriverlo. Per MatchMind basta un piccolo wrapper React.

| Scelta | Alternativa | Decisione |
|---|---|---|
| Monorepo `mind` | repo separati con pacchetti npm privati | **monorepo**: un solo posto per modello e tipi, cambi atomici tra motore e app. TrainMind e MatchMind ci entrano dopo (TrainMind con lo scorporo, MatchMind forse mai: ha un ciclo di vita suo e può usare il pacchetto pubblicato) |
| Canvas2D per editor e video | WebGL (PixiJS) | **Canvas2D**: al massimo 60 elementi; Canvas2D basta, è identico in anteprima ed export e si porta in SVG |
| Web Component | React ovunque | **Web Component** per editor e player; le app della suite (BoardMind, TrainMind, ClubMind) sono **React + TS** (deciso il 18 novembre 2026) e usano l'editor con un wrapper |
| Supabase | Spring Boot + Postgres | **Supabase**: stesso stack di TrainMind online (UE, RLS, auth via email); Spring resta un'opzione se la piattaforma cresce |

### 3.2 Flusso di rendering

```
BoardDoc (JSON) ──► board-core: sceneAt(doc, t) ──► Scene (lista di forme in metri)
                                                     │
                         ┌───────────────────────────┼───────────────────────────┐
                         ▼                           ▼                           ▼
                  Canvas2D (editor,            SVG (PDF, ebook,            Canvas2D offscreen
                  player, PNG)                 anteprime)                  → VideoFrame → MP4
```

`sceneAt` è una **funzione pura**: dato il documento e un istante `t` (secondi dall'inizio), restituisce le forme da disegnare. Anteprima, export e test usano la stessa funzione: niente differenze tra ciò che si vede e ciò che si esporta.

---

## 4. Modello dati

Coordinate in **metri**, origine in alto a sinistra, `x` lungo la lunghezza (0 → `w`), `y` lungo la larghezza (0 → `h`). È la stessa convenzione dello schema attuale di TrainMind e del 105×68 di MatchMind: la migrazione è diretta (sezione 10).

### 4.1 Documento

```ts
interface BoardDoc {
  schema: "board/1";               // versione del formato, per le migrazioni
  id: string;
  title: string;
  pitch: Pitch;
  teams: Team[];                   // 2 squadre + gruppo "neutri" (jolly)
  entities: Entity[];              // tutto ciò che esiste nella lavagna, con identità stabile
  phases: Phase[];                 // almeno 1
  settings: BoardSettings;
  meta: { createdAt: string; updatedAt: string; tags: string[]; locale: "it" };  // solo italiano (18/11/2026); il campo resta per il futuro
}

interface Pitch {
  kind: "full" | "half" | "box" | "rect";
  w: number; h: number;            // metri; full = 105×68, half = 52.5×68, box = 36×44
  surface: "grass" | "stripes" | "plain" | "print";   // print = per PDF su carta bianca
  marks: "standard" | "none";      // linee del campo regolamentari o nessuna (spazi delimitati)
  view: "top" | "tilted";          // tilted dalla v0.3
}

interface Team {
  id: "A" | "B" | "N";
  name: string;
  primary: string; secondary: string; text: string;  // colori maglia, bordo, numero
}

type EntityKind =
  | "player" | "goalkeeper" | "ball"
  | "cone" | "marker" | "pole" | "mannequin" | "ladder" | "hurdle"
  | "goal" | "minigoal";

interface Entity {
  id: string;                      // stabile tra le fasi: è la chiave dell'interpolazione
  kind: EntityKind;
  team?: "A" | "B" | "N";          // solo per player/goalkeeper
  label?: string;                  // numero o iniziali
  rosterRef?: string;              // id del giocatore nella rosa comune (v0.2)
  rotation?: number;               // gradi, per porte e sagome
}
```

### 4.2 Fasi

```ts
interface Phase {
  id: string;
  duration: number;                // secondi di movimento verso questa fase (la fase 0 non ha movimento)
  hold: number;                    // secondi di pausa a fase raggiunta (default 0.6)
  positions: Record<string, Pos>;  // entityId → posizione; un'entità assente qui resta dov'era
  enter?: string[];                // entità che compaiono in questa fase (dissolvenza)
  exit?: string[];                 // entità che spariscono in questa fase
  motion?: Record<string, Motion>; // come si muove ciascuna entità verso questa fase
  ball?: BallMotion;               // comportamento del pallone verso questa fase
  annotations: Annotation[];       // frecce, zone, testo visibili in questa fase
  caption?: string;                // sottotitolo della fase (v0.2)
  camera?: Camera;                 // v0.2
}

interface Pos { x: number; y: number; r?: number }   // r = orientamento in gradi (facoltativo)

interface Motion {
  start?: number;                  // 0–1: quando parte dentro la durata della fase (default 0)
  end?: number;                    // 0–1: quando arriva (default 1)
  via?: { x: number; y: number };  // punto di controllo per un percorso curvo (v0.2)
  easing?: "linear" | "inOut" | "out";
}

type BallMotion =
  | { type: "carry"; owner: string }                       // il pallone segue il portatore
  | { type: "pass"; from: string; to: string; lofted?: boolean; start?: number; end?: number }
  | { type: "free" };                                      // il pallone va alla sua posizione della fase
```

**Perché il pallone ha regole sue:** in una spiegazione tattica il pallone non si muove come un giocatore. Va dove va il passaggio, e durante la conduzione resta attaccato al portatore. Con `pass` il motore calcola il punto d'arrivo dalla posizione del ricevitore *al momento della ricezione* (`end`), così il passaggio arriva sui piedi anche se il ricevitore si muove.

### 4.3 Annotazioni

```ts
type Annotation =
  | { id: string; type: "arrow"; style: "pass" | "run" | "dribble" | "press" | "long";
      from: Anchor; to: Anchor; via?: { x: number; y: number }; color?: string; reveal?: Reveal }
  | { id: string; type: "zone"; shape: "rect" | "ellipse" | "polygon";
      points: Anchor[]; fill: string; opacity: number; reveal?: Reveal }
  | { id: string; type: "line"; points: Anchor[]; style: "solid" | "dashed"; reveal?: Reveal }
  | { id: string; type: "text"; at: Anchor; text: string; size: "s" | "m" | "l"; reveal?: Reveal }
  | { id: string; type: "spotlight"; target: string; reveal?: Reveal };

type Anchor = { x: number; y: number } | { entity: string; dx?: number; dy?: number };

interface Reveal { at: number; fade: number }     // quando compare (0–1 della fase) e durata dissolvenza
```

Un'ancora può essere un punto fisso o **un'entità**: una linea tra due difensori o una zona tra quattro giocatori si muove con loro durante l'animazione. È lo stesso principio degli `anchors` dell'editor di MatchMind.

### 4.4 Impostazioni

```ts
interface BoardSettings {
  playerSize: "s" | "m" | "l";
  showLabels: boolean;
  showTrails: boolean;             // scia tratteggiata del movimento appena fatto
  brand?: { logo?: string; color?: string; watermark: boolean };
  aspect: "16:9" | "9:16" | "1:1" | "4:5";
}
```

### 4.5 Validazione e migrazioni
- `board-core/validate.ts`: schema con Zod; un documento non valido non si salva e l'errore dice quale campo.
- `board-core/migrate.ts`: `migrate(doc) → BoardDoc` passa da `board/n` all'ultima versione. Le migrazioni si **aggiungono**, non si modificano (stessa regola di MatchMind).
- Limiti: 60 entità, 40 fasi, 80 annotazioni per fase, durata totale 5 minuti, documento ≤ 512 KB.

---

## 5. Motore di animazione

### 5.1 Linea del tempo
Ogni fase `i > 0` occupa `duration_i + hold_i` secondi. La fase 0 occupa solo `hold_0`. Da `t` il motore ricava la fase corrente `i` e il progresso `p ∈ [0,1]` del movimento.

### 5.2 Posizione di un'entità
1. **Posizione di partenza e arrivo:** l'ultima posizione definita nelle fasi `≤ i-1` e quella della fase `i` (se manca, l'entità resta ferma).
2. **Progresso locale:** `q = clamp((p − start) / (end − start))`, poi easing (default `inOut`).
3. **Percorso:** retta, oppure Bézier quadratica con `via`.
4. **Entrata e uscita:** opacità da 0 a 1 (o da 1 a 0) sullo stesso `q`.

### 5.3 Pallone
- `carry`: posizione del portatore più uno scarto di 0,6 m nella direzione del movimento.
- `pass`: prima di `start` il pallone è sul passatore; tra `start` ed `end` si muove dal passatore alla posizione che avrà il ricevitore a `end`; con `lofted` c'è un'ombra separata e il pallone è più grande a metà traiettoria; dopo `end` segue il ricevitore.
- `free`: si comporta come un'entità normale.
- Senza `ball` nella fase: se il pallone ha una posizione nella fase si muove `free`, altrimenti resta col portatore della fase precedente.

### 5.4 Annotazioni durante l'animazione
- Frecce e zone della fase `i` compaiono secondo `reveal` (default: all'inizio della fase, dissolvenza 0,25 s). Con l'opzione «frecce prima del movimento» compaiono durante la pausa della fase precedente: è il modo naturale di spiegare (prima mostro, poi muovo).
- Le ancore su entità si ricalcolano a ogni istante.

### 5.5 Prestazioni
- `sceneAt` deve stare sotto 1 ms con 60 entità (test di prestazione nel pacchetto, come `proposals.perf.test.ts` di MatchMind).
- Nessuna allocazione nel ciclo di disegno dell'editor oltre la scena.

---

## 6. Rendering

- **Canvas2D:** campo (righe, linee regolamentari), entità, frecce (la conduzione ondulata riprende `wavy` di TrainMind), zone, testo. I colori vengono da `tokens`; niente `ctx.filter` e niente `ctx.letterSpacing` (mancano in WKWebView/Safari, stessa lezione di MatchMind).
- **SVG:** la stessa scena in SVG, per PDF vettoriali, ebook e miniature. È l'evoluzione di `svgBoard` di TrainMind.
- **Font:** caratteri della suite inclusi nel pacchetto (Barlow Condensed, Source Sans 3), mai da CDN; l'export aspetta che siano caricati.
- **Vista inclinata (v0.3):** omografia da metri a schermo (la stessa matematica di `editor/ground.ts` di MatchMind), applicata dal backend alla scena; i giocatori restano dischi orientati verso la camera.

---

## 7. Editor

### 7.1 Struttura
- **Sinistra:** strumenti (seleziona, giocatore A/B/N, portiere, pallone, materiale, frecce, zone, linea, testo, spotlight).
- **Centro:** campo con le fasi precedenti in trasparenza e la scia del movimento.
- **Destra:** ispettore dell'elemento selezionato (etichetta, colore, ritardo di partenza `start`, curva).
- **Sotto:** striscia delle fasi (miniature), durata e pausa per fase, play.

### 7.2 Interazioni
- «+ Fase» duplica le posizioni dell'ultima fase: l'utente sposta solo chi si muove.
- Trascinamento con aggancio facoltativo alla griglia di 0,5 m; selezione multipla con riquadro; spostamento di gruppo.
- Freccia disegnata da un giocatore: proposta «muovi il giocatore lungo la freccia nella fase successiva» (un clic crea la fase).
- Passaggio: freccia da A a B → crea `ball: pass` nella fase.
- Annulla/ripeti per azione (un'azione = un insieme di modifiche, come gli `ops` di MatchMind).
- Scorciatoie: `N` nuova fase, `Spazio` play, `←/→` fase precedente/successiva, `1–9` strumenti, `⌘D` duplica, `Canc` elimina. Bloccate mentre si scrive.
- Mobile/tablet: tocco lungo per il menu dell'elemento, due dita per lo zoom; iPad è un caso d'uso primario (in panchina).

### 7.3 Moduli e modelli
- 10 moduli di partenza per lato (4-4-2, 4-3-3, 4-2-3-1, 3-5-2, 3-4-3, 4-3-1-2, 5-3-2, 4-1-4-1, 3-4-2-1, 4-4-1-1), piazzati in metri per la squadra A e specchiati per la B.
- Modelli di spazi per esercitazioni (rondo, partita a tema, possesso con jolly), riusati da TrainMind.

---

## 8. Export e condivisione

| Formato | Come | Piano |
|---|---|---|
| MP4 16:9 / 9:16 1080p30 | WebCodecs `VideoEncoder` H.264 + `mp4-muxer`, canvas offscreen in un worker | gratuito con marchio, a pagamento senza |
| MP4 1080p60, 1:1, 4:5, 4K | idem | Pro |
| PNG per fase | canvas, 1080 o 2160 px | tutti |
| SVG | backend SVG | a pagamento |
| PDF A4 | SVG → PDF (svg2pdf.js + jsPDF, già usato da TrainMind) | a pagamento |
| Link | pagina `web-player` in sola lettura, `slug` non indovinabile | tutti |
| JSON | `BoardDoc` | tutti |

- **Compatibilità WebCodecs:** Chrome/Edge e Safari 17+. Senza supporto H.264 (`VideoEncoder.isConfigSupported`) → WebM VP9 se disponibile, altrimenti un messaggio che spiega il motivo. Niente ffmpeg.wasm nell'MVP (30 MB e lento).
- **Durata dei frame:** ogni fotogramma ha un `timestamp` esatto (`frame × 1/fps`), mai l'orologio reale; l'export di 60 s a 1080p30 deve finire in meno di 30 s su un Mac M1.
- **Annullabile:** export interrompibile, nessun file a metà.

---

## 9. Persistenza e API

### 9.1 Database (Supabase, Frankfurt)

```sql
create table public.boards (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  org_id        uuid null,                       -- dati comuni della suite (scorporo TrainMind)
  folder_id     uuid null references public.board_folders (id) on delete set null,
  title         text not null,
  doc           jsonb not null,                  -- BoardDoc
  schema        text not null default 'board/1',
  visibility    text not null default 'private' check (visibility in ('private','link')),
  share_slug    text unique,                     -- 22 caratteri casuali, solo se visibility = 'link'
  thumb_path    text,                            -- miniatura in Storage
  updated_at    timestamptz not null default now(),
  created_at    timestamptz not null default now()
);

create table public.board_folders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null
);
```

- RLS: proprietario in lettura/scrittura; con `org_id` anche i membri dell'organizzazione con ruolo adatto (modello in `TRAINMIND_SCORPORO.md`).
- Link condivisi: **niente lettura anonima diretta della tabella**. Una funzione `get_shared_board(slug)` (security definer) restituisce solo `title` e `doc` delle lavagne `visibility = 'link'`.
- Storage: bucket `board-assets` (loghi, foto dei giocatori) privato con URL firmati; miniature in `board-thumbs`.

### 9.2 API
Lettura e scrittura passano dal client Supabase con RLS. Lato server (funzioni Vercel, come `api/ai.js` di TrainMind) solo:

| Metodo | Percorso | Cosa fa |
|---|---|---|
| `GET` | `/api/b/:slug` | lavagna condivisa per il player (cache CDN 60 s) |
| `POST` | `/api/boards/:id/share` | crea o revoca lo `share_slug` |
| `POST` | `/api/ai/board` | (v0.3) lavagna da testo, con limite giornaliero come `ai_usage` |
| `POST` | `/api/billing/webhook` | eventi del Merchant of Record → `entitlements` |

### 9.3 Piani e limiti (ipotesi da validare)
| | Gratuito | Pro |
|---|---|---|
| Lavagne salvate | 10 | illimitate |
| Fasi per lavagna | 6 | 40 |
| Export MP4 | 720p, con marchio | 1080p60/4K, senza marchio, brand del club |
| PDF / SVG | no | sì |
| Link condivisi | sì | sì |

I limiti si controllano **sul server** (policy RLS + funzione che conta) per salvataggi e link; l'export avviene nel browser, quindi il marchio si applica nel client ed è aggirabile: è accettabile, non ha senso blindarlo.

---

## 10. Integrazione con TrainMind (migrazione dello schema attuale)

Lo schema attuale `{campo, w, h, el:[{k,x,y,x2,y2}]}` diventa un `BoardDoc` con una sola fase:

| TrainMind | BoardMind |
|---|---|
| `campo: intero/meta/area/rett` | `pitch.kind: full/half/box/rect` |
| `A`, `B`, `J`, `P` | `player` team A/B/N, `goalkeeper` |
| `palla`, `cono`, `porta`, `porticina` | `ball`, `cone`, `goal`, `minigoal` |
| `corsa`, `passaggio`, `conduzione` | annotazioni `arrow` run/pass/dribble |

- `board-core/fromTrainMind.ts` converte; un test fa andata e ritorno su tutta la libreria `BASE_DRILLS`.
- L'esercizio di TrainMind tiene un campo `board: BoardDoc` (al posto di `schema`); i vecchi `schema` si convertono alla lettura.
- `autoSchema` e lo `SCHEMA_SPEC` per l'AI restano in TrainMind e producono un `BoardDoc` (con fasi, quando l'AI lo saprà fare).

---

## 11. «Da partita a lavagna» (MatchMind, v0.3+)

MatchMind ha già le posizioni in metri sul campo 105×68 per ogni campione della pre-analisi. Da un intervallo selezionato:
1. si scelgono 3–8 istanti chiave (manuali, o dai cambi di direzione del pallone);
2. per ogni istante si leggono le posizioni dei giocatori visti (`[x m, y m]`) e si crea una fase;
3. le tracce diventano entità con identità stabile (gli id di traccia, dopo `relink`);
4. chi non è visto in un istante resta nell'ultima posizione nota, segnato come stimato (opacità ridotta).

È quello che TFS fa con un solo fotogramma (Match Picture), ma su un'azione intera e con le fasi già pronte da modificare.

---

## 12. Casi limite

| Caso | Comportamento |
|---|---|
| Entità senza posizione in nessuna fase precedente | compare nella prima fase in cui è definita (`enter` implicito) |
| Entità eliminata dall'editor | rimossa da tutte le fasi e dalle ancore; le annotazioni ancorate passano a punti fissi |
| Passaggio a un ricevitore che esce nella stessa fase | non permesso: l'editor lo segnala |
| Pallone con due regole (carry + pass) | vince `pass`; la validazione segnala il conflitto |
| Fase con durata 0 | taglio netto (utile per «cambio scena») |
| Entità fuori dal campo | consentite fino a 5 m oltre le linee (panchina, giocatori che entrano) |
| Moduli con più di 11 giocatori per squadra | consentiti (esercitazioni), avviso oltre 11 |
| Documento di una versione più nuova del client | sola lettura con messaggio «aggiorna l'app» |
| Export con caratteri non ancora caricati | l'export aspetta i font (`document.fonts.ready`) prima del primo fotogramma |
| Safari senza H.264 in WebCodecs | WebM, oppure messaggio chiaro |
| Lavagna condivisa poi resa privata | il link risponde 404 subito (nessuna cache oltre 60 s) |
| Testo lungo nel sottotitolo | va a capo su massimo 2 righe, poi si riduce |

---

## 13. Criteri di accettazione (v0.1)

1. Creo una lavagna a campo intero, metto un 4-3-3 contro un 4-4-2 dai modelli in meno di 10 secondi.
2. Aggiungo 4 fasi spostando 3 giocatori per fase; premendo play il movimento è fluido, senza scatti tra le fasi.
3. Un passaggio da A a B arriva sui piedi di B anche se B si muove durante la fase.
4. Una zona ancorata a 4 difensori si deforma seguendoli durante l'animazione.
5. L'export MP4 9:16 di 30 secondi a 1080p30 dura meno di 20 s su un Mac M1 e la sua durata coincide con l'anteprima (±1 fotogramma).
6. Il fotogramma `t` dell'export è identico all'anteprima a `t` (test di confronto pixel su 5 istanti, tolleranza antialiasing).
7. Tutti gli esercizi di `BASE_DRILLS` di TrainMind si convertono e il disegno SVG è equivalente all'attuale `svgBoard` (test visivo).
8. Annulla/ripeti funziona per ogni azione dell'editor, comprese le operazioni sulle fasi.
9. Su iPad (Safari) si crea e si riproduce una lavagna solo con il tocco.
10. Un utente non può leggere né modificare le lavagne di un altro (test RLS); il link condiviso mostra solo titolo e lavagna.
11. `sceneAt` sotto 1 ms con 60 entità e 10 annotazioni (test di prestazione).

---

## 14. Fasi di sviluppo

| Fase | Contenuto | Stima indicativa |
|---|---|---|
| 0 | Monorepo, `board-core` (modello, validazione, interpolazione, scena) con test | 1–2 settimane |
| 1 | `board-render` Canvas2D + SVG, conversione da TrainMind | 1 settimana |
| 2 | `board-editor` (strumenti, fasi, play, annulla) | 2–3 settimane |
| 3 | Export MP4/PNG, app BoardMind con account e cartelle | 1–2 settimane |
| 4 | Link condiviso, PDF, piani e pagamenti | 1–2 settimane |

Le stime presuppongono sviluppo con Claude Code a ritmo serale/weekend.

---

## 15. Decisioni aperte
1. **Nome pubblico:** BoardMind come prodotto venduto o «Mind Board» dentro la suite? (Coerenza con `[OGGETTO]MIND`: BoardMind.)
2. **Merchant of Record:** Lemon Squeezy o Paddle (IVA OSS, fatture); dipende dall'inquadramento fiscale.
3. ~~Lingue~~: **deciso solo italiano** (18 novembre 2026). Le stringhe dell'interfaccia stanno comunque in un file unico (`it.ts`), così un'altra lingua in futuro non richiede di toccare i componenti.
4. **Libreria pubblica:** pubblicare lavagne di esempio indicizzabili (SEO, come la libreria tattica di TFS)?
