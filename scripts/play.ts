/**
 * Shared by the measurement scripts: play one hand or one hanchan with the
 * evaluator (or a bot, as a baseline) in seat 0 against the three bots.
 */
import { writeFileSync } from 'node:fs'
import { botCall, botTurn } from '../src/ai/bot'
import { defaultStyles } from '../src/ai/driver'
import { type TurnAnalysis, analyzeCall, analyzeTurn, bestCallAction, bestTurnAction } from '../src/ai/evaluate'
import { TUNING } from '../src/ai/params'
import { type CallAction, Round } from '../src/engine/game'
import { type MatchState, applyRound, newMatch, placements, roundOptions } from '../src/engine/match'
import { keyed } from '../src/engine/rng'

export interface Policy {
  /** Who chooses seat 0's discards, riichi and kans. */
  discards: 'evaluator' | 'bot'
  /** Who answers offers to seat 0. Ron is always taken. */
  calls: 'evaluator' | 'bot' | 'none'
}

export interface HandStats {
  draw: boolean
  /** Per seat. */
  points: number[]
  win: boolean[]
  dealIn: boolean[]
  riichi: boolean[]
  called: boolean[]
  tenpai: boolean[]
  winPoints: number[]
  /** Evaluator decisions, time spent on them, and how often its choice was to fold. */
  decisions: number
  ms: number
  maxMs: number
  folds: number
}

const STYLES = defaultStyles(0)

/** `watch` sees every discard decision the evaluator makes, before it is played. */
export function playRound(round: Round, policy: Policy, watch?: (a: TurnAnalysis) => void): HandStats {
  const before = round.players.map((p) => p.score)
  let decisions = 0
  let ms = 0
  let maxMs = 0
  let folds = 0
  const timed = (t: number): void => {
    decisions++
    ms += t
    if (t > maxMs) maxMs = t
  }
  while (round.phase !== 'end') {
    if (round.phase === 'turn') {
      const seat = round.turn
      const opts = round.turnOptions()
      if (seat !== 0 || policy.discards === 'bot') round.playTurn(botTurn(round, opts, STYLES[seat]))
      else if (opts.canTsumo) round.playTurn({ type: 'tsumo' })
      else if (round.players[0].riichi) round.playTurn({ type: 'discard', tile: opts.discards[0] })
      else {
        const a = analyzeTurn(round.observe(0), opts)
        timed(a.ms)
        watch?.(a)
        if (a.best.plan === 'fold' && !a.kanBest) folds++
        round.playTurn(bestTurnAction(a, opts))
      }
    } else {
      const responses: Partial<Record<number, CallAction>> = {}
      for (const o of round.callOptions()) {
        if (o.seat !== 0) responses[o.seat] = botCall(round, o, STYLES[o.seat])
        else if (o.ron) responses[0] = { type: 'ron' }
        else if (policy.calls === 'none') responses[0] = { type: 'pass' }
        else if (policy.calls === 'bot') responses[0] = botCall(round, o, STYLES[0])
        else {
          const a = analyzeCall(round.observe(0), o)
          timed(a.ms)
          responses[0] = bestCallAction(a)
        }
      }
      round.resolveCalls(responses)
    }
  }
  const r = round.result!
  return {
    draw: r.type === 'ryuukyoku',
    points: round.players.map((p, s) => p.score - before[s]),
    win: [0, 1, 2, 3].map((s) => r.wins.some((w) => w.seat === s)),
    dealIn: [0, 1, 2, 3].map((s) => r.wins.some((w) => w.from === s)),
    riichi: round.players.map((p) => p.riichi > 0),
    called: round.players.map((p) => p.melds.some((m) => m.type !== 'ankan')),
    tenpai: r.tenpai,
    winPoints: [0, 1, 2, 3].map((s) => r.wins.filter((w) => w.seat === s).reduce((n, w) => n + w.payment.total, 0)),
    decisions,
    ms,
    maxMs,
    folds,
  }
}

export interface MatchStats {
  place: number[]
  scores: number[]
  hands: HandStats[]
}

/**
 * Play a hanchan on from `start` until it ends or reaches kyoku `until`.
 * Each hand's wall depends only on the match number, `salt`, the kyoku and
 * the honba count, so two versions of the evaluator meet the same deal
 * whenever they reach the same point of the match.
 */
export function playFrom(g: number, policy: Policy, start: MatchState, salt: number, until = 99): { match: MatchState; hands: HandStats[] } {
  let match = start
  const hands: HandStats[] = []
  while (!match.finished && match.kyoku < until) {
    const seed = Math.floor(keyed(0x6d61746368, g, salt, match.kyoku, match.honba) * 2 ** 31)
    const round = new Round(roundOptions(match, seed))
    hands.push(playRound(round, policy))
    match = applyRound(match, round)
  }
  return { match, hands }
}

/** One whole hanchan. Seat 0 starts as East, South, West, North in turn over successive `g`. */
export function playMatch(g: number, policy: Policy): MatchStats {
  const { match, hands } = playFrom(g, policy, newMatch(g % 4), 0)
  return { place: placements(match), scores: match.scores, hands }
}

/** "name=value,name=value" into the evaluator's experiment knobs. */
export function setKnobs(base: typeof TUNING, text: string | undefined): void {
  Object.assign(TUNING, base)
  if (!text) return
  for (const part of text.split(',').filter(Boolean)) {
    const [name, value] = part.split('=')
    if (!(name in TUNING)) throw new Error(`no such knob: ${name} (have: ${Object.keys(TUNING).join(', ')})`)
    ;(TUNING as Record<string, number>)[name] = Number(value)
  }
}

export const arg = (name: string): string | undefined => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3)
export const has = (name: string): boolean => process.argv.includes(`--${name}`)

const progressFile = arg('progress')
/**
 * Under a parallel runner (scripts/workers.sh), record how far along this
 * process is, so that the runner can report on a long batch while it runs.
 * n, d and d2 are the paired differences so far, for an A/B run.
 */
export function progress(done: number, total: number, n = 0, d = 0, d2 = 0): void {
  if (progressFile) writeFileSync(progressFile, `${done} ${total} ${n} ${d} ${d2}\n`)
}

export function policyFromArgs(): Policy {
  return {
    discards: has('bot-discards') ? 'bot' : 'evaluator',
    calls: has('no-call') ? 'none' : has('bot-calls') || has('bot-discards') ? 'bot' : 'evaluator',
  }
}
