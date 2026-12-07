/** Small seeded PRNG (mulberry32) so every hand can be replayed from its seed. */
export class Rng {
  private s: number

  constructor(seed: number) {
    this.s = seed >>> 0
  }

  /** Uniform in [0, 1). */
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0
    let t = this.s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  /** Uniform integer in [0, n). */
  int(n: number): number {
    return Math.floor(this.next() * n)
  }

  shuffle<T>(a: T[]): T[] {
    for (let i = a.length - 1; i > 0; i--) {
      const j = this.int(i + 1)
      const tmp = a[i]
      a[i] = a[j]
      a[j] = tmp
    }
    return a
  }

  pick<T>(a: readonly T[]): T {
    return a[this.int(a.length)]
  }
}

/**
 * A random number in [0, 1) that depends only on its keys, not on how many
 * numbers were drawn before it. Two runs that reach the same situation get the
 * same number even if they got there by different routes, which is what lets
 * two versions of a player be compared on the same deals.
 */
export function keyed(...keys: number[]): number {
  let h = 0x9e3779b9
  for (const k of keys) {
    h = Math.imul(h ^ (k | 0), 0x85ebca6b)
    h ^= h >>> 13
    h = Math.imul(h, 0xc2b2ae35)
    h ^= h >>> 16
  }
  return (h >>> 0) / 4294967296
}
