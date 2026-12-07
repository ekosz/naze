/**
 * Is the evaluator a good teacher? Seat 0 plays the evaluator's best move every
 * time against the three bots. If its advice is sound it should win more, deal
 * in less, and come out ahead on points.
 */
import { botCall, botTurn } from '../src/ai/bot'
import { defaultStyles } from '../src/ai/driver'
import { analyzeCall, analyzeTurn } from '../src/ai/evaluate'
import { TUNING } from '../src/ai/params'
import { type CallAction, Round } from '../src/engine/game'
import { Rng } from '../src/engine/rng'

const N = Number(process.argv[2] ?? 200)
/** --from=K: first seed offset, so several processes can share the work. */
const FROM = Number(process.argv.find((a) => a.startsWith('--from='))?.slice(7) ?? 0)
const JSON_OUT = process.argv.includes('--json')
const flag = (name: string): number | undefined => {
  const v = process.argv.find((a) => a.startsWith(`--${name}=`))
  return v === undefined ? undefined : Number(v.split('=')[1])
}
TUNING.callMargin = flag('call-margin') ?? TUNING.callMargin
TUNING.riskWeight = flag('risk-weight') ?? TUNING.riskWeight
TUNING.reserveWeight = flag('reserve-weight') ?? TUNING.reserveWeight
TUNING.foldWeight = flag('fold-weight') ?? TUNING.foldWeight
/** --no-call: the evaluator never calls. --bot-calls: it calls when the bot policy would. */
const NO_CALL = process.argv.includes('--no-call')
const BOT_CALLS = process.argv.includes('--bot-calls')
/** --bot-discards: seat 0 discards like a bot (baseline for the comparison). */
const BOT_DISCARDS = process.argv.includes('--bot-discards')
const who = [0, 1, 2, 3].map(() => ({ win: 0, dealIn: 0, riichi: 0, called: 0, points: 0, tenpai: 0, winPts: 0, folds: 0 }))
let draws = 0
let ms = 0
let decisions = 0
let maxMs = 0
const t0 = performance.now()
for (let g = FROM; g < FROM + N; g++) {
  const round = new Round({ seed: 9000 + g })
  const styles = defaultStyles(0)
  const rng = new Rng(g * 31 + 7)
  while (round.phase !== 'end') {
    if (round.phase === 'turn') {
      const seat = round.turn
      const opts = round.turnOptions()
      if (seat !== 0 || BOT_DISCARDS) {
        round.playTurn(botTurn(round, opts, styles[seat], rng))
        continue
      }
      if (opts.canTsumo) {
        round.playTurn({ type: 'tsumo' })
        continue
      }
      if (round.players[0].riichi) {
        round.playTurn({ type: 'discard', tile: opts.discards[0] })
        continue
      }
      const a = analyzeTurn(round.observe(0), opts)
      ms += a.ms
      maxMs = Math.max(maxMs, a.ms)
      decisions++
      if (a.best.plan === 'fold') who[0].folds++
      round.playTurn({ type: 'discard', tile: a.best.tile, riichi: a.best.riichi })
    } else {
      const responses: Partial<Record<number, CallAction>> = {}
      for (const o of round.callOptions()) {
        if (o.seat !== 0) {
          responses[o.seat] = botCall(round, o, styles[o.seat], rng)
          continue
        }
        if (NO_CALL || BOT_CALLS) {
          responses[0] = o.ron ? { type: 'ron' } : NO_CALL ? { type: 'pass' } : botCall(round, o, styles[0], rng)
          continue
        }
        const a = analyzeCall(round.observe(0), o)
        ms += a.ms
        maxMs = Math.max(maxMs, a.ms)
        decisions++
        const b = a.best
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
  const r = round.result!
  if (r.type === 'ryuukyoku') draws++
  for (let s = 0; s < 4; s++) {
    const p = round.players[s]
    who[s].points += p.score - 25000
    if (p.riichi) who[s].riichi++
    if (p.melds.some((m) => m.type !== 'ankan')) who[s].called++
    if (r.tenpai[s]) who[s].tenpai++
    for (const w of r.wins) {
      if (w.seat === s) {
        who[s].win++
        who[s].winPts += w.payment.total
      }
      if (w.from === s) who[s].dealIn++
    }
  }
}
if (JSON_OUT) {
  console.log(JSON.stringify({ n: N, draws, decisions, ms, who }))
  process.exit(0)
}
const pct = (x: number): string => ((100 * x) / N).toFixed(1).padStart(5) + '%'
console.log(`${N} hands in ${((performance.now() - t0) / 1000).toFixed(0)}s; evaluator: ${decisions} decisions, ${(ms / decisions).toFixed(0)} ms each, slowest ${maxMs.toFixed(0)} ms; ryuukyoku ${pct(draws)}`)
console.log('seat        win  deal-in  riichi  called  tenpai@draw  avg win  points/hand')
who.forEach((w, s) => {
  console.log(
    (s === 0 ? 'evaluator' : `bot ${s}    `).padEnd(10),
    pct(w.win), pct(w.dealIn), '', pct(w.riichi), pct(w.called), '   ', pct(w.tenpai), '  ', String(Math.round(w.winPts / Math.max(1, w.win))).padStart(6), '  ', (w.points / N).toFixed(0).padStart(6),
    s === 0 ? `  (best move was a fold ${((100 * w.folds) / decisions).toFixed(0)}% of the time)` : '',
  )
})
