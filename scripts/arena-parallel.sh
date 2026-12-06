#!/usr/bin/env bash
# Run the arena across several processes and add the results up.
#   scripts/arena-parallel.sh <hands per process> <processes> [arena flags...]
set -euo pipefail
per=${1:-150}; procs=${2:-8}; shift 2 || true
dir=$(mktemp -d)
for i in $(seq 0 $((procs - 1))); do
  pnpm -s tsx scripts/arena.ts "$per" --from=$((i * per)) --json "$@" > "$dir/$i.json" &
done
wait
node -e '
const fs = require("fs"); const dir = process.argv[1];
let n = 0, draws = 0; const who = [0,1,2,3].map(() => ({win:0,dealIn:0,riichi:0,called:0,points:0,tenpai:0,winPts:0,folds:0}));
for (const f of fs.readdirSync(dir)) { const r = JSON.parse(fs.readFileSync(dir + "/" + f, "utf8")); n += r.n; draws += r.draws; r.who.forEach((w, s) => { for (const k in w) who[s][k] += w[k]; }); }
const pct = (x) => ((100 * x) / n).toFixed(1).padStart(5) + "%";
console.log(`${n} hands; ryuukyoku ${pct(draws)}`);
console.log("seat        win  deal-in  riichi  called  tenpai@draw  avg win  points/hand");
who.forEach((w, s) => console.log((s === 0 ? "seat 0    " : "bot " + s + "     "), pct(w.win), pct(w.dealIn), "", pct(w.riichi), pct(w.called), "   ", pct(w.tenpai), "  ", String(Math.round(w.winPts / Math.max(1, w.win))).padStart(6), "  ", (w.points / n).toFixed(0).padStart(6)));
' "$dir"
rm -rf "$dir"
