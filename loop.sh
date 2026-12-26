#!/usr/bin/env bash
# =============================================================================
# loop.sh — Loop 1 (agent) + Loop 2 (verifikasi + review) untuk OpenCode
#
# Tiap iterasi = sesi OpenCode BARU (konteks bersih). "Ingatan" ada di file:
# AGENTS.md, PROMPT.md, TASKS.md, PROGRESS.md, FEEDBACK.md, dan git history.
# Loop TIDAK percaya klaim agent: selesai hanya jika guard + verify lolos,
# tidak ada task terbuka, dan (opsional) reviewer menyetujui.
#
# Exit code: 0 sukses | 1 batas iterasi/waktu | 2 salah lingkungan |
#            3 stuck   | 5 perlu manusia (task blocked / review tak kunjung setuju)
# =============================================================================
set -uo pipefail   # sengaja tanpa -e: error opencode tidak boleh mematikan loop

# ---------- Konfigurasi (override lewat environment) ----------
MAX_ITERS="${MAX_ITERS:-15}"
ITER_TIMEOUT="${ITER_TIMEOUT:-20m}"
MAX_RUNTIME_MIN="${MAX_RUNTIME_MIN:-180}"
STUCK_LIMIT="${STUCK_LIMIT:-3}"               # iterasi berturut-turut tanpa perubahan
FAIL_REPEAT_LIMIT="${FAIL_REPEAT_LIMIT:-4}"   # kegagalan identik berturut-turut
REVIEW_MODE="${REVIEW_MODE:-final}"           # final | off
REVIEW_ROUNDS="${REVIEW_ROUNDS:-2}"
LOOP_MODEL="${LOOP_MODEL:-}"                  # contoh: anthropic/claude-sonnet-4-5 (kosong = dari opencode.json)
REVIEW_MODEL="${REVIEW_MODEL:-$LOOP_MODEL}"
ALLOW_MAIN="${ALLOW_MAIN:-0}"
VERIFY_CMD="${VERIFY_CMD:-bash scripts/verify.sh}"
GUARD_CMD="${GUARD_CMD:-bash scripts/guard.sh}"

log() { echo "[$(date +%H:%M:%S)] $*"; }
die() { local c="$1"; shift; echo "✗ $*" >&2; exit "$c"; }

if command -v timeout >/dev/null 2>&1; then TO=timeout
elif command -v gtimeout >/dev/null 2>&1; then TO=gtimeout
else TO=""; log "Peringatan: 'timeout' tidak ada (macOS: brew install coreutils). Tanpa timeout per iterasi."; fi
run_with_timeout() { local d="$1"; shift; if [[ -n "$TO" ]]; then "$TO" "$d" "$@"; else "$@"; fi; }
hash_stdin() { if command -v sha256sum >/dev/null 2>&1; then sha256sum | cut -d' ' -f1; else shasum -a 256 | cut -d' ' -f1; fi; }

# ---------- Preflight ----------
ROOT="$(git rev-parse --show-toplevel 2>/dev/null)" || die 2 "Harus dijalankan di dalam repo git."
cd "$ROOT"
command -v opencode >/dev/null 2>&1 || die 2 "'opencode' tidak ditemukan di PATH."
BASE_SHA="$(git rev-parse HEAD 2>/dev/null)" || die 2 "Repo belum punya commit. Commit kit ini dulu."
for f in PROMPT.md TASKS.md PROGRESS.md scripts/verify.sh scripts/guard.sh; do
  [[ -f "$f" ]] || die 2 "File wajib tidak ada: $f"
done
for p in logs/.probe FEEDBACK.md REVIEW.md .loop.lock/.probe; do
  git check-ignore -q "$p" || die 2 "'$p' belum di-ignore git. Tambahkan isi gitignore.append ke .gitignore."
done
# Dependensi harus di-ignore, kalau tidak 'git add -A' akan meng-commit vendor/ atau node_modules/
while IFS= read -r mf; do
  d="$(dirname "$mf")"
  case "$(basename "$mf")" in
    composer.json) git check-ignore -q "$d/vendor/.probe"       || die 2 "'$d/vendor/' belum di-ignore git (.gitignore)." ;;
    package.json)  git check-ignore -q "$d/node_modules/.probe" || die 2 "'$d/node_modules/' belum di-ignore git (.gitignore)." ;;
  esac
done < <(find . -maxdepth 3 \( -name package.json -o -name composer.json \) -not -path '*/node_modules/*' -not -path '*/vendor/*' -not -path './.*')
[[ -z "$(git status --porcelain)" ]] || die 2 "Working tree tidak bersih. Commit (atau stash) dulu supaya guard punya garis dasar yang benar."
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
if [[ "$ALLOW_MAIN" != "1" && ( "$BRANCH" == "main" || "$BRANCH" == "master" ) ]]; then
  die 2 "Jangan jalankan loop di '$BRANCH'. Buat branch/worktree (bash scripts/new-worktree.sh nama) atau set ALLOW_MAIN=1."
