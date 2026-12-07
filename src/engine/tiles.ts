/**
 * Tiles.
 *
 * A *kind* is one of the 34 distinct faces (0-8 萬子 manzu, 9-17 筒子 pinzu,
 * 18-26 索子 souzu, 27-33 字牌 jihai: 東 南 西 北 白 發 中).
 * A *tile id* is one of the 136 physical tiles; `id >> 2` is its kind. The first
 * copy of each 5 is the 赤ドラ akadora (red five).
 */

export type Kind = number
export type TileId = number

export const KINDS = 34
export const MAN = 0
export const PIN = 1
export const SOU = 2
export const HONOR = 3

export const EAST = 27
export const SOUTH = 28
export const WEST = 29
export const NORTH = 30
export const HAKU = 31
export const HATSU = 32
export const CHUN = 33

export const AKA_IDS: readonly TileId[] = [16, 52, 88]

export const kindOf = (id: TileId): Kind => id >> 2
export const isAka = (id: TileId): boolean => id === 16 || id === 52 || id === 88
export const suitOf = (k: Kind): number => (k >= 27 ? HONOR : (k / 9) | 0)
/** 1-9 for suited tiles, 1-7 for honors. */
export const numOf = (k: Kind): number => (k >= 27 ? k - 26 : (k % 9) + 1)
export const isHonor = (k: Kind): boolean => k >= 27
export const isDragon = (k: Kind): boolean => k >= 31
export const isWind = (k: Kind): boolean => k >= 27 && k <= 30
export const isTerminal = (k: Kind): boolean => k < 27 && (k % 9 === 0 || k % 9 === 8)
/** 么九牌 yaochuuhai: terminals and honors. */
export const isYaochuu = (k: Kind): boolean => k >= 27 || k % 9 === 0 || k % 9 === 8
/** 中張牌 chunchanpai: 2-8 of a suit. */
export const isSimple = (k: Kind): boolean => !isYaochuu(k)

export const YAOCHUU_KINDS: readonly Kind[] = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33]

const SUIT_LETTER = ['m', 'p', 's', 'z']

/** "5m", "1z". */
export function kindStr(k: Kind): string {
  return `${numOf(k)}${SUIT_LETTER[suitOf(k)]}`
}

/** Like kindStr, but a red five is written "0m". */
export function tileStr(id: TileId): string {
  return isAka(id) ? `0${SUIT_LETTER[suitOf(kindOf(id))]}` : kindStr(kindOf(id))
}

/** Compact notation for a list of kinds: [0,1,2,31,31] -> "123m55z". */
export function kindsStr(kinds: readonly Kind[]): string {
  const sorted = [...kinds].sort((a, b) => a - b)
  let out = ''
  for (let s = 0; s < 4; s++) {
    const inSuit = sorted.filter((k) => suitOf(k) === s)
    if (inSuit.length) out += inSuit.map(numOf).join('') + SUIT_LETTER[s]
  }
  return out
}

export function tilesStr(ids: readonly TileId[]): string {
  const sorted = [...ids].sort(compareTiles)
  let out = ''
  for (let s = 0; s < 4; s++) {
    const inSuit = sorted.filter((t) => suitOf(kindOf(t)) === s)
    if (inSuit.length) out += inSuit.map((t) => (isAka(t) ? 0 : numOf(kindOf(t)))).join('') + SUIT_LETTER[s]
  }
  return out
}

/** Parse "123m0p55z" into kinds (a 0 is a five). */
export function parseKinds(s: string): Kind[] {
  const out: Kind[] = []
  let pending: number[] = []
  for (const ch of s.replace(/\s+/g, '')) {
    if (ch >= '0' && ch <= '9') pending.push(Number(ch))
    else {
      const suit = SUIT_LETTER.indexOf(ch)
      if (suit < 0) throw new Error(`bad tile notation: ${s}`)
      if (suit === 3 && pending.some((n) => n < 1 || n > 7)) throw new Error(`honors are 1z to 7z: ${s}`)
      for (const n of pending) out.push(suit * 9 + (n === 0 ? 5 : n) - 1)
      pending = []
    }
  }
  if (pending.length) throw new Error(`bad tile notation: ${s}`)
  return out
}

/**
 * Parse notation into concrete tile ids, never reusing an id. A "0" takes the
 * red five; a "5" takes a non-red five when one is left.
 */
export function parseTiles(s: string, used: Set<TileId> = new Set()): TileId[] {
  const out: TileId[] = []
  let pending: number[] = []
  for (const ch of s.replace(/\s+/g, '')) {
    if (ch >= '0' && ch <= '9') pending.push(Number(ch))
    else {
      const suit = SUIT_LETTER.indexOf(ch)
      if (suit < 0) throw new Error(`bad tile notation: ${s}`)
      if (suit === 3 && pending.some((n) => n < 1 || n > 7)) throw new Error(`honors are 1z to 7z: ${s}`)
      for (const n of pending) {
        const kind = suit * 9 + (n === 0 ? 5 : n) - 1
        const base = kind * 4
        const order = n === 0 ? [0] : suit < 3 && n === 5 ? [1, 2, 3, 0] : [0, 1, 2, 3]
        const copy = order.find((c) => !used.has(base + c))
        if (copy === undefined) throw new Error(`no ${n}${ch} left in: ${s}`)
        used.add(base + copy)
        out.push(base + copy)
      }
      pending = []
    }
  }
  if (pending.length) throw new Error(`bad tile notation: ${s}`)
  return out
}

export function countsOfKinds(kinds: readonly Kind[]): number[] {
  const c = new Array<number>(KINDS).fill(0)
  for (const k of kinds) c[k]++
  return c
}

export function countsOfTiles(ids: readonly TileId[]): number[] {
  const c = new Array<number>(KINDS).fill(0)
  for (const t of ids) c[t >> 2]++
  return c
}

/** Sort order for display: by kind, red five first among fives. */
export function compareTiles(a: TileId, b: TileId): number {
  return a - b
}

/** The dora a given indicator points at. */
export function doraOf(indicator: Kind): Kind {
  if (indicator < 27) return ((indicator / 9) | 0) * 9 + ((indicator % 9) + 1) % 9
  if (indicator <= NORTH) return EAST + ((indicator - EAST + 1) % 4)
  return HAKU + ((indicator - HAKU + 1) % 3)
}

const MAN_KANJI = ['一', '二', '三', '四', '五', '六', '七', '八', '九']
const HONOR_KANJI = ['東', '南', '西', '北', '白', '發', '中']
const HONOR_ROMAJI = ['ton', 'nan', 'shaa', 'pei', 'haku', 'hatsu', 'chun']
const SUIT_KANJI = ['萬', '筒', '索']
const SUIT_ROMAJI = ['man', 'pin', 'sou']

export const manKanji = (n: number): string => MAN_KANJI[n - 1]
export const honorKanji = (k: Kind): string => HONOR_KANJI[k - 27]

/** "三萬", "東". */
export function kindKanji(k: Kind): string {
  return isHonor(k) ? HONOR_KANJI[k - 27] : `${MAN_KANJI[numOf(k) - 1]}${SUIT_KANJI[suitOf(k)]}`
}

/** "3-man", "ton". */
export function kindRomaji(k: Kind): string {
  return isHonor(k) ? HONOR_ROMAJI[k - 27] : `${numOf(k)}-${SUIT_ROMAJI[suitOf(k)]}`
}

export const WIND_KANJI = ['東', '南', '西', '北']
export const WIND_ROMAJI = ['ton', 'nan', 'shaa', 'pei']
