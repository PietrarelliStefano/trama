# Mind: marchio e design system v1

> Stato: **approvato** il 19 novembre 2026. Fonte unica per tutte le app della suite: sostituisce come riferimento
> `brand/BRAND.md` del repo TrainMind (che resta per le icone di TrainMind classic).
> I valori diventano codice nel pacchetto `@mind/tokens` (vedi `docs/STATO.md`).

---

## 1. Cos'è Mind

**Mind è la suite per chi allena e analizza il calcio**, e solo quella. Ogni app è un oggetto del lavoro dello staff
e tutte girano intorno alla **partita**:

| App | Oggetto | Payoff | Colore dell'app |
|---|---|---|---|
| MatchMind | la partita, il video | «La partita, letta.» | ambra `#E6AD46` |
| TrainMind | la settimana | «La settimana, pensata.» | verde campo `#4DB582` |
| BoardMind | la lavagna | da definire | gesso `#E5E8EC` |
| ClubMind | la squadra, il club | da definire | lilla `#C98BD9` |
| ScoutMind (proposta) | l'osservazione | — | blu `#5B97FF` |

Gli altri progetti di Stefano (BuroMind, HDRCasa, Campaign Studio) **non** fanno parte del marchio Mind: possono usare la
stessa base tecnica (token, componenti, caratteri) con identità propria. BuroMind andrebbe rinominato senza «Mind» per non
creare confusione.

## 2. Principio dei colori

**L'ambra è Mind.** È il colore della partita, l'unico che passa da un'app all'altra, ed è il colore dell'azione principale
in tutte le app. Il colore dell'app compare solo nell'icona, nel logo e in piccoli segni di riconoscimento.

Perché l'ambra (decisione del 19/11/2026):
- sul campo i colori sono già presi (prato verde, squadra A blu, squadra B rossa): un'azione blu si confonde con la squadra A,
  una verde col prato; l'ambra si stacca da entrambi e dai pannelli scuri;
- è già di Mind (cursore e selezione di MatchMind, la partita nell'icona di TrainMind, l'editor di BoardMind);
- distingue dal blu generico del software e dal rosso dei concorrenti; su scuro richiama trofeo e riflettori;
- sui social campo verde + cartelli ambra è riconoscibile a colpo d'occhio.

## 3. Colori per ruolo

| Ruolo | Tema scuro | Tema chiaro | Note |
|---|---|---|---|
| Marca e azione principale (pieno) | `#E6AD46`, testo sopra `#1D1503` | `#E6AD46`, testo sopra `#1D1503` | **mai** testo bianco sull'ambra |
| Ambra come testo o link | `#E6AD46` | `#8A5E0E` | sul chiaro l'ambra pieno non regge il contrasto del testo |
| Ambra al passaggio del mouse | `#F0BE60` | `#D49A30` | |
| Selezione sul campo, conferme | `#4DB582` | `#1D6A46` | anelli di selezione, «salvato» |
| Anello di focus (tastiera) | `#5B97FF` | `#2A62C9` | solo accessibilità, mai per azioni |
| Elimina, errori | `#F2615C` (pieno `#C93C37`, testo bianco) | `#C93C37` | |
| Avvisi | `#F08A3C` **con icona** | `#A14E0E` **con icona** | arancio, per non confondersi con l'ambra |
| Fondo | Notte `#0F1215` | Gesso `#ECEFE9` | |
| Pannelli | Lavagna `#161A1F` | `#FFFFFF` | pannelli flottanti al 92% con sfocatura dove supportata |
| Pannello rialzato | `#232931` | `#F4F5F2` | |
| Linee e bordi | `#2A3139` (bordi dei campi `#646E7A`, ≥ 3:1) | `#D9DDD6` | |
| Testo | `#E5E8EC` | `#1B1F1C` | |
| Testo secondario | `#8B95A1` | `#5D665F` | |

### Colori del campo (non sono colori dell'interfaccia)

