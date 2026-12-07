/**
 * Headless API: everything the trainer does, without a browser.
 *
 * A session is a pure function of a seed and the list of answers given so far,
 * so a caller (a script, a test, an AI agent) can deal a hand, look at the
 * position and its analysis, try an answer, and come back with one more answer
 * appended. Nothing is kept between calls.
 *
 *   const s = playSession({ seed: 42 })            // dealt, bots have played up to my first decision
 *   s.pending                                      // what I may do
 *   s.analysis                                     // how the evaluator ranks it
 *   playSession({ seed: 42, actions: ['1z'] })     // discard 東 and see what happens next
 *
 * Tiles are written the usual way: 5m 5p 5s, honors 1z-7z (東南西北白發中), 0 for a red five.
 *
 * Answers:
 *   "5m"            discard
 *   "5m!"           discard and declare riichi
 *   "tsumo"         win by self-draw
 *   "kan:5m"        暗槓 ankan or 加槓 kakan (graded against the best discard)
 *   "pass" "ron" "kan"
 *   "pon"  "pon:05p"    (which two tiles to use; the first legal pair if omitted)
 *   "chii:46m"
 *   "best"          whatever the evaluator ranks first
 *
 * The view's `history` lists the answers with "best" resolved; pass that back
 * as `actions` to replay without re-analysing every earlier decision.
 */

import { type Table, defaultStyles, stepTable } from './ai/driver'
import { type CallAnalysis, type CallChoice, type Candidate, type KanChoice, type TurnAnalysis, analyzeCall, analyzeTurn, bestCallAction, bestTurnAction } from './ai/evaluate'
import { type Explanation, explainCall, explainKan, explainTurn } from './ai/explain'
import { type ScenarioSpec, scenario } from './ai/scenario'
import { relativeSeat } from './ai/view'
import { ALL_TERMS, getTerm } from './content'
import { type CallAction, type CallOptions, Round, type TurnAction, type TurnOptions } from './engine/game'
import { shanten } from './engine/shanten'
import { type TileId, WIND_KANJI, countsOfTiles, isAka, kindOf, kindStr, kindsStr, tileStr, tilesStr } from './engine/tiles'
import { YAKU } from './engine/yaku'

export interface SessionSpec {
  seed: number
  /** My answers so far, in order. */
  actions?: string[]
  /**
   * Which of those answers to grade and explain: 'last' (default: only the
   * newest, which keeps a long replay fast) or 'all'. An answer of "best"
   * is always analysed, because the analysis is what picks the move.
   */
  grade?: 'last' | 'all'
}

export interface SeatView {
  seat: number
  /** 自分 jibun, 下家 shimocha, 対面 toimen, 上家 kamicha. */
  position: string
  wind: string
  dealer: boolean
  score: number
  riichi: boolean
  /** Discards in order. "*" marks the riichi declaration, "'" a ツモ切り tsumogiri, "~" a tile that was called. */
  discards: string[]
  melds: string[]
}

export interface CandidateView {
  action: string
  grade: string
  /** Expected points given up against the best action. */
  loss: number
  ev: number
  plan: 'push' | 'fold'
  shanten: number
  ukeire: number
  accept: string
  winProb: number
  winPoints: number
  /** Chance this tile deals in now, and what that costs on average. */
  dealIn: number
  dealInCost: number
  /** Expected deal-ins later if the hand keeps going. */
  futureRisk: number
  waits?: string
}

export interface DecisionView {
  action: string
  best: string
  grade: string
  loss: number
  headline: string
  /** `fold`: further reading under a right answer, which the UI shows closed. */
  points: { title: string; text: string; fold?: boolean }[]
}

