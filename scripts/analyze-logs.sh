#!/usr/bin/env bash
# =============================================================================
# scripts/analyze-logs.sh — Loop 4 (hill climbing): log run -> statistik -> usulan perbaikan harness
# Pemakaian: bash scripts/analyze-logs.sh [--no-agent]
#   - Selalu menulis logs/analysis-stats.md (deterministik, tanpa LLM)
#   - Tanpa --no-agent: agent 'analyst' menulis proposals/harness-<tanggal>.md
# Usulan TIDAK diterapkan otomatis. Tinjau manusia -> edit PROMPT.md/AGENTS.md lewat PR.
# =============================================================================
set -uo pipefail
cd "$(git rev-parse --show-toplevel)"
shopt -s nullglob
USE_AGENT=1; [[ "${1:-}" == "--no-agent" ]] && USE_AGENT=0
mkdir -p proposals logs
STATS="logs/analysis-stats.md"

runs=(logs/*/result.tsv)
(( ${#runs[@]} > 0 )) || { echo "Belum ada data run di logs/. Jalankan loop.sh dulu."; exit 0; }

{
  echo "# Loop statistics ($(date +%F))"
  echo
  echo "## Runs"
  echo "| run | exit | reason | iterations | pass | fail | seconds |"
  echo "|---|---|---|---|---|---|---|"
  for r in "${runs[@]}"; do
    d="$(dirname "$r")"; id="$(basename "$d")"
    code="$(cut -f1 "$r")"; reason="$(cut -f2- "$r")"
    iters="$(awk -F'\t' '$2=="iteration"' "$d/summary.tsv" | wc -l | tr -d ' ')"
    pass="$(awk -F'\t' '$2=="iteration" && $8=="pass"' "$d/summary.tsv" | wc -l | tr -d ' ')"
    fail="$(awk -F'\t' '$2=="iteration" && $8=="fail"' "$d/summary.tsv" | wc -l | tr -d ' ')"
    secs="$(awk -F'\t' 'NR>1{s+=$7} END{print s+0}' "$d/summary.tsv")"
    echo "| $id | $code | $reason | $iters | $pass | $fail | $secs |"
  done
  echo
  echo "## Most frequent failing verification steps"
  echo '```'
  cat logs/*/verify-*.log 2>/dev/null | grep -a '^✗ ' | sed -E 's/ \(exit [0-9]+\)//' | sort | uniq -c | sort -rn | head -n 15
  echo '```'
  echo
  echo "## Guard violations by type"
  echo '```'
  cat logs/*/guard-*.log 2>/dev/null | grep -aoE '^✗ \[[a-z-]+\]' | sort | uniq -c | sort -rn
  echo '```'
  echo
  echo "## Iterations where the agent timed out or crashed (agent_rc != 0)"
  echo '```'
  for s in logs/*/summary.tsv; do awk -F'\t' -v f="$s" '$2=="iteration" && $3!="0"{print f": iter "$1" rc="$3}' "$s"; done | head -n 20
  echo '```'
  echo
  echo "## Review verdicts"
  echo '```'
  cat logs/*/summary.tsv 2>/dev/null | awk -F'\t' '$2=="review"{print $8}' | sort | uniq -c
  echo '```'
} > "$STATS"
echo "Statistik ditulis: $STATS"

if (( USE_AGENT )); then
  command -v opencode >/dev/null 2>&1 || { echo "opencode tidak ditemukan; lewati analisis agent."; exit 0; }
  opencode run --agent analyst ${LOOP_MODEL:+-m "$LOOP_MODEL"} \
    "Analyse the loop logs following your method. Today is $(date +%F). Write proposals/harness-$(date +%F).md." \
    > logs/analyst.log 2>&1
  echo "Usulan: proposals/harness-$(date +%F).md (tinjau manusia sebelum diterapkan)"
fi