fi
count_tasks() { grep -cE "$1" TASKS.md 2>/dev/null || true; }
(( $(count_tasks '^- \[ \]') > 0 )) || die 2 "Tidak ada task terbuka ('- [ ]') di TASKS.md."

LOCK=".loop.lock"
mkdir "$LOCK" 2>/dev/null || die 2 "Loop lain sedang berjalan ($LOCK). Hapus folder itu jika yakin tidak ada."
trap 'rmdir "$LOCK" 2>/dev/null' EXIT

RUN_ID="$(date +%Y%m%d-%H%M%S)"
LOG_DIR="logs/$RUN_ID"; mkdir -p "$LOG_DIR"
SUMMARY="$LOG_DIR/summary.tsv"
printf 'iter\tevent\tagent_rc\tguard_rc\tverify_rc\ttasks_open\tseconds\tnote\n' > "$SUMMARY"
rm -f FEEDBACK.md REVIEW.md
export BASE_SHA

finish() { local code="$1"; shift; printf '%s\t%s\n' "$code" "$*" > "$LOG_DIR/result.tsv"; log "$*"; log "Log: $LOG_DIR"; exit "$code"; }

# ---------- Helper ----------
oc_run() { # <timeout> <logfile> <agent|""> <model|""> <prompt>
  local args=(run)
  [[ -n "$3" ]] && args+=(--agent "$3")
  [[ -n "$4" ]] && args+=(-m "$4")
  run_with_timeout "$1" opencode "${args[@]}" "$5" > "$2" 2>&1
}

build_prompt() {
  local p; p="$(cat PROMPT.md)"
  p+=$'\n\n---\n'"Iteration $1 of $MAX_ITERS. Run base commit: ${BASE_SHA:0:8}."
  if [[ -s FEEDBACK.md ]]; then p+=$'\n\n---\n'"$(cat FEEDBACK.md)"; fi
  printf '%s' "$p"
}

write_feedback() { # <iter> <guard_rc> <verify_rc>
  {
    echo "# FEEDBACK from the loop — iteration $1 did NOT pass. Fix this first."
    if (( $2 != 0 )); then echo; echo "## Guard violations (scope / integrity)"; echo '```'; tail -n 40 "$LOG_DIR/guard-$1.log"; echo '```'; fi
    if (( $3 != 0 )); then echo; echo "## Verification failures"; echo '```'; tail -n 80 "$LOG_DIR/verify-$1.log"; echo '```'; fi
    echo; echo "Full logs are in $LOG_DIR/ (read only if needed)."
  } > FEEDBACK.md
}

fail_sig() { # tanda tangan kegagalan, angka/durasi dibuang agar kegagalan yang sama terdeteksi
  cat "$LOG_DIR/guard-$1.log" "$LOG_DIR/verify-$1.log" 2>/dev/null \
    | grep -aE '^(✗|FAIL|.*[Ee]rror)' | sed -E 's/[0-9]+(\.[0-9]+)?(ms|s)?//g' | sort -u | head -n 40 | hash_stdin
}

run_review() { # <round>  -> REVIEW_VERDICT=APPROVE|CHANGES|NONE
  rm -f REVIEW.md
  local prompt="Review the work done in this loop run. Base commit: $BASE_SHA. Use 'git diff $BASE_SHA' and 'git log $BASE_SHA..HEAD'. Requirements are in TASKS.md. Follow your review rubric, write findings to REVIEW.md, and end the file with exactly one line: 'VERDICT: APPROVE' or 'VERDICT: CHANGES'."
  oc_run "$ITER_TIMEOUT" "$LOG_DIR/review-$1.log" reviewer "$REVIEW_MODEL" "$prompt"
  REVIEW_VERDICT="NONE"
  if [[ -f REVIEW.md ]]; then
    local v; v="$(grep -E '^VERDICT: (APPROVE|CHANGES)[[:space:]]*$' REVIEW.md | tail -n 1 | awk '{print $2}')"
    [[ -n "$v" ]] && REVIEW_VERDICT="$v"
  fi
}

# ---------- Loop utama ----------
log "Run $RUN_ID | branch=$BRANCH | base=${BASE_SHA:0:8} | max_iters=$MAX_ITERS | review=$REVIEW_MODE"
stuck=0; prev_sig=""; same_fail=0; review_round=0
prev_state="$( { git rev-parse HEAD; git status --porcelain; } | hash_stdin )"   # garis dasar: iterasi 1 pun bisa terdeteksi stuck

