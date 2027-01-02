#!/usr/bin/env bash
# Op BOREAL Grid installer (ADR 0008, v0.5). One download from the boreal-grid
# GitHub release page, one command:
#
#   sudo bash install-opboreal.sh [--version X.Y.Z] [--dir /opt/opboreal]
#
# It checks this machine, downloads the stamped release manifest, checks the
# stamp with the Op BOREAL public key written below, downloads the release
# files and checks every one, downloads the container images by digest, makes
# this node's own passwords, and starts Op BOREAL. Then the setup page in the
# browser takes over. Messages in English, or French when LANG starts with fr.
#
# Installs to /opt/opboreal (releases/<version>, current -> that release,
# config/ for this node's passwords). Data stays in /opt/boreal-bench unless
# bench/.env says otherwise. Nothing is downloaded before the stamp checks out.
set -euo pipefail

# ---- The Op BOREAL release public key (the same two lines as bench/opboreal-release.pub)
OPBOREAL_PUBKEY='RWQMKtqnoOfyI2OLm6AB0AMx4lCjZmgKe+jTOb/di3vnZNkpnw9XftnU'

GRID_REPO_RAW='https://raw.githubusercontent.com/opboreal/boreal-grid'
LATEST_URL='https://content.opboreal.ca/catalog/releases/latest.json'
# Tests only: serve release files from elsewhere. The stamp is still checked.
if [ -n "${BOREAL_INSTALL_TEST_BASE:-}" ]; then GRID_REPO_RAW=$BOREAL_INSTALL_TEST_BASE/raw; LATEST_URL=$BOREAL_INSTALL_TEST_BASE/latest.json; fi

case "${LANG:-}${LC_ALL:-}" in fr*|*:fr*) FR=1 ;; *) FR=0 ;; esac
say()  { if [ "$FR" = 1 ]; then printf '%s\n' "$2"; else printf '%s\n' "$1"; fi; }
stop() { { if [ "$FR" = 1 ]; then printf 'Arrêt : %s\n' "$2"; else printf 'Stop: %s\n' "$1"; fi; } >&2; exit 1; }

VERSION=""; DIR=/opt/opboreal
while [ $# -gt 0 ]; do
  case "$1" in
    --version) VERSION=${2:-}; shift 2 ;;
    --dir) DIR=${2:-}; shift 2 ;;
    -h|--help) sed -n '2,16p' "$0"; exit 0 ;;
    *) stop "unknown option $1" "option inconnue $1" ;;
  esac
done

# ---- The stamp and file checks (kept identical to bench/verify-release.sh) ----
# BEGIN verify-release
_vr_fail() { echo "Stop: $*" >&2; return 1; }

# boreal_pubkey_line FILE -> the base64 line of a minisign public key file
boreal_pubkey_line() {
  sed -n '/^untrusted comment:/d; s/\r$//; /./{p;q;}' "$1"
}

