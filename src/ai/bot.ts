/**
 * The three computer players. They are meant to play like decent club
 * players, not like the evaluator: fast one-step tile efficiency, a few
 * value habits (keep dora, pon yakuhai), riichi on most tenpai hands and
 * silence on some (a hand that is big enough, a bad wait, late), and folding
 * against an attack when their own hand is far away. Each has a style and
 * makes the occasional loose play, so the table does not feel scripted.
 */

import type { CallAction, CallOptions, Round, TurnAction, TurnOptions } from '../engine/game'
import { keyed } from '../engine/rng'
import { shanten, shantenStandard } from '../engine/shanten'
import { type Kind, type TileId, isAka, isDragon, isHonor, isYaochuu, kindOf, suitOf } from '../engine/tiles'
import { evaluateWin, payment } from '../engine/yaku'
import { type Threat, assessThreats } from './danger'
import { type View, makeView } from './view'

export interface BotStyle {
  name: string
  /** 0 = folds early, 1 = pushes most hands. */
  aggression: number
  /** 0 = stays closed, 1 = calls whenever it speeds the hand up. */
  calling: number
  /** Size of random error in tile choice (in ukeire tiles). */
  looseness: number
}

export const BOT_STYLES: BotStyle[] = [
  { name: 'steady', aggression: 0.5, calling: 0.45, looseness: 1.2 },
  { name: 'attacker', aggression: 0.8, calling: 0.7, looseness: 1.8 },
  { name: 'careful', aggression: 0.3, calling: 0.25, looseness: 1.0 },
]

function ukeireCount(view: View, counts: number[], melds: number, s: number): number {
  let total = 0
  for (let k = 0; k < 34; k++) {
    if (counts[k] >= 4 || view.live[k] === 0) continue
    counts[k]++
    const s2 = melds > 0 ? shantenStandard(counts, melds) : shanten(counts, 0)
    counts[k]--
    if (s2 < s) total += view.live[k]
  }
  return total
}

const sh = (counts: number[], melds: number): number => (melds > 0 ? shantenStandard(counts, melds) : shanten(counts, 0))

function tileCost(view: View, threats: Threat[], k: Kind): number {
  let cost = 0
  for (const t of threats) cost += t.risk[k] * t.value * (1 + 0.45 * view.doraValue[k])
  return cost
}

/** How much a tile is worth keeping for reasons other than raw ukeire. */
function keepValue(view: View, counts: number[], k: Kind, tile: TileId): number {
  let v = 0
  v += view.doraValue[k] * 2.5
  if (isAka(tile)) v += 2.5
  if (isHonor(k)) {
    const yakuhai = isDragon(k) || k === view.bakaze || k === view.jikaze
    if (counts[k] >= 2) v += yakuhai ? 4 : 1
    else if (yakuhai && view.live[k] >= 2 && view.turn <= 5) v += 0.8
    else v -= 1.5
  } else {
    const n = k % 9
    // Middle tiles make better shapes than edge tiles.
    v += n === 0 || n === 8 ? -1 : n === 1 || n === 7 ? -0.3 : 0.4
  }
  return v
}

function hasYakuPath(view: View, counts: number[], meldKinds: { pon: boolean; kind: Kind }[]): boolean {
  // A yakuhai set already made, or a yakuhai pair that can still be completed.
  for (const m of meldKinds) {
    if (m.pon && (isDragon(m.kind) || m.kind === view.bakaze || m.kind === view.jikaze)) return true
  }
  let yaochuu = 0
  const suit = [0, 0, 0, 0]
  let total = 0
  let pairs = 0
  for (let k = 0; k < 34; k++) {
    const c = counts[k]
    if (!c) continue
    total += c
    suit[suitOf(k)] += c
    if (isYaochuu(k)) yaochuu += c
    if (c >= 2) pairs++
    const yakuhai = isDragon(k) || k === view.bakaze || k === view.jikaze
    if (yakuhai && (c >= 3 || (c === 2 && view.live[k] >= 1))) return true
  }
  for (const m of meldKinds) {
    suit[suitOf(m.kind)] += 3
    total += 3
    if (m.pon ? isYaochuu(m.kind) : m.kind % 9 === 0 || m.kind % 9 === 6) yaochuu += 3
  }
  if (yaochuu === 0) return true // 断么九 tanyao
  if (Math.max(suit[0], suit[1], suit[2]) + suit[3] >= total - 1) return true // 混一色 honitsu
  if (pairs >= 4 && meldKinds.every((m) => m.pon)) return true // 対々和 toitoi
  return false
}

/**
 * What a closed tenpai hand wins by ron without declaring riichi: the share
 * of its live winning tiles that have a yaku, and the average payment on them.
 */
