#!/usr/bin/env bash
# Op BOREAL: check a release against its stamped manifest (ADR 0008), with only
# a shell, OpenSSL 3 (or minisign) and sha256sum. Used by the installer and the
# updater; you can also run it by hand.
#
#   ./verify-release.sh [--dir DIR] [--pubkey FILE] [--manifest FILE --sig FILE]
#
# DIR defaults to the Op BOREAL folder this script sits in (its parent).
# The public key defaults to bench/opboreal-release.pub next to this script: the
# key of the copy you already trust, never one from the files being checked.
# Exit 0 only when the stamp and every listed file check out.
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)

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

boreal_verify_release() {
  local dir=$1 pubfile=$2 manifest=${3:-} sig=${4:-} version comment pub mversion
  version=$(tr -d '[:space:]' < "$dir/VERSION")
  manifest=${manifest:-$dir/catalog/releases/$version/manifest.json}
  sig=${sig:-$manifest.minisig}
  pub=$(boreal_pubkey_line "$pubfile")
  comment=$(boreal_verify_stamp "$manifest" "$sig" "$pub") || return 1
  mversion=$(grep -m1 -o '"version": *"[^"]*"' "$manifest" | sed 's/.*"\([^"]*\)"$/\1/')
  [ "$mversion" = "$version" ] || { _vr_fail "the manifest is for $mversion, but this copy is $version."; return 1; }
  case "$comment" in "opboreal-grid $version "*) ;; *) _vr_fail "the stamp does not name version $version."; return 1 ;; esac
  boreal_verify_tree "$dir" "$manifest" || return 1
  echo "OK: Op BOREAL $version is genuine (stamp and $(boreal_manifest_sums "$manifest" | wc -l | tr -d ' ') files checked)."
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  dir=$(cd "$HERE/.." && pwd); pubfile=$HERE/opboreal-release.pub; manifest=""; sig=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --dir) dir=$2; shift 2 ;;
      --pubkey) pubfile=$2; shift 2 ;;
      --manifest) manifest=$2; shift 2 ;;
      --sig) sig=$2; shift 2 ;;
      -h|--help) sed -n '2,12p' "$0"; exit 0 ;;
      *) echo "Unknown option $1" >&2; exit 2 ;;
    esac
  done
  boreal_verify_release "$dir" "$pubfile" "$manifest" "$sig"
fi
