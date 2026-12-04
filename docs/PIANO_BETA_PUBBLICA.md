# Trama: beta pubblica gratuita (versione semplice)

> **Dal 04/12/2026 la beta è a invito** (`BETA_INVITO.md`): chi entra lo decide l'invito, il resto di questo documento resta valido.
>
> Stato: **approvato** il 3 dicembre 2026 (testo di Stefano, blocchi 1–5 qui sotto); **blocchi 1–5 fatti il 03/12/2026**. Corsia 7 di `ROADMAP.md` §0.
> Riferimenti: `BETA_ADMIN.md` (tester, eventi, dashboard, email del lunedì), `PIANO_SITO.md` (sito `tramafootball.com`),
> `STATO.md` 03/12 (sito online, accesso dal browser di Instagram, PR #215), `TRAINMIND_SCORPORO.md` §12 (diritti).

---

## 1. In una frase

**La beta è lo stato dell'app, non un programma a parte:** chi entra da `tramafootball.app` usa gratis tutta la suite. Niente
pagina `/beta`, niente modulo di candidatura, niente inviti da gestire. Il sito porta all'app con un solo invito, «Entra gratis»;
l'app chiede di accettare i termini della beta al primo accesso, registra da dove è arrivato il tester (se non si oppone alla
misura) e dà alla sua organizzazione Train, Squad base e Board.

## 2. Cosa non si fa

- Nessuna pagina `/beta`, nessun modulo, nessuna lista d'attesa, nessun codice d'invito obbligatorio.
- Nessun prezzo, «Acquista», «Scegli Pro» o confronto dei piani in nessuna rotta del sito (la vendita è ferma, corsia 4).
- Nessun servizio di misura esterno: la provenienza è una colonna del tester nel nostro database (`BETA_ADMIN.md` B1).
- Nessun dato dei giocatori nella provenienza o nei termini: solo l'account del tester.

## 3. Blocchi

Un ramo e una PR per blocco, merge con la CI verde. Ordine: 1 → 5 (ogni blocco parte da `main` aggiornato).

### Blocco 1 — Privacy e termini

**Sito.** Due pagine fisse, indicizzate, in italiano, **bozze da far rileggere a Stefano** (e poi al consulente,
`ROADMAP.md` §0):
- `/privacy`: informativa del sito **e dell'app durante la beta** (titolare, dati dell'account, dati della squadra, misura d'uso
  con opposizione, provenienza, segnalazioni ed errori, AI senza nomi, fornitori in UE, conservazione, diritti). Base:
  `INFORMATIVA_BOZZA.md` per la parte che riguarda l'allenatore.
- `/termini-beta`: termini d'uso della beta (servizio gratuito e in prova, nessuna garanzia di continuità, dati esportabili,
  responsabilità dell'allenatore sui dati dei giocatori che inserisce, regole d'uso, fine della beta con preavviso, versione e data).
- Link a entrambe nel piè di pagina di tutte le pagine; `/termini` (termini del sito) resta.

**App.** Al primo accesso, dopo il login e prima di qualsiasi pagina della suite: finestra a tutta pagina «Prima di entrare»
con i link alle due pagine del sito, la casella «Ho letto e accetto i termini della beta e l'informativa privacy» e «Accetto ed
entro» (più «Esci»). Senza accettazione l'app non si apre.
- Database: `private.terms_acceptances (user_id, version, accepted_at)`, una riga per versione accettata; RPC
  `my_terms()` (ultima versione accettata e data) e `accept_terms(version)`. La versione corrente è una costante dell'app
  (`TERMS_VERSION`, la data della bozza: `2026-12-03`); quando i termini cambiano si alza la costante e tutti li riaccettano.
- Chi entra solo come giocatore o genitore (`#/io`, invito del giocatore) non passa da qui: ha i consensi suoi
  (`PIANO_GIOCATORI.md`).
- Senza account (sviluppo, e2e in memoria) la finestra non compare.

### Blocco 2 — Accesso con link via email

- Sulla pagina d'accesso, accanto a «Continua con Google»: campo email e «Mandami il link» (`signInWithOtp`, crea l'account
  se non esiste). Dopo l'invio: «Ti abbiamo scritto a …», con il campo per il **codice a 6 cifre** della stessa email
  (`verifyOtp` con `type: 'email'`) e «Rimanda» dopo 60 s.
