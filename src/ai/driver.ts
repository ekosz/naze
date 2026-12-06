/** Runs the computer players until the round needs a human, or ends. */

import { type CallAction, type Round } from '../engine/game'
import type { Rng } from '../engine/rng'
import { BOT_STYLES, type BotStyle, botCall, botTurn } from './bot'

export interface Table {
  round: Round
  /** Seat played by a person, or -1 for an all-computer table. */
  human: number
  styles: BotStyle[]
  rng: Rng
}

export function defaultStyles(human: number): BotStyle[] {
  const out: BotStyle[] = []
  let i = 0
  for (let s = 0; s < 4; s++) out.push(s === human ? BOT_STYLES[0] : BOT_STYLES[i++ % BOT_STYLES.length])
  return out
}

/**
 * Advance one step. Returns false when it is the human's move (or the round
 * is over) and nothing was done. `humanCall` answers an offer on the human's
 * behalf once they have decided.
 */
export function stepTable(table: Table, humanCall?: CallAction): boolean {
  const { round, human, styles, rng } = table
  if (round.phase === 'end') return false
  if (round.phase === 'turn') {
    if (round.turn === human) return false
    round.playTurn(botTurn(round, round.turnOptions(), styles[round.turn], rng))
    return true
  }
  const offers = round.callOptions()
  const mine = offers.find((o) => o.seat === human)
  if (mine && !humanCall) return false
  const responses: Partial<Record<number, CallAction>> = {}
  for (const o of offers) {
    responses[o.seat] = o.seat === human ? humanCall! : botCall(round, o, styles[o.seat], rng)
  }
  round.resolveCalls(responses)
  return true
}
