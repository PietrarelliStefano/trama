# Caratteri per i PDF

Inter (400, 700), Barlow Condensed (700, 800) e Archivo (700, titoli dei PDF dall'identità 3.0, I4) in TTF, per i PDF generati con jsPDF (che non legge woff/woff2).
Presi da `@expo-google-fonts/inter@0.4.2` e `@expo-google-fonts/barlow-condensed@0.4.1` e `@expo-google-fonts/archivo@0.4.2` (larghezza normale: i PDF non usano l'asse della larghezza) (licenza SIL OFL 1.1, testo in
`OFL.txt`) e ridotti ai caratteri latini con `pyftsubset` (fonttools 4.55): U+0020-007E, U+00A0-00FF, virgolette,
trattini, puntini, primi, frecce, ×, €, •.

Archivo 680 (`Archivo_680SemiBold.ttf`, 03/12/2026): istanza statica (`wght` 680, `wdth` 100) di
`@fontsource-variable/archivo@5.3.0` (`archivo-latin-wdth-normal.woff2`), fatta con `fontTools.varLib.instancer` 4.x, famiglia
rinominata «Archivo» e ridotta agli stessi caratteri. Serve per i titoli delle immagini Open Graph del sito (resvg, che non
legge woff2); stessa licenza (copyright The Archivo Project Authors, https://github.com/Omnibus-Type/Archivo).
