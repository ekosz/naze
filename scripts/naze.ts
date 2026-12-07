/**
 * Command-line front end to the headless API (src/api.ts). Prints JSON.
 *
 *   pnpm naze play --seed 42                       deal hand 42 and stop at my first decision
 *   pnpm naze play --seed 42 --actions 1z,best     give answers, see the next decision
 *   pnpm naze play --seed 42 --auto                play the whole hand with the evaluator's choices
 *   pnpm naze analyze --hand 123m456p789s1122z5m [--indicators 3p] [--turn 6]
 *                     [--discards '1:1z9m5z*'] [--pick 5m]
 *   pnpm naze term genbutsu                        one glossary entry
 *   pnpm naze terms                                every glossary id
 *
 * Add --brief to `play` to shorten the candidate table, --grade-all to grade every answer
 * (not just the newest).
 */
import { analyzePosition, glossary, playSession } from '../src/api'
import type { ScenarioSpec } from '../src/ai/scenario'

const args = process.argv.slice(2)
const command = args[0]
const opt = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : undefined
}
const has = (name: string): boolean => args.includes(`--${name}`)
const out = (value: unknown): void => console.log(JSON.stringify(value, null, 2))

try {
  if (command === 'play') {
    const seed = Number(opt('seed') ?? Math.floor(Math.random() * 2 ** 31))
    const actions = (opt('actions') ?? '').split(',').map((s) => s.trim()).filter(Boolean)
    const grade = has('grade-all') ? 'all' : 'last'
    let view = playSession({ seed, actions, grade })
    if (has('auto')) {
      const graded = [...view.decisions]
      while (view.pending) {
        view = playSession({ seed, actions: [...view.history, 'best'] })
        graded.push(...view.decisions)
      }
      view.decisions = graded
    }
    if (has('brief') && view.analysis) view.analysis.candidates = view.analysis.candidates.slice(0, 3)
    out(view)
  } else if (command === 'analyze') {
    const hand = opt('hand')
    if (!hand) throw new Error('analyze needs --hand')
    const spec: ScenarioSpec = { hand }
    if (opt('indicators')) spec.indicators = opt('indicators')
    if (opt('turn')) spec.turn = Number(opt('turn'))
    if (opt('seat')) spec.seat = Number(opt('seat'))
    if (opt('dealer')) spec.dealer = Number(opt('dealer'))
    if (opt('melds')) spec.melds = opt('melds')!.split(',')
    const discards: Record<number, string> = {}
    args.forEach((a, i) => {
      if (a === '--discards') {
        const [seat, tiles] = args[i + 1].split(':')
        discards[Number(seat)] = tiles
      }
    })
    if (Object.keys(discards).length) spec.discards = discards
    out(analyzePosition(spec, opt('pick')))
  } else if (command === 'term') {
    out(glossary(args[1]))
  } else if (command === 'terms') {
    out(glossary())
  } else {
    console.error('usage: pnpm naze <play|analyze|term|terms> [options]   (see the top of scripts/naze.ts)')
    process.exit(2)
  }
} catch (e) {
  console.error(JSON.stringify({ error: (e as Error).message }))
  process.exit(1)
}
