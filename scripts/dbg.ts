// Where does the evaluator's choice differ from plain "widest hand"?
import { botCall, botTurn } from '../src/ai/bot'
import { defaultStyles } from '../src/ai/driver'
import { analyzeTurn } from '../src/ai/evaluate'
import { type CallAction, Round } from '../src/engine/game'
import { Rng } from '../src/engine/rng'
import { kindStr, tilesStr } from '../src/engine/tiles'

const t = { n: 0, calm: 0, back: 0, narrower: 0, tenpaiChance: 0, riichi: 0, dama: 0, backFromTenpai: 0, lostUke: 0 }
let shown = 0
for (let g = 0; g < 80; g++) {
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
      t.n++
      const riichiOut = a.threats.some((x) => x.kind === 'riichi')
      if (!riichiOut) {
        t.calm++
        const same = a.candidates.filter((c) => c.shanten === a.shanten)
        const widest = Math.max(...same.map((c) => c.ukeire))
        if (a.shanten === 0) {
          t.tenpaiChance++
          if (b.shanten === 0 && b.riichi) t.riichi++
          else if (b.shanten === 0) t.dama++
          else t.backFromTenpai++
          if (false) {
            shown++
            console.log(`\nhand ${g} turn ${a.view.turn}: ${tilesStr(round.players[0].hand)} wall ${round.wall.length} | ${a.threats.map((x) => `${x.kind}:${(x.tenpai * 100).toFixed(0)}%`).join(' ')}`)
            for (const c of a.candidates.slice(0, 4)) console.log(`   ${kindStr(c.kind)}${c.riichi ? ' RIICHI' : ''} sh${c.shanten} uke${c.ukeire} win ${(c.winProb * 100).toFixed(1)}% x${c.winPoints.toFixed(0)} atk ${c.attack.toFixed(0)} tp ${c.tenpaiAtDraw.toFixed(2)} stick ${c.stick.toFixed(0)} fut ${c.futureRisk.toFixed(0)} push ${c.pushValue.toFixed(0)} fold ${c.foldValue.toFixed(0)} EV ${c.ev.toFixed(0)} [${c.plan}/${c.mode}]`)
          }
        } else if (b.shanten > a.shanten || b.ukeire < widest - 3) {
          if (b.shanten > a.shanten) t.back++
          else { t.narrower++; t.lostUke += widest - b.ukeire }
          if (shown < 12 && g % 3 === 0) {
            shown++
            const w = same.find((c) => c.ukeire === widest)!
            console.log(`\nhand ${g} turn ${a.view.turn} sh${a.shanten}: ${tilesStr(round.players[0].hand)} dora ${a.view.doraKinds.map(kindStr)} | ${a.threats.map((x) => `${x.kind}:${(x.tenpai * 100).toFixed(0)}%/${x.value.toFixed(0)}`).join(' ')}`)
            for (const c of [b, w]) console.log(`   ${kindStr(c.kind)}${c.riichi ? ' RIICHI' : ''} sh${c.shanten} uke${c.ukeire} win ${(c.winProb * 100).toFixed(1)}% x${c.winPoints.toFixed(0)} atk ${c.attack.toFixed(0)} tp ${c.tenpaiAtDraw.toFixed(2)} stick ${c.stick.toFixed(0)} fut ${c.futureRisk.toFixed(0)} deal ${c.dealInCost.toFixed(0)} res ${c.reserve.toFixed(0)} flex ${c.flex.toFixed(0)} push ${c.pushValue.toFixed(0)} fold ${c.foldValue.toFixed(0)} EV ${c.ev.toFixed(0)} [${c.plan}/${c.mode}${c.wantsToCall ? '*' : ''}]`)
          }
        }
      }
      round.playTurn({ type: 'discard', tile: b.tile, riichi: b.riichi })
    } else {
      const responses: Partial<Record<number, CallAction>> = {}
      for (const o of round.callOptions()) responses[o.seat] = o.seat === 0 ? (o.ron ? { type: 'ron' } : { type: 'pass' }) : botCall(round, o, styles[o.seat], rng)
      round.resolveCalls(responses)
    }
  }
}
console.log(t)
