/** Bot-vs-bot games: checks engine invariants and prints table statistics. */
import { defaultStyles, stepTable, type Table } from '../src/ai/driver'
import { Round } from '../src/engine/game'
import { Rng } from '../src/engine/rng'

const N = Number(process.argv[2] ?? 2000)
const stat = { tsumo: 0, ron: 0, draw: 0, riichi: 0, called: 0, winPts: 0, wins: 0, dealIn: 0, turns: 0, dealerWins: 0, riichiWins: 0, openWins: 0, damaWins: 0, han: new Map<number, number>(), yaku: new Map<string, number>(), kan: 0, tenpaiAtDraw: 0, riichiDealIn: 0, riichiHands: 0 }
const t0 = performance.now()
for (let g = 0; g < N; g++) {
  const round = new Round({ seed: 1000 + g })
  const table: Table = { round, human: -1, styles: defaultStyles(-1), rng: new Rng(g * 7 + 1) }
  let steps = 0
  while (stepTable(table)) {
    if (++steps > 2000) throw new Error(`round ${g} did not end`)
    // conservation of tiles
    const tracked = round.wall.length + round.rinshan.length + 10 + round.kanCount +
      round.players.reduce((n, p) => n + p.hand.length + p.melds.reduce((m, x) => m + x.tiles.length, 0) + p.discards.filter((d) => !d.called).length, 0)
    if (tracked !== 136) throw new Error(`round ${g}: ${tracked} tiles`)
    if (round.phase !== 'end') for (const [s, p] of round.players.entries()) {
      const size = p.hand.length + p.melds.length * 3
      const mine = round.phase === 'turn' && round.turn === s
      if (size !== (mine ? 14 : 13)) throw new Error(`round ${g}: seat ${s} holds ${size}`)
    }
  }
  const r = round.result!
  const total = round.players.reduce((n, p) => n + p.score, 0) + round.kyoutaku * 1000
  if (total !== 100000) throw new Error(`round ${g}: points ${total}`)
  stat.turns += round.discardCount
  stat.kan += round.kanCount
  for (const p of round.players) {
    if (p.riichi) stat.riichi++
    if (p.melds.some((m) => m.type !== 'ankan')) stat.called++
  }
  if (r.type === 'ryuukyoku') { stat.draw++; stat.tenpaiAtDraw += r.tenpai.filter(Boolean).length }
  else {
    if (r.type === 'tsumo') stat.tsumo++; else stat.ron++
    for (const w of r.wins) {
      stat.wins++
      stat.winPts += w.payment.total
      if (w.seat === round.dealer) stat.dealerWins++
      const p = round.players[w.seat]
      if (p.riichi) stat.riichiWins++
      else if (p.melds.some((m) => m.type !== 'ankan')) stat.openWins++
      else stat.damaWins++
      stat.han.set(Math.min(13, w.result.han), (stat.han.get(Math.min(13, w.result.han)) ?? 0) + 1)
      for (const y of w.result.yaku) stat.yaku.set(y.id, (stat.yaku.get(y.id) ?? 0) + 1)
      if (w.from !== null) { stat.dealIn++; if (p.riichi) stat.riichiDealIn++ }
    }
  }
}
const ms = performance.now() - t0
const pct = (x: number, d: number) => ((100 * x) / d).toFixed(1) + '%'
console.log(`${N} hands in ${(ms / 1000).toFixed(1)}s (${(ms / N).toFixed(1)} ms/hand)`)
console.log(`ends: tsumo ${pct(stat.tsumo, N)}  ron ${pct(stat.ron, N)}  ryuukyoku ${pct(stat.draw, N)}   (real: ~27% / ~58% / ~15%)`)
console.log(`per player: win ${pct(stat.wins, N * 4)}  deal-in ${pct(stat.dealIn, N * 4)}  riichi ${pct(stat.riichi, N * 4)}  called ${pct(stat.called, N * 4)}   (real: ~22% / ~13% / ~18% / ~33%)`)
console.log(`avg win ${(stat.winPts / stat.wins).toFixed(0)} pts (real ~6500); discards/hand ${(stat.turns / N).toFixed(1)}; kans/hand ${(stat.kan / N).toFixed(2)}; tenpai at draw ${(stat.tenpaiAtDraw / Math.max(1, stat.draw)).toFixed(2)}`)
console.log(`winners: riichi ${pct(stat.riichiWins, stat.wins)} open ${pct(stat.openWins, stat.wins)} dama ${pct(stat.damaWins, stat.wins)}`)
console.log('han:', [...stat.han].sort((a, b) => a[0] - b[0]).map(([h, n]) => `${h}:${pct(n, stat.wins)}`).join(' '))
console.log('yaku:', [...stat.yaku].sort((a, b) => b[1] - a[1]).map(([y, n]) => `${y} ${pct(n, stat.wins)}`).join(', '))
