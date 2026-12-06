/**
 * 役 yaku and 符 fu for a winning hand.
 *
 * `evaluateWin` tries every way the hand splits into 面子 mentsu and a 雀頭
 * jantou, and every set the winning tile could belong to, and returns the
 * reading that pays the most.
 */

import {
  type Kind,
  type TileId,
  CHUN,
  EAST,
  HAKU,
  HATSU,
  YAOCHUU_KINDS,
  isDragon,
  isHonor,
  isTerminal,
  isWind,
  isYaochuu,
  kindOf,
  suitOf,
} from './tiles'

export type MeldType = 'chii' | 'pon' | 'minkan' | 'ankan' | 'kakan'

export interface Meld {
  type: MeldType
  tiles: TileId[]
  /** The tile taken from another player, if any. */
  called: TileId | null
  /** Seat the tile was taken from. */
  from: number | null
}

export type YakuId =
  | 'riichi'
  | 'double-riichi'
  | 'ippatsu'
  | 'menzen-tsumo'
  | 'pinfu'
  | 'tanyao'
  | 'iipeikou'
  | 'yakuhai-haku'
  | 'yakuhai-hatsu'
  | 'yakuhai-chun'
  | 'yakuhai-bakaze'
  | 'yakuhai-jikaze'
  | 'rinshan'
  | 'chankan'
  | 'haitei'
  | 'houtei'
  | 'sanshoku-doujun'
  | 'ittsuu'
  | 'chanta'
  | 'chiitoitsu'
  | 'toitoi'
  | 'sanankou'
  | 'sanshoku-doukou'
  | 'sankantsu'
  | 'shousangen'
  | 'honroutou'
  | 'honitsu'
  | 'junchan'
  | 'ryanpeikou'
  | 'chinitsu'
  | 'kokushi'
  | 'suuankou'
  | 'daisangen'
  | 'shousuushii'
  | 'daisuushii'
  | 'tsuuiisou'
  | 'chinroutou'
  | 'ryuuiisou'
  | 'chuuren'
  | 'suukantsu'
  | 'tenhou'
  | 'chiihou'

export interface YakuInfo {
  jp: string
  romaji: string
  en: string
  /** Han when the hand is closed. 13 marks a 役満 yakuman. */
  han: number
  /** Han when the hand is open; 0 means the yaku needs a closed hand. */
  openHan: number
}

