/**
 * 向聴数 shanten: how many tile exchanges a hand is from 聴牌 tenpai.
 * -1 is a complete hand, 0 is tenpai, 1 is 一向聴 iishanten, and so on.
 *
 * The standard form (four 面子 mentsu and a 雀頭 jantou) is solved one suit at
 * a time. For every suit pattern we tabulate, for each (pairs used as head,
 * mentsu taken), the most partial blocks (搭子 taatsu or pairs) that fit beside
 * them. Combining the four tables is then a tiny knapsack. Tables are memoised
 * by pattern, so after warm-up a shanten call is a few array lookups, which is
 * what lets the evaluator look two draws ahead in the browser.
 */

import { YAOCHUU_KINDS } from './tiles'

type Counts = ArrayLike<number>

const SUIT_SPACE = 1953125 // 5^9
const suitIndex = new Int32Array(SUIT_SPACE)
const suitTables: Int8Array[] = []
const POW5 = [1, 5, 25, 125, 625, 3125, 15625, 78125, 390625]

// table[h * 5 + m] = max partial blocks with h head pairs and m mentsu, or -1.
function computeSuit(c: number[]): Int8Array {
  const best = new Int8Array(10).fill(-1)
  const rec = (start: number, m: number, h: number, t: number): void => {
    let i = start
    while (i < 9 && c[i] === 0) i++
    if (i >= 9) {
      const idx = h * 5 + m
      if (t > best[idx]) best[idx] = t
      return
    }
    if (m < 4) {
      if (c[i] >= 3) {
        c[i] -= 3
        rec(i, m + 1, h, t)
        c[i] += 3
      }
      if (i <= 6 && c[i + 1] > 0 && c[i + 2] > 0) {
        c[i]--
        c[i + 1]--
        c[i + 2]--
        rec(i, m + 1, h, t)
        c[i]++
        c[i + 1]++
        c[i + 2]++
      }
    }
    if (c[i] >= 2) {
      c[i] -= 2
      if (h === 0) rec(i, m, 1, t)
      if (t < 4) rec(i, m, h, t + 1)
      c[i] += 2
    }
    if (t < 4) {
      if (i <= 7 && c[i + 1] > 0) {
        c[i]--
        c[i + 1]--
        rec(i, m, h, t + 1)
        c[i]++
        c[i + 1]++
      }
      if (i <= 6 && c[i + 2] > 0) {
        c[i]--
        c[i + 2]--
        rec(i, m, h, t + 1)
        c[i]++
        c[i + 2]++
      }
    }
    // Leave whatever is left of this number as isolated tiles.
    const save = c[i]
    c[i] = 0
    rec(i + 1, m, h, t)
    c[i] = save
  }
  rec(0, 0, 0, 0)
  return best
}

const scratch = [0, 0, 0, 0, 0, 0, 0, 0, 0]

function suitTable(counts: Counts, offset: number): Int8Array | null {
  let key = 0
  for (let i = 0; i < 9; i++) key += counts[offset + i] * POW5[i]
  if (key === 0) return null
  const idx = suitIndex[key]
  if (idx !== 0) return suitTables[idx - 1]
  for (let i = 0; i < 9; i++) scratch[i] = counts[offset + i]
  const table = computeSuit(scratch)
  suitTables.push(table)
  suitIndex[key] = suitTables.length
  return table
}

let dpA = new Int8Array(10)
let dpB = new Int8Array(10)

/** Shanten for the standard form. `melds` is the number of called sets. */
export function shantenStandard(counts: Counts, melds = 0): number {
  dpA.fill(-1)
  dpA[melds] = 0
  for (let s = 0; s < 3; s++) {
    const table = suitTable(counts, s * 9)
    if (!table) continue
    dpB.fill(-1)
    for (let a = 0; a < 10; a++) {
      const ta = dpA[a]
      if (ta < 0) continue
      const ha = a >= 5 ? 1 : 0
      const ma = a - ha * 5
      for (let b = 0; b < 10; b++) {
        const tb = table[b]
        if (tb < 0) continue
        const hb = b >= 5 ? 1 : 0
        const mb = b - hb * 5
        if (ha + hb > 1 || ma + mb > 4) continue
        const idx = (ha + hb) * 5 + ma + mb
        if (ta + tb > dpB[idx]) dpB[idx] = ta + tb
      }
    }
    const tmp = dpA
    dpA = dpB
    dpB = tmp
  }
  for (let k = 27; k < 34; k++) {
    const c = counts[k]
    if (c < 2) continue
    dpB.set(dpA)
    for (let a = 0; a < 10; a++) {
      const ta = dpA[a]
      if (ta < 0) continue
      const ha = a >= 5 ? 1 : 0
      const ma = a - ha * 5
      if (c >= 3 && ma < 4 && ta > dpB[a + 1]) dpB[a + 1] = ta
      if (ha === 0 && ta > dpB[a + 5]) dpB[a + 5] = ta
      if (ta + 1 > dpB[a]) dpB[a] = ta + 1
    }
    const tmp = dpA
    dpA = dpB
    dpB = tmp
  }
  let best = 8
  for (let a = 0; a < 10; a++) {
    const t = dpA[a]
    if (t < 0) continue
    const h = a >= 5 ? 1 : 0
    const m = a - h * 5
    const s = 8 - 2 * m - Math.min(t, 4 - m) - h
    if (s < best) best = s
  }
  return best
}

/** 七対子 chiitoitsu shanten (closed hands only). */
export function shantenChiitoi(counts: Counts): number {
  let pairs = 0
  let kinds = 0
  for (let k = 0; k < 34; k++) {
    if (counts[k] >= 1) kinds++
    if (counts[k] >= 2) pairs++
  }
  return 6 - pairs + Math.max(0, 7 - kinds)
}

/** 国士無双 kokushi musou shanten (closed hands only). */
export function shantenKokushi(counts: Counts): number {
  let distinct = 0
  let pair = 0
  for (const k of YAOCHUU_KINDS) {
    if (counts[k] >= 1) distinct++
    if (counts[k] >= 2) pair = 1
  }
  return 13 - distinct - pair
}

/** Best shanten over every hand form the hand may still take. */
export function shanten(counts: Counts, melds = 0): number {
  const std = shantenStandard(counts, melds)
  if (melds > 0) return std
  const chi = shantenChiitoi(counts)
  const kok = shantenKokushi(counts)
  return Math.min(std, chi, kok)
}

export interface ShantenDetail {
  best: number
  standard: number
  chiitoi: number
  kokushi: number
}

export function shantenDetail(counts: Counts, melds = 0): ShantenDetail {
  const standard = shantenStandard(counts, melds)
  const chiitoi = melds > 0 ? 99 : shantenChiitoi(counts)
  const kokushi = melds > 0 ? 99 : shantenKokushi(counts)
  return { best: Math.min(standard, chiitoi, kokushi), standard, chiitoi, kokushi }
}

/**
 * The tile kinds that complete a 13-tile (or 10, 7, ...) hand: its 待ち machi.
 * Ignores how many copies are still live; callers subtract what they can see.
 */
export function waitsOf(counts: number[], melds = 0): number[] {
  const out: number[] = []
  for (let k = 0; k < 34; k++) {
    if (counts[k] >= 4) continue
    counts[k]++
    if (shanten(counts, melds) === -1) out.push(k)
    counts[k]--
  }
  return out
}
