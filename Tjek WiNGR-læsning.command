#!/bin/bash
# Dobbeltklik på filen. Den kører testbillederne gennem Get Replies, som appen
# gør (3 gange hver), lader en dommer tjekke svarene og åbner en rapport. Den
# ændrer intet i appen eller på serveren. Koster cirka $0,18 hos OpenRouter.
cd "$(dirname "$0")" || exit 1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
NODE="$(command -v node || zsh -ic 'command -v node' 2>/dev/null | tail -1)"
if [ ! -x "$NODE" ]; then
  echo "Kunne ikke finde Node på denne Mac. Send denne besked til Claude."
elif "$NODE" node_modules/tsx/dist/cli.mjs scripts/reply-eval/quality.ts; then
  open scripts/reply-eval/out/kvalitet.html
else
  echo "Det lykkedes ikke. Send linjen med \"Stopped\" til Claude."
fi
echo
read -r -p "Tryk Enter for at afslutte. " _
