# Lettore di scritte

Modelli **PP-OCRv5 mobile** di [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR), licenza Apache 2.0 (vedi `LICENSE`), presi dal pacchetto npm `pdfmarkdown-ppocrv5-models`.

- `det.ort`: trova le scritte nella foto (originale).
- `rec-latin.onnx`: legge una scritta. **Modificato**: l'ultimo strato (`linear_8.w_0` e `linear_8.b_0`) tiene solo le 203 classi delle lettere latine, così pesa 7,7 MB invece di 16,5. Le lettere, nell'ordine delle classi, sono in `src/lib/shelf/chars.json` (la prima è il «vuoto»).

Se cambi questi file o la versione di `onnxruntime-web`, cambia anche la cartella (`v2`) in `scripts/copy-ocr.mjs` e `src/lib/shelf/reader.ts`: i telefoni tengono in memoria i file vecchi.