- **Perché anche il codice:** dentro Instagram il link dell'email si apre in Safari o Chrome, non nel browser interno. Con il link
  che porta un `token_hash` (modello dell'email, §6) l'accesso riesce anche nell'altro browser; con il codice si resta nel browser
  interno senza cambiare app.
- Il link dell'email porta a `https://tramafootball.app/?token_hash=…&type=email`: l'app lo verifica (`verifyOtp`) prima di leggere
  la sessione e pulisce l'indirizzo. Il PKCE classico (`?code=`) fallirebbe se il link si apre in un altro browser.
- **Browser interno** (`inAppBrowser.ts`): il link via email è la prima scelta (in alto, pulsante principale); Google passa sotto,
  come pulsante secondario dentro «Altri modi per entrare», insieme ai consigli per aprire la pagina in Safari o Chrome e a «Copia il
  link». Fuori dal browser interno: Google in alto, il link via email sotto.
- Errori in italiano (`it.ts`): email non valida, troppe richieste (limite di Supabase), codice sbagliato o scaduto.

### Blocco 3 — Provenienza

- **Sito:** uno script piccolo (`src/client/origin.ts`, nessun React) legge `?da=` dall'indirizzo, lo tiene per la visita
  (`sessionStorage`) e lo aggiunge a ogni link verso l'app (`«Entra gratis»`, «Accedi», «Copia nelle mie lavagne»). Senza `?da=`
  il sito passa `da=sito`.
- **App:** legge `?da=` all'avvio, lo conserva in `localStorage` (`trama.da`) fino al primo accesso e pulisce l'indirizzo. Con il link
  via email il valore viaggia anche nei metadati dell'utente (`options.data.da` di `signInWithOtp`), così resta anche se il link
  dell'email si apre in un altro browser. Dopo l'accesso l'app chiama `beta_origin(da)` una volta e cancella il valore locale.
- **Database** (`beta_testers.origin`, `origin_detail`, `origin_at`), normalizzato da `private.beta_origin_of(text)`:
  - `ig-bio`, `ig-reel`, `tiktok`, `yt`, `sito`, `passaparola` → così come sono;
  - `invito-<id>` (id: lettere minuscole, cifre e `-`, fino a 32) → `origin = 'invito'`, `origin_detail = <id>`;
  - fuori elenco → `origin = 'altro'`, `origin_detail` = il testo ripulito (minuscole, solo `[a-z0-9_-]`) e troncato a 40 caratteri;
  - assente → `diretto`.
  - Si salva una volta sola (`origin_at` nullo); gli account che esistevano prima della migrazione hanno `origin_at` impostato e
    nessuna provenienza. **Mai per chi si oppone alla misura**: se `opted_out_at` è impostato non si salva, e opporsi dopo cancella
    la provenienza già salvata.
- **Dashboard:** colonna «Provenienza» e filtro nella lista dei tester, provenienza nella scheda; **email del lunedì:** tester entrati
  nella settimana per provenienza.

### Blocco 4 — Suite completa ai nuovi

- Ogni organizzazione **creata da qui in poi** riceve Train, Squad e Board con il livello `free` (i limiti di oggi di
  `@trama/plans`) e i **crediti AI della beta**, con diritti `source = 'beta'` e scadenza comune. Le organizzazioni che esistono già
  restano come sono (Stefano le cambia dalla scheda del tester con «Moduli», come oggi).
- Database: `private.beta_settings` (una riga: `open` sì/no, `until` scadenza, `ai_credits_monthly`), `private.beta_orgs`
  (organizzazioni della beta). Il trigger sulla creazione delle organizzazioni registra la nuova organizzazione in `beta_orgs` se la
  beta è aperta; `refresh_entitlements` aggiunge i diritti della beta alle sue regole: a parità di livello vince la beta, un
  abbonamento a un livello più alto vince sulla beta, alla scadenza tornano i diritti gratuiti del catalogo (Squad diventa scaduto,
  cioè in sola lettura). `ai_allowance` dà ai diritti `beta` di Train i crediti della beta (spesa contata nel tetto del piano
  gratuito, la chiave è quella di Stefano).
- `players`, `clips` e `club` restano spenti (`private.org_features` senza righe): un test lo controlla.
- Dashboard: in Panoramica «Beta pubblica» con aperta/chiusa, scadenza, crediti AI al mese e organizzazioni nella beta;
  `admin_beta_settings()` e `admin_beta_set(open, until, credits)` (cambiare la scadenza aggiorna subito tutti i diritti `beta`).
- Tutto nel database (trigger, `refresh_entitlements`, RLS esistenti): il client legge solo `my_entitlements`. Test SQL in
  `supabase/tests/zz_beta_rights.sql` (`00_beta_closed.sql` chiude la beta per i test delle altre aree).

### Blocco 5 — Sito senza prezzi

- «Entra gratis» come unico invito all'azione (home, pagine dei prodotti, chiusura), al posto di «Inizia gratis»; la riga
  **«Beta gratuita»** ben visibile nella home, sopra il titolo.
- `/piani` rimanda alla home con **308** (`vercel.json`/Build Output API); tolta dalle pagine fisse, dalla sitemap, dalla testata e
  dal piè di pagina; la sezione dei piani nella home diventa «Gratis durante la beta», senza confronto.
- Nessun prezzo, «0 €», «Acquista», «Pro» a pagamento o «piani a pagamento» nel testo: un test scorre tutte le pagine fisse.

### Prova di tutto il percorso (e2e)

`apps/web/e2e/beta.mjs` (Playwright, `pnpm --filter trama-web e2e:beta`, nel job `e2e` della CI): dal sito con `?da=ig-bio` → «Entra gratis» → pagina d'accesso → link via email
(Supabase simulato con `page.route`: `otp`, `verify`, RPC) → termini → app aperta; controlla che il tester abbia provenienza
`ig-bio` e la suite attiva (Train, Squad e Board nella colonna). Gira con lo user agent vero di Instagram su iOS e su Android, dove
il link via email deve essere la prima scelta.

## 4. Privacy

- Provenienza: un'etichetta tra poche fisse, legata all'account del tester, che dice da dove è arrivato, non cosa fa; rientra nella
  misura d'uso (`BETA_ADMIN.md` B7, legittimo interesse con opposizione) e la segue: chi si oppone non la registra.
- Termini: si salvano versione e data dell'accettazione, nient'altro.
- Link via email: l'email dell'account c'era già con Google; Supabase la usa per spedire il link (SMTP con Resend, mittente
  `team@tramafootball.com`, §6).

## 5. Fuori da qui

- Revisione legale dei testi (Stefano, poi il consulente) prima di spingere la beta sui social.
- Riapertura della vendita: corsia 4 (`PIANO_VENDITA.md`), con i prezzi di nuovo sul sito.

## 6. Restano a Stefano

Elenco aggiornato a fine lavoro in `STATO.md` (Supabase: provider Email, modelli dell'email in italiano con `token_hash` e
codice, SMTP con Resend, URL di ritorno; Vercel: nessuna variabile nuova obbligatoria).
