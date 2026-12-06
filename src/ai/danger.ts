/**
 * Opponent model: who is a threat, and how likely each tile is to deal in.
 *
 * The wait of a tenpai hand is modelled as one pattern (a 両面 ryanmen, 嵌張
 * kanchan, 辺張 penchan, pair, or single tile) drawn from every pattern that is
 * still possible, in proportion to its weight and to the number of ways the
 * unseen tiles can form it. A tile's danger is the share of patterns that win
 * on it. Everything defensive theory teaches then falls out of counting:
 *
 *  - 現物 genbutsu: every pattern through a tile they discarded would be
 *    フリテン furiten, so it has no patterns left;
 *  - 筋 suji: the ryanmen that would also wait on their genbutsu is gone, only
 *    kanchan / pair / single waits remain;
 *  - 壁 kabe (no-chance): the tiles a ryanmen would need are all visible;
 *  - honors: only pair and single waits ever apply, and fewer as copies appear;
 *  - the later it gets, the fewer patterns remain, so each survivor is likelier.
 *
 * Because the model is a list of patterns, it can say *why* a tile is safe.
 */

import type { DiscardEntry } from '../engine/game'
import { type Kind, isAka, isHonor, kindOf, kindStr, numOf, suitOf } from '../engine/tiles'
import {
  DAMA_RON_VALUE,
  EARLY_DISCARD_COUNT,
  EARLY_DISCARD_FACTOR,
  FURITEN_PATTERN_FACTOR,
  HONITSU_OFFSUIT_FACTOR,
  MATAGI_FACTOR,
  MULTI_WAIT_FACTOR,
  OPEN_WAITS,
  RIICHI_RON_VALUE,
  RIICHI_WAITS,
  SUJI_TRAP_FACTOR,
  TENPAI_BY_MELDS,
  type WaitWeights,
} from './params'
import { type View, isYakuhaiFor, jikazeOf } from './view'

export type SafetyId =
  | 'genbutsu'
  | 'dead-honor'
  | 'honor'
  | 'suji'
  | 'nakasuji'
  | 'katasuji'
  | 'kabe'
  | 'muji'

export interface Safety {
  id: SafetyId
  /** Short label such as "筋 suji 1" or "無筋 muji 4-5-6". */
  label: string
  /** Which waits can still hit this tile, in words. */
  detail: string
  /** One of the tiles a ryanmen would need has a single copy left. */
  oneChance: boolean
}

export interface Threat {
  seat: number
  kind: 'riichi' | 'open' | 'quiet'
  /** Probability this player is tenpai right now. */
  tenpai: number
  /** For each kind: probability it deals in, given they are tenpai. */
  hit: number[]
  /** For each kind: probability it deals in (tenpai x hit). */
  risk: number[]
  genbutsu: boolean[]
  /** Expected points I pay if I deal in. */
  value: number
  isDealer: boolean
  /** Suit this hand seems to be collecting (混一色 honitsu / 清一色 chinitsu), or -1. */
  flushSuit: number
  /** What makes this player a threat, for the explanation. */
  notes: string[]
}

const tedashiKinds = (ds: DiscardEntry[], from: number, to: number): Kind[] =>
  ds.slice(from, to).map((d) => kindOf(d.tile))

/** Tiles that cannot be ronned by `seat` right now. */
export function genbutsuOf(view: View, seat: number): boolean[] {
  const obs = view.obs
  const safe = new Array<boolean>(34).fill(false)
  const own = obs.discards[seat]
  for (const d of own) safe[kindOf(d.tile)] = true
  // After a riichi the hand cannot change, so everything that has passed since is safe.
  // Without riichi, only tiles passed since their last discard are (same-turn furiten).
  const since = obs.riichi[seat] ? obs.riichiIndex[seat] : own.length ? own[own.length - 1].index : -1
  for (let s = 0; s < 4; s++) {
    if (s === seat) continue
    for (const d of obs.discards[s]) if (d.index > since) safe[kindOf(d.tile)] = true
  }
  return safe
}

/** Does this open hand look like it is collecting one suit? */
function flushSuitOf(view: View, seat: number): number {
  const obs = view.obs
  const melds = obs.melds[seat].filter((m) => m.type !== 'ankan')
  if (melds.length < 2) return -1
  const suits = new Set(melds.map((m) => suitOf(kindOf(m.tiles[0]))).filter((s) => s < 3))
  if (suits.size > 1) return -1
  // With only honor melds, guess the suit from what they never throw.
  const discards = obs.discards[seat]
  const thrown = [0, 0, 0]
  for (const d of discards) {
    const s = suitOf(kindOf(d.tile))
    if (s < 3) thrown[s]++
  }
  let suit = suits.size === 1 ? [...suits][0] : -1
  if (suit < 0) {
    if (discards.length < 6) return -1
    suit = thrown.indexOf(Math.min(...thrown))
  }
  const others = thrown.reduce((a, b) => a + b, 0) - thrown[suit]
  // They should be shedding the other two suits and keeping this one.
  if (discards.length >= 5 && thrown[suit] <= 1 && others >= 4) return suit
  return -1
}