# boreal_verify_stamp FILE SIGFILE PUBKEY_LINE -> prints the trusted comment
# Runs in a subshell so its temporary folder is always removed.
boreal_verify_stamp() (
  file=$1 sigfile=$2 pub=$3 rc=0
  case "$pub" in ''|*REPLACE_WITH_OP_BOREAL_PUBLIC_KEY*) _vr_fail "no Op BOREAL release key in this copy yet."; return 1 ;; esac
  [ -f "$file" ] || { _vr_fail "$file not found."; return 1; }
  [ -f "$sigfile" ] || { _vr_fail "$sigfile not found (the release is not stamped)."; return 1; }
  sigline=$(grep -v '^untrusted comment:' "$sigfile" | tr -d '\r' | sed -n 1p)
  comment=$(tr -d '\r' < "$sigfile" | sed -n 's/^trusted comment: //p' | head -n 1)
  globline=$(grep -v '^untrusted comment:' "$sigfile" | tr -d '\r' | sed -n 3p)

  if [ "${BOREAL_VERIFY_NO_MINISIGN:-0}" != 1 ] && command -v minisign >/dev/null 2>&1; then
    minisign -Vm "$file" -x "$sigfile" -P "$pub" -q >/dev/null 2>&1 \
      || { _vr_fail "the stamp on $(basename "$file") does not check out."; return 1; }
    printf '%s\n' "$comment"
    return 0
  fi

  command -v openssl >/dev/null 2>&1 || { _vr_fail "needs OpenSSL 3 or minisign to check the stamp."; return 1; }
  case "$(openssl version 2>/dev/null)" in
    "OpenSSL 3"*|"OpenSSL 4"*) ;;
    *) _vr_fail "needs OpenSSL 3 (or minisign) to check the stamp; this machine has $(openssl version 2>/dev/null || echo none)."; return 1 ;;
  esac

  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  printf '%s' "$pub" | base64 -d > "$tmp/pub" 2>/dev/null || true
  printf '%s' "$sigline" | base64 -d > "$tmp/sig" 2>/dev/null || true
  printf '%s' "$globline" | base64 -d > "$tmp/glob" 2>/dev/null || true
  [ "$(wc -c < "$tmp/pub")" -eq 42 ] && [ "$(head -c 2 "$tmp/pub")" = Ed ] \
    || { _vr_fail "the release public key is not a minisign key."; return 1; }
  [ "$(wc -c < "$tmp/sig")" -eq 74 ] && [ "$(wc -c < "$tmp/glob")" -eq 64 ] \
    || { _vr_fail "$(basename "$sigfile") is not a minisign stamp."; return 1; }
  alg=$(head -c 2 "$tmp/sig")
  if ! cmp -s <(tail -c +3 "$tmp/pub" | head -c 8) <(tail -c +3 "$tmp/sig" | head -c 8); then
    _vr_fail "$(basename "$file") was stamped with a different key than the one this copy trusts."; return 1
  fi
  # Ed25519 public key as PEM: fixed DER prefix + the 32 key bytes.
  { printf '\060\052\060\005\006\003\053\145\160\003\041\000'; tail -c 32 "$tmp/pub"; } > "$tmp/pub.der"
  { echo '-----BEGIN PUBLIC KEY-----'; base64 < "$tmp/pub.der" | tr -d '\n'; echo; echo '-----END PUBLIC KEY-----'; } > "$tmp/pub.pem"
  tail -c 64 "$tmp/sig" > "$tmp/sig64"
  case "$alg" in
    ED) openssl dgst -blake2b512 -binary "$file" > "$tmp/msg" ;;
    Ed) cp "$file" "$tmp/msg" ;;
    *) _vr_fail "unknown stamp type in $(basename "$sigfile")."; return 1 ;;
  esac
  openssl pkeyutl -verify -pubin -inkey "$tmp/pub.pem" -rawin -in "$tmp/msg" -sigfile "$tmp/sig64" >/dev/null 2>&1 || rc=1
  if [ $rc -ne 0 ]; then _vr_fail "the stamp on $(basename "$file") does not check out."; return 1; fi
  { cat "$tmp/sig64"; printf '%s' "$comment"; } > "$tmp/global"
  openssl pkeyutl -verify -pubin -inkey "$tmp/pub.pem" -rawin -in "$tmp/global" -sigfile "$tmp/glob" >/dev/null 2>&1 \
    || { _vr_fail "the stamp comment on $(basename "$file") was changed."; return 1; }
  printf '%s\n' "$comment"
)

# boreal_manifest_sums MANIFEST -> "sha256  path" lines (after the stamp is checked)
boreal_manifest_sums() {
  grep -o '"path":"[^"]*","sha256":"[0-9a-f]\{64\}"' "$1" \
    | sed 's/^"path":"\([^"]*\)","sha256":"\([0-9a-f]*\)"$/\2  \1/'
}

