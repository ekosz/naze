/** Print the evaluator's ranking and its explanation for a few hand-built positions. */
import { analyzeTurn } from '../src/ai/evaluate'
import { explainTurn } from '../src/ai/explain'
import { scenario, type ScenarioSpec } from '../src/ai/scenario'
import { kindStr, kindsStr } from '../src/engine/tiles'

const cases: [string, ScenarioSpec, string][] = [
  ['early: floaters', { hand: '13m4578p23699s15z7m', indicators: '9m', turn: 3 }, '5p'],
  ['six blocks', { hand: '12m4578p23799s55z6m', indicators: '9m', turn: 6 }, '4p'],
  ['2-shanten shape', { hand: '23m45678p3399s66m5s', indicators: '9m', turn: 7 }, '8p'],
  ['tenpai: riichi or dama', { hand: '234m456p23478s55z9m', indicators: '9m', turn: 7 }, '9m'],
  ['bad wait now, or go back', { hand: '234m456p24s67899s1z', indicators: '9m', turn: 8 }, '1z'],
  ['2-shanten against a riichi', { hand: '13m4578p23699s15z7m', indicators: '9m', turn: 8, discards: { 1: '1z9m9p2z1s8s3z5z*', 0: '9s' } }, '8p'],
  ['good tenpai against a riichi', { hand: '234m456p23478s55z6m', indicators: '9m', turn: 9, discards: { 1: '1z9m9p2z1s8s3z2p*' } }, '8s'],
  ['dora', { hand: '23m4578p23699s55z3p', indicators: '2p', turn: 5, seat: 1 }, '3p'],
]
const only = process.argv[2]
for (const [name, spec, pick] of cases) {
  if (only && !name.includes(only)) continue
  const { obs, opts } = scenario(spec)
  const a = analyzeTurn(obs, opts)
  console.log(`\n== ${name}: ${spec.hand}  (${a.ms.toFixed(0)} ms, shanten ${a.shanten})`)
  for (const c of a.candidates.slice(0, 6)) {
    console.log(
      `  ${kindStr(c.kind)}${c.aka ? 'r' : ''}${c.riichi ? ' RIICHI' : ''}`.padEnd(12),
      `sh${c.shanten} uke${String(c.ukeire).padStart(2)} win ${(c.winProb * 100).toFixed(1).padStart(5)}% x${c.winPoints.toFixed(0).padStart(6)}`,
      `deal ${(c.dealIn * 100).toFixed(1)}%/${c.dealInCost.toFixed(0)} fut ${c.futureRisk.toFixed(0)} push ${c.pushValue.toFixed(0)} fold ${c.foldValue.toFixed(0)} EV ${c.ev.toFixed(0)} [${c.plan}/${c.mode}${c.wantsToCall ? '*' : ''}] -${c.loss.toFixed(0)} ${c.grade}`,
      c.shanten === 0 ? 'waits ' + c.node.waits.map((w) => `${kindStr(w.kind)}x${w.live}`).join(' ') : kindsStr(c.accept),
    )
  }
  const chosen = a.candidates.find((c) => kindStr(c.kind) === pick && !c.riichi)!
  const e = explainTurn(a, chosen)
  console.log(`  -- you play ${pick}: ${e.headline}`)
  for (const p of e.points) console.log(`     * ${p.title}: ${p.text}`)
}