function estimateOpenValue(view: View, seat: number, flushSuit: number): { value: number; notes: string[] } {
  const obs = view.obs
  const melds = obs.melds[seat]
  const notes: string[] = []
  let han = 0
  let yakuhai = 0
  let dora = 0
  let pons = 0
  for (const m of melds) {
    const k = kindOf(m.tiles[0])
    if (m.type !== 'chii') {
      pons++
      if (isYakuhaiFor(obs, seat, k)) {
        yakuhai += k === obs.bakaze && k === jikazeOf(obs, seat) ? 2 : 1
      }
    }
    for (const t of m.tiles) {
      dora += view.doraValue[kindOf(t)]
      if (isAka(t)) dora++
    }
  }
  han += yakuhai
  if (yakuhai) notes.push(`${yakuhai} han of 役牌 yakuhai showing`)
  if (flushSuit >= 0) {
    han += 2
    notes.push(`looks like 混一色 honitsu in ${['萬子 manzu', '筒子 pinzu', '索子 souzu'][flushSuit]}`)
  } else if (pons >= 2 && melds.every((m) => m.type !== 'chii')) {
    han += 1 // 対々和 toitoi is plausible
    notes.push('all pon so far: 対々和 toitoi is possible')
  }
  if (han === 0) han = 1 // an open hand needs a yaku: usually 断么九 tanyao or a hidden 役牌
  han += dora
  if (dora) notes.push(`${dora} ドラ dora showing in melds`)
  // Dora still hidden in the hand: roughly one unseen dora in four ends up there.
  let unseenDora = 0
  for (let k = 0; k < 34; k++) unseenDora += view.live[k] * view.doraValue[k]
  han += Math.min(1, unseenDora * 0.13)
  const dealer = seat === obs.dealer
  return { value: pointsForHan(han, dealer), notes }
}

/** Rough ron value for a (possibly fractional) han count, around 30-40 fu. */
export function pointsForHan(han: number, dealer: boolean): number {
  const table = [0, 1300, 2600, 5200, 7700, 8000, 12000, 12000, 16000, 16000, 16000, 24000, 24000, 32000]
  const lo = Math.max(0, Math.min(12, Math.floor(han)))
  const frac = Math.min(1, Math.max(0, han - lo))
  const v = table[lo] + (table[lo + 1] - table[lo]) * frac
  return v * (dealer ? 1.5 : 1)
}

export function assessThreats(view: View): Threat[] {
  const obs = view.obs
  const out: Threat[] = []
  for (let seat = 0; seat < 4; seat++) {
    if (seat === view.me) continue
    const isDealer = seat === obs.dealer
    const openMelds = obs.melds[seat].filter((m) => m.type !== 'ankan').length
    const turnIndex = Math.min(17, Math.max(0, obs.discards[seat].length))
    const notes: string[] = []
    let kind: Threat['kind']
    let tenpai: number
    let value: number
    let flushSuit = -1
    let weights: WaitWeights = RIICHI_WAITS

    if (obs.riichi[seat]) {
      kind = 'riichi'
      tenpai = 1
      // Every dora I can see is one they do not have.
      let seenDora = 0
      for (let k = 0; k < 34; k++) seenDora += view.visible[k] * view.doraValue[k]
      seenDora -= view.obs.doraIndicators.filter((t) => view.doraValue[kindOf(t)] > 0).length
      const who = isDealer ? 'dealer' : 'child'
      value =
        RIICHI_RON_VALUE[who] -
        RIICHI_RON_VALUE.perDora[who] * Math.min(4, Math.max(0, seenDora)) -
        RIICHI_RON_VALUE.perAka[who] * countVisibleAka(view)
      notes.push(isDealer ? '親 oya riichi: about 1.5x the usual cost' : 'declared 立直 riichi')
    } else if (openMelds > 0) {
      kind = 'open'
      weights = OPEN_WAITS
      tenpai = TENPAI_BY_MELDS[Math.min(3, openMelds)][turnIndex]
      if (openMelds >= 4) tenpai = 0.97
      flushSuit = flushSuitOf(view, seat)
      const est = estimateOpenValue(view, seat, flushSuit)
      value = est.value
      notes.push(`${openMelds} open meld${openMelds > 1 ? 's' : ''}`, ...est.notes)
    } else {
      kind = 'quiet'
      tenpai = TENPAI_BY_MELDS[0][turnIndex]
      value = isDealer ? DAMA_RON_VALUE.dealer : DAMA_RON_VALUE.child
    }

    const genbutsu = genbutsuOf(view, seat)
    const hit = waitModel(view, seat, genbutsu, weights, flushSuit)
    out.push({
      seat,
      kind,
      tenpai,
      hit,
      risk: hit.map((h) => h * tenpai),
      genbutsu,
      value,
      isDealer,
      flushSuit,
      notes,
    })
  }
  return out
}

