import { describe, expect, it } from 'vitest'
import { defaultStyles, stepTable, type Table } from '../src/ai/driver'
import { Round } from '../src/engine/game'
import { shanten } from '../src/engine/shanten'
import { countsOfTiles, kindOf, parseTiles } from '../src/engine/tiles'

describe('a round of mahjong', () => {
  it('conserves tiles and points over many computer-played hands', () => {
    const ends = { tsumo: 0, ron: 0, ryuukyoku: 0 }
    for (let g = 0; g < 300; g++) {
      const round = new Round({ seed: 31337 + g })
      const table: Table = { round, human: -1, styles: defaultStyles(-1) }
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

  it('never lets a furiten hand win by ron', () => {
    // Checked from outside the engine: the winner's waits against what the winner
    // has thrown, and against what the others threw since the winner's last discard
    // (since the declaration, for a hand in riichi).
    let rons = 0
    for (let g = 0; g < 400; g++) {
      const round = new Round({ seed: 5000 + g })
      const table: Table = { round, human: -1, styles: defaultStyles(-1) }
      const passed: number[][] = [[], [], [], []]
      const seen = [0, 0, 0, 0]
      let more = true
      while (more) {
        more = stepTable(table)
        for (let s = 0; s < 4; s++) {
          const p = round.players[s]
          while (seen[s] < p.discards.length) {
            const d = p.discards[seen[s]++]
            // My own discard lifts temporary furiten, unless I was already in riichi.
            if (!p.riichi || d.riichi) passed[s] = []
            for (let o = 0; o < 4; o++) if (o !== s) passed[o].push(kindOf(d.tile))
          }
        }
      }
      const r = round.result!
      if (r.type !== 'ron') continue
      for (const w of r.wins) {
        rons++
        const win = kindOf(w.winTile)
        const counts = countsOfTiles(w.hand.filter((t) => t !== w.winTile))
        const waits: number[] = []
        for (let k = 0; k < 34; k++) {
          if (counts[k] >= 4) continue
          counts[k]++
          if (shanten(counts, w.melds.length) === -1) waits.push(k)
          counts[k]--
        }
        expect(waits).toContain(win)
        const own = round.players[w.seat].discards.map((d) => kindOf(d.tile))
        expect(own.filter((k) => waits.includes(k)), `seed ${5000 + g}: won on a wait in its own discards`).toEqual([])
        // The winning discard itself is the last tile on the list.
        const let_go = passed[w.seat].slice(0, -1)
        expect(let_go.filter((k) => waits.includes(k)), `seed ${5000 + g}: won after letting a winning tile go`).toEqual([])
      }
    }
    expect(rons).toBeGreaterThan(60)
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
