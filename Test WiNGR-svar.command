#!/bin/bash
# Dobbeltklik på filen. Den sammenligner de nuværende svar med de kortere og
# åbner en side, hvor du vælger. Den ændrer intet i appen eller på serveren.
cd "$(dirname "$0")" || exit 1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
LOG=scripts/reply-eval/out/log.txt
mkdir -p scripts/reply-eval/out
NODE="$(command -v node || zsh -ic 'command -v node' 2>/dev/null | tail -1)"
if [ ! -x "$NODE" ]; then
  echo "Kunne ikke finde Node på denne Mac. Send denne besked til Claude."
elif set -o pipefail; "$NODE" node_modules/tsx/dist/cli.mjs scripts/reply-eval/run.ts 2>&1 | tee "$LOG"; then
  open scripts/reply-eval/out/vaelg.html
else
  echo "Det lykkedes ikke. Skriv \"prøvet\" til Claude, som selv kan læse fejlen."
fi
echo
read -r -p "Tryk Enter for at afslutte. " _
