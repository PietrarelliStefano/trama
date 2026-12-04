# trama-social

Reel e contenuti dei social di Trama (`@tramafootball.app`). Il piano editoriale è nel progetto «Sviluppo» (`mind/PIANO_SOCIAL.md`).

**Fuori dal workspace e dalla CI:** la cartella non è in `pnpm-workspace.yaml`, è esclusa da ESLint e Prettier, e i commit che toccano solo questa cartella non fanno partire la CI (`paths-ignore` in `.github/workflows/ci.yml`). I test sui colori e sui nomi leggono solo `apps/` e `packages/`. Le modifiche qui vanno direttamente su `main`, senza PR.

Le lavagne si disegnano con il motore vero di Trama Board (`packages/board-core` + `packages/board-export`), su @napi-rs/canvas, e si codificano con ffmpeg (MP4 9:16, 30 fps, H.264).

## Avvio in una sessione nuova

```
pnpm install            # alla radice del repo: serve per board-core e per i caratteri
cd trama-social
npm install             # @napi-rs/canvas e tsx, solo qui
npm run sfx             # rigenera audio/ (già nel repo)
npm run casella-01-03   # out/casella-01-03.mp4 e out/copertina-recupero.png
```

Serve ffmpeg nel PATH; per gli effetti Python 3 con numpy e scipy.

## Cartelle

| Percorso | Cosa contiene |
|---|---|
| `lib.ts` | strumenti comuni: caratteri, colori dell'identità 3.0, testo, marchio, etichette, lavagne, render |
| `casella-NN*.ts` | uno script per reel |
| `voci/` | voci approvate, `casella-NN.mp3` |
| `audio/` | effetti (`sfx.py`): calcio, whoosh, tocco, tick, fischio («così no»), due note («così sì»), nota per le schede |
| `mix.py` | voce, effetti e musica facoltativa, uscita a −14 LUFS |
| `out/` | uscite, ignorata da git |

## Voci

Artlist, voce «Focus», modello Eleven v3, italiano, cartella «Trama social». Si usa la versione normale, non la Pro Studio: pulizia, equalizzazione e compressione le fa `mix.py`. La sessione cloud non può scaricare da Artlist (domini `cms-*.artlist.io` bloccati): Claude genera le voci a lotti, Stefano scarica la cartella e la allega, Claude le salva qui come `voci/casella-NN.mp3`. Le fasi della lavagna si allineano alle pause del parlato:

```
ffmpeg -i voci/casella-NN.mp3 -af silencedetect=n=-40dB:d=0.25 -f null -
```

## Mix

Voce livellata a −16 LUFS sopra a tutto; effetti in sidechain sotto la voce; musica facoltativa (`python3 mix.py eventi.json video.mp4 uscita.mp4 musica.mp3`) con ducking forte; uscita −14 LUFS, picco −1,5 dBTP.

## Regole dei contenuti

Nessuna immagine di partite in TV (le azioni si ridisegnano), nessun volto di minorenni, nessuna squadra allenata da Stefano nominata; di Stefano solo patentino UEFA B e qualifica di match analyst FIGC.
