#!/bin/bash
# Dobbeltklik på filen. Den lægger API-nøglen et sikkert sted på denne Mac og
# henter jeres priser fra App Store Connect. Den kan kun læse, ikke ændre noget.
cd "$(dirname "$0")" || exit 1
KEYS="$HOME/.appstoreconnect/wingr"
PAGE="https://appstoreconnect.apple.com/access/integrations/api"

finish() {
  echo
  read -r -p "Tryk Enter for at afslutte. " _
  exit "$1"
}
count() { ls "$1"/AuthKey_*.p8 2>/dev/null | wc -l | tr -d ' '; }

export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
NODE="$(command -v node || zsh -ic 'command -v node' 2>/dev/null | tail -1)"
if [ ! -x "$NODE" ]; then
  echo "Kunne ikke finde Node på denne Mac. Send denne besked til Claude."
  finish 1
fi

mkdir -p "$KEYS" && chmod 700 "$KEYS"
# En ny nøgle i Overførsler afløser den gamle, som gemmes i mappen "gamle".
if [ "$(count "$HOME/Downloads")" = 1 ] && [ "$(count "$KEYS")" != 0 ]; then
  mkdir -p "$KEYS/gamle" && mv "$KEYS"/AuthKey_*.p8 "$KEYS/gamle"/ &&
    echo "Den gamle nøgle er lagt til side."
fi
if [ "$(count "$KEYS")" = 0 ]; then
  if [ "$(count "$HOME/Downloads")" = 0 ]; then
    echo "Jeg åbner Apples side. Lav en nøgle dér (rollen App Manager), og download den."
    open "$PAGE"
    read -r -p "Tryk Enter her, når filen er hentet. " _
  fi
  case "$(count "$HOME/Downloads")" in
    1) mv "$HOME/Downloads"/AuthKey_*.p8 "$KEYS"/ && chmod 600 "$KEYS"/AuthKey_*.p8
       echo "Nøglen er lagt på plads." ;;
    0) echo "Der ligger ingen AuthKey-fil i Overførsler. Hent den, og prøv igen."; finish 1 ;;
    *) echo "Der ligger flere AuthKey-filer i Overførsler. Lad kun den nye ligge, og prøv igen."; finish 1 ;;
  esac
fi

echo
for file in "$KEYS"/AuthKey_*.p8; do
  id="$(basename "$file" .p8)"
  echo "Bruger nøglen med Key ID ${id#AuthKey_}. Den skal stå som aktiv på Apples liste."
done
echo "Kopiér Issuer ID fra Apples side (over listen med nøgler), og sæt det ind her."
if "$NODE" scripts/app-store-prices.mjs; then
  echo
  echo "Færdig. Skriv \"klar\" til Claude."
  finish 0
fi
echo
echo "Det lykkedes ikke. Send linjen med \"Stopped\" til Claude."
finish 1
