/**
 * The evaluator. For every legal action it builds one number, the expected
 * points gained (EV), out of named parts:
 *
 *   EV = - deal-in now                      (danger.ts: who is tenpai x which waits hit this tile)
 *        + (1 - deal-in now) x best of
 *            push:  points I win            (offense.ts: win probability x hand value)
 *                   + tenpai at the draw
 *                   - deal-ins while I keep pushing
 *                   - the riichi stick if I do not win
 *            fold:  - deal-ins once I run out of safe tiles
 *        + flexibility                       (draws that improve the shape without lowering shanten)
 *        - safety reserve                    (what I am left holding if someone attacks next)
 *
 * Because the parts are kept, the difference between two actions can be
 * explained part by part (explain.ts).
 */

import type { CallOptions, Observation, TurnOptions } from '../engine/game'
import { shanten, shantenStandard } from '../engine/shanten'
import { type Kind, type TileId, isAka, isDragon, isYaochuu, kindOf, suitOf } from '../engine/tiles'
import type { Meld } from '../engine/yaku'
import { type Safety, type Threat, assessThreats, classify } from './danger'
import { type Mode, type Node, type OffenseCtx, beamFor, evalNode, withTegawari } from './offense'
import {
  GRADES,
  type GradeId,
  MENZEN_TENPAI_CDF,
  OPP_TSUMO_SHARE,
  OPP_WIN_HAZARD,
  RIICHI_INTIMIDATION,
  TENPAI_AT_DRAW_VALUE,
  TENPAI_BY_MELDS,
  threatSoon,
} from './params'
import { type View, makeView } from './view'

export interface RiskLine {
  seat: number
  /** Probability of dealing in to this player with this tile. */
  prob: number
  /** Points paid if it happens. */
  cost: number
  tenpai: number
  hit: number
  safety: Safety
}

export interface Candidate {
  tile: TileId
  kind: Kind
  aka: boolean
  riichi: boolean
  /** How the hand is meant to be finished. */
  mode: Mode
  /** Closed now but best played by calling. */
  wantsToCall: boolean
  plan: 'push' | 'fold'
  shanten: number
  ukeire: number
  accept: Kind[]
  node: Node
  winProb: number
  /** Average points when the hand wins. */
  winPoints: number
  /** Expected points won (winProb x winPoints, discounted for being beaten to it). */
  attack: number
  tenpaiAtDraw: number
  risks: RiskLine[]
  dealIn: number
  dealInCost: number
  futureRisk: number
  stick: number
  flex: number
  /** Live tiles that improve the shape without lowering shanten. */
  flexTiles: number
  reserve: number
  /** Kind left in hand as the next tile to go, and how dangerous it would be. */
  reserveTile: Kind | null
  pushValue: number
  foldValue: number
  ev: number
  loss: number
  grade: GradeId
}

export interface TurnAnalysis {
  view: View
  threats: Threat[]
  candidates: Candidate[]
  best: Candidate
  /** Winning by tsumo is available (always right in this trainer). */
  tsumo: { points: number } | null
  /** Current shanten of the 13 tiles I would keep at best. */
  shanten: number
  ms: number
}

interface OpponentCurve {
  /** sigma[i]: chance that no opponent wins during go-around i. */
  sigma: number[]
  /** tsumoCost[i]: points I expect to lose in go-around i to an opponent's tsumo. */
  tsumoCost: number[]
}

const curveCache = new WeakMap<Threat[], Map<string, OpponentCurve>>()

