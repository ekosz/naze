/**
 * Splits a hand into ブロック blocks so explanations can name what a discard
 * touches: a finished set, a 両面 ryanmen, a 嵌張 kanchan, a 辺張 penchan, a
 * pair or a 孤立牌 isolated tile.
 */

import { type Kind, isHonor, kindsStr } from '../engine/tiles'

export type BlockType = 'run' | 'triplet' | 'pair' | 'ryanmen' | 'kanchan' | 'penchan' | 'single'

export interface Block {
  type: BlockType
  tiles: Kind[]
}

const VALUE: Record<BlockType, number> = {
  run: 100,
  triplet: 100,
  ryanmen: 14,
  pair: 13,
  kanchan: 10,
  penchan: 9,
  single: 0,
}

/** Strength order, weakest first (the order blocks are given up in). */
export const BLOCK_RANK: BlockType[] = ['single', 'penchan', 'kanchan', 'pair', 'ryanmen', 'triplet', 'run']

function parseSuit(counts: number[], base: number): Block[] {
  const c = counts.slice(base, base + 9)
  let best: Block[] = []
  let bestScore = -1
  const cur: Block[] = []
  const rec = (start: number, score: number): void => {
    let i = start
    while (i < 9 && c[i] === 0) i++
    if (i >= 9) {
      if (score > bestScore) {
        bestScore = score
        best = cur.map((b) => ({ type: b.type, tiles: [...b.tiles] }))
      }
      return
    }
    const take = (type: BlockType, offs: number[]): void => {
      for (const o of offs) c[i + o]--
      cur.push({ type, tiles: offs.map((o) => base + i + o) })
      rec(i, score + VALUE[type])
      cur.pop()
      for (const o of offs) c[i + o]++
    }
    if (c[i] >= 3) take('triplet', [0, 0, 0])
    if (i <= 6 && c[i + 1] > 0 && c[i + 2] > 0) take('run', [0, 1, 2])
    if (c[i] >= 2) take('pair', [0, 0])
    if (i <= 7 && c[i + 1] > 0) take(i === 0 || i === 7 ? 'penchan' : 'ryanmen', [0, 1])
    if (i <= 6 && c[i + 2] > 0) take('kanchan', [0, 2])
    take('single', [0])
  }
  rec(0, 0)
  return best
}

/** One reasonable reading of the hand as blocks. */
export function parseBlocks(counts: number[]): Block[] {
  const out: Block[] = []
  for (let s = 0; s < 3; s++) out.push(...parseSuit(counts, s * 9))
  for (let k = 27; k < 34; k++) {
    if (counts[k] >= 3) out.push({ type: 'triplet', tiles: [k, k, k] })
    if (counts[k] === 2) out.push({ type: 'pair', tiles: [k, k] })
    if (counts[k] === 1 || counts[k] === 4) out.push({ type: 'single', tiles: [k] })
  }
  return out
}

/** The weakest block that contains this tile. */
export function blockOf(blocks: Block[], k: Kind): Block | null {
  let found: Block | null = null
  for (const b of blocks) {
    if (!b.tiles.includes(k)) continue
    if (!found || BLOCK_RANK.indexOf(b.type) < BLOCK_RANK.indexOf(found.type)) found = b
  }
  return found
}

/** Blocks that can become a set or the pair: everything but isolated tiles. */
export function countBlocks(blocks: Block[]): number {
  return blocks.filter((b) => b.type !== 'single').length
}

const NAMES: Record<BlockType, string> = {
  run: '{{shuntsu}}',
  triplet: '{{koutsu}}',
  pair: '{{toitsu}}',
  ryanmen: '{{ryanmen}}',
  kanchan: '{{kanchan}}',
  penchan: '{{penchan}}',
  single: '{{koritsuhai}}',
}

/** "the [[12m]] 辺張 penchan", "an isolated [[9p]]". */
export function describeBlock(b: Block): string {
  if (b.type === 'single') {
    const k = b.tiles[0]
    const what = isHonor(k) ? 'honor' : k % 9 === 0 || k % 9 === 8 ? 'terminal' : 'tile'
    return `the isolated ${what} [[${kindsStr(b.tiles)}]] ({{koritsuhai}})`
  }
  return `the [[${kindsStr(b.tiles)}]] ${NAMES[b.type]}`
}