# boreal_verify_tree DIR MANIFEST -> checks every listed file
boreal_verify_tree() {
  local dir=$1 manifest=$2 sums bad
  sums=$(boreal_manifest_sums "$manifest")
  [ -n "$sums" ] || { _vr_fail "the manifest lists no files."; return 1; }
  # Refuse unsafe paths even in a stamped manifest.
  if grep -qE '^.{66}(/|(.*/)?\.\.?(/|$))' <<< "$sums"; then
    _vr_fail "the manifest names a path outside the release folder."; return 1
  fi
  bad=$(cd "$dir" && printf '%s\n' "$sums" | sha256sum -c - 2>/dev/null | grep -v ': OK$' || true)
  if [ -n "$bad" ]; then
    echo "Stop: these files do not match the stamped manifest:" >&2
    printf '%s\n' "$bad" | sed 's/^/  /' | head -n 50 >&2
    return 1
  fi
}
# END verify-release

# ---- 1. This machine --------------------------------------------------------
[ "$(id -u)" = 0 ] || stop "run it with sudo: sudo bash $0" "lancez-le avec sudo : sudo bash $0"
case "$(uname -s)" in Linux) ;; *) stop "Op BOREAL installs on Linux only." "Op BOREAL s'installe seulement sous Linux." ;; esac
case "$(uname -m)" in
  x86_64|amd64) ARCH=amd64 ;;
  aarch64|arm64) ARCH=arm64 ;;
  *) stop "this processor ($(uname -m)) is not supported. Op BOREAL runs on 64-bit Intel/AMD or ARM (Raspberry Pi 5)." \
          "ce processeur ($(uname -m)) n'est pas pris en charge. Op BOREAL fonctionne sur Intel/AMD ou ARM 64 bits (Raspberry Pi 5)." ;;
esac
for tool in curl tar sha256sum base64; do
  command -v "$tool" >/dev/null 2>&1 || stop "the '$tool' command is missing. Install it with your package manager, then run this again." \
                                             "la commande « $tool » manque. Installez-la avec votre gestionnaire de paquets, puis relancez."
done
if ! command -v minisign >/dev/null 2>&1; then
  case "$(openssl version 2>/dev/null)" in
    "OpenSSL 3"*|"OpenSSL 4"*) ;;
    *) stop "checking the release needs OpenSSL 3 or minisign. On Debian or Ubuntu: sudo apt install minisign" \
            "la vérification demande OpenSSL 3 ou minisign. Sous Debian ou Ubuntu : sudo apt install minisign" ;;
  esac
fi
command -v docker >/dev/null 2>&1 || stop "Docker is not installed. Install Docker Engine with the Compose plugin: https://docs.docker.com/engine/install/ (Linux Mint and Pop!_OS: use the Ubuntu steps), then run this again." \
  "Docker n'est pas installé. Installez Docker Engine avec le module Compose : https://docs.docker.com/engine/install/ (Linux Mint et Pop!_OS : suivez les étapes d'Ubuntu), puis relancez."
docker compose version >/dev/null 2>&1 || stop "Docker's Compose plugin is missing. On Ubuntu or Mint: sudo apt install docker-compose-v2 (or docker-compose-plugin with Docker's own packages)." \
  "le module Compose de Docker manque. Sous Ubuntu ou Mint : sudo apt install docker-compose-v2 (ou docker-compose-plugin avec les paquets de Docker)."
docker info >/dev/null 2>&1 || stop "the Docker service is not running. Start it with: sudo systemctl start docker" \
  "le service Docker ne fonctionne pas. Démarrez-le avec : sudo systemctl start docker"
if grep -qx boreal_admin < <(docker ps --format '{{.Names}}'); then
  stop "Op BOREAL already runs on this machine. Update it from Settings > Check for Updates in the dashboard instead." \
       "Op BOREAL fonctionne déjà sur cet ordinateur. Faites plutôt la mise à jour dans Paramètres > Rechercher des mises à jour."
fi
mkdir -p "$DIR"
free_kb=$(df -Pk "$DIR" | awk 'NR == 2 { print $4 }')
min_gb=${BOREAL_INSTALL_MIN_GB:-20}
[ "${free_kb:-0}" -ge $((min_gb * 1024 * 1024)) ] || stop "Op BOREAL needs at least $min_gb GB free in $DIR (it has $((free_kb / 1024 / 1024)) GB). Content packs need more later." \
  "Op BOREAL demande au moins $min_gb Go libres dans $DIR ($((free_kb / 1024 / 1024)) Go disponibles). Les ensembles de contenu en demandent plus ensuite."