/** How the opponents' chances of winning develop over the rest of the hand. */
function opponentCurve(view: View, threats: Threat[], draws: number, iRiichi: boolean): OpponentCurve {
  let byKey = curveCache.get(threats)
  if (!byKey) {
    byKey = new Map()
    curveCache.set(threats, byKey)
  }
  const key = `${draws}:${iRiichi ? 1 : 0}`
  const hit = byKey.get(key)
  if (hit) return hit
  const sigma: number[] = []
  const tsumoCost: number[] = []
  for (let i = 0; i < Math.max(1, draws); i++) {
    let s = 1
    let cost = 0
    for (const t of threats) {
      let tenpai: number
      let hazard: number
      const turn = Math.min(19, view.obs.discards[t.seat].length + i)
      if (t.kind === 'riichi') {
        tenpai = 1
        hazard = OPP_WIN_HAZARD.riichi
      } else if (t.kind === 'open') {
        const melds = Math.min(3, view.obs.melds[t.seat].filter((m) => m.type !== 'ankan').length)
        tenpai = TENPAI_BY_MELDS[melds][Math.min(17, turn)]
        hazard = OPP_WIN_HAZARD.open
      } else {
        const now = MENZEN_TENPAI_CDF[Math.min(19, view.obs.discards[t.seat].length)]
        const then = MENZEN_TENPAI_CDF[turn]
        tenpai = t.tenpai + (then - now) / Math.max(0.2, 1 - now)
        hazard = OPP_WIN_HAZARD.quiet
      }
      if (iRiichi && t.kind !== 'riichi') hazard *= RIICHI_INTIMIDATION
      const win = Math.min(1, tenpai) * hazard
      s *= 1 - win
      // A tsumo is paid by everyone: half by the dealer, a quarter by each other player.
      const share = t.isDealer ? 1 / 3 : view.isDealer ? 0.5 : 0.25
      cost += win * OPP_TSUMO_SHARE * share * t.value * 1.15
    }
    sigma.push(s)
    tsumoCost.push(cost)
  }
  const curve = { sigma, tsumoCost }
  byKey.set(key, curve)
  return curve
}

function sigmaFor(view: View, threats: Threat[], draws: number, iRiichi: boolean): number[] {
  return opponentCurve(view, threats, draws, iRiichi).sigma
}

interface PlanEval {
  node: Node
  ctx: OffenseCtx
  mode: Mode
  wantsToCall: boolean
  score: number
}

interface EvalSetup {
  view: View
  threats: Threat[]
  /** The 14 (or 11, 8, ...) tiles the 13 are cut from. */
  root: number[]
  melds: Meld[]
  draws: number
  caches: Map<string, Map<string, Node>>
  /** Kinds that are 役牌 yakuhai for me. */
  yakuhai: boolean[]
}

function yakuhaiKinds(view: View): boolean[] {
  const y = new Array<boolean>(34).fill(false)
  y[31] = y[32] = y[33] = true
  y[view.bakaze] = true
  y[view.jikaze] = true
  return y
}

function meldDoraOf(view: View, melds: Meld[]): number {
  let n = 0
  for (const m of melds) for (const t of m.tiles) n += view.doraValue[kindOf(t)]
  return n
}

function makeCtx(
  setup: EvalSetup,
  mode: Mode,
  fakeOpen: boolean,
  aka: number,
  sigma: number[],
  beam: number[],
  cacheKey: string,
): OffenseCtx {
  const { view } = setup
  let cache = setup.caches.get(cacheKey)
  if (!cache) {
    cache = new Map()
    setup.caches.set(cacheKey, cache)
  }
  return {
    root: setup.root,
    live: view.live,
    unseen: view.unseen,
    melds: setup.melds,
    mode,
    fakeOpen,
    draws: setup.draws,
    sigma,
    bakaze: view.bakaze,
    jikaze: view.jikaze,
    isDealer: view.isDealer,
    honba: view.obs.honba,
    pot: view.obs.kyoutaku * 1000,
    doraValue: view.doraValue,
    meldDora: meldDoraOf(view, setup.melds),
    aka,
    myDiscards: view.myDiscardKinds,
    beam,
    cache,
  }
}

