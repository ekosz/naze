/**
 * The evaluator in seat 0 against the bots over whole 半荘 hanchan, judged the
 * way a real game is: by where it finishes.
 *
 *   tsx scripts/hanchan.ts <hanchan> [--from=K] [--json] [--bot-discards --bot-calls]
 *
 * Prints average placement, how often each place was taken, and the average
 * final score. Use scripts/hanchan-parallel.sh to spread it over cores.
 */
import { botCall, botTurn } from '../src/ai/bot'
import { defaultStyles } from '../src/ai/driver'
import { analyzeCall, analyzeTurn } from '../src/ai/evaluate'
import { TUNING } from '../src/ai/params'
import { type CallAction, Round } from '../src/engine/game'
import { applyRound, newMatch, placements, roundOptions } from '../src/engine/match'
import { Rng } from '../src/engine/rng'

const N = Number(process.argv[2] ?? 20)
const FROM = Number(process.argv.find((a) => a.startsWith('--from='))?.slice(7) ?? 0)
const JSON_OUT = process.argv.includes('--json')
const BOT = process.argv.includes('--bot-discards')
const BOT_CALLS = process.argv.includes('--bot-calls') || BOT
const flag = (name: string): number | undefined => {
  const v = process.argv.find((a) => a.startsWith(`--${name}=`))
  return v === undefined ? undefined : Number(v.split('=')[1])
}
TUNING.callMargin = flag('call-margin') ?? TUNING.callMargin
TUNING.riskWeight = flag('risk-weight') ?? TUNING.riskWeight
TUNING.reserveWeight = flag('reserve-weight') ?? TUNING.reserveWeight
TUNING.foldWeight = flag('fold-weight') ?? TUNING.foldWeight

const who = [0, 1, 2, 3].map(() => ({ place: [0, 0, 0, 0], score: 0, win: 0, dealIn: 0 }))
let hands = 0
for (let g = FROM; g < FROM + N; g++) {
  const rng = new Rng(g * 31 + 7)
  // The evaluator's seat rotates through the four starting positions.
  let match = newMatch(g % 4)
  const styles = defaultStyles(0)
  let hand = 0
  while (!match.finished) {
    const round = new Round(roundOptions(match, 500000 + g * 64 + hand++))
    while (round.phase !== 'end') {
      if (round.phase === 'turn') {
        const seat = round.turn
        const opts = round.turnOptions()
        if (seat !== 0 || BOT) {
          round.playTurn(botTurn(round, opts, styles[seat], rng))
          continue
        }
        if (opts.canTsumo) round.playTurn({ type: 'tsumo' })
        else if (round.players[0].riichi) round.playTurn({ type: 'discard', tile: opts.discards[0] })
        else {
          const a = analyzeTurn(round.observe(0), opts)
          round.playTurn({ type: 'discard', tile: a.best.tile, riichi: a.best.riichi })
        }
      } else {
        const responses: Partial<Record<number, CallAction>> = {}
        for (const o of round.callOptions()) {
          if (o.seat !== 0 || BOT_CALLS) {
            responses[o.seat] = o.seat === 0 && o.ron ? { type: 'ron' } : botCall(round, o, styles[o.seat], rng)
            continue
          }
          const b = analyzeCall(round.observe(0), o).best
          responses[0] =
            b.action === 'pon' || b.action === 'chii'
              ? { type: b.action, tiles: [b.tiles[0], b.tiles[1]] }
              : b.action === 'ron'
                ? { type: 'ron' }
                : b.action === 'minkan'
                  ? { type: 'minkan' }
                  : { type: 'pass' }
        }
        round.resolveCalls(responses)
      }
    }
    hands++
    for (const w of round.result!.wins) {
      who[w.seat].win++
      if (w.from !== null) who[w.from].dealIn++
    }
    match = applyRound(match, round)
  }
  const place = placements(match)
  for (let s = 0; s < 4; s++) {
    who[s].place[place[s] - 1]++
    who[s].score += match.scores[s]
  }
}
if (JSON_OUT) {
  console.log(JSON.stringify({ n: N, hands, who }))
  process.exit(0)
}
console.log(`${N} hanchan, ${hands} hands`)
console.log('seat       avg place   1st    2nd    3rd    4th   avg score   win/hand  deal-in/hand')
who.forEach((w, s) => {
  const avg = w.place.reduce((sum, n, i) => sum + n * (i + 1), 0) / N
  const pct = (x: number, d: number): string => ((100 * x) / d).toFixed(1).padStart(5) + '%'
  console.log((s === 0 ? 'seat 0   ' : `bot ${s}    `).padEnd(10), avg.toFixed(3).padStart(8), ' ', ...w.place.map((n) => pct(n, N)), ' ', String(Math.round(w.score / N)).padStart(7), '   ', pct(w.win, hands), '  ', pct(w.dealIn, hands))
})