export const YAKU: Record<YakuId, YakuInfo> = {
  riichi: { jp: '立直', romaji: 'riichi', en: 'declared ready hand', han: 1, openHan: 0 },
  'double-riichi': { jp: 'ダブル立直', romaji: 'daburu riichi', en: 'riichi on the first turn', han: 2, openHan: 0 },
  ippatsu: { jp: '一発', romaji: 'ippatsu', en: 'win within one turn of riichi', han: 1, openHan: 0 },
  'menzen-tsumo': { jp: '門前清自摸和', romaji: 'menzen tsumo', en: 'self-draw with a closed hand', han: 1, openHan: 0 },
  pinfu: { jp: '平和', romaji: 'pinfu', en: 'all sequences, valueless pair, two-sided wait', han: 1, openHan: 0 },
  tanyao: { jp: '断么九', romaji: 'tanyao', en: 'no terminals or honors', han: 1, openHan: 1 },
  iipeikou: { jp: '一盃口', romaji: 'iipeikou', en: 'two identical sequences', han: 1, openHan: 0 },
  'yakuhai-haku': { jp: '役牌 白', romaji: 'yakuhai haku', en: 'triplet of white dragons', han: 1, openHan: 1 },
  'yakuhai-hatsu': { jp: '役牌 發', romaji: 'yakuhai hatsu', en: 'triplet of green dragons', han: 1, openHan: 1 },
  'yakuhai-chun': { jp: '役牌 中', romaji: 'yakuhai chun', en: 'triplet of red dragons', han: 1, openHan: 1 },
  'yakuhai-bakaze': { jp: '役牌 場風', romaji: 'yakuhai bakaze', en: 'triplet of the round wind', han: 1, openHan: 1 },
  'yakuhai-jikaze': { jp: '役牌 自風', romaji: 'yakuhai jikaze', en: 'triplet of the seat wind', han: 1, openHan: 1 },
  rinshan: { jp: '嶺上開花', romaji: 'rinshan kaihou', en: 'win on the kan replacement tile', han: 1, openHan: 1 },
  chankan: { jp: '槍槓', romaji: 'chankan', en: 'robbing a kan', han: 1, openHan: 1 },
  haitei: { jp: '海底摸月', romaji: 'haitei raoyue', en: 'self-draw on the last tile', han: 1, openHan: 1 },
  houtei: { jp: '河底撈魚', romaji: 'houtei raoyui', en: 'win on the last discard', han: 1, openHan: 1 },
  'sanshoku-doujun': { jp: '三色同順', romaji: 'sanshoku doujun', en: 'same sequence in all three suits', han: 2, openHan: 1 },
  ittsuu: { jp: '一気通貫', romaji: 'ikkitsuukan', en: '1-9 straight in one suit', han: 2, openHan: 1 },
  chanta: { jp: '混全帯么九', romaji: 'chanta', en: 'a terminal or honor in every set', han: 2, openHan: 1 },
  chiitoitsu: { jp: '七対子', romaji: 'chiitoitsu', en: 'seven pairs', han: 2, openHan: 0 },
  toitoi: { jp: '対々和', romaji: 'toitoi', en: 'all triplets', han: 2, openHan: 2 },
  sanankou: { jp: '三暗刻', romaji: 'sanankou', en: 'three concealed triplets', han: 2, openHan: 2 },
  'sanshoku-doukou': { jp: '三色同刻', romaji: 'sanshoku doukou', en: 'same triplet in all three suits', han: 2, openHan: 2 },
  sankantsu: { jp: '三槓子', romaji: 'sankantsu', en: 'three kans', han: 2, openHan: 2 },
  shousangen: { jp: '小三元', romaji: 'shousangen', en: 'two dragon triplets and a dragon pair', han: 2, openHan: 2 },
  honroutou: { jp: '混老頭', romaji: 'honroutou', en: 'all terminals and honors', han: 2, openHan: 2 },
  honitsu: { jp: '混一色', romaji: 'honitsu', en: 'one suit plus honors', han: 3, openHan: 2 },
  junchan: { jp: '純全帯么九', romaji: 'junchan', en: 'a terminal in every set', han: 3, openHan: 2 },
  ryanpeikou: { jp: '二盃口', romaji: 'ryanpeikou', en: 'two pairs of identical sequences', han: 3, openHan: 0 },
  chinitsu: { jp: '清一色', romaji: 'chinitsu', en: 'one suit only', han: 6, openHan: 5 },
  kokushi: { jp: '国士無双', romaji: 'kokushi musou', en: 'thirteen orphans', han: 13, openHan: 0 },
  suuankou: { jp: '四暗刻', romaji: 'suuankou', en: 'four concealed triplets', han: 13, openHan: 0 },
  daisangen: { jp: '大三元', romaji: 'daisangen', en: 'three dragon triplets', han: 13, openHan: 13 },
  shousuushii: { jp: '小四喜', romaji: 'shousuushii', en: 'three wind triplets and a wind pair', han: 13, openHan: 13 },
  daisuushii: { jp: '大四喜', romaji: 'daisuushii', en: 'four wind triplets', han: 13, openHan: 13 },
  tsuuiisou: { jp: '字一色', romaji: 'tsuuiisou', en: 'all honors', han: 13, openHan: 13 },
  chinroutou: { jp: '清老頭', romaji: 'chinroutou', en: 'all terminals', han: 13, openHan: 13 },
  ryuuiisou: { jp: '緑一色', romaji: 'ryuuiisou', en: 'all green', han: 13, openHan: 13 },
  chuuren: { jp: '九蓮宝燈', romaji: 'chuuren poutou', en: 'nine gates', han: 13, openHan: 0 },
  suukantsu: { jp: '四槓子', romaji: 'suukantsu', en: 'four kans', han: 13, openHan: 13 },
  tenhou: { jp: '天和', romaji: 'tenhou', en: 'dealer wins on the deal', han: 13, openHan: 0 },
  chiihou: { jp: '地和', romaji: 'chiihou', en: 'win on the first draw', han: 13, openHan: 0 },
}

export type WaitType = 'ryanmen' | 'kanchan' | 'penchan' | 'shanpon' | 'tanki'