/** Could this closed hand reasonably be finished by calling? */
function openPlanViable(view: View, counts: number[]): boolean {
  let yaochuu = 0
  let pairs = 0
  const suit = [0, 0, 0, 0]
  let total = 0
  for (let k = 0; k < 34; k++) {
    const c = counts[k]
    if (!c) continue
    total += c
    suit[suitOf(k)] += c
    if (isYaochuu(k)) yaochuu += c
    if (c >= 2) pairs++
    if (c >= 2 && (isDragon(k) || k === view.bakaze || k === view.jikaze) && (c >= 3 || view.live[k] >= 1)) return true
  }
  if (yaochuu <= 1) return true // 喰いタン kuitan
  if (Math.max(suit[0], suit[1], suit[2]) + suit[3] >= total - 2) return true // 混一色 honitsu
  if (pairs >= 4) return true // 対々和 toitoi
  return false
}

function planValue(node: Node, draws: number): number {
  return node.h[draws] + node.tp[draws] * TENPAI_AT_DRAW_VALUE
}

/** Evaluate a 13-tile hand under each sensible plan and keep the best. */
function evalPlans(
  setup: EvalSetup,
  counts: number[],
  aka: number,
  opts: { riichiNow: boolean; allowRiichiLater: boolean; narrow: boolean },
): PlanEval {
  const { view, threats, melds, draws } = setup
  const open = melds.some((m) => m.type !== 'ankan')
  const sClosed = open ? shantenStandard(counts, melds.length) : shanten(counts, melds.length)
  const beam = beamFor(sClosed, opts.narrow)
  if (open) {
    const sigma = sigmaFor(view, threats, draws, false)
    const ctx = makeCtx(setup, 'open', false, aka, sigma, beam, `open:${aka}`)
    const node = evalNode(ctx, counts, 0)
    return { node, ctx, mode: 'open', wantsToCall: false, score: planValue(node, draws) }
  }
  if (sClosed === 0 && !opts.riichiNow) {
    // Tenpai and staying silent.
    const sigma = sigmaFor(view, threats, draws, false)
    const ctx = makeCtx(setup, 'dama', false, aka, sigma, beam, `dama:${aka}`)
    const node = evalNode(ctx, counts, 0)
    return { node, ctx, mode: 'dama', wantsToCall: false, score: planValue(node, draws) }
  }
  const closedMode: Mode = opts.allowRiichiLater || opts.riichiNow ? 'riichi' : 'dama'
  const sigma = sigmaFor(view, threats, draws, opts.riichiNow)
  const ctx = makeCtx(setup, closedMode, false, aka, sigma, beam, `${closedMode}:${aka}:${opts.riichiNow ? 1 : 0}`)
  const sOpen = shantenStandard(counts, 0)
  const openCtx = (): OffenseCtx =>
    makeCtx(setup, 'open', true, aka, sigmaFor(view, threats, draws, false), beamFor(sOpen, opts.narrow), `fake:${aka}`)
  if (!opts.riichiNow && sClosed > 0) {
    // Staying closed still allows a pon of a yakuhai pair.
    ctx.pon = openCtx()
    ctx.yakuhai = setup.yakuhai
  }
  const node = evalNode(ctx, counts, 0)
  let best: PlanEval = { node, ctx, mode: closedMode, wantsToCall: false, score: planValue(node, draws) }
  if (!opts.riichiNow && sClosed > 0 && openPlanViable(view, counts)) {
    const ctxOpen = openCtx()
    const nodeOpen = evalNode(ctxOpen, counts, 0)
    const score = planValue(nodeOpen, draws)
    if (score > best.score) best = { node: nodeOpen, ctx: ctxOpen, mode: 'open', wantsToCall: true, score }
  }
  return best
}

/** Expected points lost by throwing `k` now, split by opponent. */
function riskOf(view: View, threats: Threat[], k: Kind, aka: boolean): { lines: RiskLine[]; prob: number; cost: number } {
  const lines: RiskLine[] = []
  let safe = 1
  let cost = 0
  // Dealing in with a dora hands them the han as well.
  const doraFactor = 1 + 0.45 * (view.doraValue[k] + (aka ? 1 : 0))
  for (const t of threats) {
    const prob = t.risk[k]
    const c = t.value * doraFactor
    lines.push({ seat: t.seat, prob, cost: c, tenpai: t.tenpai, hit: t.hit[k], safety: classify(view, t, k) })
    safe *= 1 - prob
    cost += prob * c
  }
  lines.sort((a, b) => b.prob * b.cost - a.prob * a.cost)
  return { lines, prob: 1 - safe, cost }
}

