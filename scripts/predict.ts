/**
 * Does the evaluator's own forecast come true? Plays hands with the evaluator
 * in seat 0 and, for every discard decision, writes one line: what it expected
 * of its chosen move (chance to win, chance this tile deals in, expected
 * points) and what happened. `--summary` reads such lines on stdin and prints
 * forecast against outcome, which shows where the model is off and in which
 * direction, without needing a second version to compare with.
 *
 *   scripts/predict-parallel.sh 110 28          # 3,080 hands, summary printed
 *   tsx scripts/predict.ts 200 --offset=0 > rows.csv
 *   cat rows*.csv | tsx scripts/predict.ts --summary
 */
import { readFileSync } from 'node:fs'
import { TUNING } from '../src/ai/params'
import { Round } from '../src/engine/game'
import { arg, has, playRound, progress, setKnobs } from './play'

// hand, shanten, turn, fold, riichi declared, strongest threat (0 quiet, 1 open, 2 riichi),
// forecast win, forecast points, forecast deal-in on this tile, forecast deal-in at all,
// then: won, dealt in, points, dealt in on this tile, hand is open
const THREAT = ['no visible threat', 'open hand', 'riichi']

if (has('summary')) {
  type B = { n: number; win: number; won: number; ev: number; pts: number; pts2: number; any: number; dealt: number; now: number; dealtNow: number }
  const by = new Map<string, B>()
  const add = (key: string, r: number[]): void => {
    const b = by.get(key) ?? { n: 0, win: 0, won: 0, ev: 0, pts: 0, pts2: 0, any: 0, dealt: 0, now: 0, dealtNow: 0 }
    b.n++
    b.win += r[6]
    b.ev += r[7]
    b.now += r[8]
    b.any += r[9]
    b.won += r[10]
    b.dealt += r[11]
    b.pts += r[12]
    b.pts2 += (r[12] - r[7]) ** 2
    b.dealtNow += r[13]
    by.set(key, b)
  }
  const hands = new Set<number>()
  for (const line of readFileSync(0, 'utf8').split('\n')) {
    if (!line || line.startsWith('{')) continue
    const r = line.split(',').map(Number)
    hands.add(r[0])
    const plan = r[3] ? 'fold' : 'push'
    add(`1 ${plan}, ${r[1]}-shanten`, r)
    add(`2 ${plan}, turn ${String(3 * Math.floor(r[2] / 3)).padStart(2)}+`, r)
    add(`3 ${plan}, ${THREAT[r[5]]}`, r)
    if (!r[3] && r[1] >= 2) add(`7 push, ${r[14] ? 'open' : 'closed'}, ${Math.min(4, r[1])}${r[1] >= 4 ? '+' : ''}-shanten, ${r[2] <= 4 ? 'turn 1-4' : r[2] <= 8 ? 'turn 5-8' : r[2] <= 12 ? 'turn 9-12' : 'turn 13+'}`, r)
    if (r[4]) add('4 riichi declared', r)
    if (!r[3] && r[1] === 0 && !r[4]) add('4 tenpai, no riichi', r)
    add(`5 all ${plan}`, r)
    add('6 all', r)
  }
  console.log(`${hands.size} hands. Each row: decisions of one kind; what the evaluator forecast for its own choice, and what happened.`)
  console.log('"this tile" is the chance the discard itself deals in; "points" is for the whole hand, +/- one standard error.\n')
  console.log('case'.padEnd(40), 'decisions'.padStart(9), ' win: forecast', 'actual'.padStart(7), '  this tile: forecast', 'actual'.padStart(7), '  points: forecast', 'actual'.padStart(7), '+/-'.padStart(5))
  let group = ''
  for (const key of [...by.keys()].sort()) {
    const b = by.get(key)!
    if (b.n < 60) continue
    if (key[0] !== group && group) console.log()
    group = key[0]
    const pct = (x: number, d = 1): string => ((100 * x) / b.n).toFixed(d) + '%'
    // Decisions of one hand share its outcome, so the error is per hand, roughly 12 decisions each.
    const se = Math.sqrt(b.pts2 / b.n / Math.max(1, b.n / 12))
    console.log(key.slice(2).padEnd(40), String(b.n).padStart(9), pct(b.win).padStart(14), pct(b.won).padStart(7), pct(b.now, 2).padStart(21), pct(b.dealtNow, 2).padStart(7), (b.ev / b.n).toFixed(0).padStart(18), (b.pts / b.n).toFixed(0).padStart(7), se.toFixed(0).padStart(5))
  }
} else {
  const N = Number(process.argv[2] ?? 100)
  const FROM = Number(arg('from') ?? 0) + Number(arg('offset') ?? 0)
  setKnobs({ ...TUNING }, arg('knobs'))
  for (let g = FROM; g < FROM + N; g++) {
    if ((g - FROM) % 5 === 0) progress(g - FROM, N)
    const rows: number[][] = []
    const at: number[] = []
    const round = new Round({ seed: 9000 + g })
    const h = playRound(round, { discards: 'evaluator', calls: 'evaluator' }, (a) => {
      const c = a.best
      const folding = c.plan === 'fold'
      // Chance of dealing in with a later discard, read off the points the lookahead set aside for it.
      const worst = Math.max(1, ...a.threats.map((t) => t.value))
      const later = folding ? 0 : Math.min(1, c.futureRisk / worst)
      const threat = a.threats.some((t) => t.kind === 'riichi') ? 2 : a.threats.some((t) => t.kind === 'open') ? 1 : 0
      at.push(round.players[0].discards.length)
      rows.push([g, c.shanten, a.view.turn, folding ? 1 : 0, c.riichi ? 1 : 0, threat, folding ? 0 : c.winProb, c.ev, c.dealIn, c.dealIn + (1 - c.dealIn) * later, a.view.meldCount > 0 ? 1 : 0])
    })
    const last = round.players[0].discards.length - 1
    rows.forEach((r, i) => console.log([...r.slice(0, 10), h.win[0] ? 1 : 0, h.dealIn[0] ? 1 : 0, h.points[0], h.dealIn[0] && at[i] === last ? 1 : 0, r[10]].join(',')))
  }
  progress(N, N)
}
