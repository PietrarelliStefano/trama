# Trama: beta a invito

> Stato: **approvato** il 4 dicembre 2026 (decisione di Stefano: «beta chiusa a invito, login tramite Google o email; social
> che si popolano con materiale creato dall'app; decisione nel primo trimestre 2027»). Sostituisce la beta aperta a tutti di
> `PIANO_BETA_PUBBLICA.md`: termini, accesso con link via email, provenienza `?da=`, diritti `beta` e sito senza prezzi restano;
> cambia **chi entra**. Corsia 8 di `ROADMAP.md` §0.
> Blocco 1 (database) fatto il 04/12: migrazione `20261204150000_beta_invite.sql`, test `zz_beta_invite.sql`; scelte in R5bis–R5quater e §4–5.
> In produzione dal 04/12 (tornato in modalità `open` finché il blocco 2 non è pubblicato). Blocco 2 (app) fatto il 04/12: §6.
> Blocco 1bis (richieste dal sito) scritto il 05/12, non ancora in produzione: §10, «Come è stato fatto».
> Riferimenti: `BETA_ADMIN.md` (tester, coorti, dashboard), `PIANO_SITO.md`, `STATO.md` del 04/12.

---

## 1. Obiettivo

Far usare Trama solo alle persone invitate da Stefano (10–15 allenatori e analisti dell'agonistica nella prima ondata) e
raccogliere in una lista d'attesa chi arriva dai social o dal sito senza invito. La lista misura la domanda e diventa il bacino
delle ondate successive.

Il controllo sta **nel database** (`CLAUDE.md`, «Sicurezza e dati»): l'app mostra le schermate giuste, ma chi non è ammesso non
può creare organizzazioni, lavagne o richieste AI nemmeno chiamando l'API.

## 2. Come funziona, in breve

1. Stefano aggiunge un'email agli invitati dalla dashboard admin (`#/admin`) e manda lui il link
   `https://tramafootball.app/?da=invito` (WhatsApp, email personale). **Nessuna email automatica d'invito nella prima versione.**
2. L'invitato entra con Google o con il link via email usando **quell'indirizzo**: è ammesso, accetta i termini, riceve la suite
   come oggi.
3. Chi entra con un indirizzo non invitato vede «Trama è in beta su invito»: può chiedere l'invito (lista d'attesa) o uscire. Non
   vede nient'altro dell'app.
4. Dalla dashboard Stefano vede la lista d'attesa e con «Invita» sposta una persona tra gli invitati; al prossimo accesso entra.
5. Un solo interruttore, `access_mode`: `invite` (oggi) o `open` (ondata aperta, come la beta pubblica del 03/12).

## 3. Requisiti

### Accesso
- R1. Login invariato: Google o link/codice via email (`PIANO_BETA_PUBBLICA.md` blocco 2).
- R2. Un account è **ammesso** se vale almeno una delle condizioni:
  - la sua email (confronto senza maiuscole, spazi tolti) è tra gli invitati;
  - è amministratore (`private.admins`);
  - esisteva prima dell'attivazione della beta a invito (righe create dalla migrazione, nota «prima della chiusura»);
  - `access_mode = 'open'`.
- R3. L'ammissione si decide alla prima chiamata dopo il login e si registra (`admitted_at`): togliere un'email dagli invitati
  **non** caccia chi è già entrato. Per fermare un tester si usa lo stato `paused` di `beta_testers` (già previsto).
- R4. L'ordine delle schermate dopo il login: ammissione → termini → app. I termini si accettano solo da ammessi.
- R5. L'email che conta è quella dell'account Supabase (`auth.users.email`), non una digitata dall'utente.
- R5bis (04/12, blocco 1). **Giocatori e genitori** (invito del giocatore, `#/io`) non sono ammessi e non ne hanno bisogno:
  non creano organizzazioni né lavagne. `my_access()` restituisce `player: true` per chi è membro con ruolo `player` o
  `guardian`, e l'app li manda alle loro pagine senza passare dalla lista d'attesa (blocco 2).
- R5ter (04/12, blocco 1). **Staff invitato in una squadra**: accettare l'invito dello staff (`accept_invite`) ammette l'account
  (`reason = 'staff'`) con la coorte del tester che ha invitato.
- R5quater (04/12, blocco 1). **Ordine delle chiamate nell'app**: oggi l'app chiama `ensure_personal_org` subito dopo il login;
  con il controllo nel database fallirebbe per chi non è ammesso. Nel blocco 2 `my_access()` va chiamata **prima** di
  qualsiasi lettura della squadra o dello spazio personale, e `AccessGate` sta prima dei provider della suite.

### Lista d'attesa
- R6. La schermata «Trama è in beta su invito» chiede, tutto facoltativo tranne il consenso:
  - ruolo: allenatore, vice o collaboratore, preparatore, analista, altro;
  - categoria: scuola calcio, settore giovanile, Juniores, prima squadra dilettanti, altro;
  - una riga libera «Cosa ti aspetti da Trama» (massimo 280 caratteri);
  - casella «Ho letto l'informativa privacy».
- R7. Una sola richiesta per account; ripetere aggiorna la riga e mostra «Sei in lista dal gg/mm/aaaa».
- R8. Nella riga entrano anche la provenienza `?da=` già letta dall'app (`beta/origin.ts`) e la data.
- R9. Nessun dato dei giocatori, nessuna squadra: la lista riguarda solo la persona.

### Amministratore
- R10. Nella dashboard una sezione «Inviti» con: elenco degli invitati (email, coorte, nota, invitato il, entrato il), campo
  «Aggiungi email» (anche più indirizzi separati da virgola o a capo), «Togli» per chi non è ancora entrato.
- R11. Sezione «Lista d'attesa»: righe con data, ruolo, categoria, provenienza, testo; filtri per ruolo e categoria; «Invita»
  (crea l'invito con la coorte scelta e segna la riga come invitata) e «Scarta».
- R12. Nel pannello della beta già esistente, `access_mode` con due valori: «Su invito» / «Aperta».
- R13. Un invitato entra nella coorte scelta all'invito (es. `ondata-1`) con `source = 'invited'` in `beta_testers`.

### Sito
- R14. L'invito all'azione diventa **«Chiedi l'invito»** (porta a `tramafootball.app/?da=…`, dove dopo il login compare la lista
  d'attesa) più un link secondario **«Hai un invito? Entra»** verso la stessa app. Il badge «Beta gratuita» diventa
  «Beta su invito».
- R15. Testi da cambiare in `apps/site/src/it.ts`: testata, home, pagine dei prodotti, domanda «Quanto costa?», chiusura. Il
  testo dei termini cita l'accesso su invito.
- R16. Con `access_mode = 'open'` il sito torna a «Entra gratis» cambiando una sola costante (`SITE_ACCESS` in `it.ts`): il sito è
  statico e non legge il database.

### Privacy
- R17. Informativa: nuova voce «Lista d'attesa» (email dell'account, ruolo, categoria, testo, provenienza; base: richiesta
  dell'interessato, art. 6.1.b; conservazione fino all'invito o al più tardi alla fine della beta; cancellazione su richiesta o
  con l'eliminazione dell'account). Invitati: email inserita dall'amministratore, conservata finché serve all'invito.
  `TERMS_VERSION` sale.

## 4. Modello dati

Migrazione nuova in coda (una alla volta su `main`, copia e `db:restore-check` prima del `db:push`).

```sql
-- private: mai esposte dall'API
alter table private.beta_settings
  add column access_mode text not null default 'invite' check (access_mode in ('invite', 'open'));

create table private.beta_invites (
  email       text primary key check (email = lower(btrim(email)) and email like '%_@_%'),
  cohort      text not null default 'ondata-1' check (cohort ~ '^[a-z0-9][a-z0-9-]{0,29}$'),
  note        text null check (note is null or char_length(note) <= 200),
  invited_at  timestamptz not null default now(),
  used_by     uuid null references auth.users (id) on delete set null,
  used_at     timestamptz null
);

create table private.beta_access (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  admitted_at timestamptz not null default now(),
  reason      text not null check (reason in ('invite', 'admin', 'grandfathered', 'open', 'staff'))
);

create table private.beta_waitlist (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  role        text null check (role in ('coach', 'assistant', 'fitness', 'analyst', 'other')),
  category    text null check (category in ('grassroots', 'youth', 'u19', 'senior_amateur', 'other')),
  expectation text null check (expectation is null or char_length(expectation) <= 280),
  origin      text null check (origin is null or origin ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  status      text not null default 'waiting' check (status in ('waiting', 'invited', 'dismissed')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
```

- La migrazione inserisce in `private.beta_access` tutti gli account esistenti con `reason = 'grandfathered'` (al 04/12 sono
  Stefano, i colleghi della coorte `colleghi` e gli eventuali spontanei dal 03/12: Stefano li rivede nella dashboard e può
  metterli in `paused`).
- `private.is_admitted(uid)`: vero se c'è una riga in `beta_access`, se l'account è amministratore o se `access_mode = 'open'`.
  Funzione `stable`, nello schema `private` come le altre funzioni delle policy. `create_org` e `ai_begin` usano
  `private.require_admitted()`, che con la beta aperta (o per un amministratore) **registra** l'ammissione, così chi entra
  mentre è aperta resta dentro quando torna su invito.
- `beta_waitlist` ha anche `privacy_at` (quando ha spuntato l'informativa): `join_waitlist` rifiuta senza la casella.

### Dove si applica il controllo
- `public.ensure_personal_org` e `public.create_org`: errore `42501` «accesso su invito» se `not private.is_admitted(auth.uid())`.
  Senza organizzazione non ci sono diritti né dati di squadra.
- `public.boards`: policy di `insert` con `private.is_admitted(auth.uid())` (le lavagne personali esistono anche senza
  organizzazione).
- `api/ai.ts` → `ai_begin`: rifiuto per chi non è ammesso (oggi passa dai diritti, quindi è già coperto se non c'è organizzazione:
  il controllo esplicito resta come seconda barriera).
- `private.orgs_grant_free`: entra in `beta_orgs` chi crea l'organizzazione da ammesso **e** con l'ingresso nella beta aperto
  (l'interruttore `open` del 03/12 resta: chiuso, i nuovi ammessi hanno solo i diritti gratuiti). Con `access_mode = 'open'` e
  `open` acceso il comportamento del 03/12 torna identico.
- `ai_begin`: la funzione di prima è diventata `private.ai_begin_base` (non chiamabile dall'API) e `public.ai_begin` la chiama
  dopo il controllo.

## 5. API (RPC)

| Funzione | Chi | Cosa fa |
|---|---|---|
| `my_access()` → `{ admitted, mode, player, waitlist: { since, status } \| null }` | utente | Se l'account non ha ancora una riga in `beta_access` e vale una condizione di R2, la crea (e segna `beta_invites.used_*`, crea `beta_testers` con coorte e `source = 'invited'`). Idempotente. |
| `join_waitlist(role, category, expectation, origin, privacy)` | utente non ammesso | Crea o aggiorna la propria riga; email dall'account; provenienza normalizzata come `beta_origin`, tenuta quella della prima volta; senza `privacy = true` rifiuta. |
| `leave_waitlist()` | utente | Cancella la propria riga. |
| `admin_invites()` / `admin_invite(emails text[], cohort, note)` / `admin_uninvite(email)` | admin | Elenco, aggiunta (ignora i doppioni, restituisce aggiunti e già presenti), rimozione solo se `used_at` è nullo. |
| `admin_waitlist(role?, category?)` / `admin_waitlist_invite(user_id, cohort)` / `admin_waitlist_dismiss(user_id)` | admin | Elenco con filtri; invito = riga in `beta_invites` con l'email dell'account + `status = 'invited'`; scarto. |
| `admin_beta_access(mode)` | admin | `invite` o `open` (funzione a parte, così `admin_beta_set` non cambia firma). `admin_beta_settings()` aggiunge `accessMode`, `invites`, `invitesUsed`, `waiting`. |

Tutte `security definer`, `search_path = ''`, `revoke` da `anon`; le admin iniziano con `private.require_admin()`. Eventi della
misura d'uso (`BETA_ADMIN.md`, elenco chiuso): `waitlist_joined`, `invite_used`.

## 6. App

- `apps/web/src/beta/access.ts` (puro: tipi, `parseEmails`, `validCohort`, chiamate dell'account) e
  `apps/web/src/beta/AccessGate.tsx`: legge `my_access()` subito dopo la sessione, prima di `TermsGate` e di tutto ciò che
  crea lo spazio personale. Ammesso → la suite; giocatore o genitore → `#/io`; un invito dello staff in sospeso
  (`trama.invite`) → passa, perché accettarlo ammette (R5ter); errore → «Riprova»; altrimenti la lista d'attesa.
- Lista d'attesa (nella stessa scheda dell'accesso, stringhe in `it.access`): titolo «Trama è in beta su invito», il modulo di
  R6 con la casella dell'informativa (senza casella il pulsante resta spento), «Chiedimi l'invito», poi «Sei in lista dal …» con
  «Aggiorna la richiesta» e «Toglimi dalla lista»; stati «invitato» (ricarica) e «scartato». La provenienza è il `?da=` del
  browser o quello dei metadati dell'accesso via email. Sotto: «Hai ricevuto un invito con un indirizzo diverso? Esci ed entra
  con quello dell'invito», ed «Esci».
- Dashboard (`#/admin/inviti`, chiamate in `apps/web/src/beta/inviteAdmin.ts`, righe di esempio senza account): «Invitati»
  (email incollate in blocco, coorte, nota; elenco con stato e «Togli» per gli inviti non usati) e «Lista d'attesa» (filtri per
  ruolo e categoria, coorte per gli inviti dalla lista, «Invita» e «Scarta»). Nella «Beta pubblica» della panoramica, «Chi può
  entrare»: «Su invito» / «Aperta a tutti» (`admin_beta_access`).
- Nessun cambiamento per chi è già dentro.

## 7. Casi limite

- **Email diversa**: invitato `mario@gmail.com`, entra con Google `mario.rossi@società.it` → lista d'attesa. La schermata dice di
  uscire ed entrare con l'indirizzo dell'invito; Stefano può aggiungere anche il secondo indirizzo.
- **Punti e alias di Gmail** (`ma.rio@` / `mario+x@`): nessuna normalizzazione oltre minuscole e spazi; lo si risolve aggiungendo
  l'indirizzo esatto.
- **Invito tolto dopo l'ingresso**: l'account resta ammesso (R3); per fermarlo `paused`.
- **Account eliminato**: `beta_access`, `beta_waitlist` cascano; l'invito resta con `used_by` nullo (si può togliere).
- **Link inoltrato**: il link non dà accesso da solo, conta l'email: inoltrarlo porta solo in lista d'attesa.
- **Organizzazione condivisa**: uno staff invitato in una squadra da un tester ammesso entra con l'invito dello staff (F11): il
  link dello staff vale come ammissione (`reason = 'staff'`, coorte del tester che invita; R5ter).
- **`access_mode` da `open` a `invite`**: chi è entrato nel frattempo resta ammesso (righe `reason = 'open'`).
- **Fine della beta**: invariata (`until`, diritti `beta` che scadono, preavviso di 30 giorni).

## 8. Criteri di accettazione

1. Un account con email non invitata, dopo il login, vede solo la lista d'attesa; `create_org`, `ensure_personal_org`, insert su
   `boards` e `/api/ai` rifiutano anche chiamati direttamente (test RLS in `supabase/tests/zz_beta_invite.sql`).
2. Un'email aggiunta dall'admin entra con Google e con il link via email, accetta i termini e ha Train, Squad e Board `beta`, con
   la coorte dell'invito.
3. Gli account esistenti al momento della migrazione non vedono nessun cambiamento.
4. Togliere un invito usato non cambia nulla per quell'account; togliere uno non usato impedisce l'ingresso.
5. «Invita» dalla lista d'attesa fa entrare la persona al suo prossimo accesso senza altri passi.
6. Con `access_mode = 'open'` un account nuovo entra senza invito, come il 03/12.
7. e2e `apps/web/e2e/beta.mjs`: percorso invitato e percorso in lista d'attesa, anche con lo user agent di Instagram.
8. Sito: «Chiedi l'invito» e «Beta su invito» su tutte le pagine, nessun «Entra gratis» con `SITE_ACCESS = 'invite'`.
9. Informativa con la voce «Lista d'attesa»; `TERMS_VERSION` alzata.

## 9. Blocchi

Un ramo e una PR per blocco, merge con la CI verde, in ordine:

1. **Database** (fatto il 04/12): migrazione, RPC, test RLS (`zz_beta_invite.sql`), copia + `db:restore-check` + `db:push`.
2. **App** (fatto il 04/12): `AccessGate`, lista d'attesa, dashboard (inviti, lista d'attesa, interruttore), e2e.
3. **Sito e testi**: `SITE_ACCESS`, inviti all'azione, badge, FAQ, informativa e termini, `TERMS_VERSION`.

Il blocco 1 è in produzione: senza invito non si crea nulla, anche prima che l'app del blocco 2 mostri la lista d'attesa. I diritti
`beta` dei nuovi ammessi richiedono `open = true` («Aperta alle società nuove» nella dashboard): con l'interruttore spento un
invitato entra con i soli diritti gratuiti.
---

## 10. Richiesta d'invito dal sito, senza account (aggiunta del 04/12, pomeriggio)

> Decisione di Stefano del 04/12: i social partono subito per far conoscere l'account e riempire la lista d'attesa. Creare un
> account solo per chiedere l'invito è un passaggio di troppo per chi arriva da un reel. **Questa sezione cambia §2 punto 3, R6–R8,
> R14 e R17 dove dicono il contrario.** Il blocco 1 (database, `beta_waitlist` legata all'account) resta com'è: questa è un'aggiunta
> in una tabella a parte (blocco 1bis), più il modulo nel blocco 3.

### Come funziona
1. Sul sito «Chiedi l'invito» apre `/invito`: un modulo con email (obbligatoria), ruolo, categoria, «Cosa ti aspetti da Trama»
   (massimo 280 caratteri) e la casella dell'informativa. Nessun account e nessun login.
2. «Invia» → `POST /invito` sul server del sito (`apps/site/src/server`), che chiama la RPC `request_invite` con la chiave pubblica
   e l'impronta dell'indirizzo IP del visitatore. Risposta: «Sei in lista. Ti scriviamo a … quando si libera un posto».
3. Nella dashboard la lista d'attesa mostra insieme le richieste dal sito e quelle dall'app (`beta_waitlist`), con la provenienza.
4. **«Invita» manda anche l'email d'accesso**: crea la riga in `beta_invites` e la dashboard chiama `signInWithOtp` per
   quell'indirizzo (stesso SMTP Resend, modello «Magic Link»). La persona apre il link ed è dentro, ammessa perché l'email è tra gli
   invitati. Resta «Copia il link» per mandarlo a mano.
5. Chi entra nell'app senza invito vede la schermata della lista d'attesa del blocco 2 (quella legata all'account): stessa lista,
   nessun doppione se l'email è già tra le richieste dal sito.

Il modello «Magic Link» va riscritto per funzionare anche come invito («Ecco il tuo accesso a Trama. Apri il link per entrare
nella beta»), con `pnpm auth:email`.

### Requisiti
- R18. `/invito` è una pagina del sito indicizzabile, con la provenienza `?da=` letta da `origin.ts` e inviata con il modulo.
- R19. Una riga per email (minuscole, spazi tolti): una nuova richiesta con la stessa email aggiorna i campi e mantiene la data
  della prima.
- R20. Protezioni contro lo spam, tutte nel database e senza chiavi segrete (`STATO.md`, 19/11: la chiave segreta non si usa):
  - campo nascosto «sito web» (honeypot): se è pieno, il server del sito risponde «fatto» e non chiama la RPC;
  - al massimo 3 richieste all'ora per impronta IP e **30 all'ora in totale**; oltre, «Riprova più tardi»;
  - email con un formato plausibile, lunghezza ≤ 254.
  
  Se lo spam arriva lo stesso: Cloudflare Turnstile sul modulo (decisione da prendere allora, serve un segreto sul server del sito).
- R21. Email non verificata: chi scrive l'email di un altro lo mette solo in lista. L'invito fa entrare **solo chi accede con
  quella casella**, quindi non dà accesso a nessuno. L'email d'accesso dell'invito parte solo quando Stefano preme «Invita».
- R22. Privacy: l'informativa aggiunge «Richiesta d'invito»: email, ruolo, categoria, testo e provenienza, su richiesta
  dell'interessato (art. 6.1.b), conservati fino all'invito o alla fine della beta; cancellazione scrivendo a
  ciao@tramafootball.com o dal link in fondo all'email d'invito. L'impronta IP serve solo al limite orario e si cancella dopo 24
  ore. `TERMS_VERSION` sale.

### Modello dati (migrazione nuova, dopo quella del blocco 1)

```sql
create table private.invite_requests (
  email       text primary key check (email = lower(btrim(email)) and char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role        text null check (role in ('coach', 'assistant', 'fitness', 'analyst', 'other')),
  category    text null check (category in ('grassroots', 'youth', 'u19', 'senior_amateur', 'other')),
  expectation text null check (expectation is null or char_length(expectation) <= 280),
  origin      text null check (origin is null or origin ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  privacy_at  timestamptz not null,
  status      text not null default 'waiting' check (status in ('waiting', 'invited', 'dismissed')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table private.invite_request_hits (
  client_hash text not null,          -- sha256(IP + SITE_IP_PEPPER), computed by the site's server
  at          timestamptz not null default now()
);
create index on private.invite_request_hits (at);
-- purged with the hourly job trama-beta-refresh: rows older than 24 hours
```

### API

| Funzione | Chi | Cosa fa |
|---|---|---|
| `request_invite(email, role, category, expectation, origin, client_hash, privacy)` → `{ ok, already }` | `anon` | Controlla i limiti di R20, poi inserisce o aggiorna la riga. Senza `privacy` rifiuta. Restituisce `already = true` se l'email era già in lista o tra gli invitati, senza dire altro (non rivela chi è dentro). |
| `admin_waitlist(...)` | admin | Diventa l'unione di `beta_waitlist` (account) e `invite_requests` (sito), con colonna `kind` e senza doppioni per email. |
| `admin_request_invite(email, cohort)` / `admin_request_dismiss(email)` | admin | Invito o scarto di una richiesta dal sito; l'invito scrive in `beta_invites`. |

`request_invite` è `security definer` ed è l'unica funzione nuova eseguibile da `anon`. Il server del sito calcola
`client_hash = sha256(IP da x-forwarded-for + SITE_IP_PEPPER)`: `SITE_IP_PEPPER` è una variabile d'ambiente del solo progetto Vercel
del sito, non una chiave di Supabase. Nel database non arriva mai l'IP in chiaro.

### Casi limite
- **Email già invitata o già dentro**: risposta identica a una richiesta nuova («Sei in lista»): non si rivela chi usa Trama.
- **Richiesta dal sito, poi accesso all'app con la stessa email prima dell'invito**: l'app mostra «Sei in lista dal …» (la RPC
  `my_access` guarda anche `invite_requests` per email).
- **Invitato che non apre l'email**: il link scade come ogni link d'accesso. Entra comunque dal sito con Google o email, perché
  conta l'email, non il link. «Rimanda l'invito» nella dashboard.
- **Molte richieste in un giorno** (un reel che gira): il limite di 30 all'ora rallenta, non perde nessuno. Sopra soglia il
  modulo dice «Riprova tra un'ora». Se succede, il limite si alza dalla dashboard (`beta_settings.request_hourly_cap`).

### Criteri di accettazione
1. Da `tramafootball.com/invito?da=ig-bio`, nel browser di Instagram, si chiede l'invito senza account; la riga appare nella
   dashboard con provenienza `ig-bio`.
2. Campo nascosto pieno, 4 richieste dallo stesso IP in un'ora o 31 in tutto: nessuna riga in più e risposta coerente.
3. «Invita» su una richiesta dal sito: arriva l'email d'accesso. Con il link la persona entra, accetta i termini e ha la suite
   `beta` con la coorte scelta.
4. Nessun IP in chiaro nel database; le impronte spariscono dopo 24 ore.
5. Informativa con «Richiesta d'invito»; `TERMS_VERSION` alzata.

### Come è stato fatto (blocco 1bis, 05/12)
- `request_invite` non solleva errori per i limiti: risponde `{ ok: false, limited: true }` (il server del sito mostra «Riprova
  più tardi»); con un indirizzo già invitato risponde `{ ok: true }` senza creare righe. Errori solo per dati non validi
  (informativa mancante, email, impronta che non è un esadecimale di 64 caratteri, ruolo o categoria fuori elenco).
- L'impronta conta solo per le richieste accettate (una riga in `invite_request_hits`); `private.beta_refresh`, ogni ora,
  cancella quelle di più di 24 ore.
- `admin_waitlist` restituisce `kind` (`account` o `site`) e `fromSite`; una richiesta dal sito con la stessa email di una riga
  dell'app compare una volta sola, come riga dell'account. `admin_invite`, `admin_waitlist_invite` e `admin_request_invite`
  segnano «invitato» sia la riga dell'account sia la richiesta dal sito (`private.mark_invited`).
- In più rispetto alla tabella: `admin_request_delete(email)` (cancellazione chiesta dall'interessato, R22) e
  `admin_request_cap(n)` (il limite orario dalla dashboard); `admin_beta_settings` dà anche `requestCap` e conta in `waiting`
  ogni indirizzo una volta.

### Blocchi aggiornati
- **1** (database): fatto, in produzione dal 04/12.
- **1bis** (database, dopo l'1): `invite_requests`, limiti, `request_invite`, unione nella lista dell'admin, `my_access` che vede le
  richieste dal sito. Scritto (migrazione `20261205090000_invite_requests.sql`, test `zz_beta_requests.sql`), da applicare.
- **2** (app): fatto il 04/12 (§6), prima dell'1bis perché pronto. Il resto scritto il 05/12, non pubblicato: «Invita» (dalla
  lista, per righe dell'app e del sito) e «Aggiungi agli invitati» con «Manda subito l'email d'accesso» chiamano
  `signInWithOtp` per quell'indirizzo (`sendInviteEmail` in `apps/web/src/beta/inviteAdmin.ts`, provenienza `invito`, la
  sessione dell'admin non cambia); «Rimanda l'invito» sugli inviti non usati; «Copia il link» (`tramafootball.app/?da=invito`);
  nella lista l'etichetta «dal sito» / «dall'app» / «dall'app e dal sito», «Cancella» per le richieste dal sito (R22) e il
  limite orario delle richieste (`admin_request_cap`). Se l'email non parte l'invito resta salvato e la dashboard lo dice.
- **3** (sito e testi): come sopra, più la pagina `/invito` con il modulo e `POST /invito`; il modello «Magic Link» riscritto.
  Scritto il 05/12, non pubblicato: `SITE_ACCESS = "invite"` in `apps/site/src/site.ts`; «Chiedi l'invito» (→ `/invito`) su
  tutte le pagine con «Hai un invito? Entra» (→ app, con `?da=`), badge «Beta su invito», domanda «Come si entra?» in testa
  alle FAQ; `/invito` è un modulo HTML senza JavaScript (va anche nei browser delle app), la provenienza nel campo nascosto
  `da`, un campo trappola per i robot; il `POST` (`apps/site/src/server/invite.tsx`) controlla i campi, calcola
  `sha256(IP + SITE_IP_PEPPER)` e chiama `request_invite`, poi risponde «Sei in lista», il modulo con l'errore (400), «riprova
  tra un'ora» (429) o «riprova tra qualche minuto» (503, anche senza `SITE_IP_PEPPER`). Informativa: voci «Richiesta d'invito
  dal sito» e «Lista d'attesa nell'app»; termini della beta: l'invito vale per l'indirizzo; `TERMS_VERSION` = `2026-12-05`.
  Modelli email (`supabase/email/`): «Il tuo accesso a Trama» e «Il tuo invito a Trama», con il modo di cancellare la
  richiesta; si applicano con `pnpm auth:email` quando il sito è pubblicato.

Ordine: **1 → 1bis → 3 → 2** (il 2 è arrivato prima, vedi sopra; il resto resta in quest'ordine). Il sito con il modulo viene prima dell'app perché i social partono subito e il link in bio deve
portare al modulo. **Attenzione (R5quater):** con il blocco 1 in produzione l'app di oggi fallisce per chi non è ammesso
(`ensure_personal_org` rifiutata). Quindi le migrazioni 1 e 1bis si applicano con `access_mode = 'open'`, e si passa a `invite`
solo quando il blocco 2 è su `main` e pubblicato. Nel frattempo le richieste dal sito si raccolgono già.
Com'è andata: il blocco 1 è stato applicato il 04/12 in modalità `invite` (prima che questa sezione arrivasse su `main`), con il
solo account di Stefano, ammesso; il blocco 2 è stato unito subito dopo, quindi la finestra in cui l'app falliva per un account
nuovo è durata il tempo della sua CI. Le migrazioni dell'1bis si applicano senza toccare `access_mode`.

## 11. Prova dal telefono, dopo la pubblicazione (rifinitura, 05/12)

Decisione di Stefano del 05/12: prima di funzioni nuove si prova tutto il giro dal telefono e si corregge. Ordine di
pubblicazione: `SITE_IP_PEPPER` nel progetto Vercel del sito (fatto il 05/12), migrazione dell'1bis, #248 → #249 → #250,
`pnpm auth:email`, poi «Chi può entrare» → «Su invito». Con una casella email di prova (non quella dell'admin):

1. **Sito dal browser di Instagram** (link in bio con `?da=ig-bio`): si vede «Beta su invito», «Chiedi l'invito» apre `/invito`.
2. **Richiesta**: senza la casella dell'informativa non parte; con la casella → «Sei in lista» con l'indirizzo. In dashboard la
   riga «dal sito» con provenienza `ig-bio`.
3. **Ingresso senza invito**: dall'app con la stessa email → «Sei in lista dal …» (nessuno spazio creato, nessun errore).
4. **Invito**: in dashboard «Invita» sulla riga → arriva «Il tuo accesso a Trama» (o «Il tuo invito a Trama» se l'account non
   esiste), da `team@tramafootball.com`; controllare che non finisca nello spam.
5. **Link dell'email** aperto in Safari (non in Instagram) → termini della beta (versione 2026-12-05) → suite con Train, Squad e
   Board; in dashboard l'invito risulta «entrato il …».
6. **Codice di 6 cifre** dentro il browser di Instagram, con una seconda casella: stesso risultato.
7. **Limite**: quattro richieste di fila dallo stesso telefono → la quarta dice «riprova tra un'ora».
8. **Pagina d'accesso dell'app**: si legge «Trama è in beta su invito… Chiedi l'invito», e il link porta a `/invito`.

Ogni cosa che non va diventa una correzione su un ramo suo; i testi si cambiano in `apps/site/src/it.ts`, `apps/web/src/it.ts` e
`supabase/email/`.