/** Cost of one tile against every opponent, as if discarding it now. */
function riskCost(view: View, threats: Threat[], k: Kind): number {
  let cost = 0
  for (const t of threats) cost += t.risk[k] * t.value * (1 + 0.45 * view.doraValue[k])
  return cost
}

/** Average cost and deal-in chance of throwing a random unseen tile: what pushing costs per turn. */
function averageDrawRisk(view: View, threats: Threat[]): { cost: number; prob: number } {
  let cost = 0
  let prob = 0
  for (let k = 0; k < 34; k++) {
    if (view.live[k] === 0) continue
    const share = view.live[k] / view.unseen
    cost += share * riskCost(view, threats, k)
    let safe = 1
    for (const t of threats) safe *= 1 - t.risk[k]
    prob += share * (1 - safe)
  }
  return { cost, prob }
}

/**
 * If I keep pushing, the hand goes on until I win, an opponent wins, I deal in,
 * or the wall runs out. Returns how many more tiles I expect to throw, and the
 * points I expect to lose to opponents' tsumo along the way.
 */
function pushOutlook(curve: OpponentCurve, draws: number, winProb: number, dealIn: number): { pushes: number; tsumoLoss: number } {
  // Constant per-turn chance of winning that adds up to the hand's win probability.
  const win = 1 - (1 - Math.min(0.95, winProb)) ** (1 / Math.max(1, draws))
  let alive = 1
  let pushes = 0
  let tsumoLoss = 0
  for (let t = 0; t < draws; t++) {
    tsumoLoss += alive * (curve.tsumoCost[t] ?? 0)
    alive *= (curve.sigma[t] ?? 1) * (1 - win) * (1 - dealIn)
    if (t < draws - 1) pushes += alive
  }
  return { pushes, tsumoLoss }
}

/** Points lost to opponents' tsumo if I fold and the hand runs its course. */
function foldTsumoLoss(curve: OpponentCurve, draws: number): number {
  let alive = 1
  let loss = 0
  for (let t = 0; t < draws; t++) {
    loss += alive * (curve.tsumoCost[t] ?? 0)
    alive *= curve.sigma[t] ?? 1
  }
  return loss
}

/** How dangerous a tile would be if an opponent attacked now: mean over opponents. */
function genericDanger(threats: Threat[], k: Kind): number {
  let sum = 0
  for (const t of threats) sum += t.hit[k]
  return sum / Math.max(1, threats.length)
}

/**
 * The tile that would go next if nothing useful is drawn, and how dangerous it
 * is. A hand whose spare tile is safe has an 安全牌 anzenpai in reserve.
 */
function reserveOf(threats: Threat[], counts: number[], melds: number, s: number): { tile: Kind | null; danger: number } {
  const std = melds > 0
  const shOf = (c: number[]): number => (std ? shantenStandard(c, melds) : shanten(c, 0))
  let tile: Kind | null = null
  let danger = Infinity
  for (let k = 0; k < 34; k++) {
    if (!counts[k]) continue
    counts[k]--
    // A spare tile: the hand is exactly as far from tenpai without it.
    const spare = shOf(counts) <= s
    counts[k]++
    if (!spare) continue
    const d = genericDanger(threats, k)
    if (d < danger) {
      danger = d
      tile = k
    }
  }
  return { tile, danger: tile === null ? 0 : danger }
}

/**
 * What folding costs: safe tiles run out. `costs` are my tiles' deal-in costs,
 * safest first. Each further tile is needed half as often as the one before:
 * the hand may end first, and the draw itself or a tile that has just passed
 * is often safe. That gives about 2, 1 and 0.5 forced unsafe discards with 0,
 * 1 and 2 genbutsu in hand, the figures nisi measured.
 */
