import { analyzeTurn } from '../src/ai/evaluate'
import { scenario } from '../src/ai/scenario'
import { kindStr, tilesStr } from '../src/engine/tiles'
const { obs, opts } = scenario({ hand: '2468m1357p2468s1z5m', indicators: '9m', turn: 9, discards: { 2: '2z3z4z9m1s9p1z7z*', 0: '1z' } })
console.log(obs.discards.map((d) => tilesStr(d.map((x) => x.tile))), obs.riichi, 'wall', obs.wallRemaining)
const a = analyzeTurn(obs, opts)
console.log(a.threats.map((t) => `${t.seat} ${t.kind} tenpai ${t.tenpai} value ${t.value.toFixed(0)}`))
for (const c of a.candidates.filter((c) => ['1z', '6m', '1p'].includes(kindStr(c.kind)))) {
  console.log(kindStr(c.kind), 'ev', c.ev.toFixed(0), 'plan', c.plan, 'deal', c.dealIn.toFixed(3), c.dealInCost.toFixed(0), 'push', c.pushValue.toFixed(0), 'fold', c.foldValue.toFixed(0), c.risks.map((r) => `${r.seat}:${r.prob.toFixed(3)} ${r.safety.label}`).join(' | '))
}