| Elemento | Valore |
|---|---|
| Prato (disegno della lavagna) | `#3D8A4B`, strisce/scacchi `#44934F` / `#46964F` |
| Prato (sfondo di MatchMind) | `#14281A` |
| Linee del campo | bianco gesso al 88–90% |
| Squadra A / B / jolly (predefiniti) | blu `#2F6FDB` / rosso `#E4572E` / giallo `#F2C230` |
| Pastiglia dell'etichetta sopra il giocatore | `#F2C230`, testo scuro |
| Cartellino giallo / rosso | `#F5C518` / `#E5484D`, solo negli eventi di gara |

Regole: **mai l'ambra come colore di una squadra**; numeri ed etichette sui dischi sempre con contrasto WCAG ≥ 4,5:1
(nero sulle maglie chiare).

## 4. Caratteri

| Uso | Carattere | Pesi |
|---|---|---|
| Titoli, nomi delle app, cartelli video, intestazioni dei pannelli | **Barlow Condensed** | 700, 800 (maiuscolo per nomi e intestazioni) |
| Tutto il resto dell'interfaccia, documenti, PDF | **Inter** | 400, 500, 600, 700 |
| Numeri tabellari, dati, codice | Inter con `font-variant-numeric: tabular-nums` (JetBrains Mono solo per codice) | |

Sempre inclusi nei pacchetti (`@fontsource`), **mai da CDN**. Negli export (video, PNG, PDF) si aspetta che i font siano
caricati prima di disegnare.

## 5. Forme e spazi

- Raggi: 6 px campi e pulsanti piccoli · 10 px pulsanti · 14 px pannelli · pillola (999 px) per titolo, velocità, didascalie.
- Spaziatura su base 4 px (4, 8, 12, 16, 24, 32).
- Ombre: pannelli flottanti `0 10px 30px rgba(0,0,0,.35)`; modali `0 24px 60px rgba(0,0,0,.5)`.
- Bersagli di tocco ≥ 44 px su iPad.
- Tema scuro predefinito per editor e analisi; chiaro disponibile ovunque (in campo, al sole, su iPad serve).

## 6. Icone delle app

Invariate rispetto al `BRAND.md` di TrainMind:
- riquadro `#161A1F`, griglia 64, raggio 14, linee 3,5;
- dentro una forma presa dal campo: MatchMind il campo intero, TrainMind il cerchio di centrocampo come settimana a 7 spicchi
  (lunedì in alto), BoardMind una freccia curva, ClubMind uno scudo, ScoutMind una lente;
- nome `[OGGETTO]MIND` in Barlow Condensed 800 maiuscolo, «MIND» nel colore dell'app;
- versione a un colore con `currentColor`.

## 7. Video e social

- Cartello iniziale: nome della lavagna in Barlow Condensed 800 maiuscolo su fondo Lavagna, filetto ambra, stemma del club
  (Pro) o marchio Mind.
- Sottotitolo della fase in pillola scura, Inter 600.
- Banner numerato (da MatchMind): blocco del colore della squadra con il logo, numero a due cifre.
- Marchio piccolo in basso a destra nel piano gratuito.
- Verticale 9:16 con il campo ruotato (squadra A verso l'alto).

## 8. Da fare per allinearsi

| Progetto | Cosa cambia |
|---|---|
| `mind` (BoardMind e futuri) | pacchetto `@mind/tokens` (variabili CSS, costanti TS, font, temi scuro/chiaro); editor e demo passano a Inter e ai token |
| MatchMind | azioni da blu `--primary` ad ambra con testo scuro (verificare il contrasto); `--warn` ad arancio `#F08A3C`; usare i token di `@mind/tokens` quando pubblicato |
| TrainMind classic | `tokens.css` aggiornato (Inter, ambra per l'azione principale); allineamento completo con lo scorporo |
| Sito ed ebook | stessi token; riferimento visivo nell'artifact «Mind» (Design System, https://claude.ai/artifact/2XNKoaVqnJEfNTXRkAUY2T); i valori del tema chiaro sono verificati sul contrasto AA |