export interface SessionView {
  seed: number
  phase: 'turn' | 'call' | 'end'
  table: {
    bakaze: string
    wallRemaining: number
    doraIndicators: string
    kyoutaku: number
    honba: number
  }
  me: {
    hand: string
    drawn: string | null
    melds: string[]
    shanten: number
    riichi: boolean
  }
  seats: SeatView[]
  /** What I may answer now; null when the hand is over. */
  pending:
    | { kind: 'turn'; discards: string[]; riichi: string[]; tsumo: boolean; kan: string[] }
    | { kind: 'call'; tile: string; from: string; answers: string[] }
    | null
  /** The evaluator's ranking of those answers. */
  analysis: { best: string; candidates: CandidateView[]; threats: { seat: number; position: string; kind: string; tenpai: number; value: number; notes: string[] }[] } | null
  /** My answers so far with "best" resolved to the move it stood for: feed these back to replay quickly. */
  history: string[]
  /** How the graded answers did and why (see SessionSpec.grade). */
  decisions: DecisionView[]
  result: {
    type: 'tsumo' | 'ron' | 'ryuukyoku'
    wins: { seat: number; from: number | null; hand: string; winTile: string; yaku: string[]; han: number; fu: number; points: number }[]
    tenpai: boolean[]
    deltas: number[]
  } | null
}

const round2 = (x: number): number => Math.round(x * 1000) / 1000

function candidateAction(c: Candidate): string {
  return `${c.aka ? `0${kindStr(c.kind)[1]}` : kindStr(c.kind)}${c.riichi ? '!' : ''}`
}

function choiceAction(c: CallChoice): string {
  if (c.action === 'minkan') return 'kan'
  if (c.action === 'pon' || c.action === 'chii') return `${c.action}:${tilesStr(c.tiles)}`
  return c.action
}

function candidateView(c: Candidate): CandidateView {
  return {
    action: candidateAction(c),
    grade: c.grade,
    loss: Math.round(c.loss),
    ev: Math.round(c.ev),
    plan: c.plan,
    shanten: c.shanten,
    ukeire: c.ukeire,
    accept: kindsStr(c.accept),
    winProb: round2(c.winProb),
    winPoints: Math.round(c.winPoints),
    dealIn: round2(c.dealIn),
    dealInCost: Math.round(c.dealInCost),
    futureRisk: Math.round(c.futureRisk),
    ...(c.shanten === 0 ? { waits: c.node.waits.map((w) => `${kindStr(w.kind)}x${w.live}`).join(' ') } : {}),
  }
}

function kanView(k: KanChoice): CandidateView {
  return {
    action: `kan:${kindStr(k.kind)}`,
    grade: k.grade,
    loss: Math.round(k.loss),
    ev: Math.round(k.ev),
    plan: k.stay.plan,
    shanten: k.shantenAfter,
    ukeire: k.stay.ukeire,
    accept: kindsStr(k.stay.accept),
    winProb: round2(k.stay.winProb),
    winPoints: Math.round(k.stay.winPoints),
    dealIn: 0,
    dealInCost: Math.round(k.chankan),
    futureRisk: Math.round(k.stay.futureRisk),
  }
}

/** Every answer to a turn, best first: discards and kans together. */
function turnViews(a: TurnAnalysis): CandidateView[] {
  return [...a.kans.map(kanView), ...a.candidates.map(candidateView)].sort((x, y) => y.ev - x.ev)
}

const bestTurnText = (a: TurnAnalysis, canTsumo: boolean): string =>
  canTsumo ? 'tsumo' : a.kanBest ? `kan:${kindStr(a.kans[0].kind)}` : candidateAction(a.best)

function choiceView(c: CallChoice): CandidateView {
  const x = (c.follow ?? c.stay)!
  return {
    action: choiceAction(c) + (c.follow ? ` then ${candidateAction(c.follow)}` : ''),
    grade: c.grade,
    loss: Math.round(c.loss),
    ev: Math.round(c.ev),
    plan: x ? x.plan : 'push',
    shanten: c.shanten,
    ukeire: c.ukeire,
    accept: x ? kindsStr(x.accept) : '',
    winProb: round2(c.winProb),
    winPoints: Math.round(c.winPoints),
    dealIn: x ? round2(x.dealIn) : 0,
    dealInCost: x ? Math.round(x.dealInCost) : 0,
    futureRisk: x ? Math.round(x.futureRisk) : 0,
  }
}

function decisionView(action: string, best: string, e: Explanation): DecisionView {
  return { action, best, grade: e.grade, loss: Math.round(e.loss), headline: e.headline, points: e.points.map((p) => ({ title: p.title, text: p.text, ...(p.fold ? { fold: true } : {}) })) }
}

