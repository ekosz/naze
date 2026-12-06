/**
 * Calibration: does the danger model predict what actually happens?
 *
 * Plays bot-vs-bot hands. Each time a riichi is on the table, takes another
 * player's point of view and, for every tile kind that is not genbutsu, records
 * the model's deal-in probability and whether the tile really is a winning tile
 * of the riichi hand. Prints both by safety category, next to the published
 * figures for Tenhou 鳳凰卓 (koba::blog, right after the riichi; nisi, by turn).
 */
import { assessThreats, classify } from '../src/ai/danger'
import { defaultStyles, stepTable, type Table } from '../src/ai/driver'
import { makeView } from '../src/ai/view'
import { Round } from '../src/engine/game'
import { Rng } from '../src/engine/rng'
import { isHonor } from '../src/engine/tiles'

const N = Number(process.argv[2] ?? 3000)
type Bucket = { n: number; model: number; actual: number }
const fresh = new Map<string, Bucket>()
const late = new Map<string, Bucket>()
const add = (m: Map<string, Bucket>, key: string, model: number, actual: boolean): void => {
  const b = m.get(key) ?? { n: 0, model: 0, actual: 0 }
  b.n++
  b.model += model
  if (actual) b.actual++
  m.set(key, b)
}
const PUBLISHED: Record<string, string> = {
  'honor 0 seen elsewhere': '4.29', 'honor 1 seen elsewhere': '2.11', 'honor 2 seen elsewhere': '0.28',
  'suji 1-9': '2.02', 'suji 2-8': '3.50', 'suji 3-7': '4.62', 'nakasuji 4-5-6': '2.81', 'katasuji 4-5-6': '7.10',
  'muji 1-9': '6.65', 'muji 2-8': '7.72', 'muji 3-7': '8.42', 'muji 4-5-6': '11.56', 'kabe': '~3.0',
}
const LATE: Record<string, string> = {
  'honor 0 seen elsewhere': '7.7', 'honor 1 seen elsewhere': '3.3', 'honor 2 seen elsewhere': '0.34', 'suji 1-9': '1.7', 'suji 2-8': '4.6', 'suji 3-7': '4.6', 'nakasuji 4-5-6': '2.8',
  'katasuji 4-5-6': '9.8', 'muji 1-9': '8.3', 'muji 2-8': '10.6', 'muji 3-7': '10.6', 'muji 4-5-6': '17.8',
}

for (let g = 0; g < N; g++) {
  const round = new Round({ seed: 50000 + g })
  const table: Table = { round, human: -1, styles: defaultStyles(-1), rng: new Rng(g * 13 + 5) }
  let sampledFresh = false
  let sampledLate = false
  while (stepTable(table)) {
    if (round.phase !== 'turn') continue
    const riichiSeats = round.players.map((p, s) => (p.riichi ? s : -1)).filter((s) => s >= 0)
    if (riichiSeats.length !== 1) continue
    const r = riichiSeats[0]
    const since = round.players[r].discards.length - round.players[r].discards.findIndex((d) => d.riichi) - 1
    const isFresh = since === 0 && !sampledFresh
    const isLate = since >= 4 && !sampledLate
    if (!isFresh && !isLate) continue
    const viewer = round.turn
    if (viewer === r) continue
    if (isFresh) sampledFresh = true
    else sampledLate = true
    const view = makeView(round.observe(viewer))
    const threat = assessThreats(view).find((t) => t.seat === r)!
    const waits = new Set(round.waits(r))
    for (let k = 0; k < 34; k++) {
      if (threat.genbutsu[k]) continue
      // Only tiles that could be thrown: I hold one, or one is still unseen.
      if (view.counts[k] === 0 && view.live[k] === 0) continue
      const c = classify(view, threat, k)
      let key: string
      if (isHonor(k)) key = `honor ${4 - view.live[k] - view.counts[k]} seen elsewhere`
      else {
        const n = (k % 9) + 1
        const group = n === 1 || n === 9 ? '1-9' : n === 2 || n === 8 ? '2-8' : n === 3 || n === 7 ? '3-7' : '4-5-6'
        key = c.id === 'kabe' ? 'kabe' : `${c.id} ${group}`
      }
      add(isFresh ? fresh : late, key, threat.hit[k], waits.has(k))
    }
  }
}
const show = (title: string, m: Map<string, Bucket>, pub: Record<string, string>): void => {
  console.log(`\n${title}`)
  console.log('category'.padEnd(20), 'samples'.padStart(8), 'model %'.padStart(9), 'actual %'.padStart(9), '  published %')
  for (const key of [...m.keys()].sort()) {
    const b = m.get(key)!
    if (b.n < 200) continue
    console.log(key.padEnd(20), String(b.n).padStart(8), ((100 * b.model) / b.n).toFixed(2).padStart(9), ((100 * b.actual) / b.n).toFixed(2).padStart(9), '  ' + (pub[key] ?? ''))
  }
}
show('Right after the riichi (published: koba::blog, 鳳凰卓 2019)', fresh, PUBLISHED)
show('Four or more turns after the riichi (published: nisi, 鳳凰卓, turn 14 row)', late, LATE)
