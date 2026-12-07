/**
 * Paired comparison of two settings of the evaluator: both play the same
 * deals against the same bots, and only the difference is measured. Because
 * most of the luck is shared, this resolves far smaller differences than two
 * separate runs.
 *
 *   tsx scripts/ab.ts <pairs> --b=knob=value[,knob=value] [--a=...] [--hands] [--from=K] [--json]
 *
 * By default each pair is a whole hanchan and the measure is seat 0's
 * placement (lower is better). With --hands each pair is a single hand and
 * the measure is seat 0's points. A is the evaluator as it stands unless --a
 * changes it.
 */
import { TUNING } from '../src/ai/params'
import { Round } from '../src/engine/game'
import { arg, has, playMatch, playRound, policyFromArgs, setKnobs } from './play'

const N = Number(process.argv[2] ?? 20)
const FROM = Number(arg('from') ?? 0)
const HANDS = has('hands')
const base = { ...TUNING }
const policy = policyFromArgs()

interface Side {
  sum: number
  place: number[]
  score: number
  hands: number
  win: number
  dealIn: number
  riichi: number
  called: number
  ms: number
  decisions: number
}
const side = (): Side => ({ sum: 0, place: [0, 0, 0, 0], score: 0, hands: 0, win: 0, dealIn: 0, riichi: 0, called: 0, ms: 0, decisions: 0 })
const A = side()
const B = side()
let d = 0
let d2 = 0
let same = 0

function run(knobs: string | undefined, g: number, into: Side): number {
  setKnobs(base, knobs)
  if (HANDS) {
    const h = playRound(new Round({ seed: 9000 + g }), policy)
    into.hands++
    into.win += h.win[0] ? 1 : 0
    into.dealIn += h.dealIn[0] ? 1 : 0
    into.riichi += h.riichi[0] ? 1 : 0
    into.called += h.called[0] ? 1 : 0
    into.ms += h.ms
    into.decisions += h.decisions
    into.sum += h.points[0]
    return h.points[0]
  }
  const m = playMatch(g, policy)
  into.place[m.place[0] - 1]++
  into.score += m.scores[0]
  for (const h of m.hands) {
    into.hands++
    into.win += h.win[0] ? 1 : 0
    into.dealIn += h.dealIn[0] ? 1 : 0
    into.riichi += h.riichi[0] ? 1 : 0
    into.called += h.called[0] ? 1 : 0
    into.ms += h.ms
    into.decisions += h.decisions
  }
  into.sum += m.place[0]
  return m.place[0]
}

for (let g = FROM; g < FROM + N; g++) {
  const a = run(arg('a'), g, A)
  const b = run(arg('b'), g, B)
  d += b - a
  d2 += (b - a) ** 2
  if (a === b) same++
}
console.log(JSON.stringify({ n: N, hands: HANDS, a: A, b: B, d, d2, same }))