/** A tile in `hand` matching "5m" (plain five if there is one) or "0m" (the red five). */
function findTile(hand: TileId[], notation: string): TileId | undefined {
  const aka = notation[0] === '0'
  const kind = 'mpsz'.indexOf(notation[1]) * 9 + (aka ? 5 : Number(notation[0])) - 1
  return hand.find((t) => kindOf(t) === kind && isAka(t) === aka) ?? (aka ? undefined : hand.find((t) => kindOf(t) === kind))
}

function turnAction(text: string, opts: TurnOptions, hand: TileId[], a: TurnAnalysis | null): { action: TurnAction; cand: Candidate | null } {
  if (text === 'best') {
    if (opts.canTsumo) return { action: { type: 'tsumo' }, cand: null }
    if (!a) throw new Error('"best" needs an analysis')
    return { action: bestTurnAction(a, opts), cand: a.kanBest ? null : a.best }
  }
  if (text === 'tsumo') return { action: { type: 'tsumo' }, cand: null }
  if (text.startsWith('kan:')) {
    const tile = findTile(hand, text.slice(4))
    if (tile === undefined) throw new Error(`no such tile to kan: ${text}`)
    const kind = kindOf(tile)
    if (opts.ankan.includes(kind)) return { action: { type: 'ankan', kind }, cand: null }
    const added = opts.kakan.find((t) => kindOf(t) === kind)
    if (added === undefined) throw new Error(`cannot kan ${text.slice(4)}`)
    return { action: { type: 'kakan', tile: added }, cand: null }
  }
  const riichi = text.endsWith('!')
  const notation = riichi ? text.slice(0, -1) : text
  if (!/^[0-9][mpsz]$/.test(notation)) throw new Error(`not an answer to a turn: "${text}"`)
  const pool = riichi ? opts.riichiDiscards : opts.discards
  const tile = findTile(pool, notation)
  if (tile === undefined) throw new Error(`cannot discard ${text}; legal: ${tilesStr(opts.discards)}${opts.riichiDiscards.length ? `, riichi with ${tilesStr(opts.riichiDiscards)}` : ''}`)
  const cand = a?.candidates.find((c) => c.kind === kindOf(tile) && c.aka === isAka(tile) && c.riichi === riichi) ?? null
  return { action: { type: 'discard', tile, riichi }, cand }
}

/** Translate an answer to an offered tile. With an analysis it also returns the graded choice. */
function callAction(text: string, call: CallOptions, a: CallAnalysis | null): { action: CallAction; choice: CallChoice | null } {
  const legal = (): string =>
    ['pass', ...(call.ron ? ['ron'] : []), ...call.pon.map((p) => `pon:${tilesStr(p)}`), ...call.chii.map((p) => `chii:${tilesStr(p)}`), ...(call.minkan ? ['kan'] : [])].join(', ')
  let action: CallAction
  if (text === 'best') {
    if (!a) throw new Error('"best" needs an analysis')
    action = bestCallAction(a)
  } else {
    const [verb, arg] = text.split(':')
    if (verb === 'pass') action = { type: 'pass' }
    else if (verb === 'ron' && call.ron) action = { type: 'ron' }
    else if (verb === 'kan' && call.minkan) action = { type: 'minkan' }
    else if (verb === 'pon' || verb === 'chii') {
      const pairs = verb === 'pon' ? call.pon : call.chii
      const pair = arg ? pairs.find((p) => tilesStr(p) === arg) : pairs[0]
      if (!pair) throw new Error(`cannot answer "${text}"; legal: ${legal()}`)
      action = { type: verb, tiles: pair }
    } else throw new Error(`cannot answer "${text}"; legal: ${legal()}`)
  }
  const same = (x: TileId[], y: TileId[]): boolean => x.length === y.length && x.every((t) => y.includes(t))
  const want = action.type
  const choice =
    a?.choices.find((c) => c.action === want && (action.type === 'pon' || action.type === 'chii' ? same(c.tiles, action.tiles) : true)) ?? null
  return { action, choice }
}

function actionText(action: TurnAction | CallAction): string {
  switch (action.type) {
    case 'discard':
      return `${tileStr(action.tile)}${action.riichi ? '!' : ''}`
    case 'ankan':
      return `kan:${kindStr(action.kind)}`
    case 'kakan':
      return `kan:${tileStr(action.tile)}`
    case 'minkan':
      return 'kan'
    case 'pon':
    case 'chii':
      return `${action.type}:${tilesStr(action.tiles)}`
    default:
      return action.type
  }
}

