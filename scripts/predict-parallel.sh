#!/usr/bin/env bash
# The evaluator's forecasts against what happened, across several processes.
#   scripts/predict-parallel.sh <hands per process> <processes> [--offset=K] [--knobs=knob=value,...]
set -euo pipefail
per=${1:-50}; procs=${2:-8}; shift 2 || true
cd "$(dirname "$0")/.."
. scripts/workers.sh
dir=$(mktemp -d)
run_workers scripts/predict.ts "$per" "$procs" "$dir" "$@" || { rm -rf "$dir"; exit 1; }
cat "$dir"/* | node --import tsx scripts/predict.ts --summary
rm -rf "$dir"