function foldCost(costs: number[], draws: number): number {
  const needed = Math.min(costs.length, 4, draws)
  let value = 0
  let weight = 1
  for (let i = 0; i < needed; i++) {
    value -= costs[i] * weight
    weight *= 0.5
  }
  return value
}

function gradeOf(loss: number): GradeId {
  for (const g of GRADES) if (loss <= g.max) return g.id
  return 'blunder'
}

function altCache(setup: EvalSetup, plan: PlanEval): Map<string, Node> {
  const key = `alt:${plan.mode}:${plan.wantsToCall ? 1 : 0}:${plan.ctx.aka}`
  let cache = setup.caches.get(key)
  if (!cache) {
    cache = new Map()
    setup.caches.set(key, cache)
  }
  return cache
}

interface BuildArgs {
  /** Look for 手変わり tegawari (costly: only for the contenders). */
  tegawari: boolean
  setup: EvalSetup
  /** 13 tiles kept. */
  counts: number[]
  tile: TileId
  riichi: boolean
  allowRiichiLater: boolean
  narrow: boolean
  akaAfter: number
  /** I am already in riichi (no choice, no fold). */
  locked: boolean
}

function buildCandidate(a: BuildArgs): Candidate {
  const { setup, counts } = a
  const { view, threats, draws } = setup
  const k = kindOf(a.tile)
  const plan = evalPlans(setup, counts, a.akaAfter, { riichiNow: a.riichi, allowRiichiLater: a.allowRiichiLater, narrow: a.narrow })
  const node = plan.node
  const committed = a.riichi || a.locked
  let winProb = node.f[draws]
  let attack = node.h[draws]
  let tenpaiAtDraw = node.tp[draws]
  let stick = node.st[draws]
  // 手変わり tegawari: draws that improve the hand without lowering shanten.
  let flex = 0
  let flexTiles = 0
  if (a.tegawari && !committed && node.shanten <= 4) {
    // Far from tenpai the swapped hands are scored on a narrower tree.
    const alt = node.shanten >= 3 ? { ...plan.ctx, beam: beamFor(node.shanten, true), cache: altCache(setup, plan) } : plan.ctx
    const teg = withTegawari(plan.ctx, counts, node, alt)
    flex = teg.h[draws] - attack
    flexTiles = teg.tiles
    winProb = teg.f[draws]
    attack = teg.h[draws]
    tenpaiAtDraw = teg.tp[draws]
    stick = teg.st[draws]
  }
  const risk = riskOf(view, threats, k, isAka(a.tile))

  // Pushing on: every later discard is a tile I did not choose.
  const curve = opponentCurve(view, threats, draws, a.riichi)
  const drawRisk = averageDrawRisk(view, threats)
  const outlook = pushOutlook(curve, draws, winProb, drawRisk.prob * (committed ? 1 : 0.6))
  const futureRisk = outlook.pushes * drawRisk.cost * (committed ? 1 : 0.6)
  const pushValue = attack + tenpaiAtDraw * TENPAI_AT_DRAW_VALUE - futureRisk - stick - outlook.tsumoLoss

  // Folding: I need a safe tile for about half the remaining turns (the rest I draw one).
  const hand: Kind[] = []
  for (let j = 0; j < 34; j++) for (let c = 0; c < counts[j]; c++) hand.push(j)
  const costs = hand.map((j) => riskCost(view, threats, j)).sort((x, y) => x - y)
  const foldValue = foldCost(costs, draws) - foldTsumoLoss(opponentCurve(view, threats, draws, false), draws)

  const reserve = reserveOf(threats, counts, setup.melds.length, node.shanten)
  const existing = threats.reduce((m, t) => Math.max(m, t.tenpai), 0)
  const avgValue = threats.reduce((s, t) => s + t.value, 0) / Math.max(1, threats.length)
  const reserveCost = committed ? 0 : threatSoon(view.turn) * (1 - existing) * reserve.danger * avgValue

  const canFold = !committed
  const tail = canFold ? Math.max(pushValue, foldValue) : pushValue
  const ev = -risk.cost + (1 - risk.prob) * tail - reserveCost

  return {
    tile: a.tile,
    kind: k,
    aka: isAka(a.tile),
    riichi: a.riichi,
    mode: plan.mode,
    wantsToCall: plan.wantsToCall,
    plan: canFold && foldValue > pushValue ? 'fold' : 'push',
    shanten: node.shanten,
    ukeire: node.ukeire,
    accept: node.accept,
    node,
    winProb,
    winPoints: winProb > 1e-6 ? attack / winProb : 0,
    attack,
    tenpaiAtDraw,
    risks: risk.lines,
    dealIn: risk.prob,
    dealInCost: risk.cost,
    futureRisk,
    stick,
    flex,
    flexTiles,
    reserve: reserveCost,
    reserveTile: reserve.tile,
    pushValue,
    foldValue,
    ev,
    loss: 0,
    grade: 'best',
  }
}