function seatViews(round: Round, me: number): SeatView[] {
  return round.players.map((p, seat) => {
    const rel = relativeSeat(me, seat)
    return {
      seat,
      position: `${rel.jp} ${rel.romaji}`,
      wind: WIND_KANJI[(seat - round.dealer + 4) % 4],
      dealer: seat === round.dealer,
      score: p.score,
      riichi: p.riichi > 0,
      discards: p.discards.map((d) => `${tileStr(d.tile)}${d.riichi ? '*' : ''}${d.tsumogiri ? "'" : ''}${d.called ? '~' : ''}`),
      melds: p.melds.map((m) => `${m.type}:${tilesStr(m.tiles)}`),
    }
  })
}

/** Deal the hand for `seed`, give the listed answers in order, and report where things stand. */
export function playSession(spec: SessionSpec): SessionView {
  const me = 0
  const round = new Round({ seed: spec.seed >>> 0 })
  const table: Table = { round, human: me, styles: defaultStyles(me) }
  const queue = [...(spec.actions ?? [])]
  const gradeAll = spec.grade === 'all'
  const history: string[] = []
  const decisions: DecisionView[] = []
  let pending: SessionView['pending'] = null
  let analysis: SessionView['analysis'] = null

  const threatsOf = (a: TurnAnalysis | CallAnalysis): NonNullable<SessionView['analysis']>['threats'] =>
    a.threats.map((t) => {
      const rel = relativeSeat(me, t.seat)
      return { seat: t.seat, position: `${rel.jp} ${rel.romaji}`, kind: t.kind, tenpai: round2(t.tenpai), value: Math.round(t.value), notes: t.notes }
    })

  for (;;) {
    if (round.phase === 'end') break
    if (round.phase === 'turn' && round.turn === me) {
      const opts = round.turnOptions()
      const hand = round.players[me].hand
      if (round.players[me].riichi && !opts.canTsumo) {
        round.playTurn({ type: 'discard', tile: opts.discards[0] })
        continue
      }
      const text = queue.shift()
      // Only analyse where the analysis is used: the open decision, a "best", or an answer being graded.
      const graded = text === undefined || text === 'best' || gradeAll || queue.length === 0
      const a = graded ? analyzeTurn(round.observe(me), opts) : null
      if (text === undefined) {
        if (!a) throw new Error('unreachable')
        pending = {
          kind: 'turn',
          discards: [...new Set(opts.discards.map(tileStr))],
          riichi: [...new Set(opts.riichiDiscards.map((t) => `${tileStr(t)}!`))],
          tsumo: opts.canTsumo,
          kan: [...opts.ankan.map((k) => `kan:${kindStr(k)}`), ...opts.kakan.map((t) => `kan:${tileStr(t)}`)],
        }
        analysis = { best: bestTurnText(a, opts.canTsumo), candidates: turnViews(a), threats: threatsOf(a) }
        break
      }
      const { action, cand } = turnAction(text, opts, hand, a)
      history.push(actionText(action))
      if (a && cand) {
        const e: Explanation = opts.canTsumo
          ? { grade: 'blunder', loss: 8000, headline: 'Your hand is complete: declare {{tsumo}}.', points: [] }
          : explainTurn(a, cand)
        decisions.push(decisionView(candidateAction(cand), bestTurnText(a, opts.canTsumo), e))
      } else if (a && (action.type === 'ankan' || action.type === 'kakan')) {
        const kind = action.type === 'ankan' ? action.kind : kindOf(action.tile)
        const k = a.kans.find((x) => x.kind === kind)!
        decisions.push(decisionView(actionText(action), bestTurnText(a, opts.canTsumo), explainKan(a, k)))
      } else if (a) {
        // Taking a win is not graded.
        decisions.push({ action: actionText(action), best: bestTurnText(a, opts.canTsumo), grade: 'best', loss: 0, headline: '', points: [] })
      }
      round.playTurn(action)
      continue
    }
    if (round.phase === 'call' || round.phase === 'chankan') {
      const mine = round.callOptions().find((o) => o.seat === me)
      if (mine) {
        const text = queue.shift()
        const graded = text === undefined || text === 'best' || gradeAll || queue.length === 0
        const a = graded ? analyzeCall(round.observe(me), mine) : null
        if (text === undefined) {
          if (!a) throw new Error('unreachable')
          const rel = relativeSeat(me, mine.from)
          pending = { kind: 'call', tile: tileStr(mine.tile), from: `${rel.jp} ${rel.romaji}`, answers: a.choices.map(choiceAction) }
          analysis = { best: choiceAction(a.best), candidates: a.choices.map(choiceView), threats: threatsOf(a) }
          break
        }
        const { action, choice } = callAction(text, mine, a)
        history.push(actionText(action))
        if (a && choice) decisions.push(decisionView(choiceAction(choice), choiceAction(a.best), explainCall(a, choice)))
        stepTable(table, action)
        continue
      }
    }
    stepTable(table)
  }
  if (queue.length > 0 && round.phase === 'end') {
    throw new Error(`the hand ended with ${queue.length} answer(s) unused: ${queue.join(', ')}`)
  }

  const p = round.players[me]
  const drawn = round.phase === 'turn' && round.turn === me ? round.drawn : null
  const counts = countsOfTiles(p.hand)
  let s: number
  if (p.hand.length % 3 === 2) {
    s = 9
    for (const t of p.hand) {
      counts[kindOf(t)]--
      s = Math.min(s, shanten(counts, p.melds.length))
      counts[kindOf(t)]++
    }
  } else s = shanten(counts, p.melds.length)
  const r = round.result
  return {
    seed: spec.seed >>> 0,
    phase: round.phase === 'end' ? 'end' : pending?.kind === 'call' ? 'call' : 'turn',
    table: {
      bakaze: WIND_KANJI[round.bakaze - 27],
      wallRemaining: round.wall.length,
      doraIndicators: tilesStr(round.doraIndicators),
      kyoutaku: round.kyoutaku,
      honba: round.honba,
    },
    me: {
      hand: tilesStr(p.hand.filter((t) => t !== drawn)),
      drawn: drawn === null ? null : tileStr(drawn),
      melds: p.melds.map((m) => `${m.type}:${tilesStr(m.tiles)}`),
      shanten: s,
      riichi: p.riichi > 0,
    },
    seats: seatViews(round, me),
    pending,
    analysis,
    history,
    decisions,
    result: r
      ? {
          type: r.type,
          wins: r.wins.map((w) => ({
            seat: w.seat,
            from: w.from,
            hand: tilesStr(w.hand),
            winTile: tileStr(w.winTile),
            yaku: w.result.yaku.map((y) => `${YAKU[y.id].jp} ${YAKU[y.id].romaji}`),
            han: w.result.han,
            fu: w.result.fu,
            points: w.payment.total,
          })),
          tenpai: r.tenpai,
          deltas: r.deltas,
        }
      : null,
  }
}