export interface WinInput {
  /** Concealed tiles as counts per kind, including the winning tile. */
  hand: ArrayLike<number>
  melds: readonly Meld[]
  winKind: Kind
  tsumo: boolean
  /** 0 none, 1 立直 riichi, 2 ダブル立直. */
  riichi?: 0 | 1 | 2
  ippatsu?: boolean
  rinshan?: boolean
  chankan?: boolean
  /** The win is on the last tile of the wall (海底 on tsumo, 河底 on ron). */
  lastTile?: boolean
  /** Uninterrupted first turn (天和 / 地和 on tsumo). */
  firstTurn?: boolean
  bakaze: Kind
  jikaze: Kind
  /** ドラ dora in the hand, counted from the indicators (kan dora included). */
  dora?: number
  /** 赤ドラ akadora in the hand. */
  aka?: number
  /** 裏ドラ uradora in the hand. */
  ura?: number
}

export interface WinResult {
  yaku: { id: YakuId; han: number }[]
  /** Han from yaku only. */
  yakuHan: number
  dora: number
  aka: number
  ura: number
  /** Total han (yaku + all dora). For yakuman this is 13 x count. */
  han: number
  fu: number
  /** Number of 役満 yakuman, 0 for ordinary hands. */
  yakuman: number
  wait: WaitType
  /** Base points before the dealer and tsumo multipliers. */
  base: number
}

interface Group {
  type: 'shuntsu' | 'koutsu' | 'kantsu'
  kind: Kind
  concealed: boolean
}

interface Decomp {
  pair: Kind
  sets: { type: 'shuntsu' | 'koutsu'; kind: Kind }[]
}

/** Every split of concealed tiles into sets and a pair. */
export function decompose(hand: ArrayLike<number>): Decomp[] {
  const c = Array.from(hand)
  const out: Decomp[] = []
  const sets: { type: 'shuntsu' | 'koutsu'; kind: Kind }[] = []
  const rec = (from: number, pair: Kind): void => {
    let k = from
    while (k < 34 && c[k] === 0) k++
    if (k === 34) {
      out.push({ pair, sets: sets.map((s) => ({ ...s })) })
      return
    }
    if (c[k] >= 3) {
      c[k] -= 3
      sets.push({ type: 'koutsu', kind: k })
      rec(k, pair)
      sets.pop()
      c[k] += 3
    }
    if (k < 27 && k % 9 <= 6 && c[k + 1] > 0 && c[k + 2] > 0) {
      c[k]--
      c[k + 1]--
      c[k + 2]--
      sets.push({ type: 'shuntsu', kind: k })
      rec(k, pair)
      sets.pop()
      c[k]++
      c[k + 1]++
      c[k + 2]++
    }
  }
  for (let p = 0; p < 34; p++) {
    if (c[p] < 2) continue
    c[p] -= 2
    rec(0, p)
    c[p] += 2
  }
  return out
}

function meldGroup(m: Meld): Group {
  const kinds = m.tiles.map(kindOf).sort((a, b) => a - b)
  if (m.type === 'chii') return { type: 'shuntsu', kind: kinds[0], concealed: false }
  if (m.type === 'pon') return { type: 'koutsu', kind: kinds[0], concealed: false }
  return { type: 'kantsu', kind: kinds[0], concealed: m.type === 'ankan' }
}

const GREEN = new Set([19, 20, 21, 23, 25, HATSU])

export function basePoints(han: number, fu: number, yakuman: number): number {
  if (yakuman > 0) return 8000 * yakuman
  if (han >= 13) return 8000
  if (han >= 11) return 6000
  if (han >= 8) return 4000
  if (han >= 6) return 3000
  if (han >= 5) return 2000
  return Math.min(2000, fu * 2 ** (han + 2))
}

function finish(
  input: WinInput,
  yaku: { id: YakuId; han: number }[],
  fu: number,
  wait: WaitType,
): WinResult | null {
  if (yaku.length === 0) return null
  const yakumanList = yaku.filter((y) => y.han >= 13)
  if (yakumanList.length > 0) {
    const n = yakumanList.length
    return { yaku: yakumanList, yakuHan: 13 * n, dora: 0, aka: 0, ura: 0, han: 13 * n, fu, yakuman: n, wait, base: 8000 * n }
  }
  const yakuHan = yaku.reduce((s, y) => s + y.han, 0)
  const dora = input.dora ?? 0
  const aka = input.aka ?? 0
  const ura = input.riichi ? (input.ura ?? 0) : 0
  const han = yakuHan + dora + aka + ura
  return { yaku, yakuHan, dora, aka, ura, han, fu, yakuman: 0, wait, base: basePoints(han, fu, 0) }
}

