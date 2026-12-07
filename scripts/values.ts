/**
 * Calibration of the two other things a deal-in cost is built from: how often
 * an opponent is tenpai, and what their hand costs. Plays bot-vs-bot hands and
 * compares, from the point of view of the player about to discard,
 *   - the model's chance that each opponent is tenpai with how often they are;
 *   - the model's cost of a deal-in with what the ron really paid;
 *   - for open and silent hands that are tenpai, the model's chance that a
 *     tile is one of their winning tiles with how often it is.
 *
 *   tsx scripts/values.ts [hands]
 */
import { type Threat, assessThreats, classify } from '../src/ai/danger'
import { defaultStyles, stepTable, type Table } from '../src/ai/driver'
import { type View, makeView } from '../src/ai/view'
import { Round } from '../src/engine/game'
import { isHonor, kindOf } from '../src/engine/tiles'

const N = Number(process.argv[2] ?? 3000)
type Bucket = { n: number; model: number; actual: number }
const tenpai = new Map<string, Bucket>()
const value = new Map<string, Bucket>()
const hit = new Map<string, Bucket>()
const add = (m: Map<string, Bucket>, key: string, model: number, actual: number): void => {
  const b = m.get(key) ?? { n: 0, model: 0, actual: 0 }
  b.n++
  b.model += model
  b.actual += actual
  m.set(key, b)
}
for (let g = 0; g < N; g++) {
  const round = new Round({ seed: 70000 + g })
  const table: Table = { round, human: -1, styles: defaultStyles(-1) }
  let last: { view: View; threats: Threat[]; seat: number } | null = null
  do {
    if (round.phase !== 'turn') continue
    const seat = round.turn
    const view = makeView(round.observe(seat))
    const threats = assessThreats(view)
    last = { view, threats, seat }
    const turn = Math.min(18, 3 * Math.floor(view.turn / 3))
    for (const t of threats) {
      if (t.kind === 'riichi') continue
      const melds = round.players[t.seat].melds.filter((m) => m.type !== 'ankan').length
      const waits = new Set(round.waits(t.seat))
      add(tenpai, `${t.kind} ${t.kind === 'open' ? `${melds} melds ` : ''}turn ${String(turn).padStart(2)}+`, t.tenpai, waits.size > 0 ? 1 : 0)
      if (!waits.size) continue
      for (let k = 0; k < 34; k++) {
        if (t.genbutsu[k] || (view.counts[k] === 0 && view.live[k] === 0)) continue
        const c = classify(view, t, k)
        const n = (k % 9) + 1
        const group = isHonor(k) ? 'honor' : n === 1 || n === 9 ? '1-9' : n === 2 || n === 8 ? '2-8' : n === 3 || n === 7 ? '3-7' : '4-5-6'
        add(hit, `${t.kind} ${isHonor(k) ? 'honor' : `${c.id} ${group}`}`, t.hit[k], waits.has(k) ? 1 : 0)
        add(hit, `${t.kind} all tiles`, t.hit[k], waits.has(k) ? 1 : 0)
      }
    }
  } while (stepTable(table))
  const res = round.result
  if (!res || res.type !== 'ron' || !last) continue
  const loser = res.deltas.findIndex((d) => d < 0)
  if (loser !== last.seat) continue
  const tile = round.players[loser].discards.at(-1)!.tile
  for (const w of res.wins) {
    const t = last.threats.find((x) => x.seat === w.seat)
    if (!t) continue
    add(value, `${t.kind}${t.isDealer ? ' dealer' : ''}`, t.value * (1 + 0.45 * last.view.doraValue[kindOf(tile)]), w.payment.ron)
    add(value, 'all', t.value * (1 + 0.45 * last.view.doraValue[kindOf(tile)]), w.payment.ron)
  }
}
const show = (title: string, m: Map<string, Bucket>, scale: number, digits: number): void => {
  console.log(`\n${title}`)
  console.log('case'.padEnd(26), 'samples'.padStart(8), 'model'.padStart(9), 'actual'.padStart(9), 'model/actual'.padStart(14))
  for (const key of [...m.keys()].sort()) {
    const b = m.get(key)!
    if (b.n < 100) continue
    console.log(key.padEnd(26), String(b.n).padStart(8), ((scale * b.model) / b.n).toFixed(digits).padStart(9), ((scale * b.actual) / b.n).toFixed(digits).padStart(9), (b.model / Math.max(1e-9, b.actual)).toFixed(2).padStart(14))
  }
}
show('Chance an opponent is tenpai, % (seen by the player to move)', tenpai, 100, 1)
show('Cost of a deal-in, points (model before the discard, against what the ron paid)', value, 1, 0)
show('Chance a tile is a winning tile of a tenpai hand that has not declared riichi, %', hit, 100, 2)
