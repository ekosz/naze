import { describe, expect, it } from 'vitest'
import { defaultStyles, stepTable, type Table } from '../src/ai/driver'
import { Round } from '../src/engine/game'
import { Rng } from '../src/engine/rng'
import { parseTiles } from '../src/engine/tiles'

describe('a round of mahjong', () => {
  it('conserves tiles and points over many computer-played hands', () => {
    const ends = { tsumo: 0, ron: 0, ryuukyoku: 0 }
    for (let g = 0; g < 300; g++) {
      const round = new Round({ seed: 31337 + g })
      const table: Table = { round, human: -1, styles: defaultStyles(-1), rng: new Rng(g + 1) }
      let steps = 0
      while (stepTable(table)) {
        expect(++steps).toBeLessThan(2000)
        const tracked =
          round.wall.length +
          round.rinshan.length +
          10 +
          round.kanCount +
          round.players.reduce((n, p) => n + p.hand.length + p.melds.reduce((m, x) => m + x.tiles.length, 0) + p.discards.filter((d) => !d.called).length, 0)
        expect(tracked).toBe(136)
      }
      const total = round.players.reduce((n, p) => n + p.score, 0) + round.kyoutaku * 1000
      expect(total).toBe(100000)
      ends[round.result!.type]++
    }
    expect(ends.tsumo).toBeGreaterThan(30)
    expect(ends.ron).toBeGreaterThan(30)
    expect(ends.ryuukyoku).toBeGreaterThan(10)
  })

  it('is the same hand every time for the same seed', () => {
    const a = new Round({ seed: 7 })
    const b = new Round({ seed: 7 })
    expect(a.players.map((p) => p.hand)).toEqual(b.players.map((p) => p.hand))
    expect(a.dealer).toBe(b.dealer)
  })

  it('applies furiten: a hand cannot ron a tile it has discarded', () => {
    // Seat 0 (dealer) holds 123m 456p 789s 23s 11z and has 4s in its pond; 1s and 4s complete it.
    const used = new Set<number>()
    const hand0 = parseTiles('123m456p789s23s11z', used)
    const others = [parseTiles('147m147p147s2233z', used), parseTiles('258m258p258s3344z', used), parseTiles('369m369p369s5566z', used)]
    const first = parseTiles('4s', used)[0] // dealer's first draw; discarding it makes the hand furiten on 1-4s
    const feed = parseTiles('1s', used)[0] // seat 1's draw, which it will discard
    const rest = Array.from({ length: 136 }, (_, i) => i).filter((t) => !used.has(t))
    // Wall is drawn from the end; the first 14 are the dead wall.
    const dead = rest.splice(0, 14)
    const deal: number[] = []
    for (let i = 0; i < 13; i++) for (let s = 0; s < 4; s++) deal.push(s === 0 ? hand0[i] : others[s - 1][i])
    const wall = [...dead, ...rest, feed, first, ...deal.reverse()]
    const round = new Round({ seed: 1, dealer: 0, wall })
    // The 4s completes the hand; the dealer declines the win and throws it.
    expect(round.turnOptions().canTsumo).toBe(true)
    round.playTurn({ type: 'discard', tile: first })
    // Nobody can call 4s here; seat 1 draws 1s and throws it.
    if (round.phase === 'call') round.resolveCalls({})
    expect(round.turn).toBe(1)
    round.playTurn({ type: 'discard', tile: feed })
    const offers = round.phase === 'call' ? round.callOptions() : []
    expect(offers.some((o) => o.seat === 0 && o.ron)).toBe(false)
  })
})
