# BoardMind: documento di progettazione

> Stato: **bozza v0.2, in approvazione** (decisi: app React + TS, solo italiano). Ultimo aggiornamento: 19 novembre 2026 (interfaccia e grafica §16, funzioni da benchmark iTaktiki, piani §9.3).
> Nome pubblico deciso il 20 novembre 2026: **Mind Board**, della suite **Mind XI** (payoff «Se puoi pensarlo, puoi disegnarlo.», `docs/BRAND.md` §1). In questo documento e nel codice resta «BoardMind».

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
- Stili del campo: prato uniforme, a strisce o a scacchi (taglio dell'erba in due direzioni). La cornice «stadio» è solo un'opzione dell'export video (§16.3), non della lavagna.
- Elementi: giocatori di 2 squadre + jolly, portieri, pallone, coni, porte, porticine, sagome.
- Giocatori: numero o iniziali, **etichetta sopra** (ruolo, es. «TERZINO SX») ed **etichetta sotto** (nome), foto con ritaglio, contrasto automatico del testo sulle maglie chiare.
- Fasi: aggiungi, duplica, elimina, riordina; durata per fase; animazione lineare con ritardi per giocatore.
- Disegno: frecce passaggio, corsa, conduzione (ondulata), pressing, lancio, anche curve e con ombra; zone (rettangolo, ellisse, poligono) piene o **tratteggiate a strisce**; linee continue o tratteggiate (spazio del tratteggio regolabile); testo.
- **Collega giocatori:** con 2+ giocatori selezionati, «Linea aperta», «Zona chiusa» o «Nessuno»; il collegamento li segue durante l'animazione (§4.3, `connect`).
- **«Applica a tutte le fasi»:** una modifica di stile (colore, dimensione, etichette) vale per tutte le fasi invece che solo per quella corrente.
- Riproduzione: play/pausa, fase per fase, **anteprima dalla fase corrente**, velocità 0,5×–2× (indicatore sempre visibile), fasi precedenti in trasparenza (onion skin), scia del movimento nel colore della squadra.
- Export: MP4 orizzontale o verticale (16:9 / 9:16) a 1080p30, PNG per fase, JSON.
- Salvataggio: account (Supabase UE), cartelle, duplicazione.
- Modelli: 10 moduli di base per la squadra e l'avversario.

### v0.2
- Link condiviso in sola lettura con player (`#/lavagna/<slug>`: `#/b/<id>` è l'editor), modalità presentazione a schermo intero (frecce ← → una fase alla volta).
- PDF A4 (una pagina per fase o striscia di fasi), SVG vettoriale per gli ebook. *Fatto il 22/11 (`modules/board/boardPdf.ts`): disegno dal motore su canvas (non svg2pdf), caratteri della suite, «Campo bianco» per stampare, marchio «Fatto con Trama Board» sul piano gratuito; in sequenza due campi interi per pagina (tre per un mezzo campo).*
- Percorsi curvi (punto di controllo per giocatore e fase), telecamera che segue la palla o un riquadro. *Curve fatte: casella «Percorso curvo» nell'inspector e, dal 22/11, punto di controllo trascinabile sul campo. Telecamera fatta il 23/11 con `board/3`: `phase.camera` = `{ mode: "fit" }` (tutto il campo), `{ mode: "ball", zoom }` (segue la palla, 1–4×) o `{ mode: "frame", x, y, w, h }` (riquadro in metri); una fase senza telecamera tiene quella della fase prima; l'inquadratura passa da una fase all'altra con il movimento (`board-core/src/camera.ts`, `Scene.camera`); il disegno la segue in player, anteprime ed export (`DrawOptions.followCamera`), l'editor mostra sempre tutto il campo mentre si modifica; nell'inspector della fase «Telecamera» con le inquadrature tipiche (palla 1,5× o 2×, metà campo, centrocampo, aree). Trama Match scrive ancora `board/2` (`boardDocSchemaV2`, migrazione 2 → 3).*
- Formati 1:1 e 4:5, 1080p60, marchio e colori del club, sottotitolo per fase.
- Effetti sul giocatore: **Focus** (anello luminoso nel colore della squadra) e **Faro** (cono di luce dall'alto), come il faretto di MatchMind.
- Linee, frecce e zone che **si disegnano progressivamente** all'ingresso della fase e si ritraggono all'uscita.
- Tema chiaro e scuro dell'app.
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
    board-editor/    editor come Web Component <trama-board-editor> (senza framework)
    board-player/    player in sola lettura <trama-board-player>, leggero (per link e siti)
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
  schema: "board/2";               // versione del formato, per le migrazioni (board/1 → board/2: §16)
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
  surface: "trama" | "grass" | "stripes" | "checker" | "plain" | "print";  // trama (board/4) = campo Trama, predefinito delle lavagne nuove; checker = taglio a scacchi; print = per PDF su carta bianca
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
  label?: string;                  // numero o iniziali, dentro il disco
  labelTop?: string;               // etichetta sopra (ruolo), max 18 caratteri
  labelBottom?: string;            // etichetta sotto (nome), max 18 caratteri
  photo?: { asset: string; crop: { x: number; y: number; scale: number } };   // foto ritagliata nel disco (v0.1: solo dalla rosa o caricata)
  size?: number;                   // scala del disco, 0.6–1.6 (default 1)
  color?: string;                  // colore proprio, altrimenti quello della squadra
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
      from: Anchor; to: Anchor; via?: { x: number; y: number }; color?: string; width?: number;
      shadow?: boolean; reveal?: Reveal }
  | { id: string; type: "zone"; shape: "rect" | "ellipse" | "polygon";
      points: Anchor[]; fill: string; opacity: number;
      pattern?: "solid" | "stripes"; stripeGap?: number; border?: string; reveal?: Reveal }
  | { id: string; type: "line"; points: Anchor[]; style: "solid" | "dashed"; dashGap?: number;
      color?: string; width?: number; reveal?: Reveal }
  | { id: string; type: "connect"; members: string[]; mode: "open" | "closed";   // giocatori collegati
      color: string; width: number; fill?: string; reveal?: Reveal }
  | { id: string; type: "text"; at: Anchor; text: string; size: "s" | "m" | "l"; reveal?: Reveal }
  | { id: string; type: "spotlight"; target: string; style?: "focus" | "lightShaft"; reveal?: Reveal };

type Anchor = { x: number; y: number } | { entity: string; dx?: number; dy?: number };

interface Reveal {
  at: number;                      // quando compare (0–1 della fase)
  fade: number;                    // durata in secondi
  mode?: "fade" | "draw";          // draw = si disegna lungo il percorso e si ritrae all'uscita (v0.2)
}
```

Un'ancora può essere un punto fisso o **un'entità**: una linea tra due difensori o una zona tra quattro giocatori si muove con loro durante l'animazione. È lo stesso principio degli `anchors` dell'editor di MatchMind.

`connect` è la forma comoda per il caso più comune (linea difensiva, rombo di centrocampo): l'ordine dei membri si ricalcola a ogni istante. Linea aperta: ordinati lungo l'asse principale del gruppo (niente linee che si incrociano). Zona chiusa: ordinati per angolo attorno al baricentro (poligono senza intrecci). È un errore noto dei concorrenti: va testato (§13).

**Stile per fase o per tutta la lavagna.** Lo stile delle entità (colore, dimensione, etichette, foto) è unico per la lavagna. Le annotazioni appartengono a una fase: «Applica a tutte le fasi» copia la modifica di stile sulle annotazioni con lo stesso `id` nelle altre fasi (le annotazioni duplicate con «+ Fase» mantengono l'`id`).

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
- Versioni: `board/2` (campi di stile facoltativi, 19/11), `board/3` (telecamera della fase, 23/11), `board/4` (superficie `trama`,
  03/12, identità 3.0 I3, `docs/BRAND.md` §13). Ogni passo è un cambio di versione senza toccare il contenuto: le lavagne salvate
  tengono la loro superficie e i loro colori. Trama Match scrive `board/2` senza `trama` (`boardDocSchemaV2`).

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
Disposizione e grafica in §16.1: campo a tutto schermo, barra degli strumenti sottile a sinistra, pannello flottante contestuale, titolo in alto al centro, striscia delle fasi in basso.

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

- RLS: proprietario in lettura/scrittura; con `org_id` anche i membri dell'organizzazione con ruolo adatto (modello in `TRAINMIND_SCORPORO.md`). *Fatto il 22/11 (`20261122110000_board_org_library.sql`): la tabella resta solo dell'autore; «Metti nella società» (`set_board_org`, solo l'autore e solo se è staff della società) e la libreria «Della società» in Board (`org_boards`, `get_org_board`: staff e osservatori la vedono, la guardano e la copiano tra le proprie, mai modificano l'originale). Test in `supabase/tests/zz_board_library.sql`.*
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
Rivisti il 19/11/2026 dopo il confronto con iTaktiki (gratuito con progetti illimitati e video HD senza marchio; Pro a €5,99/mese o €50,99/anno). La lavagna da sola non giustifica un abbonamento: il gratuito deve essere generoso, il valore sta in Pro e nei pacchetti con TrainMind e ClubMind.

| | Gratuito | Pro |
|---|---|---|
| Lavagne salvate | illimitate | illimitate |
| Fasi per lavagna | 40 | 40 |
| Export MP4 | 1080p30, con marchio piccolo in un angolo | 1080p60 / 4K, senza marchio, logo e colori del club |
| PNG | 1080, senza marchio | fino a 4K |
| PDF / SVG | PDF con marchio | PDF e SVG senza marchio |
| Effetti Faro e Focus, disegno progressivo | no | sì |
| Link condivisi, modalità presentazione | link sì, presentazione no | sì |
| Lavagne generate dall'AI (v0.3) | 3 al mese | crediti AI del piano (2 crediti ciascuna, dal 25/11) |

Prezzo di riferimento del solo BoardMind Pro: sotto i €5 al mese con l'annuale (da validare). Il marchio piccolo sul video gratuito è voluto: i video finiscono sui social e portano utenti.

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
| `connect` con giocatori che si incrociano durante l'animazione | l'ordine si ricalcola a ogni istante: la linea non si intreccia mai |
| Membro di un `connect` che esce di scena | il collegamento continua tra i membri rimasti; con meno di 2 membri sparisce |
| Maglia chiara (giallo, bianco) | numero ed etichette in nero, scelti per contrasto (WCAG ≥ 4,5:1) |
| Etichette sopra/sotto più lunghe del limite | troncate con «…» nel disegno, testo intero nell'ispettore |
| Zona sopra una linea | la linea resta selezionabile: la selezione prova prima i bordi e i punti, poi l'interno delle zone |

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
12. Selezione (test dell'editor, presi dagli errori di un concorrente): un clic dentro un poligono lo seleziona (ray casting); una linea sotto un rettangolo resta selezionabile; i clic dello strumento poligono aggiungono sempre il punto.
13. Disegnare le fasi in trasparenza e l'anteprima non modifica mai il documento (confronto profondo prima/dopo 100 riproduzioni).
14. Etichette nitide a ogni zoom: coordinate del testo allineate ai pixel del dispositivo.
15. «Collega giocatori» su 4 difensori in linea dà 3 segmenti senza incroci, anche quando due di loro si scambiano di posizione durante la fase.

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
5. ~~Colore d'accento del sito~~: **deciso ambra della suite `#E6AD46`** (19/11/2026).
6. ~~Cornice «stadio»~~: **decisa solo nei video, facoltativa** (19/11/2026).
7. ~~Video 9:16~~: **deciso campo ruotato in verticale** (19/11/2026).

---

## 16. Interfaccia e grafica

Riferimento di struttura: iTaktiki (visto il 19/11/2026). È un **ridisegno** dell'editor `<trama-board-editor>` già esistente (blocco 2b) e la base del sito.

**Formato:** i campi nuovi del modello (§4: `checker`, `labelTop`, `labelBottom`, `photo`, `size`, `color`, `connect`, `pattern`, `stripeGap`, `border`, `dashGap`, `shadow`, `width`, `spotlight.style`, `reveal.mode`) entrano con **`board/2`** e una migrazione da `board/1` che cambia solo la versione: tutti i campi nuovi sono facoltativi (`spotlight` senza `style` vale `focus`), come prevede la regola del repo. Si prende la **disposizione** e il **ritmo** delle pagine, non il marchio: niente rosso come colore principale, niente diagonali agli angoli, niente testi o immagini simili ai loro. Colori, caratteri e icone restano quelli della suite Mind (`brand/BRAND.md` di TrainMind, poi pacchetto `tokens`).

### 16.1 Editor

```
┌──────────────────────────────────────────────────────────────────────┐
│ [1.00×]                  ( Titolo della lavagna ✎ )         [Esporta]│
│ ┌──┐ ┌───────────────┐                                               │
│ │↶ │ │ Selezione (4)🗑│        ┌───────────────────────────┐          │
│ │⤓ │ │☑ tutte le fasi │        │                           │          │
│ │▦ │ │ Collega        │        │        CAMPO              │          │
│ │● │ │ [No][Zona][Lin]│        │   (con cornice o senza)   │          │
│ │⚽│ │ Colore ● ● ● ● │        │                           │          │
│ │T │ │ Etichette …    │        └───────────────────────────┘          │
│ │╱ │ │ Foto  Dimens.  │                                               │
│ │⌒ │ │ Effetti        │                                               │
│ │⬠ │ └───────────────┘                                               │
│ │◯ │                                                                  │
│ │▭ │                                                                  │
│ └──┘ ┌──────────────────────────────────────────────────────────────┐│
│      │ ▶  ◼ Fase 1  ◼ Fase 2  ◼ Fase 3  [+ Fase]   durata 1,2 s  ⏸ 0,6 s││
│      └──────────────────────────────────────────────────────────────┘│
└──────────────────────────────────────────────────────────────────────┘
```

- **Campo protagonista:** occupa tutto lo spazio; l'interfaccia galleggia sopra con pannelli scuri semitrasparenti e angoli arrotondati (fondo Lavagna `#161A1F` al 92%, sfocatura dello sfondo dove il browser la supporta, altrimenti opaco).
- **Barra degli strumenti verticale** (a sinistra, sottile, solo icone con suggerimento al passaggio): annulla, esporta, moduli, colori delle squadre, pallone, testo, linea, curva, poligono, cerchio, rettangolo, fermo immagine.
- **Pannello contestuale** accanto alla barra: cambia in base alla selezione. Sezioni a fisarmonica, nell'ordine: *Applica a tutte le fasi* · *Collega* (Nessuno / Zona chiusa / Linea aperta, colore e spessore delle linee) · *Etichette* (sopra, nome/numero, sotto) · *Foto* (cambia, regola il ritaglio, togli) · *Aspetto* (dimensione, 8 colori + colore libero) · *Effetti* (Focus, Faro). Con niente selezionato mostra le impostazioni della lavagna (campo, cornice, prato).
- **Moduli:** pannello a griglia con le miniature dei moduli, divise in *Casa* e *Ospiti*, interruttore per specchiare.
- **Titolo** in una pastiglia in alto al centro, modificabile con un clic.
- **Velocità** sempre visibile in alto a sinistra (1,00×), clic per cambiarla.
- **Striscia delle fasi** in basso: miniature, durata e pausa della fase selezionata, play dall'inizio o dalla fase corrente.
- **Selezione:** anello luminoso verde campo (`#4DB582`) attorno ai giocatori selezionati; maniglie di spostamento e rotazione **al centro** della linea, orientate come la linea.
- **iPad:** stessa disposizione; il pannello contestuale diventa un foglio dal basso quando la larghezza è sotto 900 px; bersagli di tocco ≥ 44 px.

### 16.2 Linguaggio visivo del campo

| Elemento | Resa |
|---|---|
| Prato | verde naturale con taglio a strisce o a scacchi (due toni a ±4% di luminosità); colori in `tokens` (`--pitch`, `--pitch-2`) |
| Linee del campo | bianco gesso al 90%, spessore in metri (0,12 m), quindi nitide a ogni zoom |
| Cornice «stadio» | **solo nei video esportati, facoltativa** (decisione del 19/11/2026): anello stilizzato attorno al campo (gradoni in due toni neutri grigio Lavagna), disegnato vettoriale, niente foto. Nell'editor mai |
| Giocatori | disco pieno nel colore della squadra con bordo chiaro, numero centrato; con foto, la foto è ritagliata nel disco con anello del colore della squadra; etichetta sopra in una pastiglia (fondo giallo `#F2C230` o colore della squadra), etichetta sotto in testo con ombra |
| Frecce | curve morbide, punta piena, ombra leggera sotto (2 px, 25%); corsa tratteggiata, conduzione ondulata |
| Zone | riempimento al 25–35% o tratteggio a strisce diagonali nel colore del bordo |
| Collegamenti | linea piena nel colore scelto, giocatori collegati con anello |
| Scia | linea sottile continua nel colore della squadra, che sfuma |
| Focus | anello luminoso pulsante nel colore della squadra |
| Faro | cono di luce dall'alto sul giocatore, il resto del campo scurito del 35% |

### 16.3 Video esportati
- Inquadratura: campo con margine uniforme, cornice «stadio» se scelta nell'export; marchio piccolo in basso a destra nel piano gratuito, logo del club nel Pro.
- Sottotitolo della fase in basso, in pastiglia scura, Source Sans 3 semibold.
- Verticale 9:16: **campo ruotato in verticale** (decisione del 19/11/2026): la squadra A attacca verso l'alto, titolo in alto, sottotitolo in basso; il campo occupa gran parte dell'altezza invece del 40%. La rotazione la fa `board-render` sulla lista di forme; i testi restano dritti e le etichette sopra/sotto restano sopra e sotto il giocatore.

### 16.4 Sito di presentazione (boardmind.app)

Struttura delle sezioni, dall'alto:
1. **Barra superiore** sottile: logo, Funzioni, Prezzi, Contatti, icone Instagram/TikTok, tema chiaro/scuro, «Accedi» (pulsante pieno).
2. **Apertura:** a sinistra occhiello piccolo maiuscolo («LAVAGNA TATTICA ANIMATA»), titolo enorme su tre righe con una parola nel colore d'accento (es. «Disegna. *Muovi.* Spiega.»), sottotitolo di una riga, pulsante «Inizia gratis →» e sotto «Nessuna carta richiesta»; a destra un video in loop dell'editor in una cornice con ombra profonda; sotto il video «Nel browser, su Mac, Windows e iPad». Sullo sfondo un alone morbido orizzontale nel colore d'accento.
3. **Righe alternate** (testo / video, poi video / testo): pastiglia con la categoria («SEDUTA», «PIANO GARA», «SOCIAL»), titolo di due righe, paragrafo breve, video in loop. Una riga in più rispetto a loro: **«Da TrainMind»** (la lavagna dentro la settimana di allenamento).
4. **Strumenti:** a sinistra titolo con parola d'accento e 4 passi numerati su una linea verticale (Parti da un modulo · Metti la tua squadra · Collega l'idea · Mostra cosa succede); a destra 4 schede 2×2 con un video ciascuna.
5. **Domande frequenti** a fisarmonica, centrate.
6. **Prezzi** su 3 colonne: Gratuito, Pro mensile («Più scelto»), Pro annuale («Risparmi il X%»); stesse righe di funzioni in tutte le colonne, con spunta o meno.
7. **Piè di pagina** minimo: Prezzi, Accedi, Novità, Contatti, Termini, Privacy, **ragione sociale e sede** (quello che a loro manca).
8. Banner analytics rispettoso della privacy, rifiuto con un clic.

Identità:
- Fondo chiaro Gesso `#ECEFE9` (modo scuro: Notte `#0F1612`); testo quasi nero.
- **Colore d'accento: ambra della suite `#E6AD46`** (deciso il 19/11/2026), con testo scuro sopra per il contrasto; verde campo per stati e conferme.
- Titoli in Barlow Condensed 800 maiuscolo **oppure** grotesk molto bold in minuscolo come riferimento: si sceglie con una prova visiva; il testo in Source Sans 3.
- Video brevi (6–10 s), senza audio, MP4 + WebM, caricati solo quando entrano nello schermo.

### 16.5 Fasi
- La struttura dell'editor (§16.1) e il linguaggio visivo (§16.2) fanno parte della fase 2 (editor).
- Cornice stadio (solo export), Focus, Faro e disegno progressivo sono in v0.2.
- Il sito (§16.4) si fa quando c'è un'anteprima dell'editor da mostrare nei video (fine fase 3).
