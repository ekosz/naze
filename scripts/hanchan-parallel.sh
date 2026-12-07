#!/usr/bin/env bash
# Whole hanchan across several processes, results added up.
#   scripts/hanchan-parallel.sh <hanchan per process> <processes> [flags...]
set -euo pipefail
per=${1:-10}; procs=${2:-8}; shift 2 || true
dir=$(mktemp -d)
for i in $(seq 0 $((procs - 1))); do
  pnpm -s tsx scripts/hanchan.ts "$per" --from=$((i * per)) --json "$@" > "$dir/$i.json" &
done
wait
node -e '
const fs = require("fs"); const dir = process.argv[1];
let n = 0, hands = 0; const who = [0,1,2,3].map(() => ({place:[0,0,0,0],score:0,win:0,dealIn:0}));
for (const f of fs.readdirSync(dir)) { const r = JSON.parse(fs.readFileSync(dir + "/" + f, "utf8")); n += r.n; hands += r.hands; r.who.forEach((w, s) => { w.place.forEach((x, i) => who[s].place[i] += x); who[s].score += w.score; who[s].win += w.win; who[s].dealIn += w.dealIn; }); }
const pct = (x, d) => ((100 * x) / d).toFixed(1).padStart(5) + "%";
console.log(`${n} hanchan, ${hands} hands (average placement: 2.5 is break-even; +/- ${(1.118 / Math.sqrt(n)).toFixed(3)} is one standard error)`);
console.log("seat       avg place   1st    2nd    3rd    4th   avg score   win/hand  deal-in/hand");
who.forEach((w, s) => { const avg = w.place.reduce((sum, x, i) => sum + x * (i + 1), 0) / n; console.log((s === 0 ? "seat 0   " : "bot " + s + "    ").padEnd(10), avg.toFixed(3).padStart(8), " ", ...w.place.map((x) => pct(x, n)), " ", String(Math.round(w.score / n)).padStart(7), "   ", pct(w.win, hands), "  ", pct(w.dealIn, hands)); });
' "$dir"
rm -rf "$dir"
