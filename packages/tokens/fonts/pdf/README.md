# Caratteri per i PDF

Inter (400, 700) e Barlow Condensed (700, 800) in TTF, per i PDF generati con jsPDF (che non legge woff/woff2).
Presi da `@expo-google-fonts/inter@0.4.2` e `@expo-google-fonts/barlow-condensed@0.4.1` (licenza SIL OFL 1.1, testo in
`OFL.txt`) e ridotti ai caratteri latini con `pyftsubset` (fonttools 4.55): U+0020-007E, U+00A0-00FF, virgolette,
trattini, puntini, primi, frecce, ×, €, •.