function finalize(cands: Candidate[]): Candidate[] {
  cands.sort((a, b) => b.ev - a.ev)
  const top = cands[0].ev
  for (const c of cands) {
    c.loss = top - c.ev
    c.grade = gradeOf(c.loss)
  }
  return cands
}

/** Evaluate every discard (and riichi) available on my turn. */
export function analyzeTurn(obs: Observation, opts: TurnOptions): TurnAnalysis {
  const t0 = performance.now()
  const view = makeView(obs)
  const threats = assessThreats(view)
  const setup: EvalSetup = {
    view,
    threats,
    root: view.counts,
    melds: view.melds,
    draws: view.drawsLeft,
    caches: new Map(),
    yakuhai: yakuhaiKinds(view),
  }
  const locked = obs.riichi[view.me] > 0
  const std = view.meldCount > 0

  // One candidate per distinct tile face (a red five is its own face).
  const seen = new Set<string>()
  const tiles: TileId[] = []
  for (const t of opts.discards) {
    const key = `${kindOf(t)}${isAka(t) ? 'r' : ''}`
    if (seen.has(key)) continue
    seen.add(key)
    tiles.push(t)
  }
  const counts = view.counts.slice()
  const shantens = tiles.map((t) => {
    counts[kindOf(t)]--
    const s = std ? shantenStandard(counts, view.meldCount) : shanten(counts, 0)
    counts[kindOf(t)]++
    return s
  })
  const minShanten = Math.min(...shantens)
  const riichiKinds = new Set(opts.riichiDiscards.map(kindOf))
  const canRiichiLater = view.menzen && obs.scores[view.me] >= 1000

  const build = (tile: TileId, i: number, tegawari: boolean): Candidate[] => {
    const k = kindOf(tile)
    const kept = view.counts.slice()
    kept[k]--
    const akaAfter = view.akaInHand - (isAka(tile) ? 1 : 0)
    const narrow = shantens[i] > minShanten
    const base = { setup, counts: kept, tile, narrow, akaAfter, locked, allowRiichiLater: canRiichiLater, tegawari }
    if (riichiKinds.has(k)) return [buildCandidate({ ...base, riichi: true }), buildCandidate({ ...base, riichi: false })]
    return [buildCandidate({ ...base, riichi: false })]
  }
  // First pass without tegawari; then refine the contenders, which is where it can matter.
  let cands: Candidate[] = tiles.flatMap((tile, i) => build(tile, i, false))
  const contenders = new Set(
    [...cands]
      .filter((c) => c.shanten === minShanten)
      .sort((a, b) => b.ev - a.ev)
      .slice(0, 5)
      .map((c) => c.tile),
  )
  cands = tiles.flatMap((tile, i) => (contenders.has(tile) ? build(tile, i, true) : cands.filter((c) => c.tile === tile)))
  finalize(cands)

  let tsumo: TurnAnalysis['tsumo'] = null
  if (opts.canTsumo) tsumo = { points: 0 }
  return { view, threats, candidates: cands, best: cands[0], tsumo, shanten: minShanten, ms: performance.now() - t0 }
}