# ---- 2. The stamped manifest --------------------------------------------------
fetch() { curl -fsSL --retry 5 --retry-delay 3 --connect-timeout 20 "$@"; }
if [ -z "$VERSION" ]; then
  VERSION=$(fetch "$LATEST_URL" | grep -o '"version": *"[^"]*"' | head -n 1 | sed 's/.*"\([^"]*\)"$/\1/') || true
  [ -n "$VERSION" ] || stop "couldn't find the latest version online. Check the internet connection, or give one with --version." \
                            "impossible de trouver la dernière version en ligne. Vérifiez la connexion, ou indiquez-en une avec --version."
fi
case "$VERSION" in *[!0-9A-Za-z.-]*|'') stop "version '$VERSION' is not a version number." "« $VERSION » n'est pas un numéro de version." ;; esac

WORK="$DIR/downloads/$VERSION"
mkdir -p "$WORK"
say "Op BOREAL $VERSION ($ARCH): checking the release..." "Op BOREAL $VERSION ($ARCH) : vérification de la version..."
base="$GRID_REPO_RAW/v$VERSION/catalog/releases/$VERSION"
{ fetch -o "$WORK/manifest.json" "$base/manifest.json" && fetch -o "$WORK/manifest.json.minisig" "$base/manifest.json.minisig"; } \
  || stop "couldn't download the manifest for $VERSION. Check the version and the internet connection." \
          "impossible de télécharger le manifeste de $VERSION. Vérifiez la version et la connexion."
comment=$(boreal_verify_stamp "$WORK/manifest.json" "$WORK/manifest.json.minisig" "$OPBOREAL_PUBKEY") \
  || stop "the release manifest is not a genuine Op BOREAL release. Nothing was installed." \
          "le manifeste n'est pas une version authentique d'Op BOREAL. Rien n'a été installé."
case "$comment" in "opboreal-grid $VERSION "*) ;; *) stop "the stamp is for another version ($comment)." "le sceau vise une autre version ($comment)." ;; esac
grep -q "\"version\": \"$VERSION\"" "$WORK/manifest.json" || stop "the manifest names another version." "le manifeste nomme une autre version."

# ---- 3. The release files -----------------------------------------------------
archive_url=$(grep -o '"archive_url": *"[^"]*"' "$WORK/manifest.json" | head -n 1 | sed 's/.*"\(https:[^"]*\)"$/\1/')
case "$archive_url" in https://github.com/opboreal/boreal-grid/*) ;; *) [ -n "${BOREAL_INSTALL_TEST_BASE:-}" ] || stop "the manifest points somewhere unexpected." "le manifeste pointe vers un endroit inattendu." ;; esac
[ -n "${BOREAL_INSTALL_TEST_BASE:-}" ] && archive_url="$BOREAL_INSTALL_TEST_BASE/archive/v$VERSION.tar.gz"
say "Downloading the release files..." "Téléchargement des fichiers..."
# -C - resumes a download that was cut off.
curl -fL --retry 10 --retry-delay 5 --connect-timeout 20 -C - -o "$WORK/release.tar.gz" "$archive_url" \
  || stop "the download failed. Run the same command again: it picks up where it stopped." \
          "le téléchargement a échoué. Relancez la même commande : elle reprend où elle s'est arrêtée."
rm -rf "$WORK/unpacked"; mkdir -p "$WORK/unpacked"
tar -xzf "$WORK/release.tar.gz" -C "$WORK/unpacked" --strip-components=1 --no-same-owner \
  || { rm -f "$WORK/release.tar.gz"; stop "the downloaded archive is damaged; run the command again." "l'archive téléchargée est abîmée; relancez la commande."; }
boreal_verify_tree "$WORK/unpacked" "$WORK/manifest.json" \
  || stop "the release files don't match the stamped manifest. Nothing was installed." \
          "les fichiers ne correspondent pas au manifeste scellé. Rien n'a été installé."