/** Analyse a position described by hand (see ScenarioSpec), optionally explaining one discard. */
export function analyzePosition(spec: ScenarioSpec, pick?: string): { shanten: number; best: string; candidates: CandidateView[]; explanation: DecisionView | null } {
  const { obs, opts } = scenario(spec)
  const a = analyzeTurn(obs, opts)
  const best = bestTurnText(a, false)
  let explanation: DecisionView | null = null
  if (pick) {
    const { action, cand } = turnAction(pick, opts, obs.hand, a)
    if (cand) explanation = decisionView(candidateAction(cand), best, explainTurn(a, cand))
    else if (action.type === 'ankan' || action.type === 'kakan') {
      const kind = action.type === 'ankan' ? action.kind : kindOf(action.tile)
      explanation = decisionView(actionText(action), best, explainKan(a, a.kans.find((k) => k.kind === kind)!))
    } else throw new Error(`cannot explain "${pick}"`)
  }
  return { shanten: a.shanten, best, candidates: turnViews(a), explanation }
}

/** Glossary lookup by id, or every id when none is given. */
export function glossary(id?: string): unknown {
  if (!id) return ALL_TERMS.map((t) => ({ id: t.id, jp: t.jp, romaji: t.romaji, en: t.en, category: t.category }))
  const term = getTerm(id)
  if (!term) throw new Error(`no such term: ${id}`)
  return term
}
