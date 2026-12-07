/**
 * The trainer: one table with a human in seat 0. It runs the computer players
 * on a timer, stops when the human has a decision, grades that decision with
 * the evaluator, and keeps a record of every graded decision for the review.
 */

import { type Table, defaultStyles, stepTable } from '../ai/driver'
import {
  type CallAnalysis,
  type CallChoice,
  type Candidate,
  type KanChoice,
  type TurnAnalysis,
  analyzeCall,
  analyzeTurn,
  bestCallAction,
  bestTurnAction,
} from '../ai/evaluate'
import { type Explanation, explainCall, explainKan, explainTurn, kanLabel, termsIn } from '../ai/explain'
import type { GradeId } from '../ai/params'
import { type CallAction, type CallOptions, Round, type TurnAction, type TurnOptions } from '../engine/game'
import { type MatchState, applyRound, newMatch, roundOptions } from '../engine/match'
import { Rng } from '../engine/rng'
import { type Kind, type TileId, isAka, kindOf, kindStr } from '../engine/tiles'

export interface Settings {
  speed: 'slow' | 'normal' | 'fast'
  /** Stop and ask before playing a move at least this bad. */
  pauseOn: 'inaccuracy' | 'mistake' | 'never'
  /** Show the opponents' hands (for studying reads). */
  peek: boolean
  /** Small numerals on 萬子 manzu. */
  numbers: boolean
}

/** What kind of decision a drill looks for. */
export type DrillTheme = 'any' | 'efficiency' | 'pushfold' | 'riichi' | 'call'

export const DRILL_LABEL: Record<DrillTheme, string> = {
  any: 'Any decision',
  efficiency: 'Tile efficiency',
  pushfold: 'Push or fold',
  riichi: 'Riichi or not',
  call: 'Call or pass',
}

const DEFAULT_SETTINGS: Settings = { speed: 'normal', pauseOn: 'inaccuracy', peek: false, numbers: true }
const SPEED_MS = { slow: 900, normal: 480, fast: 160 }

export interface Decision {
  id: number
  kind: 'discard' | 'call' | 'kan'
  /** 巡目 junme when it was made. */
  turn: number
  grade: GradeId
  loss: number
  explanation: Explanation
  /** Markup for what was played and what was best. */
  chosen: string
  best: string
  hand: TileId[]
  drawn: TileId | null
  turnAnalysis: TurnAnalysis | null
  callAnalysis: CallAnalysis | null
  chosenCandidate: Candidate | null
  chosenChoice: CallChoice | null
  chosenKan: KanChoice | null
  /** The player took the move back after seeing the explanation. */
  retried: boolean
}

export interface Review {
  decision: Decision
  /** The move has not been played yet: the player must keep it, retry or take the best. */
  needsAnswer: boolean
}

export interface Callout {
  seat: number
  jp: string
  romaji: string
  key: number
}

export interface Stats {
  hands: number
  decisions: number
  byGrade: Record<GradeId, number>
  /** Expected points given up, summed. */
  lost: number
  /** For each concept: how often it was the reason for a move worse than "good". */
  concepts: Record<string, number>
  wins: number
  dealIns: number
}

const EMPTY_STATS: Stats = {
  hands: 0,
  decisions: 0,
  byGrade: { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
  lost: 0,
  concepts: {},
  wins: 0,
  dealIns: 0,
}

const GRADE_ORDER: GradeId[] = ['best', 'good', 'inaccuracy', 'mistake', 'blunder']

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return { ...fallback, ...(JSON.parse(raw) as T) }
  } catch {
    return fallback
  }
}

function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Private windows and full storage: the trainer works without it.
  }
}

const tileMarkup = (t: TileId): string => `[[${isAka(t) ? `0${kindStr(kindOf(t))[1]}` : kindStr(kindOf(t))}]]`

