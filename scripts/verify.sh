#!/usr/bin/env bash
# =============================================================================
# scripts/verify.sh — gerbang verifikasi deterministik (Loop 2)
# Mendeteksi otomatis proyek Laravel (composer) dan Node (Next.js / React) di root
# maupun subfolder (mis. backend/ + frontend/), lalu menjalankan:
#   Laravel : pint --test, phpstan (jika dikonfigurasi), artisan test / pest / phpunit
#   Node    : lint, typecheck, test, build  (hanya script yang ada di package.json)
# Tambahan sendiri: scripts/verify.local.sh (mis. Playwright, migrate cek, dll.)
#
# Env: VERIFY_DIRS=". frontend"  STEP_TIMEOUT=10m  SKIP_BUILD=1  TAIL_LINES=60
# Exit 0 = semua lolos. Exit 1 = ada yang gagal ATAU tidak ada langkah terdeteksi.
# =============================================================================
set -uo pipefail
cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)"

export CI=1 COMPOSER_NO_INTERACTION=1 NEXT_TELEMETRY_DISABLED=1
STEP_TIMEOUT="${STEP_TIMEOUT:-10m}"
SKIP_BUILD="${SKIP_BUILD:-0}"
TAIL_LINES="${TAIL_LINES:-60}"

if command -v timeout >/dev/null 2>&1; then TO=timeout
elif command -v gtimeout >/dev/null 2>&1; then TO=gtimeout
else TO=""; fi
run_to() { local d="$1"; shift; if [[ -n "$TO" ]]; then "$TO" "$d" "$@"; else "$@"; fi; }

FAILED=(); STEPS=0

run_step() { # run_step <nama> <dir> <perintah...>
  local name="$1" dir="$2"; shift 2
  STEPS=$((STEPS + 1))
  echo "▶ $name  [dir: $dir]"
  local out rc
  out="$(cd "$dir" && run_to "$STEP_TIMEOUT" "$@" 2>&1)"; rc=$?
  if (( rc == 0 )); then
    echo "✓ $name"
  else
    echo "✗ $name (exit $rc)"
    printf '%s\n' "$out" | tail -n "$TAIL_LINES" | sed 's/^/    /'
    FAILED+=("$name")
  fi
  return 0
}

discover_dirs() {
  if [[ -n "${VERIFY_DIRS:-}" ]]; then tr ' ' '\n' <<<"$VERIFY_DIRS"; return; fi
  {
    echo .
    find . -mindepth 2 -maxdepth 3 \( -name package.json -o -name composer.json \) \
      -not -path '*/node_modules/*' -not -path '*/vendor/*' -not -path './.*' \
      -exec dirname {} \;
  } | sort -u
}

pkg_manager() { # $1=dir
  local d="$1"
  if   [[ -f "$d/pnpm-lock.yaml" ]]; then echo pnpm
  elif [[ -f "$d/yarn.lock" ]]; then echo yarn
  elif [[ -f "$d/bun.lockb" || -f "$d/bun.lock" ]]; then echo bun
  else echo npm; fi
}

has_script() { # $1=dir $2=nama script (ada dan bukan placeholder bawaan npm)
  (cd "$1" && node -e '
    const s = (require("./package.json").scripts) || {};
    const v = s[process.argv[1]];
    process.exit(v && !/no test specified/.test(v) ? 0 : 1);' "$2") 2>/dev/null
}

verify_php() { # $1=dir
  local d="$1" label; label="$([[ "$1" == . ]] && echo root || echo "$1")"
  if [[ -f "$d/artisan" && ! -f "$d/.env" && -f "$d/.env.example" ]]; then
    run_step "laravel:$label bootstrap .env" "$d" bash -c 'cp .env.example .env && php artisan key:generate --ansi >/dev/null'
  fi
  if [[ ! -d "$d/vendor" ]]; then
    run_step "composer:$label install" "$d" composer install --no-interaction --prefer-dist --no-progress
  fi
  [[ -x "$d/vendor/bin/pint" ]] && run_step "php:$label pint --test" "$d" vendor/bin/pint --test
  if [[ -x "$d/vendor/bin/phpstan" && ( -f "$d/phpstan.neon" || -f "$d/phpstan.neon.dist" ) ]]; then
    run_step "php:$label phpstan" "$d" vendor/bin/phpstan analyse --no-progress --memory-limit=1G
  fi
  if   [[ -f "$d/artisan" ]];            then run_step "php:$label tests (artisan)" "$d" php artisan test
  elif [[ -x "$d/vendor/bin/pest" ]];    then run_step "php:$label tests (pest)" "$d" vendor/bin/pest
  elif [[ -x "$d/vendor/bin/phpunit" ]]; then run_step "php:$label tests (phpunit)" "$d" vendor/bin/phpunit
  fi
}

verify_node() { # $1=dir
  local d="$1" label pm; label="$([[ "$1" == . ]] && echo root || echo "$1")"; pm="$(pkg_manager "$d")"
  command -v node >/dev/null 2>&1 || { echo "✗ node:$label tidak ditemukan (node belum terpasang)"; FAILED+=("node:$label missing"); STEPS=$((STEPS+1)); return; }
  if [[ ! -d "$d/node_modules" ]]; then
    case "$pm" in
      npm)  if [[ -f "$d/package-lock.json" ]]; then run_step "node:$label install" "$d" npm ci; else run_step "node:$label install" "$d" npm install; fi ;;
      pnpm) run_step "node:$label install" "$d" pnpm install --frozen-lockfile ;;
      yarn) run_step "node:$label install" "$d" yarn install --frozen-lockfile ;;
      bun)  run_step "node:$label install" "$d" bun install ;;
    esac
  fi
  has_script "$d" lint && run_step "node:$label lint" "$d" "$pm" run lint
  local ts=""
  for s in typecheck type-check tsc; do has_script "$d" "$s" && { ts="$s"; break; }; done
  if [[ -n "$ts" ]]; then run_step "node:$label $ts" "$d" "$pm" run "$ts"
  elif [[ -f "$d/tsconfig.json" && -x "$d/node_modules/.bin/tsc" ]]; then
    run_step "node:$label tsc --noEmit" "$d" node_modules/.bin/tsc --noEmit
  fi
  has_script "$d" test && run_step "node:$label test" "$d" "$pm" run test
  if [[ "$SKIP_BUILD" != "1" ]] && has_script "$d" build; then
    if (( ${#FAILED[@]} == 0 )); then run_step "node:$label build" "$d" "$pm" run build
    else echo "– node:$label build dilewati (ada langkah lain yang gagal)"; fi
  fi
}

while IFS= read -r d; do
  [[ -z "$d" ]] && continue
  [[ -f "$d/composer.json" ]] && verify_php "$d"
  [[ -f "$d/package.json"  ]] && verify_node "$d"
done < <(discover_dirs)

[[ -f scripts/verify.local.sh ]] && run_step "local hook (scripts/verify.local.sh)" . bash scripts/verify.local.sh

if (( STEPS == 0 )); then
  echo "✗ Tidak ada langkah verifikasi yang terdeteksi."
  echo "  Pastikan composer.json / package.json (dengan script lint/test/build) ada,"
  echo "  atau buat scripts/verify.local.sh. Verifikasi kosong dianggap GAGAL."
  exit 1
fi

if (( ${#FAILED[@]} > 0 )); then
  echo "RESULT: FAIL — gagal: $(IFS=,; echo "${FAILED[*]}")"
  exit 1
fi
echo "RESULT: PASS ($STEPS langkah)"
