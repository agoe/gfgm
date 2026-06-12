#!/usr/bin/env bash
#
# Download the 9 GHS hazard pictogram SVGs from Wikimedia Commons into
# public/ghs/, renamed GHS01.svg through GHS09.svg.
#
# Run once after cloning, then commit the SVGs to your repo so CI builds
# don't need network access to Wikimedia. ~6 KB per file, ~50 KB total.
#
# Files are public domain (PD-ineligible — too geometrically simple to
# attract copyright).

set -euo pipefail

cd "$(dirname "$0")/.."
mkdir -p public/ghs

BASE="https://commons.wikimedia.org/wiki/Special:FilePath"

download() {
  local code="$1" name="$2"
  local out="public/ghs/${code}.svg"
  echo "  ${code} ← ${name}"
  # -L follow redirects (Special:FilePath redirects to upload.wikimedia.org).
  # -f fail loudly on HTTP errors. -sS silent but show errors on failure.
  curl -fLsS -o "$out" "${BASE}/${name}"
}

echo "Fetching GHS pictograms from Wikimedia Commons..."
download GHS01 GHS-pictogram-explos.svg     # exploding bomb
download GHS02 GHS-pictogram-flamme.svg     # flame
download GHS03 GHS-pictogram-rondflam.svg   # flame over circle (oxidizing)
download GHS04 GHS-pictogram-bottle.svg     # gas cylinder
download GHS05 GHS-pictogram-acid.svg       # corrosion
#download GHS06 GHS-pictogram-skull.svg      # skull and crossbones
#download GHS07 GHS-pictogram-exclam.svg     # exclamation mark
download GHS08 GHS-pictogram-silhouette.svg # health hazard
download GHS09 GHS-pictogram-pollu.svg      # environment

echo "✓ Downloaded 9 pictograms to public/ghs/"
ls -la public/ghs/*.svg | awk '{print "  " $NF, "(" $5 " bytes)"}'