function better(a: WinResult | null, b: WinResult | null): WinResult | null {
  if (!a) return b
  if (!b) return a
  if (b.base !== a.base) return b.base > a.base ? b : a
  if (b.han !== a.han) return b.han > a.han ? b : a
  return b.fu > a.fu ? b : a
}

function situational(input: WinInput, menzen: boolean): { id: YakuId; han: number }[] {
  const y: { id: YakuId; han: number }[] = []
  if (input.riichi === 2) y.push({ id: 'double-riichi', han: 2 })
  else if (input.riichi === 1) y.push({ id: 'riichi', han: 1 })
  if (input.riichi && input.ippatsu) y.push({ id: 'ippatsu', han: 1 })
  if (menzen && input.tsumo) y.push({ id: 'menzen-tsumo', han: 1 })
  if (input.rinshan) y.push({ id: 'rinshan', han: 1 })
  if (input.chankan) y.push({ id: 'chankan', han: 1 })
  if (input.lastTile && !input.rinshan) y.push({ id: input.tsumo ? 'haitei' : 'houtei', han: 1 })
  return y
}

/** Score a completed hand. Returns null when it is not a win or has no yaku. */
export function evaluateWin(input: WinInput): WinResult | null {
  const hand = input.hand
  const melds = input.melds
  const menzen = melds.every((m) => m.type === 'ankan')
  const meldGroups = melds.map(meldGroup)
  let best: WinResult | null = null

  // Every kind in the whole hand, for the colour and terminal yaku.
  const all = new Array<number>(34).fill(0)
  for (let k = 0; k < 34; k++) all[k] = hand[k]
  for (const m of melds) for (const t of m.tiles) all[kindOf(t)]++
  const present: Kind[] = []
  for (let k = 0; k < 34; k++) if (all[k] > 0) present.push(k)
  const suits = new Set(present.filter((k) => !isHonor(k)).map(suitOf))
  const hasHonor = present.some(isHonor)
  const firstTurnYakuman: { id: YakuId; han: number }[] =
    input.firstTurn && input.tsumo && melds.length === 0
      ? [{ id: input.jikaze === EAST ? 'tenhou' : 'chiihou', han: 13 }]
      : []

  // 国士無双 kokushi musou
  if (melds.length === 0) {
    let distinct = 0
    let pair = false
    let other = false
    for (let k = 0; k < 34; k++) {
      if (hand[k] === 0) continue
      if (!isYaochuu(k)) other = true
      else {
        distinct++
        if (hand[k] === 2) pair = true
        if (hand[k] > 2) other = true
      }
    }
    if (!other && distinct === YAOCHUU_KINDS.length && pair) {
      return finish(input, [{ id: 'kokushi', han: 13 }, ...firstTurnYakuman], 30, 'tanki')
    }
  }

  // 七対子 chiitoitsu
  if (melds.length === 0) {
    let pairs = 0
    for (let k = 0; k < 34; k++) if (hand[k] === 2) pairs++
    if (pairs === 7) {
      const y = situational(input, true)
      y.push({ id: 'chiitoitsu', han: 2 })
      if (present.every((k) => !isYaochuu(k))) y.push({ id: 'tanyao', han: 1 })
      if (present.every(isYaochuu) && !present.every(isHonor)) y.push({ id: 'honroutou', han: 2 })
      if (present.every(isHonor)) y.push({ id: 'tsuuiisou', han: 13 })
      else if (suits.size === 1) y.push(hasHonor ? { id: 'honitsu', han: 3 } : { id: 'chinitsu', han: 6 })
      y.push(...firstTurnYakuman)
      best = better(best, finish(input, y, 25, 'tanki'))
    }
  }

  for (const d of decompose(hand)) {
    if (d.sets.length + melds.length !== 4) continue
    // Where could the winning tile sit?
    const placements: { wait: WaitType; setIndex: number }[] = []
    if (d.pair === input.winKind) placements.push({ wait: 'tanki', setIndex: -1 })
    const seen = new Set<string>()
    d.sets.forEach((s, i) => {
      let wait: WaitType | null = null
      if (s.type === 'koutsu') {
        if (s.kind === input.winKind) wait = 'shanpon'
      } else {
        const pos = input.winKind - s.kind
        if (pos === 1) wait = 'kanchan'
        else if (pos === 0) wait = s.kind % 9 === 6 ? 'penchan' : 'ryanmen'
        else if (pos === 2) wait = s.kind % 9 === 0 ? 'penchan' : 'ryanmen'
      }
      if (!wait) return
      const key = `${wait}:${s.type}:${s.kind}`
      if (seen.has(key)) return
      seen.add(key)
      placements.push({ wait, setIndex: i })
    })

    for (const p of placements) {
      const groups: Group[] = [
        ...meldGroups,
        ...d.sets.map((s, i) => ({
          type: s.type,
          kind: s.kind,
          // A triplet completed by ron counts as an open one.
          concealed: !(p.wait === 'shanpon' && i === p.setIndex && !input.tsumo),
        })),
      ]
      best = better(best, scoreStandard(input, d.pair, groups, p.wait, menzen, suits, hasHonor, present, firstTurnYakuman))
    }
  }
  return best
}