function countVisibleAka(view: View): number {
  const obs = view.obs
  let n = obs.hand.filter(isAka).length
  for (let s = 0; s < 4; s++) {
    for (const m of obs.melds[s]) n += m.tiles.filter(isAka).length
    for (const d of obs.discards[s]) if (!d.called && isAka(d.tile)) n++
  }
  n += obs.doraIndicators.filter(isAka).length
  return n
}

/** P(tile wins | tenpai) for every kind, by counting the waits still possible. */
export function waitModel(
  view: View,
  seat: number,
  genbutsu: boolean[],
  w: WaitWeights,
  flushSuit: number,
): number[] {
  const obs = view.obs
  const live = view.live
  const hit = new Array<number>(34).fill(0)
  let z = 0

  // What they threw early, and what they threw to declare riichi.
  const ds = obs.discards[seat]
  const riichiAt = ds.findIndex((d) => d.riichi)
  const early = new Set(tedashiKinds(ds, 0, Math.min(EARLY_DISCARD_COUNT, riichiAt >= 0 ? riichiAt : ds.length)))
  const late = new Set<Kind>()
  if (riichiAt >= 0) late.add(kindOf(ds[riichiAt].tile))
  const hold = (k: Kind): number => (late.has(k) ? MATAGI_FACTOR : early.has(k) ? EARLY_DISCARD_FACTOR : 1)
  const own = new Set(ds.map((d) => kindOf(d.tile)))
  /** Is the tile (0-based number n in its suit) fully suji of what they threw themselves? */
  const trap = (base: number, n: number): boolean =>
    (n < 3 || own.has(base + n - 3)) && (n > 5 || own.has(base + n + 3))

  for (let s = 0; s < 3; s++) {
    const base = s * 9
    const suitFactor = flushSuit >= 0 && flushSuit !== s ? HONITSU_OFFSUIT_FACTOR : 1
    // adjacent pair a,a+1 (0-based numbers): ryanmen or penchan
    for (let a = 0; a <= 7; a++) {
      const combos = live[base + a] * live[base + a + 1]
      if (combos === 0) continue
      const lo = a - 1
      const hi = a + 2
      const penchan = a === 0 || a === 7
      let weight = (penchan ? w.penchan : w.ryanmen) * combos * suitFactor * hold(base + a) * hold(base + a + 1)
      const waits: number[] = []
      if (lo >= 0) waits.push(base + lo)
      if (hi <= 8) waits.push(base + hi)
      if (waits.some((k) => genbutsu[k])) weight *= FURITEN_PATTERN_FACTOR
      else if (penchan && trap(base, waits[0] - base)) weight *= SUJI_TRAP_FACTOR
      z += weight
      for (const k of waits) hit[k] += weight
    }
    // gapped pair a,a+2: kanchan
    for (let a = 0; a <= 6; a++) {
      const combos = live[base + a] * live[base + a + 2]
      if (combos === 0) continue
      const mid = a + 1
      const edgeWait = mid <= 2 || mid >= 6
      let weight = w.kanchan * (edgeWait ? w.kanchanEdge : 1) * combos * suitFactor * hold(base + a) * hold(base + a + 2)
      if (genbutsu[base + mid]) weight *= FURITEN_PATTERN_FACTOR
      else if (trap(base, mid)) weight *= SUJI_TRAP_FACTOR
      z += weight
      hit[base + a + 1] += weight
    }
  }
  for (let k = 0; k < 34; k++) {
    const n = live[k]
    if (n === 0) continue
    const honor = isHonor(k)
    const pos = honor ? -1 : k % 9
    const terminal = pos === 0 || pos === 8
    const edge = pos === 1 || pos === 7
    const pairBias = honor ? w.shanponHonor : terminal ? w.shanponTerminal : edge ? w.shanponEdge : 1
    const singleBias = honor ? w.tankiHonor : terminal ? w.tankiTerminal : 1
    const suitFactor = !honor && flushSuit >= 0 && flushSuit !== suitOf(k) ? HONITSU_OFFSUIT_FACTOR : 1
    const fur = genbutsu[k] ? FURITEN_PATTERN_FACTOR : 1
    // 双碰 shanpon: they hold a pair of it. Two pairs make one wait, so each pair
    // carries half a pattern but the tile is hit whenever its pair is one of them.
    const pair = ((n * (n - 1)) / 2) * w.shanpon * pairBias * suitFactor * fur * hold(k)
    z += pair / 2
    hit[k] += pair
    // 単騎 tanki: they hold one.
    const single = n * w.tanki * singleBias * suitFactor * fur
    z += single
    hit[k] += single
  }
  if (z <= 0) return hit
  for (let k = 0; k < 34; k++) hit[k] = genbutsu[k] ? 0 : Math.min(0.6, (hit[k] / z) * MULTI_WAIT_FACTOR)
  return hit
}

