#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
DEST_DIR="${SCRIPT_DIR}"
MODE="sync"

SERVICES=(
  "blade-gateway:blade-service/blade-gateway"
  "blade-admin:blade-service/blade-admin"
  "blade-auth:blade-service/blade-auth"
  "blade-log:blade-service/blade-log"
  "blade-resource:blade-service/blade-resource"
  "blade-system:blade-service/blade-system"
  "blade-email:blade-service/blade-email"
  "blade-message:blade-service/blade-message"
  "blade-swagger:blade-service/blade-swagger"
  "trade-core:trade-service/trade-core"
  "trade-crm:trade-service/trade-crm"
  "trade-market:trade-service/trade-market"
  "trade-websocket:trade-service/trade-websocket"
  "trade-social:trade-service/trade-social"
  "trade-operation:trade-service/trade-operation"
  "trade-payment:trade-service/trade-payment"
  "trade-listener:trade-service/trade-listener"
  "im-manager:trade-service/im-manager"
  "trade-activity:trade-service/trade-activity"
  "trade-agent:trade-service/trade-agent"
)

usage() {
  cat <<'EOF'
Usage: docker-compose/sync-jars.sh [options] [service ...]

Synchronize built Maven JAR artifacts into docker-compose/<service>/<service>/<service>.jar
together with <service>.jar.sha256 checksums, verifying ZIP/JAR archive integrity before
atomic copy-and-rename.

Options:
  --dest <dir>   Destination root directory (default: docker-compose/)
  --check        Verify source and destination JARs exist, pass archive integrity, and match SHA-256
  --list         Print the 20 managed backend services and exit
  -h, --help     Show this help message

Examples:
  ./docker-compose/sync-jars.sh
  ./docker-compose/sync-jars.sh blade-gateway trade-core
  ./docker-compose/sync-jars.sh --dest /tmp/lex-release-jars
  ./docker-compose/sync-jars.sh --check
EOF
}

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  else
    shasum -a 256 "$1" | awk '{print $1}'
  fi
}

verify_jar_archive() {
  local jar_file="$1"
  if [[ ! -s "$jar_file" ]]; then
    return 1
  fi
  if command -v unzip >/dev/null 2>&1; then
    unzip -tqq "$jar_file" >/dev/null 2>&1
  elif command -v jar >/dev/null 2>&1; then
    jar tf "$jar_file" >/dev/null 2>&1
  elif command -v python3 >/dev/null 2>&1; then
    python3 -m zipfile -t "$jar_file" >/dev/null 2>&1
  else
    return 0
  fi
}

write_sha256_file() {
  local hash="$1"
  local filename="$2"
  local sha_path="$3"
  local tmp="${sha_path}.tmp.$$"
  printf '%s  %s\n' "$hash" "$filename" > "$tmp"
  mv -f "$tmp" "$sha_path"
}

lookup_module() {
  local target="$1"
  local entry svc mod
  for entry in "${SERVICES[@]}"; do
    svc="${entry%%:*}"
    mod="${entry#*:}"
    if [[ "$svc" == "$target" ]]; then
      printf '%s\n' "$mod"
      return 0
    fi
  done
  return 1
}

SELECTED=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --dest)
      [[ $# -ge 2 ]] || { echo "Error: --dest requires a directory path" >&2; exit 2; }
      DEST_DIR="$2"
      shift 2
      ;;
    --check)
      MODE="check"
      shift
      ;;
    --list)
      for entry in "${SERVICES[@]}"; do
        printf '%s\n' "${entry%%:*}"
      done
      exit 0
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    -*)
      echo "Error: unknown option '$1'" >&2
      usage >&2
      exit 2
      ;;
    *)
      SELECTED+=("$1")
      shift
      ;;
  esac
done

if [[ ${#SELECTED[@]} -eq 0 ]]; then
  for entry in "${SERVICES[@]}"; do
    SELECTED+=("${entry%%:*}")
  done
fi

updated=0
unchanged=0
missing=0
mismatched=0
corrupt=0

for svc in "${SELECTED[@]}"; do
  mod="$(lookup_module "$svc")" || {
    echo "Error: unknown service '$svc'. Run --list to see valid names." >&2
    exit 2
  }
  src="${REPO_ROOT}/${mod}/target/${svc}.jar"
  dst_dir="${DEST_DIR}/${svc}/${svc}"
  dst="${dst_dir}/${svc}.jar"
  dst_sha="${dst}.sha256"

  if [[ ! -f "$src" ]]; then
    printf 'MISSING    %-18s %s\n' "$svc" "$src" >&2
    missing=$((missing + 1))
    continue
  fi

  if ! verify_jar_archive "$src"; then
    printf 'CORRUPT    %-18s %s (invalid JAR/ZIP archive)\n' "$svc" "$src" >&2
    corrupt=$((corrupt + 1))
    continue
  fi

  src_hash="$(sha256_of "$src")"
  if [[ "$MODE" == "check" ]]; then
    if [[ ! -f "$dst" ]]; then
      printf 'MISSING    %-18s %s\n' "$svc" "$dst" >&2
      missing=$((missing + 1))
    elif ! verify_jar_archive "$dst"; then
      printf 'CORRUPT    %-18s %s (invalid JAR/ZIP archive)\n' "$svc" "$dst" >&2
      corrupt=$((corrupt + 1))
    else
      dst_hash="$(sha256_of "$dst")"
      recorded_hash=""
      if [[ -f "$dst_sha" ]]; then
        recorded_hash="$(awk '{print $1}' "$dst_sha")"
      fi
      if [[ "$src_hash" == "$dst_hash" && "$recorded_hash" == "$dst_hash" ]]; then
        printf 'OK         %-18s %s\n' "$svc" "${src_hash:0:12}"
        unchanged=$((unchanged + 1))
      else
        printf 'DRIFT      %-18s src=%s dst=%s sha_file=%s\n' \
          "$svc" "${src_hash:0:12}" "${dst_hash:0:12}" "${recorded_hash:0:12}" >&2
        mismatched=$((mismatched + 1))
      fi
    fi
    continue
  fi

  mkdir -p "$dst_dir"
  recorded_hash=""
  if [[ -f "$dst_sha" ]]; then
    recorded_hash="$(awk '{print $1}' "$dst_sha")"
  fi
  if [[ -f "$dst" ]] && [[ "$(sha256_of "$dst")" == "$src_hash" ]] && [[ "$recorded_hash" == "$src_hash" ]]; then
    printf 'UNCHANGED  %-18s %s\n' "$svc" "${src_hash:0:12}"
    unchanged=$((unchanged + 1))
    continue
  fi

  tmp="${dst}.tmp.$$"
  cp -f "$src" "$tmp"
  if [[ "$(sha256_of "$tmp")" != "$src_hash" ]]; then
    rm -f "$tmp"
    printf 'CORRUPT    %-18s post-copy SHA-256 mismatch for %s\n' "$svc" "$dst" >&2
    corrupt=$((corrupt + 1))
    continue
  fi
  mv -f "$tmp" "$dst"
  write_sha256_file "$src_hash" "${svc}.jar" "$dst_sha"
  printf 'SYNCED     %-18s %s -> %s\n' "$svc" "${src_hash:0:12}" "$dst"
  updated=$((updated + 1))
done

printf 'Summary: updated=%d unchanged=%d missing=%d drift=%d corrupt=%d (dest=%s)\n' \
  "$updated" "$unchanged" "$missing" "$mismatched" "$corrupt" "$DEST_DIR"

if [[ $missing -gt 0 || $mismatched -gt 0 || $corrupt -gt 0 ]]; then
  exit 1
fi
