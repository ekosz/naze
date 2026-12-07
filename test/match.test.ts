import { describe, expect, it } from 'vitest'
import { defaultStyles, stepTable } from '../src/ai/driver'
import { Round } from '../src/engine/game'
import { applyRound, bakazeOf, dealerOf, newMatch, placements, roundOptions } from '../src/engine/match'
import { Rng } from '../src/engine/rng'
import { EAST, SOUTH } from '../src/engine/tiles'

describe('a hanchan', () => {
  it('runs East 1 to South 4, carries the scores, and ranks the players', () => {
    let totalHands = 0
    for (let g = 0; g < 20; g++) {
      let match = newMatch(g % 4)
      const rng = new Rng(g + 100)
      let last = -1
      while (!match.finished) {
        expect(match.kyoku).toBeGreaterThanOrEqual(last)
        last = match.kyoku
        expect(bakazeOf(match)).toBe(match.kyoku < 4 ? EAST : SOUTH)
        const round = new Round(roundOptions(match, 1000 * g + match.hands))
        expect(round.dealer).toBe(dealerOf(match))
        const table = { round, human: -1, styles: defaultStyles(-1), rng }
        while (stepTable(table)) {
          // play on
        }
        const before = match
        match = applyRound(match, round)
        const r = round.result!
        const dealerStays = r.wins.some((w) => w.seat === dealerOf(before)) || (r.type === 'ryuukyoku' && r.tenpai[dealerOf(before)])
        expect(match.kyoku).toBe(dealerStays ? before.kyoku : before.kyoku + 1)
        expect(match.scores.reduce((a, b) => a + b, 0) + match.kyoutaku * 1000).toBe(100000)
        expect(match.hands).toBeLessThan(40)
      }
      totalHands += match.hands
      expect([...placements(match)].sort()).toEqual([1, 2, 3, 4])
      const place = placements(match)
      const top = place.indexOf(1)
      expect(match.scores[top]).toBe(Math.max(...match.scores))
    }
    // Real hanchan average a little over ten hands.
    expect(totalHands / 20).toBeGreaterThan(8)
    expect(totalHands / 20).toBeLessThan(14)
  })
})
