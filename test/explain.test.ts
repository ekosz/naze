import { describe, expect, it } from 'vitest'
import { analyzePosition, playSession } from '../src/api'
import { analyzeCall, analyzeTurn } from '../src/ai/evaluate'
import { explainCall, explainDealIn, explainTurn } from '../src/ai/explain'
import { scenario } from '../src/ai/scenario'
import type { ScenarioSpec } from '../src/ai/scenario'
import { kindOf } from '../src/engine/tiles'

/** What an explanation must never say, whatever the position. */
const NONSENSE: [RegExp, string][] = [
  [/about under/, '"about under 1%"'],
  [/for about 0\b/, 'a value of 0 for a hand that does not win'],
  [/from (\S+ ?\S*) to \1[:.]/, 'a change from one thing to the same thing'],
  [/(\d+) useful tiles on average; \S+ leaves \1\./, 'two equal figures given as a difference'],
]

function check(text: string): void {
  for (const [re, what] of NONSENSE) expect(text, what).not.toMatch(re)
}

describe('explanations', () => {
  // 南3局, West seat, first discard: 東 and 北 are both guest winds here.
  const winds: ScenarioSpec = {
    hand: '338m15p3345s14z66z8s',
    indicators: '7m',
    turn: 1,
    dealer: 2,
    kyoku: 6,
    scores: [19500, 38800, 33200, 8500],
    discards: { 2: '1m', 3: '3z' },
  }

  it('values two discards that are alike in every way the same', () => {
    const r = analyzePosition(winds)
    const east = r.candidates.find((c) => c.action === '1z')!
    const north = r.candidates.find((c) => c.action === '4z')!
    expect(Math.abs(east.loss - north.loss)).toBeLessThan(10)
    expect(north.grade).toBe(east.grade)
  })

  it('under a right answer, names the move it is compared with and keeps the comparison folded', () => {
    const r = analyzePosition(winds, '4z')
    const e = r.explanation!
    expect(e.grade).toBe('best')
    expect(e.points).toHaveLength(1)
    expect(e.points[0].fold).toBe(true)
    expect(e.points[0].title).toMatch(/^Why not \[\[\w+\]\]\? The next best, about [\d,]+ points behind$/)
  })

  it('says where extra hand value comes from', () => {
    // 5m keeps the 13m with the dora 1m in it; 6s leaves the hand free to drop the 1m later.
    const e = analyzePosition({ hand: '135789m99p667s122z', indicators: '9m', turn: 6 }, '6s').explanation!
    const value = e.points.find((p) => p.title === 'Hand value')!
    expect(value.text).toMatch(/\{\{yaku:\w+\}\}|\{\{dora\}\}|han/)
    expect(value.text).not.toMatch(/in \d+% of wins against/)
  })

  it('does not put a value on a hand that will not win', () => {
    const spec = { hand: '13m4578p23699s15z7m', indicators: '9m', turn: 8, discards: { 1: '1z9m9p2z1s8s3z5z*', 0: '9s' } }
    const e = analyzePosition(spec, '8p').explanation!
    expect(e.points.some((p) => p.title === 'Fold this hand')).toBe(true)
    for (const p of e.points) check(p.text)
  })

  it('says whom a tile is safe from, and that it is not safe from the others', () => {
    // 上家 kamicha is in riichi and threw the 2p; 下家 shimocha has two sets open and did not.
    const { obs, opts } = scenario({
      hand: '227m1299p45788s66z',
      indicators: '9s',
      turn: 10,
      discards: { 3: '4z9m9s6s1z2z2p6m1s*', 1: '2z9m9p8s6p5z5s7p' },
      otherMelds: { 1: ['chii:123s', 'chii:456m'] },
    })
    const a = analyzeTurn(obs, opts)
    const two = a.candidates.find((c) => c.kind === 10)!
    expect(two.risks.find((r) => r.seat === 3)!.safety.id).toBe('genbutsu')
    expect(two.risks.find((r) => r.seat === 1)!.prob).toBeGreaterThan(0.01)
    const after = explainDealIn(a, two, 1)
    expect(after).toContain('{{genbutsu}} against 上家 kamicha, and only against them')
    expect(after).toContain('{{furiten}}')
    // The same in the advice before the discard: genbutsu is named with its player.
    const seven = a.candidates.find((c) => c.kind === 6)!
    for (const p of explainTurn(a, seven).points) expect(p.text).not.toMatch(/is \{\{genbutsu\}\}:/)
  })

  it('weighs 国士無双 kokushi against an ordinary hand as two hands, not as a step back', () => {
    // East 2, first draw: eight of the thirteen kinds and a pair. Played out 20,000 times each
    // way (pnpm rollout), throwing 西 for the ordinary hand does no worse than going for kokushi.
    const { obs, opts } = scenario({ hand: '9m1124679p9s23z57z5s', indicators: '7z', turn: 1, dealer: 3, discards: { 3: '4z' } })
    // Only the dealer has discarded: take out the tiles scenario() pads the other ponds with.
    obs.discards[1] = []
    obs.discards[2] = []
    obs.discardCount = 1
    obs.wallRemaining = 68
    const a = analyzeTurn(obs, opts)
    const west = a.candidates.find((c) => c.kind === 29)!
    expect(['best', 'good']).toContain(west.grade)
    expect(west.stepsBack).toBe(0)
    // The yakuman itself came in 1.2% of the time: the forecast for the kokushi line must not be double that.
    const six = a.candidates.find((c) => c.kind === 14)!
    expect(six.node.yaku.get('kokushi')).toBeGreaterThan(0.9)
    expect(six.winProb).toBeLessThan(0.03)
    const e = explainTurn(a, west)
    expect(e.points.some((p) => p.title === 'Goes backwards')).toBe(false)
    if (e.grade !== 'best') expect(e.points[0].title).toBe('{{yaku:kokushi}} or an ordinary hand')
  })

  it('keeps a triplet in a hand of pairs rather than cutting it down for 七対子 chiitoitsu', () => {
    // 77m 99m 555s 77s and five loose tiles at the first draw: 2 away as chiitoitsu, and a
    // 対々和 toitoi or 三暗刻 sanankou hand in waiting. The loose 2m goes, not a 5s.
    const { obs, opts } = scenario({ hand: '7799m149p55577s4z2m', indicators: '2m', turn: 1, dealer: 2, discards: { 2: '7z', 3: '7z' } })
    obs.discards[1] = []
    obs.discardCount = 2
    obs.wallRemaining = 67
    const a = analyzeTurn(obs, opts)
    const loose = a.candidates.find((c) => c.kind === 1)!
    const triplet = a.candidates.find((c) => c.kind === 22)!
    expect(['best', 'good']).toContain(loose.grade)
    expect(triplet.ev).toBeLessThan(loose.ev)
    // The loose tiles are much alike: none of them may be hundreds of points from another.
    const singles = a.candidates.filter((c) => [1, 9, 12, 17, 30].includes(c.kind)).map((c) => c.ev)
    expect(Math.max(...singles) - Math.min(...singles)).toBeLessThan(200)
    for (const p of explainTurn(a, loose).points) expect(p.title).not.toBe('Goes backwards')
  })

  it('says which winning tiles an open tenpai can only take by tsumo', () => {
    // South seat with [[999m13p11777s4s22z]], offered [[2p]] by the player on the left. The call
    // makes a tenpai on [[1s]] and [[2z]]: [[2z]] is a yaku by ron, [[1s]] is 三暗刻 by tsumo alone.
    const { obs } = scenario({
      hand: '999m13p11777s4s22z2m',
      indicators: '9p',
      turn: 9,
      seat: 1,
      dealer: 0,
      discards: { 0: '3z3z4z4z1m1m2m2m', 1: '3z4z6z7z1z5z8p8p', 2: '6z6z7z7z8m8m7m7m', 3: '1z1z5z5z1p1p9p9p' },
    })
    obs.hand = obs.hand.slice(0, -1)
    obs.drawn = null
    const seen = new Set([...obs.hand, ...obs.doraIndicators, ...obs.discards.flat().map((d) => d.tile)])
    const offered = [40, 41, 42, 43].find((t) => !seen.has(t))!
    const pair = [9, 11].map((k) => obs.hand.find((t) => kindOf(t) === k)!) as [number, number]
    const a = analyzeCall(obs, { seat: 1, tile: offered, from: 0, ron: false, pon: [], chii: [pair], minkan: false })
    const chii = a.choices.find((c) => c.action === 'chii')!
    const pass = a.choices.find((c) => c.action === 'pass')!
    expect(chii.follow!.node.waits.map((w) => [w.kind, w.ron > 0, w.tsumo > 0])).toEqual([
      [18, false, true],
      [28, true, true],
    ])
    expect(a.best).toBe(chii)
    const text = explainCall(a, pass)
      .points.map((p) => p.text)
      .join(' ')
    expect(text).toContain('[[2z]] wins with {{yaku:yakuhai-jikaze}}, by {{ron}} or {{tsumo}}')
    expect(text).toContain('[[1s]] wins with {{yaku:sanankou}} only if you draw it yourself')
    expect(text).toContain('{{atozuke}}')
    expect(text).not.toContain('{{yaku:sanankou}} or {{yaku:yakuhai-jikaze}}')
    check(text)
  })

  it('does not call a loose 東 as good a discard as a loose 西 for the dealer', () => {
    // East round, dealer: a set of 東 is two han, 白 or 中 one, 西 none. The figures cannot tell them apart.
    const { obs, opts } = scenario({ hand: '2379m45p3378s1357z', indicators: '9s', turn: 1, dealer: 0 })
    const a = analyzeTurn(obs, opts)
    const of = (kind: number) => explainTurn(a, a.candidates.find((c) => c.kind === kind)!)
    const west = of(29)
    expect(west.headline).toBe('Best move: [[3z]].')
    expect(west.points[0].title).toBe('Which honor goes first')
    expect(west.points[0].text).toContain('[[3z]], then [[5z]] and [[7z]], then [[1z]]')
    const east = of(27)
    expect(east.headline).not.toContain('Best move')
    expect(east.points[0].text).toContain('So [[3z]] would normally go before [[1z]].')
  })

  it('throws the loose tile from a hand of four pairs, not one of a pair', () => {
    // 23m 78m 2p 55p 77p 99p 334s at turn 6: 2 away as 七対子 chiitoitsu, 3 away as a wide ordinary
    // hand. Throwing the 2p keeps both; throwing a 7p keeps only the ordinary hand.
    const { obs, opts } = scenario({
      hand: '2378m205p7799p34s3s',
      indicators: '6m',
      turn: 6,
      dealer: 2,
      discards: { 0: '4z3z7z6z4z', 1: '1p3z1s4z1z', 2: '8s5m6s5z7z6z', 3: '6p8p1z7z1z6z' },
    })
    obs.wallRemaining = 47
    const a = analyzeTurn(obs, opts)
    const loose = a.candidates.find((c) => c.kind === 10)!
    const pair = a.candidates.find((c) => c.kind === 15)!
    expect(loose.ev).toBeGreaterThan(pair.ev)
    expect(['best', 'good']).toContain(loose.grade)
    // Whichever is thrown, the reason given is about the two kinds of hand, never a bare "close call".
    for (const c of [pair, a.candidates.find((x) => x.kind === 21)!]) {
      const e = explainTurn(a, c)
      expect(e.points.some((p) => p.title === 'Close call')).toBe(false)
      expect(e.points.map((p) => p.text).join(' ')).toContain('{{yaku:chiitoitsu}}')
    }
  })

  it('reads sensibly over a hand played badly and well by turns', () => {
    const seed = 2024
    const actions: string[] = []
    let read = 0
    for (let n = 0; n < 7; n++) {
      const s = playSession({ seed, actions })
      // The newest answer is the one this call graded.
      for (const d of s.decisions) {
        read++
        check(d.headline)
        for (const p of d.points) {
          check(p.title)
          check(p.text)
        }
      }
      if (!s.pending || !s.analysis) break
      // Alternate a middling choice with the evaluator's first, so every kind of contrast comes up.
      const list = s.analysis.candidates
      actions.push(n % 2 === 0 ? list[Math.min(list.length - 1, 3)].action.split(' then ')[0] : 'best')
    }
    expect(read).toBeGreaterThan(4)
  }, 60000)
})
