#!/usr/bin/env bash
# Paired A/B comparison across several processes.
#   scripts/ab-parallel.sh <pairs per process> <processes> --b=knob=value[,...] [--a=...] [--hands]
set -euo pipefail
per=${1:-10}; procs=${2:-8}; shift 2 || true
cd "$(dirname "$0")/.."
. scripts/workers.sh
dir=$(mktemp -d)
run_workers scripts/ab.ts "$per" "$procs" "$dir" "$@" || { rm -rf "$dir"; exit 1; }
node -e '
const fs = require("fs"); const dir = process.argv[1];
let n = 0, d = 0, d2 = 0, same = 0, hands = false, reps = 1;
const add = (t, s) => { for (const k in s) { if (Array.isArray(s[k])) { t[k] = t[k] || [0,0,0,0]; s[k].forEach((x, i) => t[k][i] += x); } else t[k] = (t[k] || 0) + s[k]; } };
const A = {}, B = {};
for (const f of fs.readdirSync(dir)) { const r = JSON.parse(fs.readFileSync(dir + "/" + f, "utf8")); n += r.n; d += r.d; d2 += r.d2; same += r.same; hands = r.hands; reps = r.reps || 1; add(A, r.a); add(B, r.b); }
const games = n * reps;
const mean = d / n, sd = Math.sqrt(Math.max(0, d2 / n - mean * mean)), se = sd / Math.sqrt(n);
const pct = (x, t) => ((100 * x) / t).toFixed(1) + "%";
const row = (name, s) => hands
  ? `${name}  points/hand ${(s.sum / n).toFixed(0).padStart(6)}   win ${pct(s.win, s.hands)}  deal-in ${pct(s.dealIn, s.hands)}  riichi ${pct(s.riichi, s.hands)}  called ${pct(s.called, s.hands)}  ${(s.ms / Math.max(1, s.decisions)).toFixed(0)} ms/decision`
  : `${name}  avg place ${(s.sum / games).toFixed(3)}   1st-4th ${s.place.map((x) => pct(x, games)).join(" ")}   score ${(s.score / games).toFixed(0)}   win ${pct(s.win, s.hands)}  deal-in ${pct(s.dealIn, s.hands)}  riichi ${pct(s.riichi, s.hands)}  called ${pct(s.called, s.hands)}  ${(s.ms / Math.max(1, s.decisions)).toFixed(0)} ms/decision`;
console.log(`${n} paired ${hands ? "hands" : "hanchan"}${reps > 1 ? ` (each ending replayed ${reps} times)` : ""}; ${pct(same, n)} came out the same`);
console.log(row("A", A)); console.log(row("B", B));
const unit = hands ? "points/hand (positive: B is better)" : "places (negative: B is better)";
console.log(`B - A = ${mean.toFixed(hands ? 1 : 4)} +/- ${se.toFixed(hands ? 1 : 4)} ${unit};  ${(mean / (se || 1)).toFixed(2)} standard errors;  paired SD ${sd.toFixed(hands ? 0 : 3)}`);
' "$dir"
rm -rf "$dir"
