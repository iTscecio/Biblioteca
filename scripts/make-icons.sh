#!/usr/bin/env bash
# Rigenera le icone dell'app da scripts/icon.svg (serve rsvg-convert).
set -euo pipefail
cd "$(dirname "$0")/.."
out=public/icons
mkdir -p "$out"
rsvg-convert -w 180 -h 180 scripts/icon.svg -o "$out/apple-touch-icon.png"
rsvg-convert -w 192 -h 192 scripts/icon.svg -o "$out/icon-192.png"
rsvg-convert -w 512 -h 512 scripts/icon.svg -o "$out/icon-512.png"
# Versione "maskable": il disegno rimpicciolito al centro, per le icone ritagliate a cerchio.
sed 's|<g transform="translate(96 108)">|<g transform="translate(256 256) scale(0.78) translate(-160 -149)">|' scripts/icon.svg > /tmp/icon-maskable.svg
rsvg-convert -w 512 -h 512 /tmp/icon-maskable.svg -o "$out/icon-maskable-512.png"
cp scripts/icon.svg "$out/favicon.svg"
echo "Icone create in $out"