export class Game {
  readonly human = 0
  table!: Table
  seed = 0
  handNumber = 0
  pendingTurn: { opts: TurnOptions; analysis: TurnAnalysis | null; hint: number; riichiMode: boolean } | null = null
  pendingCall: { call: CallOptions; analysis: CallAnalysis | null } | null = null
  review: Review | null = null
  decisions: Decision[] = []
  callout: Callout | null = null
  /** 'hand': play hands through. 'drill': jump to one decision with a clear answer. */
  mode: 'hand' | 'drill' = 'hand'
  /** A 半荘 hanchan in progress: scores, dealer and counters carry from hand to hand. */
  match: MatchState | null = null
  /** The match as it stood before the hand on the table (for the round label). */
  matchBefore: MatchState | null = null
  drillTheme: DrillTheme = 'any'
  /** Looking for a drill position. */
  searching = false
  /** The drill has been answered; the position stays up with its explanation. */
  drillAnswered = false
  settings: Settings = load('naze.settings.v1', DEFAULT_SETTINGS)
  stats: Stats = load('naze.stats.v1', EMPTY_STATS)
  version = 0

  private listeners = new Set<() => void>()
  private timer: ReturnType<typeof setTimeout> | null = null
  private apply: (() => void) | null = null
  private attempted = false
  private nextId = 1
  private counted = false

  constructor() {
    this.start(Math.floor(Math.random() * 2 ** 31))
  }

  // ------------------------------------------------------------- plumbing

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  getVersion = (): number => this.version

  private notify(): void {
    this.version++
    for (const fn of this.listeners) fn()
  }