function scoreStandard(
  input: WinInput,
  pair: Kind,
  groups: Group[],
  wait: WaitType,
  menzen: boolean,
  suits: Set<number>,
  hasHonor: boolean,
  present: Kind[],
  firstTurnYakuman: { id: YakuId; han: number }[],
): WinResult | null {
  const y = situational(input, menzen)
  const shuntsu = groups.filter((g) => g.type === 'shuntsu')
  const triplets = groups.filter((g) => g.type !== 'shuntsu')
  const kans = groups.filter((g) => g.type === 'kantsu')
  const concealedTriplets = triplets.filter((g) => g.concealed).length
  const valuePair = isDragon(pair) || pair === input.bakaze || pair === input.jikaze

  // --- yakuman ---
  const ym: { id: YakuId; han: number }[] = [...firstTurnYakuman]
  if (concealedTriplets === 4) ym.push({ id: 'suuankou', han: 13 })
  const dragonTriplets = triplets.filter((g) => isDragon(g.kind)).length
  const windTriplets = triplets.filter((g) => isWind(g.kind)).length
  if (dragonTriplets === 3) ym.push({ id: 'daisangen', han: 13 })
  if (windTriplets === 4) ym.push({ id: 'daisuushii', han: 13 })
  else if (windTriplets === 3 && isWind(pair)) ym.push({ id: 'shousuushii', han: 13 })
  if (present.every(isHonor)) ym.push({ id: 'tsuuiisou', han: 13 })
  if (present.every(isTerminal)) ym.push({ id: 'chinroutou', han: 13 })
  if (present.every((k) => GREEN.has(k))) ym.push({ id: 'ryuuiisou', han: 13 })
  if (kans.length === 4) ym.push({ id: 'suukantsu', han: 13 })
  if (input.melds.length === 0 && suits.size === 1 && !hasHonor) {
    const base = [...suits][0] * 9
    const need = [3, 1, 1, 1, 1, 1, 1, 1, 3]
    if (need.every((n, i) => input.hand[base + i] >= n)) ym.push({ id: 'chuuren', han: 13 })
  }
  if (ym.length > 0) return finish(input, ym, 30, wait)

  // --- ordinary yaku ---
  const isPinfu = menzen && shuntsu.length === 4 && !valuePair && wait === 'ryanmen'
  if (isPinfu) y.push({ id: 'pinfu', han: 1 })
  if (present.every((k) => !isYaochuu(k))) y.push({ id: 'tanyao', han: 1 })

  if (menzen) {
    const seq = shuntsu.map((g) => g.kind).sort((a, b) => a - b)
    let identical = 0
    for (let i = 0; i + 1 < seq.length; i++) {
      if (seq[i] === seq[i + 1]) {
        identical++
        i++
      }
    }
    if (identical === 2) y.push({ id: 'ryanpeikou', han: 3 })
    else if (identical === 1) y.push({ id: 'iipeikou', han: 1 })
  }

  for (const g of triplets) {
    if (g.kind === HAKU) y.push({ id: 'yakuhai-haku', han: 1 })
    if (g.kind === HATSU) y.push({ id: 'yakuhai-hatsu', han: 1 })
    if (g.kind === CHUN) y.push({ id: 'yakuhai-chun', han: 1 })
    if (g.kind === input.bakaze) y.push({ id: 'yakuhai-bakaze', han: 1 })
    if (g.kind === input.jikaze) y.push({ id: 'yakuhai-jikaze', han: 1 })
  }

  const open = menzen ? 0 : 1
  // 三色同順 sanshoku doujun
  for (const g of shuntsu) {
    if (g.kind >= 9) continue
    if (shuntsu.some((h) => h.kind === g.kind + 9) && shuntsu.some((h) => h.kind === g.kind + 18)) {
      y.push({ id: 'sanshoku-doujun', han: 2 - open })
      break
    }
  }
  // 一気通貫 ikkitsuukan
  for (let s = 0; s < 3; s++) {
    if ([0, 3, 6].every((n) => shuntsu.some((g) => g.kind === s * 9 + n))) {
      y.push({ id: 'ittsuu', han: 2 - open })
      break
    }
  }
  // 三色同刻 sanshoku doukou
  for (const g of triplets) {
    if (g.kind >= 9) continue
    if (triplets.some((h) => h.kind === g.kind + 9) && triplets.some((h) => h.kind === g.kind + 18)) {
      y.push({ id: 'sanshoku-doukou', han: 2 })
      break
    }
  }
  if (triplets.length === 4) y.push({ id: 'toitoi', han: 2 })
  if (concealedTriplets === 3) y.push({ id: 'sanankou', han: 2 })
  if (kans.length === 3) y.push({ id: 'sankantsu', han: 2 })
  if (dragonTriplets === 2 && isDragon(pair)) y.push({ id: 'shousangen', han: 2 })

  const allYaochuuGroups =
    isYaochuu(pair) &&
    groups.every((g) => (g.type === 'shuntsu' ? g.kind % 9 === 0 || g.kind % 9 === 6 : isYaochuu(g.kind)))
  if (allYaochuuGroups) {
    if (shuntsu.length === 0) y.push({ id: 'honroutou', han: 2 })
    else if (hasHonor) y.push({ id: 'chanta', han: 2 - open })
    else y.push({ id: 'junchan', han: 3 - open })
  }
  if (suits.size === 1) y.push(hasHonor ? { id: 'honitsu', han: 3 - open } : { id: 'chinitsu', han: 6 - open })

  // --- fu ---
  let fu = 20
  if (isPinfu) {
    fu = input.tsumo ? 20 : 30
  } else {
    for (const g of triplets) {
      let f = isYaochuu(g.kind) ? 4 : 2
      if (g.concealed) f *= 2
      if (g.type === 'kantsu') f *= 4
      fu += f
    }
    if (isDragon(pair)) fu += 2
    if (pair === input.bakaze) fu += 2
    if (pair === input.jikaze) fu += 2
    if (wait === 'kanchan' || wait === 'penchan' || wait === 'tanki') fu += 2
    if (input.tsumo) fu += 2
    if (menzen && !input.tsumo) fu += 10
    if (!menzen && fu === 20) fu = 30
    fu = Math.ceil(fu / 10) * 10
  }
  return finish(input, y, fu, wait)
}

