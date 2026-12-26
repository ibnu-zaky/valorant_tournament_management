#!/usr/bin/env bash
# =============================================================================
# scripts/guard.sh — penjaga integritas & cakupan perubahan (Loop 2, grader deterministik)
# Memeriksa perubahan sejak BASE_SHA (awal run) dan ITER_BASE (awal iterasi):
#   [protected]   file harness / .env disentuh
#   [migration]   migrasi lama diubah/dihapus (Laravel)
#   [test-delete] file test dihapus
#   [test-skip]   test di-skip/todo
#   [suppress]    @ts-ignore / eslint-disable / phpstan-ignore ditambahkan
#   [secret]      pola secret ditambahkan
#   [size]        diff iterasi terlalu besar (di luar lockfile)
# Env: BASE_SHA ITER_BASE MAX_FILES=40 MAX_LINES=1500 GUARD_ALLOW_SUPPRESS=1 GUARD_ALLOW_MIGRATION_EDIT=1
# =============================================================================
set -uo pipefail
cd "$(git rev-parse --show-toplevel)"

BASE_SHA="${BASE_SHA:-HEAD}"
ITER_BASE="${ITER_BASE:-HEAD}"
MAX_FILES="${MAX_FILES:-40}"
MAX_LINES="${MAX_LINES:-1500}"

PROTECTED=( "loop.sh" "PROMPT.md" "AGENTS.md" "opencode.json" "scripts/*" ".opencode/*" ".github/*" ".env" ".env.*" "*/.env" "*/.env.*" )
ENV_ALLOWED=( ".env.example" ".env.testing.example" )

LOCKS=( ':(exclude)*.lock' ':(exclude)package-lock.json' ':(exclude)composer.lock' ':(exclude)pnpm-lock.yaml' ':(exclude)yarn.lock' ':(exclude)bun.lockb' )
TEST_SPECS=( 'tests/*' 'test/*' '__tests__/*' '*.test.ts' '*.test.tsx' '*.test.js' '*.test.jsx' '*.spec.ts' '*.spec.tsx' '*.spec.js' '*Test.php' )

VIOLATIONS=()
add() { VIOLATIONS+=("$1"); }

changed_files() { { git diff --no-renames --name-only "$BASE_SHA"; git ls-files -o --exclude-standard; } | sort -u; }

added_lines() { # baris yang ditambahkan sejak BASE_SHA untuk pathspec yang diberikan
  git diff -U0 --no-renames "$BASE_SHA" -- "$@" | grep -aE '^\+' | grep -avE '^\+\+\+ ' | sed 's/^+//'
  git ls-files -o --exclude-standard -z -- "$@" | xargs -0 -r cat 2>/dev/null
}

# 1. file terlindungi
while IFS= read -r f; do
  [[ -z "$f" ]] && continue
  base="$(basename "$f")"; skip=0
  for a in "${ENV_ALLOWED[@]}"; do [[ "$base" == "$a" ]] && skip=1; done
  (( skip )) && continue
  for p in "${PROTECTED[@]}"; do
    # shellcheck disable=SC2053
    if [[ "$f" == $p ]]; then add "[protected] file terlindungi diubah: $f — pulihkan: git checkout ${BASE_SHA:0:8} -- $f (hapus jika file baru)"; break; fi
  done
done < <(changed_files)

# 2. migrasi lama
if [[ "${GUARD_ALLOW_MIGRATION_EDIT:-0}" != "1" ]]; then
  while IFS= read -r f; do [[ -n "$f" ]] && add "[migration] migrasi lama diubah/dihapus: $f — pulihkan: git checkout ${BASE_SHA:0:8} -- $f, lalu buat migrasi BARU"; done \
    < <(git diff --no-renames --diff-filter=MD --name-only "$BASE_SHA" -- 'database/migrations/*' '*/database/migrations/*')
fi

# 3. test dihapus
while IFS= read -r f; do [[ -n "$f" ]] && add "[test-delete] file test dihapus: $f — pulihkan: git checkout ${BASE_SHA:0:8} -- $f"; done \
  < <(git diff --no-renames --diff-filter=D --name-only "$BASE_SHA" -- "${TEST_SPECS[@]}")

# 4. test di-skip
SKIP_RE='markTestSkipped|markTestIncomplete|->skip\(|\.skip\(|\bx(it|describe|test)\(|\.todo\(|->todo\('
hits="$(added_lines "${TEST_SPECS[@]}" | grep -aE "$SKIP_RE" | head -n 5 | cut -c1-120)"
[[ -n "$hits" ]] && add "[test-skip] test di-skip/todo ditambahkan (hapus skip, perbaiki penyebabnya): $(echo "$hits" | head -n1)"

# 5. supresi pemeriksaan
if [[ "${GUARD_ALLOW_SUPPRESS:-0}" != "1" ]]; then
  SUP_RE='@ts-nocheck|@ts-ignore|eslint-disable|@phpstan-ignore|phpcs:ignore|@codingStandardsIgnore'
  hits="$(added_lines . "${LOCKS[@]}" ':(exclude)*.md' | grep -aE "$SUP_RE" | head -n 5 | cut -c1-120)"
  [[ -n "$hits" ]] && add "[suppress] supresi lint/type ditambahkan (perbaiki penyebabnya): $(echo "$hits" | head -n1)"
fi

# 6. secret
SECRET_RE='AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9_-]{20,}|-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----|APP_KEY=base64:[A-Za-z0-9+/=]{20,}'
hits="$(added_lines . "${LOCKS[@]}" ':(exclude)*.md' | grep -aE "$SECRET_RE" | head -n 3 | cut -c1-12)"
[[ -n "$hits" ]] && add "[secret] pola secret terdeteksi di perubahan (jangan commit secret)"

# 7. ukuran diff iterasi (file untracked ikut dihitung; lockfile dikecualikan)
untracked_files="$(git ls-files -o --exclude-standard -- . "${LOCKS[@]}" | wc -l | tr -d ' ')"
untracked_lines="$(git ls-files -o --exclude-standard -z -- . "${LOCKS[@]}" | xargs -0 -r cat 2>/dev/null | wc -l | tr -d ' ')"
read -r nfiles nlines < <(git diff --numstat --no-renames "$ITER_BASE" -- . "${LOCKS[@]}" | awk '{a+=$1; d+=$2; f++} END{print f+0, a+d+0}')
nfiles=$((nfiles + untracked_files)); nlines=$((nlines + untracked_lines))
if (( nfiles > MAX_FILES )); then add "[size] terlalu banyak file berubah dalam satu iterasi: $nfiles > $MAX_FILES (kecilkan cakupan task)"; fi
if (( nlines > MAX_LINES )); then add "[size] diff terlalu besar dalam satu iterasi: $nlines baris > $MAX_LINES (kecilkan cakupan task)"; fi

if (( ${#VIOLATIONS[@]} > 0 )); then
  for v in "${VIOLATIONS[@]}"; do echo "✗ $v"; done
  echo "RESULT: guard FAIL (${#VIOLATIONS[@]} pelanggaran)"
  exit 1
fi
echo "✓ guard: tidak ada pelanggaran (files=$nfiles, lines=$nlines)"
echo "RESULT: guard PASS"
