#!/usr/bin/env bash
# Buat git worktree terpisah supaya loop tidak menyentuh working directory utamamu.
# Pemakaian: bash scripts/new-worktree.sh nama-fitur
set -euo pipefail
name="${1:?pemakaian: bash scripts/new-worktree.sh <nama-fitur>}"
root="$(git rev-parse --show-toplevel)"
dir="$(dirname "$root")/$(basename "$root")-loop-$name"
git worktree add -b "loop/$name" "$dir"
echo
echo "Worktree siap: $dir  (branch loop/$name)"
echo "Lanjut:  cd \"$dir\" && bash loop.sh"
echo "Catatan: vendor/ node_modules/ .env tidak ikut; scripts/verify.sh akan memasangnya."
