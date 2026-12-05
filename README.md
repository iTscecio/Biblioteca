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
| 0.5.0 | Foto della mensola | Riconoscimento con Google Gemini, revisione prima del salvataggio |
| 0.6.0 | Codice a barre e backup | Scansione ISBN, export CSV/JSON, import |
| 1.0.0 | Prima versione completa | Rifinitura iPhone, accessibilità, prestazioni |

## Regole

- Titolo e autore sono gli unici campi obbligatori.
- Il riconoscimento foto non inventa mai dati: ciò che è incerto viene segnalato e completato dall'utente.
- Nessuna chiave API nel codice dell'app: la chiave di Gemini vive solo come secret su una funzione server.
- Ogni pulsante fa davvero qualcosa; ciò che non è pronto è indicato come «in arrivo».
- Eliminare chiede sempre conferma; togliere un vano non cancella i libri.