export const LIMIT_NAMES: { min: number; jp: string; romaji: string }[] = [
  { min: 8000, jp: '役満', romaji: 'yakuman' },
  { min: 6000, jp: '三倍満', romaji: 'sanbaiman' },
  { min: 4000, jp: '倍満', romaji: 'baiman' },
  { min: 3000, jp: '跳満', romaji: 'haneman' },
  { min: 2000, jp: '満貫', romaji: 'mangan' },
]

export function limitName(base: number): { jp: string; romaji: string } | null {
  return LIMIT_NAMES.find((l) => base >= l.min) ?? null
}

/** What a win pays. `honba` adds 300 per counter. */
export interface Payment {
  /** Total the winner receives from other players, before riichi sticks. */
  total: number
  /** Ron: what the discarder pays. */
  ron: number
  /** Tsumo: what the dealer pays (0 if the winner is the dealer). */
  tsumoDealer: number
  /** Tsumo: what each non-dealer pays. */
  tsumoOther: number
}

const up100 = (n: number): number => Math.ceil(n / 100) * 100

export function payment(base: number, winnerIsDealer: boolean, tsumo: boolean, honba = 0): Payment {
  if (!tsumo) {
    const ron = up100(base * (winnerIsDealer ? 6 : 4)) + honba * 300
    return { total: ron, ron, tsumoDealer: 0, tsumoOther: 0 }
  }
  if (winnerIsDealer) {
    const each = up100(base * 2) + honba * 100
    return { total: each * 3, ron: 0, tsumoDealer: 0, tsumoOther: each }
  }
  const dealer = up100(base * 2) + honba * 100
  const other = up100(base) + honba * 100
  return { total: dealer + other * 2, ron: 0, tsumoDealer: dealer, tsumoOther: other }
}
