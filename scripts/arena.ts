/**
 * The evaluator in seat 0 against the three bots, one hand at a time: finer
 * statistics than whole hanchan (riichi rate, call rate, tenpai at the draw).
 *
 *   tsx scripts/arena.ts <hands> [--from=K] [--json] [--set=knob=value,...]
 *                        [--bot-discards] [--bot-calls] [--no-call]
 *
 * --bot-discards puts a bot in seat 0 (the baseline); --no-call makes seat 0
 * never call; --bot-calls lets the bot policy answer calls for it.
 */
import { TUNING } from '../src/ai/params'
import { Round } from '../src/engine/game'
import { arg, has, playRound, policyFromArgs, progress, setKnobs } from './play'

const N = Number(process.argv[2] ?? 200)
const FROM = Number(arg('from') ?? 0) + Number(arg('offset') ?? 0)
setKnobs({ ...TUNING }, arg('set'))
const policy = policyFromArgs()

const who = [0, 1, 2, 3].map(() => ({ win: 0, dealIn: 0, riichi: 0, called: 0, points: 0, tenpai: 0, winPts: 0, folds: 0 }))
let draws = 0
let ms = 0
let decisions = 0
for (let g = FROM; g < FROM + N; g++) {
  if ((g - FROM) % 10 === 0) progress(g - FROM, N)
  const h = playRound(new Round({ seed: 9000 + g }), policy)
  if (h.draw) draws++
  ms += h.ms
  decisions += h.decisions
  who[0].folds += h.folds
  for (let s = 0; s < 4; s++) {
    who[s].points += h.points[s]
    who[s].winPts += h.winPoints[s]
    if (h.win[s]) who[s].win++
    if (h.dealIn[s]) who[s].dealIn++
    if (h.riichi[s]) who[s].riichi++
    if (h.called[s]) who[s].called++
    if (h.tenpai[s]) who[s].tenpai++
  }
}
if (has('json')) {
  console.log(JSON.stringify({ n: N, draws, decisions, ms, who }))
  process.exit(0)
}
const pct = (x: number): string => ((100 * x) / N).toFixed(1).padStart(5) + '%'
console.log(`${N} hands; evaluator: ${decisions} decisions, ${(ms / Math.max(1, decisions)).toFixed(0)} ms each; ryuukyoku ${pct(draws)}`)
console.log('seat        win  deal-in  riichi  called  tenpai@draw  avg win  points/hand')
who.forEach((w, s) => {
  console.log((s === 0 ? 'seat 0' : `bot ${s}`).padEnd(10), pct(w.win), pct(w.dealIn), '', pct(w.riichi), pct(w.called), '   ', pct(w.tenpai), '  ', String(Math.round(w.winPts / Math.max(1, w.win))).padStart(6), '  ', (w.points / N).toFixed(0).padStart(6))
})