/** Name the safety category of a tile against one player, for explanations. */
export function classify(view: View, threat: Threat, k: Kind): Safety {
  const live = view.live
  if (threat.genbutsu[k]) {
    return { id: 'genbutsu', label: '現物 genbutsu', detail: 'they discarded it or let it pass, so they cannot win on it', oneChance: false }
  }
  if (isHonor(k)) {
    // `live` already excludes my own copies.
    if (live[k] === 0) {
      return { id: 'dead-honor', label: 'last copy', detail: 'every other copy is visible; only 国士無双 kokushi could win on it', oneChance: false }
    }
    if (live[k] === 1) {
      return { id: 'honor', label: '字牌 jihai, one copy unseen', detail: 'only a 単騎 tanki (single-tile) wait can hit it', oneChance: false }
    }
    if (live[k] === 2) {
      return { id: 'honor', label: '字牌 jihai, two copies unseen', detail: 'a 双碰 shanpon or 単騎 tanki wait can hit it', oneChance: false }
    }
    return { id: 'honor', label: '生牌 shonpai (unseen honor)', detail: 'nobody has shown one, so a pair of them may be waiting', oneChance: false }
  }
  const base = suitOf(k) * 9
  const n = k - base // 0..8
  const num = n + 1
  const group = num === 1 || num === 9 ? '1-9' : num === 2 || num === 8 ? '2-8' : num === 3 || num === 7 ? '3-7' : '4-5-6'
  // Each side: the ryanmen that would wait on this tile and on the tile three away.
  const sides: { status: 'live' | 'suji' | 'kabe'; one: boolean }[] = []
  const side = (a: number, b: number, partner: number): void => {
    // a, b: the two tiles they would hold; partner: the other tile that shape waits on
    if (partner < 0 || partner > 8) {
      // 12 waiting on 3, or 89 waiting on 7: a penchan, not a ryanmen
      return
    }
    if (threat.genbutsu[base + partner]) sides.push({ status: 'suji', one: false })
    else if (live[base + a] === 0 || live[base + b] === 0) sides.push({ status: 'kabe', one: false })
    else sides.push({ status: 'live', one: live[base + a] === 1 || live[base + b] === 1 })
  }
  if (n >= 3) side(n - 2, n - 1, n - 3)
  if (n <= 5) side(n + 1, n + 2, n + 3)
  const liveSides = sides.filter((s) => s.status === 'live')
  const oneChance = liveSides.length > 0 && liveSides.every((s) => s.one)
  const other = 'only 嵌張 kanchan, 辺張 penchan, 双碰 shanpon or 単騎 tanki waits can hit it'
  if (liveSides.length === 0) {
    const allKabe = sides.length > 0 && sides.every((s) => s.status === 'kabe')
    if (allKabe) return { id: 'kabe', label: `壁 kabe (no-chance) ${num}`, detail: `the tiles a 両面 ryanmen would need are all visible; ${other}`, oneChance: false }
    if (group === '4-5-6') return { id: 'nakasuji', label: `中筋 nakasuji ${num}`, detail: `both ryanmen that wait on it are ruled out by their discards; ${other}`, oneChance: false }
    return { id: 'suji', label: `筋 suji ${num}`, detail: `the ryanmen that waits on it would be フリテン furiten; ${other}`, oneChance: false }
  }
  if (sides.length === 2 && liveSides.length === 1) {
    return { id: 'katasuji', label: `片筋 katasuji ${num}`, detail: 'one of the two ryanmen that wait on it is ruled out, the other is still possible', oneChance }
  }
  return {
    id: 'muji',
    label: `無筋 muji ${group}${oneChance ? ' (one-chance)' : ''}`,
    detail:
      group === '4-5-6'
        ? 'two different ryanmen can wait on it, plus kanchan and pair waits'
        : 'a ryanmen can wait on it, plus kanchan and pair waits',
    oneChance,
  }
}

/** Convenience for messages: "5p". */
export const tileName = (k: Kind): string => kindStr(k)

export { numOf }
