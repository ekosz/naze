// Examples where the evaluator keeps a narrower hand than the widest available (nobody attacking).
import { botCall, botTurn } from '../src/ai/bot'
import { defaultStyles } from '../src/ai/driver'
import { analyzeTurn } from '../src/ai/evaluate'
import { type CallAction, Round } from '../src/engine/game'
import { Rng } from '../src/engine/rng'
import { kindStr, kindsStr, tilesStr } from '../src/engine/tiles'

let shown = 0
for (let g = 0; g < 60 && shown < 14; g++) {
  const round = new Round({ seed: 9000 + g })
  const styles = defaultStyles(0)
  const rng = new Rng(g * 31 + 7)
  while (round.phase !== 'end') {
    if (round.phase === 'turn') {
      const seat = round.turn
      const opts = round.turnOptions()
      if (seat !== 0) { round.playTurn(botTurn(round, opts, styles[seat], rng)); continue }
      if (opts.canTsumo) { round.playTurn({ type: 'tsumo' }); continue }
      if (round.players[0].riichi) { round.playTurn({ type: 'discard', tile: opts.discards[0] }); continue }
      const a = analyzeTurn(round.observe(0), opts)
      const b = a.best
      const calm = !a.threats.some((x) => x.kind === 'riichi' || x.tenpai > 0.3)
      const same = a.candidates.filter((c) => c.shanten === a.shanten)
      const widest = same.reduce((m, c) => (c.ukeire > m.ukeire ? c : m), same[0])
      if (calm && b.shanten === a.shanten && a.shanten >= 1 && b.ukeire <= widest.ukeire - 4 && shown < 14 && g % 2 === 0) {
        shown++
        console.log(`\nhand ${g} turn ${a.view.turn} sh${a.shanten}: ${tilesStr(round.players[0].hand)} dora ${a.view.doraKinds.map(kindStr)} wind ${kindStr(a.view.jikaze)}`)
        for (const c of [b, widest]) console.log(`   ${kindStr(c.kind)} uke${c.ukeire} [${kindsStr(c.accept)}] win ${(c.winProb * 100).toFixed(1)}% x${c.winPoints.toFixed(0)} next ${c.node.nextUkeire.toFixed(1)} good ${(c.node.goodShape * 100).toFixed(0)}% flex ${c.flex.toFixed(0)}(${c.flexTiles}) res ${c.reserve.toFixed(0)} push ${c.pushValue.toFixed(0)} EV ${c.ev.toFixed(0)} [${c.mode}${c.wantsToCall ? '*' : ''}] ${[...c.node.yaku].filter(([, v]) => v > 0.15).map(([k, v]) => `${k}:${v.toFixed(2)}`).join(' ')}`)
      }
      round.playTurn({ type: 'discard', tile: b.tile, riichi: b.riichi })
    } else {
      const responses: Partial<Record<number, CallAction>> = {}
      for (const o of round.callOptions()) responses[o.seat] = o.seat === 0 ? (o.ron ? { type: 'ron' } : { type: 'pass' }) : botCall(round, o, styles[o.seat], rng)
      round.resolveCalls(responses)
    }
  }
}
