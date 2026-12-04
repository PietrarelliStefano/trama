# Trama: beta a invito

> Stato: **approvato** il 4 dicembre 2026 (decisione di Stefano: «beta chiusa a invito, login tramite Google o email; social
> che si popolano con materiale creato dall'app; decisione nel primo trimestre 2027»). Sostituisce la beta aperta a tutti di
> `PIANO_BETA_PUBBLICA.md`: termini, accesso con link via email, provenienza `?da=`, diritti `beta` e sito senza prezzi restano;
> cambia **chi entra**. Corsia 8 di `ROADMAP.md` §0.
> Blocco 1 (database) fatto il 04/12: migrazione `20261204150000_beta_invite.sql`, test `zz_beta_invite.sql`; scelte in R5bis–R5quater e §4–5.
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

- `apps/web/src/beta/access.ts`: legge `my_access()` subito dopo la sessione; `AccessGate` prima di `TermsGate`.
- Schermata `WaitlistPage` (componenti di `@trama/ui`, stringhe in `it.ts`): titolo «Trama è in beta su invito», due righe di
  spiegazione, il modulo di R6, «Chiedimi l'invito», poi stato «Sei in lista dal …» con «Esci». Link «Hai ricevuto un invito con
  un'altra email? Esci ed entra con quella».
- Dashboard: sezioni «Inviti» e «Lista d'attesa» nella pagina admin esistente, interruttore `access_mode` nel pannello della beta.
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
  link dello staff vale come ammissione (`reason = 'invite'`, coorte del tester che invita). Da verificare nel codice degli inviti
  dello staff prima di scrivere la migrazione.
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
2. **App**: `AccessGate`, `WaitlistPage`, dashboard (inviti, lista d'attesa, interruttore), e2e.
3. **Sito e testi**: `SITE_ACCESS`, inviti all'azione, badge, FAQ, informativa e termini, `TERMS_VERSION`.

Fino al blocco 1 in produzione, se servisse fermare subito gli spontanei: `admin_beta_set(false, …)` chiude l'ingresso nella beta
(i nuovi account ricevono solo i diritti gratuiti), non l'accesso all'app.