# Only files the manifest lists are installed (ADR 0008: anything else is ignored).
REL="$DIR/releases/$VERSION"
rm -rf "$REL.new"; mkdir -p "$REL.new"
boreal_manifest_sums "$WORK/manifest.json" | cut -c67- | while IFS= read -r f; do
  mkdir -p "$REL.new/$(dirname "$f")"
  cp -p "$WORK/unpacked/$f" "$REL.new/$f"
done
mkdir -p "$REL.new/catalog/releases/$VERSION"
cp "$WORK/manifest.json" "$WORK/manifest.json.minisig" "$REL.new/catalog/releases/$VERSION/"
find "$REL.new" -name '*.sh' -exec chmod 755 {} +
rm -rf "$REL"; mv "$REL.new" "$REL"

# This node's own passwords live outside the release folder, so updates keep them.
mkdir -p "$DIR/config"; chmod 700 "$DIR/config"
ln -sfn "$DIR/config/bench.env" "$REL/bench/.env"
ln -sfn "releases/$VERSION" "$DIR/current"

# ---- 4. Container images, by digest ---------------------------------------------
say "Downloading the container images (this can take a while)..." "Téléchargement des images de conteneurs (cela peut prendre un moment)..."
grep -o '"service":"[^"]*","ref":"[^"]*","digest":"sha256:[0-9a-f]\{64\}"' "$WORK/manifest.json" \
  | sed 's/^"service":"\([^"]*\)","ref":"\([^"]*\)","digest":"\([^"]*\)"$/\1 \2 \3/' \
  | while read -r svc ref digest; do
      repo=${ref%:*}
      case "$ref" in *@*) stop "bad image name in the manifest: $ref" "nom d'image invalide dans le manifeste : $ref" ;; esac
      docker pull -q "$repo@$digest" >/dev/null || stop "couldn't download $repo. Check the internet connection and run this again." \
                                                           "impossible de télécharger $repo. Vérifiez la connexion et relancez."
      # The compose file names images by tag: point each tag at the stamped digest.
      case "$svc" in
        admin) local_tag="boreal/base-node:$VERSION" ;;
        updater) local_tag="" ;;   # the updater's own image: pulled, used by digest only
        *) local_tag=$ref ;;
      esac
      [ -z "$local_tag" ] || docker tag "$repo@$digest" "$local_tag"
      echo "  $svc: $repo@${digest:0:19}..."
    done

# ---- 5. Start ---------------------------------------------------------------------
say "Starting Op BOREAL..." "Démarrage d'Op BOREAL..."
(cd "$REL/bench" && BOREAL_PREBUILT=1 ./up.sh) || stop "Op BOREAL didn't start. Logs: cd $REL/bench && sudo docker compose logs" \
  "Op BOREAL n'a pas démarré. Journaux : cd $REL/bench && sudo docker compose logs"
ip=$(hostname -I 2>/dev/null | awk '{ print $1 }'); ip=${ip:-localhost}
port=$(sed -n 's/^BOREAL_PORT=//p' "$DIR/config/bench.env" 2>/dev/null | tail -n 1); port=${port:-1867}
echo
say "Op BOREAL $VERSION is installed. Open http://$ip:$port on this machine or a phone on the same network to finish setup." \
    "Op BOREAL $VERSION est installé. Ouvrez http://$ip:$port sur cet ordinateur ou un téléphone du même réseau pour terminer la configuration."
pin=$(sed -n 's/^BOREAL_UPDATE_PIN=//p' "$DIR/config/bench.env" 2>/dev/null | tail -n 1)
if [ -n "$pin" ]; then
  say "Your update PIN is $pin. Keep it: Settings asks for it to install or roll back an update. (It is also in $DIR/config/bench.env.)" \
      "Votre NIP de mise à jour est $pin. Gardez-le : les Paramètres le demandent pour installer ou annuler une mise à jour. (Il se trouve aussi dans $DIR/config/bench.env.)"
fi