function silentRon(view: View, counts: number[], aka: number): { share: number; points: number } {
  let dora = 0
  for (let k = 0; k < 34; k++) dora += counts[k] * view.doraValue[k]
  for (const m of view.melds) for (const t of m.tiles) dora += view.doraValue[kindOf(t)]
  let live = 0
  let withYaku = 0
  let points = 0
  for (let k = 0; k < 34; k++) {
    if (!view.live[k] || counts[k] >= 4) continue
    counts[k]++
    const input = { hand: counts, melds: view.melds, winKind: k, tsumo: false, bakaze: view.bakaze, jikaze: view.jikaze, dora: dora + view.doraValue[k], aka }
    if (evaluateWin({ ...input, riichi: 1 })) {
      live += view.live[k]
      const silent = evaluateWin({ ...input, riichi: 0 })
      if (silent) {
        withYaku += view.live[k]
        points += view.live[k] * payment(silent.base, view.isDealer, false, 0).ron
      }
    }
    counts[k]--
  }
  return { share: live ? withYaku / live : 0, points: withYaku ? points / withYaku : 0 }
}

const meldKindsOf = (view: View): { pon: boolean; kind: Kind }[] =>
  view.melds.map((m) => ({ pon: m.type !== 'chii', kind: Math.min(...m.tiles.map(kindOf)) }))

export function botTurn(round: Round, opts: TurnOptions, style: BotStyle): TurnAction {
  // Every random choice is keyed to the hand, the seat, the turn and the tile
  // it concerns, so the same situation always gets the same slip.
  const step = round.players[opts.seat].discards.length
  const chance = (tag: number, item: number): number => keyed(round.seed, opts.seat, step, tag, item)
  if (opts.canTsumo) return { type: 'tsumo' }
  const seat = opts.seat
  const obs = round.observe(seat)
  if (obs.riichi[seat]) return { type: 'discard', tile: opts.discards[0] }
  const view = makeView(obs)
  const threats = assessThreats(view)
  const melds = view.meldCount
  const counts = view.counts

  // Distinct faces only.
  const seen = new Set<string>()
  const options: { tile: TileId; k: Kind; s: number; u: number; cost: number; keep: number }[] = []
  for (const t of opts.discards) {
    const k = kindOf(t)
    const key = `${k}${isAka(t) ? 'r' : ''}`
    if (seen.has(key)) continue
    seen.add(key)
    counts[k]--
    const s = sh(counts, melds)
    options.push({ tile: t, k, s, u: 0, cost: tileCost(view, threats, k), keep: keepValue(view, counts, k, t) })
    counts[k]++
  }
  const minS = Math.min(...options.map((o) => o.s))
  for (const o of options) {
    if (o.s > minS) continue
    counts[o.k]--
    o.u = ukeireCount(view, counts, melds, o.s)
    counts[o.k]++
  }

  // 暗槓 ankan when it costs nothing.
  if (opts.ankan.length && !threats.some((t) => t.kind === 'riichi') && chance(1, opts.ankan[0]) < 0.7) {
    const k = opts.ankan[0]
    counts[k] -= 4
    const after = shantenStandard(counts, melds + 1)
    counts[k] += 4
    // 14 tiles before the kan: compare with the best 13-tile shanten.
    if (after <= minS) return { type: 'ankan', kind: k }
  }
  if (opts.kakan.length && minS <= 1 && !threats.some((t) => t.kind === 'riichi') && chance(2, opts.kakan[0]) < 0.5) {
    return { type: 'kakan', tile: opts.kakan[0] }
  }

  // Push or fold?
  const danger = threats.filter((t) => t.kind === 'riichi' || t.tenpai >= 0.55)
  const worst = danger.reduce((m, t) => Math.max(m, t.value * t.tenpai), 0)
  let fold = false
  if (danger.length > 0) {
    const turn = view.turn
    const bestU = Math.max(...options.filter((o) => o.s === minS).map((o) => o.u))
    if (minS >= 2) fold = true
    else if (minS === 1) {
      const good = bestU >= 14
      const push = style.aggression + (good ? 0.25 : -0.15) + (turn <= 8 ? 0.1 : -0.2) - (worst > 7000 ? 0.15 : 0)
      fold = push < 0.62
    } else {
      // Tenpai: only a bad, cheap, late hand gives up.
      fold = bestU <= 2 && turn >= 13 && style.aggression < 0.6
    }
  }
  if (fold) {
    let best = options[0]
    for (const o of options) {
      if (o.cost < best.cost - 1 || (Math.abs(o.cost - best.cost) <= 1 && (o.s < best.s || (o.s === best.s && o.u > best.u)))) best = o
    }
    return { type: 'discard', tile: best.tile }
  }

  // Attack: widest hand, nudged by what is worth keeping and what is dangerous.
  let best = options[0]
  let bestScore = -Infinity
  const pressure = danger.length > 0 ? 1 / 220 : 1 / 600
  for (const o of options) {
    if (o.s > minS) continue
    const score = o.u - o.keep - o.cost * pressure + (chance(3, o.tile) - 0.5) * style.looseness
    if (score > bestScore) {
      bestScore = score
      best = o
    }
  }

  // 立直 riichi, or 黙聴 damaten? People stay silent with a hand that is big
  // enough already, with a bad wait against someone else's riichi, sometimes
  // with a bad wait and no yaku while the hand can still improve, and more and
  // more often as the wall runs down.
  if (best.s === 0 && opts.riichiDiscards.some((t) => kindOf(t) === best.k)) {
    const late = view.drawsLeft <= 2
    const thin = best.u <= 2 && view.turn >= 12
    let silent = late || thin
    if (!silent) {
      counts[best.k]--
      const ron = silentRon(view, counts, view.akaInHand - (isAka(best.tile) ? 1 : 0))
      counts[best.k]++
      const allYaku = ron.share > 0.99
      const chased = threats.some((t) => t.kind === 'riichi')
      let p = 0
      if (allYaku && ron.points >= 7700) p = 0.9
      else if (allYaku && ron.points >= 5200) p = 0.85 - 0.5 * style.aggression
      else if (allYaku && best.u <= 4) p = chased ? 0.75 : 0.45
      else if (ron.share === 0 && best.u <= 4 && view.turn <= 8) p = 0.1 + 0.6 * (1 - style.aggression)
      if (view.turn >= 11) p = Math.max(p, allYaku ? 0.7 : 0.12 * (view.turn - 10))
      // One draw per hand, so a player who stays silent keeps to it.
      silent = keyed(round.seed, seat, 7) < p
    }
    if (!silent) {
      const tile = opts.riichiDiscards.find((t) => kindOf(t) === best.k && isAka(t) === isAka(best.tile)) ?? best.tile
      return { type: 'discard', tile, riichi: true }
    }
  }
  return { type: 'discard', tile: best.tile }
}

