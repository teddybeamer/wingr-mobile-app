#!/bin/bash
# Dobbeltklik på filen. Den tester svar før og efter den nye opfølgning, når
# brugeren selv skrev sidst. Den ændrer intet i appen eller på
# serveren. Koster cirka $1 hos OpenRouter.
cd "$(dirname "$0")" || exit 1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
NODE="$(command -v node || zsh -ic 'command -v node' 2>/dev/null | tail -1)"
if [ ! -x "$NODE" ]; then
  echo "Kunne ikke finde Node på denne Mac. Send denne besked til Claude."
elif "$NODE" node_modules/tsx/dist/cli.mjs scripts/reply-eval/last-me.ts; then
  echo "Færdig. Skriv \"kørt\" til Claude, som selv læser resultatet."
else
  echo "Det lykkedes ikke. Send linjen med \"Stopped\" til Claude."
fi
echo
read -r -p "Tryk Enter for at afslutte. " _
