# Biblioteca

La libreria di casa in tasca: una web app per iPhone per catalogare i libri, anche fotografando un'intera mensola, ritrovarli in un attimo e sapere sempre dove sono.

## Provarla

Apri **https://itscecio.github.io/Biblioteca/** con **Safari** su iPhone → **Condividi** → **Aggiungi alla schermata Home**.

## Sviluppo

```bash
npm install
npm run dev        # sito locale su http://localhost:5173/Biblioteca/
npm test           # prove automatiche
npm run build      # versione da pubblicare, in dist/
```

Ogni push su `main` pubblica il sito su GitHub Pages (`.github/workflows/deploy.yml`).
La prima volta: **Settings › Pages › Source: GitHub Actions**.

Le icone si rigenerano da `scripts/icon.svg` con `scripts/make-icons.sh`.

## Tecnologia

React 19 + TypeScript + Vite · PWA (`vite-plugin-pwa`) · dati salvati sul dispositivo con IndexedDB (Dexie, dalla 0.2.0) · navigazione con `HashRouter` (adatta a GitHub Pages).

## Roadmap

| Versione | Milestone | Contenuto |
|---|---|---|
| 0.1.0 | Fondamenta | Stile, navigazione a 5 sezioni, app installabile |
| 0.2.0 | Libri e struttura | Inserimento manuale, scheda, modifica, eliminazione; stanze, mobili, vani, mensole |
| 0.3.0 | Libreria e Home | Scaffali con i mobili veri, griglia, elenco, ordinamento |
| 0.4.0 | Ricerca e filtri | Ricerca istantanea e filtri combinabili |
| 0.5.0 | Foto della mensola | Lettura dei dorsi sul telefono (Tesseract) + catalogo Open Library, revisione prima del salvataggio |
| 0.5.1 | Foto più precisa | Nuovo lettore sul telefono (PP-OCRv5 con onnxruntime-web), scritte in ogni verso, libri coricati |
| 0.6.0 | Codice a barre e backup | Codici uno dopo l'altro (zxing-wasm), catalogo SBN tramite `supabase/functions/libri`, backup e ripristino |
| 0.6.1 | Codici più completi | Genere e pagine da SBN, genere ed età per tutta la lista, libri dei club senza ISBN |
| 0.7.0 | Codice a barre ovunque e profilo | Codice nella revisione e nella scheda, promemoria backup, CSV, statistiche, doppioni |
| 1.0.0 | Prima versione completa | Rifinitura iPhone, accessibilità, prestazioni |

## Regole

- Titolo e autore sono gli unici campi obbligatori.
- Il riconoscimento foto non inventa mai dati: ciò che è incerto viene segnalato e completato dall'utente.
- Nessuna chiave API nel codice dell'app. La foto si legge sul telefono; su internet si cercano solo le parole lette (biblioteche italiane SBN e Open Library).

## Prova vera della lettura dei dorsi

`SHELF=foto.rgba npx vitest run --config vitest.e2e.config.ts --disable-console-intercept` (file .rgba: larghezza e altezza in 4+4 byte, poi i pixel RGBA).
- Ogni pulsante fa davvero qualcosa; ciò che non è pronto è indicato come «in arrivo».
- Eliminare chiede sempre conferma; togliere un vano non cancella i libri.
