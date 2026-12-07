/**
 * Paired comparison of two settings of the evaluator: both play the same
 * deals against the same bots, and only the difference is measured. Because
 * most of the luck is shared, this resolves far smaller differences than two
 * separate runs.
 *
 *   tsx scripts/ab.ts <pairs> --b=knob=value[,knob=value] [--a=...] [--hands] [--from=K] [--offset=K] [--json]
 *
 * By default each pair is a whole hanchan and the measure is seat 0's
 * placement (lower is better). With --hands each pair is a single hand and
 * the measure is seat 0's points. A is the evaluator as it stands unless --a
 * changes it.
 *
 * --late=K (with --reps=R) is for changes that only matter late in a match:
 * each hanchan is played once, as it stands, up to kyoku K (6 = South 3), and
 * from that point finished R times with fresh walls by A and by B. All the
 * compute after the shared opening goes on the part of the match under test.
 */
import { TUNING } from '../src/ai/params'
import { Round } from '../src/engine/game'
import { newMatch, placements } from '../src/engine/match'
import { type HandStats, arg, has, playFrom, playMatch, playRound, policyFromArgs, progress, setKnobs } from './play'

const N = Number(process.argv[2] ?? 20)
const FROM = Number(arg('from') ?? 0) + Number(arg('offset') ?? 0)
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

const LATE = arg('late') === undefined ? -1 : Number(arg('late'))
const REPS = Number(arg('reps') ?? 4)
let n = 0

function tally(into: Side, place: number, score: number, hands: HandStats[]): void {
  into.place[place - 1]++
  into.score += score
  into.sum += place
  for (const h of hands) {
    into.hands++
    into.win += h.win[0] ? 1 : 0
    into.dealIn += h.dealIn[0] ? 1 : 0
    into.riichi += h.riichi[0] ? 1 : 0
    into.called += h.called[0] ? 1 : 0
    into.ms += h.ms
    into.decisions += h.decisions
  }
}

for (let g = FROM; g < FROM + N; g++) {
  progress(g - FROM, N, n, d, d2)
  if (LATE < 0) {
    const a = run(arg('a'), g, A)
    const b = run(arg('b'), g, B)
    d += b - a
    d2 += (b - a) ** 2
    if (a === b) same++
    n++
    continue
  }
  // A shared opening, then the ending played several times over by each side.
  setKnobs(base, arg('a'))
  const opening = playFrom(g, policy, newMatch(g % 4), 0, LATE)
  if (opening.match.finished) continue
  // One sample per hanchan: the mean difference over its replays.
  let sum = 0
  let identical = true
  for (let r = 0; r < REPS; r++) {
    setKnobs(base, arg('a'))
    const a = playFrom(g, policy, opening.match, 1 + r)
    setKnobs(base, arg('b'))
    const b = playFrom(g, policy, opening.match, 1 + r)
    const pa = placements(a.match)[0]
    const pb = placements(b.match)[0]
    tally(A, pa, a.match.scores[0], a.hands)
    tally(B, pb, b.match.scores[0], b.hands)
    sum += pb - pa
    if (pa !== pb || a.match.scores[0] !== b.match.scores[0]) identical = false
  }
  const mean = sum / REPS
  d += mean
  d2 += mean ** 2
  if (identical) same++
  n++
}
progress(N, N, n, d, d2)
console.log(JSON.stringify({ n, hands: HANDS, reps: LATE < 0 ? 1 : REPS, a: A, b: B, d, d2, same }))