// ------------------------------------------------------------------ calls

export interface CallChoice {
  action: 'pass' | 'pon' | 'chii' | 'minkan' | 'ron'
  /** Tiles taken from my hand for the call. */
  tiles: TileId[]
  /** For pon / chii: the best discard afterwards, fully evaluated. */
  follow: Candidate | null
  /** For pass: the hand as it stands. */
  stay: Candidate | null
  ev: number
  loss: number
  grade: GradeId
  shanten: number
  ukeire: number
  winProb: number
  winPoints: number
  mode: Mode
}

export interface CallAnalysis {
  view: View
  threats: Threat[]
  tile: TileId
  from: number
  choices: CallChoice[]
  best: CallChoice
  ms: number
}

/** Evaluate answering a discard: ron, pon, chii, kan or pass. */
export function analyzeCall(obs: Observation, call: CallOptions): CallAnalysis {
  const t0 = performance.now()
  const view = makeView(obs)
  const threats = assessThreats(view)
  const called = kindOf(call.tile)
  const choices: CallChoice[] = []
  const canRiichiLater = view.menzen && obs.scores[view.me] >= 1000

  // Pass: keep these 13 tiles. The offered tile is about to become visible.
  const liveAfter = view.live.slice()
  const passView: View = { ...view, live: liveAfter }
  {
    const setup: EvalSetup = { view: passView, threats, root: view.counts, melds: view.melds, draws: view.drawsLeft, caches: new Map(), yakuhai: yakuhaiKinds(view) }
    const stay = buildStay(setup, view.counts.slice(), view.akaInHand, canRiichiLater)
    choices.push(choiceOf('pass', [], null, stay))
  }

  const addCall = (action: 'pon' | 'chii', pair: [TileId, TileId]): void => {
    const hand = obs.hand.filter((t) => t !== pair[0] && t !== pair[1])
    const meld: Meld = { type: action, tiles: [...pair, call.tile], called: call.tile, from: call.from }
    const melds = [...view.melds, meld]
    const root = new Array<number>(34).fill(0)
    for (const t of hand) root[kindOf(t)]++
    const banned = [called]
    if (action === 'chii') {
      const [a, b] = pair.map(kindOf).sort((x, y) => x - y)
      if (a === called + 1 && (called % 9) + 3 <= 8) banned.push(called + 3)
      if (b === called - 1 && (called % 9) - 3 >= 0) banned.push(called - 3)
    }
    const akaTotal = view.akaInHand + (isAka(call.tile) ? 1 : 0)
    const setup: EvalSetup = { view: passView, threats, root, melds, draws: view.drawsLeft, caches: new Map(), yakuhai: yakuhaiKinds(view) }
    const seen = new Set<string>()
    const cands: Candidate[] = []
    const shs: { tile: TileId; s: number }[] = []
    for (const t of hand) {
      const k = kindOf(t)
      if (banned.includes(k)) continue
      const key = `${k}${isAka(t) ? 'r' : ''}`
      if (seen.has(key)) continue
      seen.add(key)
      root[k]--
      shs.push({ tile: t, s: shantenStandard(root, melds.length) })
      root[k]++
    }
    if (shs.length === 0) return
    const min = Math.min(...shs.map((x) => x.s))
    for (const { tile, s } of shs) {
      const kept = root.slice()
      kept[kindOf(tile)]--
      cands.push(
        buildCandidate({
          setup,
          counts: kept,
          tile,
          riichi: false,
          allowRiichiLater: false,
          narrow: s > min,
          akaAfter: akaTotal - (isAka(tile) ? 1 : 0),
          locked: false,
          tegawari: false,
        }),
      )
    }
    finalize(cands)
    choices.push(choiceOf(action, pair, cands[0], null))
  }

  for (const pair of call.pon) addCall('pon', pair)
  for (const pair of call.chii) addCall('chii', pair)
  if (call.minkan) {
    // 大明槓 daiminkan: opens the hand and adds a dora for everyone. Treated as
    // a pon that also gives the table a new dora: almost never better than pon.
    const pon = choices.find((c) => c.action === 'pon')
    const pass = choices[0]
    const ev = Math.min(pon ? pon.ev : pass.ev, pass.ev) - 300
    choices.push({ ...pass, action: 'minkan', tiles: [], follow: null, stay: null, ev })
  }
  if (call.ron) {
    choices.push({
      action: 'ron',
      tiles: [],
      follow: null,
      stay: null,
      ev: 1e6,
      loss: 0,
      grade: 'best',
      shanten: -1,
      ukeire: 0,
      winProb: 1,
      winPoints: 0,
      mode: 'dama',
    })
  }
  choices.sort((a, b) => b.ev - a.ev)
  const top = choices[0].ev
  for (const c of choices) {
    c.loss = top - c.ev
    c.grade = gradeOf(c.loss)
  }
  return { view, threats, tile: call.tile, from: call.from, choices, best: choices[0], ms: performance.now() - t0 }
}

