/**
 * One starting hand played out many times, to settle by play whether it should
 * be taken for 国士無双 kokushi or played as an ordinary hand. The tiles nobody
 * has seen are shuffled each time and the three computer players play as usual.
 *
 *   kokushi   throw the first tile given, then keep only terminals and honors
 *             (against a riichi, while two or more away, fold: genbutsu, honors, terminals)
 *   ordinary  throw the first tile given, then play as a computer player does
 *
 *   tsx scripts/rollout.ts <hands> [--hand=9m1124679p9s23z57z] [--draw=5s] [--indicator=7z]
 *                                  [--dealer=3] [--kokushi=6p] [--ordinary=3z]
 *
 * Seat 0 holds the hand. The defaults are the hand this was written for: eight
 * kinds and a pair at the first draw, where 20,000 hands gave kokushi
 * -1,008 +/- 30 points a hand (yakuman 1.20%) and the ordinary hand -750 +/- 19.
 * Neither line is played as well as the evaluator would play it; the figures
 * are for comparing forecasts with outcomes, not for grading by themselves.
 */
import { BOT_STYLES, botCall, botTurn } from '../src/ai/bot'
import { defaultStyles } from '../src/ai/driver'
import { type CallAction, Round, type TurnAction } from '../src/engine/game'
import { Rng } from '../src/engine/rng'
import { shantenKokushi } from '../src/engine/shanten'
import { countsOfTiles, isYaochuu, kindOf, parseTiles } from '../src/engine/tiles'

const arg = (name: string, fallback: string): string => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback
const kind = (text: string): number => 'mpsz'.indexOf(text[1]) * 9 + Number(text[0]) - 1

const N = Number(process.argv[2] ?? 2000)
const used = new Set<number>()
const mine = parseTiles(arg('hand', '9m1124679p9s23z57z'), used)
if (mine.length !== 13) throw new Error('--hand must be 13 tiles; the 14th is --draw')
const [draw] = parseTiles(arg('draw', '5s'), used)
const [indicator] = parseTiles(arg('indicator', '7z'), used)
const rest = Array.from({ length: 136 }, (_, i) => i).filter((t) => !used.has(t))
const DEALER = Number(arg('dealer', '3'))
if (DEALER === 0) throw new Error('--dealer must be 1-3: seat 0 draws second here')
const FIRST = { kokushi: arg('kokushi', '6p'), ordinary: arg('ordinary', '3z') }
const styles = defaultStyles(0)

function deal(seed: number): Round {
  const pool = new Rng(seed).shuffle([...rest])
  const dead = [pool.pop()!, pool.pop()!, pool.pop()!, pool.pop()!, indicator, ...pool.splice(0, 9)]
  // The live wall is popped from the end: 13 rounds of four tiles starting with the dealer,
  // then one draw each from the dealer round to me.
  const myTurn = (4 - DEALER) % 4
  const order: number[] = []
  for (let i = 0; i < 13; i++) for (let s = 0; s < 4; s++) order.push(s === myTurn ? mine[i] : pool.pop()!)
  for (let s = 0; s < myTurn; s++) order.push(pool.pop()!)
  order.push(draw)
  return new Round({ seed, dealer: DEALER, wall: [...dead, ...pool, ...order.reverse()] })
}

type Policy = (round: Round, first: boolean) => TurnAction

const kokushi: Policy = (round, first) => {
  const opts = round.turnOptions()
  if (opts.canTsumo) return { type: 'tsumo' }
  const hand = round.players[0].hand
  if (first) return { type: 'discard', tile: hand.find((t) => kindOf(t) === kind(FIRST.kokushi))! }
  const counts = countsOfTiles(hand)
  const riichi = round.players.map((p, s) => (s !== 0 && p.riichi ? s : -1)).filter((s) => s >= 0)
  let best = opts.discards[0]
  let bestScore = -Infinity
  for (const t of opts.discards) {
    const k = kindOf(t)
    counts[k]--
    const s = shantenKokushi(counts)
    counts[k]++
    const safe = riichi.every((r) => round.players[r].discards.some((d) => kindOf(d.tile) === k))
    // Keep kokushi as close as it can be; against a riichi, while still far, safety comes first.
    const far = shantenKokushi(countsOfTiles(hand.filter((x) => x !== round.drawn))) >= 2
    // Folding: genbutsu first, then honors, then terminals (the hand is full of them).
    const fold = safe ? 100 : k >= 27 ? 60 : isYaochuu(k) ? 40 : 0
    const score = riichi.length && far ? fold : -s * 10 + (isYaochuu(k) ? 0 : 1)
    if (score > bestScore) {
      bestScore = score
      best = t
    }
  }
  return { type: 'discard', tile: best }
}

const ordinary: Policy = (round, first) => {
  const opts = round.turnOptions()
  if (first) return { type: 'discard', tile: round.players[0].hand.find((t) => kindOf(t) === kind(FIRST.ordinary))! }
  return botTurn(round, opts, BOT_STYLES[0])
}

function play(policy: Policy, callsToo: boolean, seed: number): { points: number; win: boolean; yakuman: boolean; dealIn: boolean } {
  const round = deal(seed)
  let first = true
  for (let guard = 0; guard < 3000 && round.phase !== 'end'; guard++) {
    if (round.phase === 'turn') {
      if (round.turn === 0) {
        round.playTurn(policy(round, first))
        first = false
      } else round.playTurn(botTurn(round, round.turnOptions(), styles[round.turn]))
      continue
    }
    const responses: Partial<Record<number, CallAction>> = {}
    for (const o of round.callOptions()) {
      if (o.seat !== 0) responses[o.seat] = botCall(round, o, styles[o.seat])
      else responses[0] = o.ron ? { type: 'ron' } : callsToo ? botCall(round, o, BOT_STYLES[0]) : { type: 'pass' }
    }
    round.resolveCalls(responses)
  }
  const r = round.result!
  const w = r.wins.find((x) => x.seat === 0)
  return { points: r.deltas[0], win: !!w, yakuman: !!w && w.result.yakuman > 0, dealIn: r.wins.some((x) => x.from === 0) }
}

for (const [name, policy, calls] of [[`kokushi (${FIRST.kokushi} first)`, kokushi, false], [`ordinary (${FIRST.ordinary} first)`, ordinary, true]] as const) {
  let sum = 0, sum2 = 0, win = 0, yakuman = 0, dealIn = 0
  for (let g = 0; g < N; g++) {
    const r = play(policy, calls, 77000 + g)
    sum += r.points; sum2 += r.points ** 2
    if (r.win) win++
    if (r.yakuman) yakuman++
    if (r.dealIn) dealIn++
  }
  const mean = sum / N
  const se = Math.sqrt((sum2 / N - mean * mean) / N)
  console.log(`${name.padEnd(20)} ${N} hands: ${mean.toFixed(0)} +/- ${se.toFixed(0)} points a hand, win ${(100 * win / N).toFixed(2)}% (yakuman ${(100 * yakuman / N).toFixed(2)}%), deal-in ${(100 * dealIn / N).toFixed(1)}%`)
}
