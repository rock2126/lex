#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SYNC_SCRIPT="${SCRIPT_DIR}/sync-jars.sh"
REMOTE_HOST=""
REMOTE_DIR=""
SYNC_CONFIG=0
SKIP_SYNC_FROM_TARGET=0
REBUILD=0
DRY_RUN=0

usage() {
  cat <<'EOF'
Usage: docker-compose/deploy-service.sh [options] <service> [service ...]

Deploy or update one or more standalone LEX service folders (docker-compose/<service>/).
Verifies JAR ZIP integrity and SHA-256 checksums before atomic replacement and container
recreation so interrupted uploads never corrupt a running service.

Options:
  --host <user@host>   Deploy to a remote host over SSH (omit to deploy locally)
  --dir <remote-dir>   Remote parent directory containing <service>/ folders (required with --host)
  --sync-config        Sync <service>/docker-compose.yml, .env.example, .gitignore, and <service>/Dockerfile
  --build              Rebuild the service image during compose up (needed on first deploy or Dockerfile change)
  --from-staging       Use existing docker-compose/<svc>/<svc>/<svc>.jar without syncing from Maven target/
  --dry-run            Validate inputs and print planned actions without modifying remote/containers
  -h, --help           Show this help message

Examples:
  # Local single-service update
  ./docker-compose/deploy-service.sh trade-core

  # First-time remote deploy of trade-core onto host B (syncs folder config + JAR + builds image)
  ./docker-compose/deploy-service.sh --host ops@10.0.1.12 --dir /opt/lex --sync-config --build trade-core

  # Routine remote single-service JAR update on host B (verifies SHA-256 + ZIP before replacing)
  ./docker-compose/deploy-service.sh --host ops@10.0.1.12 --dir /opt/lex trade-core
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

SERVICES=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --host)
      [[ $# -ge 2 ]] || { echo "Error: --host requires a value" >&2; exit 2; }
      REMOTE_HOST="$2"
      shift 2
      ;;
    --dir)
      [[ $# -ge 2 ]] || { echo "Error: --dir requires a value" >&2; exit 2; }
      REMOTE_DIR="$2"
      shift 2
      ;;
    --sync-config)
      SYNC_CONFIG=1
      shift
      ;;
    --build)
      REBUILD=1
      shift
      ;;
    --from-staging)
      SKIP_SYNC_FROM_TARGET=1
      shift
      ;;
    --dry-run)
      DRY_RUN=1
      shift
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
      SERVICES+=("$1")
      shift
      ;;
  esac
done

