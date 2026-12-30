#!/bin/bash
# Dobbeltklik på filen. Den viser de nye priser i 11 afrikanske lande og ændrer
# først noget, når du skriver JA.
cd "$(dirname "$0")" || exit 1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
NODE="$(command -v node || zsh -ic 'command -v node' 2>/dev/null | tail -1)"
if [ ! -x "$NODE" ]; then
  echo "Kunne ikke finde Node på denne Mac. Send denne besked til Claude."
else
  echo "Sæt det samme Issuer ID ind som før."
  "$NODE" scripts/app-store-change-prices.mjs
fi
echo
read -r -p "Tryk Enter for at afslutte. " _