function choiceOf(action: CallChoice['action'], tiles: TileId[], follow: Candidate | null, stay: Candidate | null): CallChoice {
  const c = (follow ?? stay)!
  return {
    action,
    tiles,
    follow,
    stay,
    ev: c.ev,
    loss: 0,
    grade: 'best',
    shanten: c.shanten,
    ukeire: c.ukeire,
    winProb: c.winProb,
    winPoints: c.winPoints,
    mode: c.mode,
  }
}

/** A 13-tile hand that makes no discard now (passing on a call). */
function buildStay(setup: EvalSetup, counts: number[], aka: number, allowRiichiLater: boolean): Candidate {
  const { view, threats, draws } = setup
  const plan = evalPlans(setup, counts, aka, { riichiNow: false, allowRiichiLater, narrow: false })
  const node = plan.node
  const winProb = node.f[draws]
  const attack = node.h[draws]
  const tenpaiAtDraw = node.tp[draws]
  const curve = opponentCurve(view, threats, draws, false)
  const locked = view.obs.riichi[view.me] > 0
  const drawRisk = averageDrawRisk(view, threats)
  const outlook = pushOutlook(curve, draws + 1, winProb, drawRisk.prob * (locked ? 1 : 0.6))
  const futureRisk = outlook.pushes * drawRisk.cost * (locked ? 1 : 0.6)
  const pushValue = attack + tenpaiAtDraw * TENPAI_AT_DRAW_VALUE - futureRisk - node.st[draws] - outlook.tsumoLoss
  const hand: Kind[] = []
  for (let j = 0; j < 34; j++) for (let c = 0; c < counts[j]; c++) hand.push(j)
  const costs = hand.map((j) => riskCost(view, threats, j)).sort((x, y) => x - y)
  const foldValue = foldCost(costs, draws) - foldTsumoLoss(curve, draws)
  const ev = locked ? pushValue : Math.max(pushValue, foldValue)
  return {
    tile: -1,
    kind: -1,
    aka: false,
    riichi: false,
    mode: plan.mode,
    wantsToCall: plan.wantsToCall,
    plan: !locked && foldValue > pushValue ? 'fold' : 'push',
    shanten: node.shanten,
    ukeire: node.ukeire,
    accept: node.accept,
    node,
    winProb,
    winPoints: winProb > 1e-6 ? attack / winProb : 0,
    attack,
    tenpaiAtDraw,
    risks: [],
    dealIn: 0,
    dealInCost: 0,
    futureRisk,
    stick: node.st[draws],
    flex: 0,
    flexTiles: 0,
    reserve: 0,
    reserveTile: null,
    pushValue,
    foldValue,
    ev,
    loss: 0,
    grade: 'best',
  }
}