if [[ ${#SERVICES[@]} -eq 0 ]]; then
  echo "Error: specify at least one service name (run docker-compose/sync-jars.sh --list for valid names)." >&2
  exit 2
fi

if [[ -n "$REMOTE_HOST" && -z "$REMOTE_DIR" ]]; then
  echo "Error: --dir is required when --host is specified." >&2
  exit 2
fi

VALID_SERVICES="$("$SYNC_SCRIPT" --list)"
for svc in "${SERVICES[@]}"; do
  if ! printf '%s\n' "$VALID_SERVICES" | grep -Fxq "$svc"; then
    echo "Error: unknown service '$svc'. Valid services:" >&2
    printf '  %s\n' $VALID_SERVICES >&2
    exit 2
  fi
done

if [[ $SKIP_SYNC_FROM_TARGET -eq 0 ]]; then
  if [[ $DRY_RUN -eq 1 ]]; then
    echo "[dry-run] Would run: ${SYNC_SCRIPT} ${SERVICES[*]}"
  else
    "$SYNC_SCRIPT" "${SERVICES[@]}"
  fi
fi

MANIFEST_LINES=()
for svc in "${SERVICES[@]}"; do
  jar="${SCRIPT_DIR}/${svc}/${svc}/${svc}.jar"
  sha_file="${jar}.sha256"
  if [[ ! -f "$jar" ]]; then
    if [[ $DRY_RUN -eq 1 ]]; then
      echo "[dry-run] Note: ${jar} not present yet (would be synced and SHA-256 verified from Maven target/)"
      continue
    else
      echo "Error: missing JAR '${jar}'" >&2
      exit 1
    fi
  fi
  if ! verify_jar_archive "$jar"; then
    echo "Error: local JAR '${jar}' failed archive integrity check (corrupted or truncated)." >&2
    exit 1
  fi
  actual_hash="$(sha256_of "$jar")"
  if [[ -f "$sha_file" ]]; then
    expected_hash="$(awk '{print $1}' "$sha_file")"
    if [[ "$actual_hash" != "$expected_hash" ]]; then
      echo "Error: SHA-256 mismatch for '${jar}' (expected=${expected_hash}, actual=${actual_hash})." >&2
      exit 1
    fi
  elif [[ $DRY_RUN -eq 0 ]]; then
    printf '%s  %s\n' "$actual_hash" "${svc}.jar" > "${sha_file}.tmp.$$"
    mv -f "${sha_file}.tmp.$$" "$sha_file"
  fi
  MANIFEST_LINES+=("${actual_hash}  ${svc}/${svc}/${svc}.jar")
done

BUILD_FLAG=""
if [[ $REBUILD -eq 1 ]]; then
  BUILD_FLAG="--build"
fi

if [[ -z "$REMOTE_HOST" ]]; then
  for svc in "${SERVICES[@]}"; do
    svc_dir="${SCRIPT_DIR}/${svc}"
    if [[ ! -f "${svc_dir}/.env" ]]; then
      echo "Error: ${svc_dir}/.env not found. Copy ${svc_dir}/.env.example to .env first." >&2
      exit 1
    fi
    if [[ $DRY_RUN -eq 1 ]]; then
      echo "[dry-run] Verified ${svc} JAR integrity; would run in ${svc_dir}: docker compose up -d ${BUILD_FLAG} --force-recreate"
    else
      (cd "$svc_dir" && docker compose up -d ${BUILD_FLAG} --force-recreate && docker compose ps)
    fi
  done
  exit 0
fi

if [[ $DRY_RUN -eq 1 ]]; then
  for svc in "${SERVICES[@]}"; do
    if [[ $SYNC_CONFIG -eq 1 ]]; then
      echo "[dry-run] Would sync ${svc}/ config & Dockerfile to ${REMOTE_HOST}:${REMOTE_DIR}/${svc}/"
    fi
    echo "[dry-run] Would upload ${svc}/${svc}/${svc}.jar + .sha256 to staging, verify SHA-256 & ZIP integrity on ${REMOTE_HOST}, then atomically replace ${REMOTE_DIR}/${svc}/${svc}/${svc}.jar"
    echo "[dry-run] Would run in ${REMOTE_DIR}/${svc}: docker compose up -d ${BUILD_FLAG} --force-recreate"
  done
  exit 0
fi

STAMP="$$-$(date +%s)"
STAGING=".staging-jars-${STAMP}"
MANIFEST_TMP="$(mktemp /tmp/lex-sha256.XXXXXX)"
trap 'rm -f "$MANIFEST_TMP"' EXIT
printf '%s\n' "${MANIFEST_LINES[@]}" > "$MANIFEST_TMP"

ssh "$REMOTE_HOST" "mkdir -p '${REMOTE_DIR}/${STAGING}'"

if [[ $SYNC_CONFIG -eq 1 ]]; then
  CFG_PATHS=()
  for svc in "${SERVICES[@]}"; do
    CFG_PATHS+=("${svc}/docker-compose.yml" "${svc}/.env.example" "${svc}/.gitignore" "${svc}/${svc}/Dockerfile")
  done
  tar -czf - -C "$SCRIPT_DIR" "${CFG_PATHS[@]}" |
    ssh "$REMOTE_HOST" "tar -xzf - -C '${REMOTE_DIR}'"
fi

JAR_PATHS=()
for svc in "${SERVICES[@]}"; do
  JAR_PATHS+=("${svc}/${svc}/${svc}.jar" "${svc}/${svc}/${svc}.jar.sha256")
done

tar -czf - -C "$SCRIPT_DIR" "${JAR_PATHS[@]}" |
  ssh "$REMOTE_HOST" "tar -xzf - -C '${REMOTE_DIR}/${STAGING}'"
ssh "$REMOTE_HOST" "cat > '${REMOTE_DIR}/${STAGING}/SHA256SUMS'" < "$MANIFEST_TMP"

SVC_LIST="$(printf '%s ' "${SERVICES[@]}")"
ssh "$REMOTE_HOST" "cd '${REMOTE_DIR}' && sh -se" <<REMOTE
set -eu
cleanup() { rm -rf "${STAGING}"; }
trap cleanup EXIT

# 1. Verify every uploaded JAR against sender SHA-256 and ZIP integrity BEFORE touching live files.
(
  cd "${STAGING}"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum -c SHA256SUMS
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 -c SHA256SUMS
  else
    echo "Error: neither sha256sum nor shasum available on remote host" >&2
    exit 1
  fi
  for svc in ${SVC_LIST}; do
    jar_rel="\$svc/\$svc/\$svc.jar"
    if command -v unzip >/dev/null 2>&1; then
      unzip -tqq "\$jar_rel"
    elif command -v jar >/dev/null 2>&1; then
      jar tf "\$jar_rel" >/dev/null
    fi
  done
)

# 2. Atomic swap only after integrity checks pass.
for svc in ${SVC_LIST}; do
  mkdir -p "\$svc/\$svc"
  mv -f "${STAGING}/\$svc/\$svc/\$svc.jar" "\$svc/\$svc/\$svc.jar"
  mv -f "${STAGING}/\$svc/\$svc/\$svc.jar.sha256" "\$svc/\$svc/\$svc.jar.sha256"
done

# 3. Recreate only the updated service containers.
for svc in ${SVC_LIST}; do
  if [ ! -f "\$svc/.env" ]; then
    echo "Error: ${REMOTE_DIR}/\$svc/.env not found. Copy .env.example to .env first." >&2
    exit 1
  fi
  (cd "\$svc" && docker compose up -d ${BUILD_FLAG} --force-recreate && docker compose ps)
done
REMOTE