export function botCall(round: Round, call: CallOptions, style: BotStyle): CallAction {
  const chance = (tag: number, a: number, b: number): number => keyed(round.seed, call.seat, round.discardCount, tag, a * 136 + b)
  if (call.ron) return { type: 'ron' }
  const obs = round.observe(call.seat)
  const view = makeView(obs)
  const threats = assessThreats(view)
  const counts = view.counts
  const melds = view.meldCount
  const k = kindOf(call.tile)
  const before = sh(counts, melds)
  const underAttack = threats.some((t) => t.kind === 'riichi')

  // Shanten after a call and the best discard.
  const after = (a: Kind, b: Kind): number => {
    counts[a]--
    counts[b]--
    let best = 9
    for (let x = 0; x < 34; x++) {
      if (!counts[x] || x === k) continue
      counts[x]--
      const s = shantenStandard(counts, melds + 1)
      if (s < best) best = s
      counts[x]++
    }
    counts[a]++
    counts[b]++
    return best
  }

  const meldKinds = meldKindsOf(view)
  const consider = (type: 'pon' | 'chii', pair: [TileId, TileId]): boolean => {
    const a = kindOf(pair[0])
    const b = kindOf(pair[1])
    const s = after(a, b)
    if (s >= before) return false
    counts[a]--
    counts[b]--
    const yaku = hasYakuPath(view, counts, [...meldKinds, { pon: type === 'pon', kind: Math.min(a, b, k) }])
    counts[a]++
    counts[b]++
    if (!yaku) return false
    if (underAttack && s > 0) return false
    const yakuhaiPon = type === 'pon' && (isDragon(k) || k === view.bakaze || k === view.jikaze)
    const alreadyOpen = !view.menzen
    // A closed hand close to a good riichi usually stays closed.
    if (!alreadyOpen && !yakuhaiPon && before <= 1 && chance(4, pair[0], pair[1]) > style.calling * 0.4) return false
    let want = style.calling
    if (yakuhaiPon) want += 0.45
    if (alreadyOpen) want += 0.35
    if (s === 0) want += 0.2
    if (view.turn >= 9) want += 0.15
    return chance(5, pair[0], pair[1]) < want
  }

  for (const pair of call.pon) if (consider('pon', pair)) return { type: 'pon', tiles: pair }
  for (const pair of call.chii) if (consider('chii', pair)) return { type: 'chii', tiles: pair }
  return { type: 'pass' }
}