for ((i = 1; i <= MAX_ITERS; i++)); do
  (( SECONDS / 60 >= MAX_RUNTIME_MIN )) && finish 1 "Berhenti: batas waktu total ${MAX_RUNTIME_MIN} menit tercapai."
  ITER_BASE="$(git rev-parse HEAD)"; export ITER_BASE
  t0=$SECONDS
  log "=== Iterasi $i/$MAX_ITERS (open: $(count_tasks '^- \[ \]'), blocked: $(count_tasks '^- \[!\]')) ==="

  oc_run "$ITER_TIMEOUT" "$LOG_DIR/iter-$i.log" "" "$LOOP_MODEL" "$(build_prompt "$i")"; agent_rc=$?
  (( agent_rc == 124 )) && log "Peringatan: iterasi $i timeout ($ITER_TIMEOUT)."
  (( agent_rc != 0 && agent_rc != 124 )) && log "Peringatan: opencode exit $agent_rc di iterasi $i (lihat $LOG_DIR/iter-$i.log)."

  # Grader deterministik: guard + verify (keduanya dijalankan agar feedback lengkap)
  $GUARD_CMD  > "$LOG_DIR/guard-$i.log"  2>&1; guard_rc=$?
  $VERIFY_CMD > "$LOG_DIR/verify-$i.log" 2>&1; verify_rc=$?
  open="$(count_tasks '^- \[ \]')"; blocked="$(count_tasks '^- \[!\]')"
  secs=$((SECONDS - t0))

  if (( guard_rc == 0 && verify_rc == 0 )); then
    # Checkpoint: commit sisa perubahan yang lolos
    if [[ -n "$(git status --porcelain)" ]]; then
      git add -A && git commit -q -m "loop: checkpoint iter $i" || log "Peringatan: gagal membuat commit checkpoint."
    fi
    rm -f FEEDBACK.md; same_fail=0; prev_sig=""
    printf '%s\titeration\t%s\t%s\t%s\t%s\t%s\tpass\n' "$i" "$agent_rc" "$guard_rc" "$verify_rc" "$open" "$secs" >> "$SUMMARY"
    log "Iterasi $i: guard ✓ verify ✓ (task terbuka: $open, blocked: $blocked)"

    if (( open == 0 )); then
      if [[ "$REVIEW_MODE" == "final" ]]; then
        review_round=$((review_round + 1)); r0=$SECONDS
        log "Semua task tercentang. Menjalankan reviewer (ronde $review_round/$REVIEW_ROUNDS)..."
        run_review "$review_round"
        printf '%s\treview\t-\t-\t-\t%s\t%s\t%s\n' "$review_round" "$open" "$((SECONDS - r0))" "$REVIEW_VERDICT" >> "$SUMMARY"
        if [[ "$REVIEW_VERDICT" == "APPROVE" ]]; then
          (( blocked > 0 )) && finish 5 "Reviewer setuju, tetapi ada $blocked task blocked (- [!]). Perlu keputusan manusia."
          finish 0 "SELESAI: guard ✓ verify ✓ review ✓ (iterasi $i)."
        fi
        if (( review_round >= REVIEW_ROUNDS )); then
          finish 5 "Review belum disetujui setelah $review_round ronde. Lihat REVIEW.md — perlu manusia."
        fi
        { echo "# FEEDBACK from the reviewer — changes requested. Address every point, then commit."
          echo; cat REVIEW.md 2>/dev/null || echo "(reviewer produced no REVIEW.md / no verdict — re-check the diff for scope, tests and security)"
        } > FEEDBACK.md
        continue
      fi
      (( blocked > 0 )) && finish 5 "Tes lolos, tapi ada $blocked task blocked (- [!]). Perlu keputusan manusia."
      finish 0 "SELESAI: guard ✓ verify ✓ (iterasi $i, review dimatikan)."
    fi
  else
    write_feedback "$i" "$guard_rc" "$verify_rc"
    printf '%s\titeration\t%s\t%s\t%s\t%s\t%s\tfail\n' "$i" "$agent_rc" "$guard_rc" "$verify_rc" "$open" "$secs" >> "$SUMMARY"
    log "Iterasi $i: guard rc=$guard_rc, verify rc=$verify_rc → feedback ditulis ke FEEDBACK.md"
    sig="$(fail_sig "$i")"
    if [[ "$sig" == "$prev_sig" ]]; then same_fail=$((same_fail + 1)); else same_fail=1; fi
    prev_sig="$sig"
    (( same_fail >= FAIL_REPEAT_LIMIT )) && finish 3 "Berhenti: kegagalan identik $same_fail kali berturut-turut (agent berputar di tempat)."
  fi

  # Deteksi stuck: tidak ada perubahan apa pun
  state="$( { git rev-parse HEAD; git status --porcelain; } | hash_stdin )"
  if [[ "$state" == "$prev_state" ]]; then
    stuck=$((stuck + 1))
    (( stuck >= STUCK_LIMIT )) && finish 3 "Berhenti: $STUCK_LIMIT iterasi berturut-turut tanpa perubahan."
  else
    stuck=0
  fi
  prev_state="$state"
  sleep 2
done

finish 1 "Berhenti: batas maksimal $MAX_ITERS iterasi tercapai (task terbuka: $(count_tasks '^- \[ \]'))."
