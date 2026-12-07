/**
 * The evaluator in seat 0 against the bots over whole 半荘 hanchan, judged the
 * way a real game is: by where it finishes.
 *
 *   tsx scripts/hanchan.ts <hanchan> [--from=K] [--json] [--set=knob=value,...] [--bot-discards]
 */
import { TUNING } from '../src/ai/params'
import { arg, has, playMatch, policyFromArgs, progress, setKnobs } from './play'

const N = Number(process.argv[2] ?? 20)
const FROM = Number(arg('from') ?? 0) + Number(arg('offset') ?? 0)
setKnobs({ ...TUNING }, arg('set'))
const policy = policyFromArgs()

const who = [0, 1, 2, 3].map(() => ({ place: [0, 0, 0, 0], score: 0, win: 0, dealIn: 0 }))
let hands = 0
for (let g = FROM; g < FROM + N; g++) {
  progress(g - FROM, N)
  const m = playMatch(g, policy)
  hands += m.hands.length
  for (let s = 0; s < 4; s++) {
    who[s].place[m.place[s] - 1]++
    who[s].score += m.scores[s]
    for (const h of m.hands) {
      if (h.win[s]) who[s].win++
      if (h.dealIn[s]) who[s].dealIn++
    }
  }
}
progress(N, N)
if (has('json')) {
  console.log(JSON.stringify({ n: N, hands, who }))
  process.exit(0)
}
console.log(`${N} hanchan, ${hands} hands`)
console.log('seat       avg place   1st    2nd    3rd    4th   avg score   win/hand  deal-in/hand')
who.forEach((w, s) => {
  const avg = w.place.reduce((sum, n, i) => sum + n * (i + 1), 0) / N
  const pct = (x: number, d: number): string => ((100 * x) / d).toFixed(1).padStart(5) + '%'
  console.log((s === 0 ? 'seat 0' : `bot ${s}`).padEnd(10), avg.toFixed(3).padStart(8), ' ', ...w.place.map((n) => pct(n, N)), ' ', String(Math.round(w.score / N)).padStart(7), '   ', pct(w.win, hands), '  ', pct(w.dealIn, hands))
})