  private schedule(ms: number): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => this.tick(), ms)
  }

  private get delay(): number {
    return SPEED_MS[this.settings.speed]
  }

  setSettings(patch: Partial<Settings>): void {
    this.settings = { ...this.settings, ...patch }
    save('naze.settings.v1', this.settings)
    this.notify()
  }

  resetStats(): void {
    this.stats = structuredClone(EMPTY_STATS)
    save('naze.stats.v1', this.stats)
    this.notify()
  }

  // ------------------------------------------------------------- hands

  start(seed: number): void {
    if (this.timer) clearTimeout(this.timer)
    this.seed = seed >>> 0
    this.handNumber++
    this.matchBefore = this.match
    const round = new Round(this.match ? roundOptions(this.match, this.seed) : { seed: this.seed })
    this.table = { round, human: this.human, styles: defaultStyles(this.human), rng: new Rng(this.seed ^ 0x9e3779b9) }
    this.pendingTurn = null
    this.pendingCall = null
    this.review = null
    this.decisions = []
    this.callout = null
    this.apply = null
    this.attempted = false
    this.counted = false
    this.notify()
    this.schedule(this.delay)
  }

  /** Single hands: a fresh deal at 25,000 each. */
  nextHand(): void {
    this.mode = 'hand'
    this.match = null
    this.start(Math.floor(Math.random() * 2 ** 31))
  }

  /** Start a 半荘 hanchan. */
  startHanchan(): void {
    this.mode = 'hand'
    this.match = newMatch(Math.floor(Math.random() * 4))
    this.start(Math.floor(Math.random() * 2 ** 31))
  }

  /** The next hand of the hanchan, or of the single-hand series. */
  continueHands(): void {
    if (this.match && !this.match.finished) this.start(Math.floor(Math.random() * 2 ** 31))
    else if (this.match) this.startHanchan()
    else this.nextHand()
  }

  // ------------------------------------------------------------- drills

  /**
   * Deal hands and play them forward (the evaluator plays my seat) until a
   * decision of the wanted kind comes up where one answer is clearly best,
   * then hand that decision to the player.
   */
  startDrill(theme: DrillTheme = this.drillTheme): void {
    if (this.timer) clearTimeout(this.timer)
    this.mode = 'drill'
    this.match = null
    this.matchBefore = null
    this.drillTheme = theme
    this.searching = true
    this.drillAnswered = false
    this.review = null
    this.pendingTurn = null
    this.pendingCall = null
    this.notify()
    this.timer = setTimeout(() => this.searchDrill(true), 20)
  }

  private deal(seed: number): void {
    this.seed = seed >>> 0
    const round = new Round({ seed: this.seed })
    this.table = { round, human: this.human, styles: defaultStyles(this.human), rng: new Rng(this.seed ^ 0x9e3779b9) }
    this.decisions = []
    this.callout = null
    this.apply = null
    this.attempted = false
    this.counted = true // a drill does not count as a hand played
  }

  private searchDrill(fresh: boolean): void {
    if (fresh) this.deal(Math.floor(Math.random() * 2 ** 31))
    const until = performance.now() + 120
    const theme = this.drillTheme
    // Skip the first few go-arounds some of the time so drills are not all openings.
    while (performance.now() < until) {
      const round = this.round
      if (round.phase === 'end') {
        this.deal(Math.floor(Math.random() * 2 ** 31))
        continue
      }
      if (round.phase === 'turn' && round.turn === this.human) {
        const opts = round.turnOptions()
        if (opts.canTsumo) {
          round.playTurn({ type: 'tsumo' })
          continue
        }
        if (round.players[this.human].riichi) {
          round.playTurn({ type: 'discard', tile: opts.discards[0] })
          continue
        }
        const a = analyzeTurn(round.observe(this.human), opts)
        if (isDrill(theme, a, opts)) {
          this.searching = false
          this.handNumber++
          this.pendingTurn = { opts, analysis: a, hint: 0, riichiMode: false }
          this.attempted = false
          this.notify()
          return
        }
        round.playTurn(bestTurnAction(a, opts))
        continue
      }
      if (round.phase === 'call' || round.phase === 'chankan') {
        const mine = round.callOptions().find((o) => o.seat === this.human)
        if (mine) {
          const a = analyzeCall(round.observe(this.human), mine)
          if ((theme === 'call' || theme === 'any') && !mine.ron && a.choices.length > 1 && a.choices[1].loss >= 150) {
            this.searching = false
            this.handNumber++
            this.pendingCall = { call: mine, analysis: a }
            this.attempted = false
            this.notify()
            return
          }
          stepTable(this.table, bestCallAction(a))
          continue
        }
      }
      stepTable(this.table)
    }
    this.timer = setTimeout(() => this.searchDrill(false), 0)
  }

  /** Leave the drill and play the rest of this hand. */
  playOut(): void {
    this.mode = 'hand'
    this.drillAnswered = false
    this.review = null
    this.counted = false
    this.attempted = true // this position has already been graded
    this.notify()
  }

  replayHand(): void {
    this.start(this.seed)
  }

  get round(): Round {
    return this.table.round
  }

  private tick(): void {
    const round = this.round
    if (round.phase === 'end') {
      this.countHand()
      this.notify()
      return
    }
    if (round.phase === 'turn' && round.turn === this.human) {
      this.beginTurn()
      return
    }
    if (round.phase === 'call' || round.phase === 'chankan') {
      const mine = round.callOptions().find((o) => o.seat === this.human)
      if (mine) {
        this.pendingCall = { call: mine, analysis: null }
        this.attempted = false
        this.notify()
        setTimeout(() => this.ensureCallAnalysis(), 20)
        return
      }
    }
    this.stepBots()
  }

  private stepBots(humanCall?: CallAction): void {
    const round = this.round
    const before = round.players.map((p) => ({ melds: p.melds.length, kans: p.melds.filter((m) => m.type !== 'chii' && m.type !== 'pon').length, riichi: p.riichi }))
    stepTable(this.table, humanCall)
    for (let s = 0; s < 4; s++) {
      const p = round.players[s]
      const kans = p.melds.filter((m) => m.type !== 'chii' && m.type !== 'pon').length
      if (kans > before[s].kans) this.say(s, 'カン', 'kan')
      else if (p.melds.length > before[s].melds) {
        const last = p.melds[p.melds.length - 1]
        if (last.type === 'pon') this.say(s, 'ポン', 'pon')
        else this.say(s, 'チー', 'chii')
      } else if (p.riichi && !before[s].riichi) this.say(s, '立直', 'riichi')
    }
    if (round.result) {
      for (const w of round.result.wins) this.say(w.seat, round.result.type === 'tsumo' ? 'ツモ' : 'ロン', round.result.type === 'tsumo' ? 'tsumo' : 'ron')
    }
    this.countHand()
    this.notify()
    this.schedule(this.delay)
  }

  private say(seat: number, jp: string, romaji: string): void {
    this.callout = { seat, jp, romaji, key: this.version + 1 }
  }

  /** Record the hand's outcome once, as soon as it is over. */
  private countHand(): void {
    const r = this.round.result
    if (!r || this.counted) return
    this.counted = true
    if (this.match && this.mode === 'hand') this.match = applyRound(this.match, this.round)
    this.stats.hands++
    if (r.wins.some((w) => w.seat === this.human)) this.stats.wins++
    if (r.wins.some((w) => w.from === this.human)) this.stats.dealIns++
    save('naze.stats.v1', this.stats)
  }

  // ------------------------------------------------------------- my turn

  private beginTurn(): void {
    const round = this.round
    const opts = round.turnOptions()
    const locked = round.players[this.human].riichi > 0
    if (locked && !opts.canTsumo) {
      // In riichi there is nothing to decide: the draw goes straight out.
      this.notify()
      this.timer = setTimeout(() => {
        round.playTurn({ type: 'discard', tile: opts.discards[0] })
        this.countHand()
        this.notify()
        this.schedule(this.delay)
      }, this.delay)
      return
    }
    this.pendingTurn = { opts, analysis: null, hint: 0, riichiMode: false }
    this.attempted = false
    this.notify()
    setTimeout(() => this.ensureTurnAnalysis(), 20)
  }

  ensureTurnAnalysis(): TurnAnalysis | null {
    const p = this.pendingTurn
    if (!p) return null
    if (!p.analysis) {
      p.analysis = analyzeTurn(this.round.observe(this.human), p.opts)
      this.notify()
    }
    return p.analysis
  }

  ensureCallAnalysis(): CallAnalysis | null {
    const p = this.pendingCall
    if (!p) return null
    if (!p.analysis) {
      p.analysis = analyzeCall(this.round.observe(this.human), p.call)
      this.notify()
    }
    return p.analysis
  }

  private shouldPause(grade: GradeId): boolean {
    if (this.settings.pauseOn === 'never') return false
    const at = GRADE_ORDER.indexOf(this.settings.pauseOn)
    return GRADE_ORDER.indexOf(grade) >= at
  }

  private record(d: Omit<Decision, 'id' | 'retried'>): Decision {
    const decision: Decision = { ...d, id: this.nextId++, retried: false }
    if (!this.attempted) {
      // Only the first answer to a position counts.
      this.attempted = true
      this.decisions.push(decision)
      this.stats.decisions++
      this.stats.byGrade[d.grade]++
      this.stats.lost += d.loss
      if (GRADE_ORDER.indexOf(d.grade) >= 2) {
        for (const id of termsIn(d.explanation)) this.stats.concepts[id] = (this.stats.concepts[id] ?? 0) + 1
      }
      save('naze.stats.v1', this.stats)
    }
    return decision
  }

  toggleRiichiMode(): void {
    if (!this.pendingTurn) return
    this.pendingTurn.riichiMode = !this.pendingTurn.riichiMode
    this.notify()
  }

  moreHint(): void {
    if (!this.pendingTurn) return
    this.ensureTurnAnalysis()
    this.pendingTurn.hint = Math.min(2, this.pendingTurn.hint + 1)
    this.notify()
  }

  discard(tile: TileId): void {
    const p = this.pendingTurn
    if (!p || this.review?.needsAnswer || this.drillAnswered) return
    const riichi = p.riichiMode
    if (riichi && !p.opts.riichiDiscards.includes(tile)) return
    if (!p.opts.discards.includes(tile)) return
    const analysis = this.ensureTurnAnalysis()!
    const cand = analysis.candidates.find((c) => c.kind === kindOf(tile) && c.aka === isAka(tile) && c.riichi === riichi)
    if (!cand) return
    const round = this.round
    let explanation: Explanation
    if (p.opts.canTsumo) {
      explanation = {
        grade: 'blunder',
        loss: 8000,
        headline: 'Your hand is complete: declare {{tsumo}}.',
        points: [{ title: 'Take the win', text: 'The tile you drew finishes the hand and it has a yaku. Discarding throws the win away.', weight: 1 }],
      }
    } else {
      explanation = explainTurn(analysis, cand)
    }
    const best = analysis.best
    const decision = this.record({
      kind: 'discard',
      turn: analysis.view.turn,
      grade: explanation.grade,
      loss: explanation.loss,
      explanation,
      chosen: `${tileMarkup(tile)}${riichi ? ' with {{riichi}}' : ''}`,
      best: p.opts.canTsumo ? '{{tsumo}}' : analysis.kanBest ? kanLabel(analysis.kans[0]) : `${tileMarkup(best.tile)}${best.riichi ? ' with {{riichi}}' : ''}`,
      hand: [...round.players[this.human].hand],
      drawn: p.opts.drawn,
      turnAnalysis: analysis,
      callAnalysis: null,
      chosenCandidate: cand,
      chosenChoice: null,
      chosenKan: null,
    })
    const action: TurnAction = { type: 'discard', tile, riichi }
    this.apply = () => this.playTurn(action)
    if (this.mode === 'drill') {
      // A drill ends at the answer: the position stays on the table with its explanation.
      this.drillAnswered = true
      this.review = { decision, needsAnswer: false }
      this.notify()
      return
    }
    if (this.shouldPause(explanation.grade)) {
      this.review = { decision, needsAnswer: true }
      this.notify()
      return
    }
    this.review = { decision, needsAnswer: false }
    this.apply()
  }

  private playTurn(action: TurnAction): void {
    const round = this.round
    const wasRiichi = round.players[this.human].riichi
    round.playTurn(action)
    if (!wasRiichi && round.players[this.human].riichi) this.say(this.human, '立直', 'riichi')
    if (action.type === 'tsumo') this.say(this.human, 'ツモ', 'tsumo')
    if (action.type === 'ankan' || action.type === 'kakan') this.say(this.human, 'カン', 'kan')
    this.pendingTurn = null
    this.apply = null
    if (this.review) this.review = { ...this.review, needsAnswer: false }
    this.countHand()
    this.notify()
    this.schedule(this.delay)
  }

  tsumo(): void {
    if (!this.pendingTurn?.opts.canTsumo) return
    this.review = null
    this.playTurn({ type: 'tsumo' })
  }

  /** Declare 暗槓 ankan or 加槓 kakan: graded like a discard. */
  kan(kind: Kind): void {
    const p = this.pendingTurn
    if (!p || this.review?.needsAnswer || this.drillAnswered) return
    let action: TurnAction
    if (p.opts.ankan.includes(kind)) action = { type: 'ankan', kind }
    else {
      const tile = p.opts.kakan.find((t) => kindOf(t) === kind)
      if (tile === undefined) return
      action = { type: 'kakan', tile }
    }
    const analysis = this.ensureTurnAnalysis()!
    const choice = analysis.kans.find((k) => k.kind === kind)
    if (!choice) {
      this.review = null
      this.playTurn(action)
      return
    }
    const explanation = explainKan(analysis, choice)
    const best = analysis.best
    const decision = this.record({
      kind: 'kan',
      turn: analysis.view.turn,
      grade: explanation.grade,
      loss: explanation.loss,
      explanation,
      chosen: kanLabel(choice),
      best: analysis.kanBest ? kanLabel(analysis.kans[0]) : `${tileMarkup(best.tile)}${best.riichi ? ' with {{riichi}}' : ''}`,
      hand: [...this.round.players[this.human].hand],
      drawn: p.opts.drawn,
      turnAnalysis: analysis,
      callAnalysis: null,
      chosenCandidate: null,
      chosenChoice: null,
      chosenKan: choice,
    })
    this.apply = () => this.playTurn(action)
    if (this.mode === 'drill') {
      this.drillAnswered = true
      this.review = { decision, needsAnswer: false }
      this.notify()
      return
    }
    if (this.shouldPause(explanation.grade)) {
      this.review = { decision, needsAnswer: true }
      this.notify()
      return
    }
    this.review = { decision, needsAnswer: false }
    this.apply()
  }

  // ------------------------------------------------------------- calls

  answerCall(action: CallAction): void {
    const p = this.pendingCall
    if (!p || this.review?.needsAnswer || this.drillAnswered) return
    const analysis = this.ensureCallAnalysis()!
    const same = (a: TileId[], b: TileId[]): boolean => a.length === b.length && a.every((t) => b.includes(t))
    const choice = analysis.choices.find((c) => {
      if (c.action !== action.type) return false
      if (action.type === 'pon' || action.type === 'chii') return same(c.tiles, action.tiles)
      return true
    })
    if (!choice) return
    const explanation = explainCall(analysis, choice)
    const label = (c: CallChoice): string => {
      const word = { pass: 'pass', pon: '{{pon}}', chii: '{{chii}}', minkan: '{{daiminkan}}', ron: '{{ron}}' }[c.action]
      return c.tiles.length ? `${word} ${c.tiles.map(tileMarkup).join('')}` : word
    }
    const decision = this.record({
      kind: 'call',
      turn: analysis.view.turn,
      grade: explanation.grade,
      loss: explanation.loss,
      explanation,
      chosen: label(choice),
      best: label(analysis.best),
      hand: [...this.round.players[this.human].hand],
      drawn: null,
      turnAnalysis: null,
      callAnalysis: analysis,
      chosenCandidate: null,
      chosenChoice: choice,
      chosenKan: null,
    })
    this.apply = () => this.playCall(action)
    if (this.mode === 'drill') {
      this.drillAnswered = true
      this.review = { decision, needsAnswer: false }
      this.notify()
      return
    }
    if (this.shouldPause(explanation.grade)) {
      this.review = { decision, needsAnswer: true }
      this.notify()
      return
    }
    this.review = { decision, needsAnswer: false }
    this.apply()
  }

  private playCall(action: CallAction): void {
    this.pendingCall = null
    this.apply = null
    if (this.review) this.review = { ...this.review, needsAnswer: false }
    if (action.type === 'pon') this.say(this.human, 'ポン', 'pon')
    if (action.type === 'chii') this.say(this.human, 'チー', 'chii')
    if (action.type === 'minkan') this.say(this.human, 'カン', 'kan')
    this.stepBots(action)
  }

  // ------------------------------------------------------------- after a warning

  /** Play the move anyway. */
  keep(): void {
    if (!this.review?.needsAnswer || !this.apply) return
    this.apply()
  }

  /** Take the move back and choose again. */
  retry(): void {
    if (!this.review?.needsAnswer) return
    this.review.decision.retried = true
    this.review = null
    this.apply = null
    if (this.pendingTurn) this.pendingTurn.riichiMode = false
    this.notify()
  }

  /** Play what the evaluator recommends. */
  playBest(): void {
    if (!this.review?.needsAnswer) return
    this.review.decision.retried = true
    if (this.pendingTurn) {
      if (this.pendingTurn.opts.canTsumo) {
        this.playTurn({ type: 'tsumo' })
        return
      }
      this.playTurn(bestTurnAction(this.pendingTurn.analysis!, this.pendingTurn.opts))
    } else if (this.pendingCall) {
      const action = bestCallAction(this.pendingCall.analysis!)
      this.playCall(action)
    }
  }

  dismissReview(): void {
    if (this.review?.needsAnswer || this.drillAnswered) return
    this.review = null
    this.notify()
  }

  showDecision(d: Decision): void {
    if (this.review?.needsAnswer) return
    this.review = { decision: d, needsAnswer: false }
    this.notify()
  }
}

/** Is this turn a good drill for the theme: the right kind of decision, with one answer clearly best? */
function isDrill(theme: DrillTheme, a: TurnAnalysis, opts: TurnOptions): boolean {
  const best = a.best
  // The best alternative that throws a different tile, and the best that differs at all.
  const rival = a.candidates.find((c) => c.kind !== best.kind)
  const gap = rival ? rival.loss : 0
  const threatened = a.threats.some((t) => t.kind === 'riichi' || t.tenpai >= 0.5)
  const canRiichi = opts.riichiDiscards.length > 0
  switch (theme) {
    case 'efficiency':
      return !threatened && !canRiichi && a.shanten >= 1 && a.view.turn >= 2 && gap >= 150 && best.plan === 'push'
    case 'pushfold':
      return threatened && gap >= 150
    case 'riichi': {
      if (!canRiichi) return false
      const other = a.candidates.find((c) => c !== best && c.kind === best.kind)
      return (other ? other.loss : gap) >= 150
    }
    case 'call':
      return false
    default:
      return a.view.turn >= 2 && gap >= 200
  }
}

